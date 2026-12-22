"""Measure the landscape in the opening: public/model/land.dat.

The height is the loss (cross-entropy, log scale) of the digit network that
runs on the page, on a flat slice through its weights. The slice passes
through three points: the shipped network (public/model/digits.dat) and two
copies of it trained here from other random starts. Measured on 400 MNIST
test digits, 256 x 256 grid, stored as uint16.

    python scripts/loss_surface.py path/to/mnist.npz
"""
import json, sys
from pathlib import Path
import jax, jax.numpy as jnp, numpy as np

OUT = Path(__file__).resolve().parent.parent / "public" / "model"
SHAPES = [(784, 128), (128,), (128, 64), (64,), (64, 10), (10,)]
N, SPAN, DIGITS = 256, (-2.1, 3.1), 400

d = np.load(sys.argv[1])
X, Y = (d["x_test"].reshape(-1, 784) / 255).astype("f"), d["y_test"].astype("i")
XT, YT = (d["x_train"].reshape(-1, 784) / 255).astype("f"), d["y_train"].astype("i")

flat, live, k = np.fromfile(OUT / "digits.dat", "<f4"), [], 0
for s in SHAPES:
    n = int(np.prod(s)); live.append(flat[k:k + n].reshape(s)); k += n

def forward(p, x):
    h = jax.nn.relu(x @ p[0] + p[1]); h = jax.nn.relu(h @ p[2] + p[3])
    return h @ p[4] + p[5]

def ce(z, y): return -jnp.take_along_axis(jax.nn.log_softmax(z), y[:, None], 1).mean()

@jax.jit
def step(p, m, v, t, x, y):  # Adam
    g = jax.grad(lambda q: ce(forward(q, x), y))(p)
    m = [.9 * a + .1 * b for a, b in zip(m, g)]; v = [.999 * a + .001 * b * b for a, b in zip(v, g)]
    return [a - 1e-3 * (b / (1 - .9 ** t)) / (jnp.sqrt(c / (1 - .999 ** t)) + 1e-7) for a, b, c in zip(p, m, v)], m, v

def train(seed, epochs=2):
    r = np.random.default_rng(seed)
    p = [jnp.array(r.uniform(-1, 1, s) * np.sqrt(6 / sum(s)) if len(s) == 2 else np.zeros(s), "float32") for s in SHAPES]
    m = v = [a * 0 for a in p]; t = 0
    for _ in range(epochs):
        o = r.permutation(len(XT))
        for i in range(0, len(o), 128):
            t += 1; p, m, v = step(p, m, v, t, XT[o[i:i + 128]], YT[o[i:i + 128]])
    return [np.array(a) for a in p]

A, B = train(1), train(2)
xs, ys = jnp.array(X[:DIGITS]), jnp.array(Y[:DIGITS])
# point(a, b) = A + a (B - A) + b (live - A); the first layer is linear in a and b, so it is measured once
da, db = [x - y for x, y in zip(B, A)], [x - y for x, y in zip(live, A)]
pre = [xs @ q[0] + q[1] for q in (A, da, db)]

@jax.jit
def row(b, al):
    def one(a):
        q = [A[i] + a * da[i] + b * db[i] for i in range(2, 6)]
        h = jax.nn.relu(pre[0] + a * pre[1] + b * pre[2]); h = jax.nn.relu(h @ q[0] + q[1])
        return ce(h @ q[2] + q[3], ys)
    return jax.lax.map(one, al)

g = jnp.linspace(*SPAN, N)
h = np.log(np.stack([np.array(row(b, g)) for b in g]))
lo, hi = float(h.min()), float(h.max())
((h - lo) / (hi - lo) * 65535).round().astype("<u2").tofile(OUT / "land.dat")
at = lambda a, b: [round((t - SPAN[0]) / (SPAN[1] - SPAN[0]), 4) for t in (a, b)]
acc = lambda p: float((forward(p, X).argmax(1) == Y).mean())
(OUT / "land.json").write_text(json.dumps({"n": N, "live": at(0, 1), "copies": [at(0, 0), at(1, 0)], "acc": [round(acc(p), 4) for p in (live, A, B)], "logLoss": [lo, hi], "digits": DIGITS}))
print("test accuracy: live %.4f, copies %.4f %.4f" % (acc(live), acc(A), acc(B)), "log loss", lo, hi)
