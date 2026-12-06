"""Train the "draw my world" sketch model: the same MLP shape as the digit
model (784 -> 128 -> 64 -> 10, ReLU) so the 3D stage, saliency, boundary
crossing, ablation and PGD all work on it unchanged.

Data: Google's Quick, Draw! dataset (CC BY 4.0), 28x28 numpy bitmaps.
Ten categories, each tied to a project on the site. Fetch the first 21,100
drawings of each with byte-range requests (the full files are ~100 MB each):

  for c in basket cat camera syringe horse campfire "alarm clock" car diamond camel; do
    curl -r 0-16542479 -o "data/${c// /_}.part" \
      "https://storage.googleapis.com/quickdraw_dataset/full/numpy_bitmap/${c// /%20}.npy"
  done

Usage: python3 scripts/train_sketch.py <data dir>

Outputs:
  public/model/sketch.json         manifest (shapes, classes, accuracy)
  public/model/sketch.dat          raw Float32 [W1 b1 W2 b2 W3 b3], kernels (in, out)
  public/model/sketch_probe.dat    1,000 held-out drawings (100 per class): labels then pixels
  scripts/sketch_expected.json     20 inputs + logits for the JS engine check (not shipped)
Pure NumPy: no deep-learning framework needed.
"""
import ast
import json
import sys
from pathlib import Path

import numpy as np

CLASSES = ['basket', 'cat', 'camera', 'syringe', 'horse', 'campfire', 'alarm clock', 'car', 'diamond', 'camel']
N_TRAIN, N_TEST, N_PROBE = 20000, 1100, 100
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'model'
rng = np.random.default_rng(42)


def load(path):
    raw = path.read_bytes()
    assert raw[:6] == b'\x93NUMPY'
    hl = int.from_bytes(raw[8:10], 'little')
    ast.literal_eval(raw[10:10 + hl].decode('latin1'))  # header sanity check
    off = 10 + hl
    n = (len(raw) - off) // 784  # a byte-range download can end mid-row
    return np.frombuffer(raw, np.uint8, count=n * 784, offset=off).reshape(-1, 784)


def augment(x):
    """Random affine (rotate +-12 deg, scale 0.82-1.04, shift +-2 px) with bilinear
    sampling, plus a random ink gamma, so the model copes with how people
    actually draw on a pad rather than with the dataset's exact framing."""
    b = len(x)
    img = x.reshape(b, 28, 28)
    th = rng.uniform(-0.21, 0.21, b)
    sc = rng.uniform(0.82, 1.04, b)
    tx, ty = rng.uniform(-2, 2, b), rng.uniform(-2, 2, b)
    yy, xx = np.mgrid[0:28, 0:28].astype(np.float32)
    xx, yy = xx - 13.5, yy - 13.5
    c, s = np.cos(th)[:, None, None], np.sin(th)[:, None, None]
    k = sc[:, None, None]
    sx = (c * xx + s * yy) / k + 13.5 - tx[:, None, None]  # inverse map: output -> source
    sy = (-s * xx + c * yy) / k + 13.5 - ty[:, None, None]
    x0, y0 = np.floor(sx).astype(int), np.floor(sy).astype(int)
    fx, fy = sx - x0, sy - y0
    bi = np.arange(b)[:, None, None]

    def px(yi, xi):
        ok = (xi >= 0) & (xi < 28) & (yi >= 0) & (yi < 28)
        return np.where(ok, img[bi, np.clip(yi, 0, 27), np.clip(xi, 0, 27)], 0.0)

    out = (px(y0, x0) * (1 - fx) * (1 - fy) + px(y0, x0 + 1) * fx * (1 - fy)
           + px(y0 + 1, x0) * (1 - fx) * fy + px(y0 + 1, x0 + 1) * fx * fy)
    gamma = rng.uniform(0.7, 1.4, b)[:, None, None]
    return np.clip(out, 0, 1) ** gamma


def main(data_dir):
    xs_tr, ys_tr, xs_te, ys_te = [], [], [], []
    for ci, name in enumerate(CLASSES):
        x = load(Path(data_dir) / (name.replace(' ', '_') + '.part')).astype(np.float32) / 255.0
        assert len(x) >= N_TRAIN + N_TEST, name
        xs_tr.append(x[:N_TRAIN]); ys_tr.append(np.full(N_TRAIN, ci))
        xs_te.append(x[N_TRAIN:N_TRAIN + N_TEST]); ys_te.append(np.full(N_TEST, ci))
    Xtr, Ytr = np.concatenate(xs_tr), np.concatenate(ys_tr)
    Xte, Yte = np.concatenate(xs_te), np.concatenate(ys_te)
    print(f'train {len(Xtr)}  test {len(Xte)}')

    sizes = [784, 128, 64, 10]
    W = [rng.normal(0, np.sqrt(2 / a), (a, b)).astype(np.float32) for a, b in zip(sizes[:-1], sizes[1:])]
    B = [np.zeros(b, np.float32) for b in sizes[1:]]
    mW = [np.zeros_like(w) for w in W]; vW = [np.zeros_like(w) for w in W]
    mB = [np.zeros_like(b) for b in B]; vB = [np.zeros_like(b) for b in B]

    def forward(x):
        acts = [x]
        for i in range(3):
            z = acts[-1] @ W[i] + B[i]
            acts.append(np.maximum(z, 0) if i < 2 else z)
        return acts

    def accuracy(x, y):
        return (forward(x)[-1].argmax(1) == y).mean()

    epochs, bs, t = 14, 256, 0
    for ep in range(epochs):
        lr = 1e-3 * (0.5 ** (ep // 5))
        perm = rng.permutation(len(Xtr))
        loss_sum = 0.0
        for k in range(0, len(perm), bs):
            idx = perm[k:k + bs]
            xb = augment(Xtr[idx]).reshape(len(idx), 784).astype(np.float32)
            yb = Ytr[idx]
            acts = forward(xb)
            z = acts[-1] - acts[-1].max(1, keepdims=True)
            p = np.exp(z); p /= p.sum(1, keepdims=True)
            loss_sum += -np.log(p[np.arange(len(yb)), yb] + 1e-9).sum()
            d = p; d[np.arange(len(yb)), yb] -= 1; d /= len(yb)
            t += 1
            for i in (2, 1, 0):
                gW = acts[i].T @ d + 1e-5 * W[i]
                gB = d.sum(0)
                if i > 0:
                    d = (d @ W[i].T) * (acts[i] > 0)
                for P, G, M, V in ((W[i], gW, mW[i], vW[i]), (B[i], gB, mB[i], vB[i])):
                    M *= 0.9; M += 0.1 * G
                    V *= 0.999; V += 0.001 * G * G
                    P -= lr * (M / (1 - 0.9 ** t)) / (np.sqrt(V / (1 - 0.999 ** t)) + 1e-8)
        print(f'epoch {ep + 1:2d}  loss {loss_sum / len(perm):.4f}  test acc {accuracy(Xte, Yte):.4f}')

    pred = forward(Xte)[-1].argmax(1)
    acc = float((pred == Yte).mean())
    cm = np.zeros((10, 10), int)
    for a, b in zip(Yte, pred):
        cm[a, b] += 1
    print(f'\nheld-out accuracy {acc:.4f} on {len(Xte)} drawings')
    print('confusion (rows = true):')
    print('            ' + ' '.join(f'{c[:5]:>5s}' for c in CLASSES))
    for i, c in enumerate(CLASSES):
        print(f'{c:>11s} ' + ' '.join(f'{v:5d}' for v in cm[i]) + f'   {cm[i, i] / cm[i].sum():.2f}')

    OUT.mkdir(parents=True, exist_ok=True)
    blob = b''.join(a.astype('<f4').tobytes() for pair in zip(W, B) for a in pair)
    (OUT / 'sketch.dat').write_bytes(blob)
    params = sum(w.size + b.size for w, b in zip(W, B))
    (OUT / 'sketch.json').write_text(json.dumps({
        'layers': [{'in': a, 'out': b} for a, b in zip(sizes[:-1], sizes[1:])],
        'params': int(params),
        'testAccuracy': round(acc, 4),
        'testSize': int(len(Xte)),
        'classes': CLASSES,
        'note': "MLP trained on Google's Quick, Draw! (CC BY 4.0); raw Float32; kernel row-major (in,out)",
    }, indent=2))
    # probe: the first 100 held-out drawings of each class, interleaved so the
    # site's "test sketch" button cycles through classes
    pidx = np.array([[ci * N_TEST + j for ci in range(10)] for j in range(N_PROBE)]).ravel()
    probe_y = Yte[pidx].astype(np.uint8)
    probe_x = np.round(Xte[pidx] * 255).astype(np.uint8)
    (OUT / 'sketch_probe.dat').write_bytes(probe_y.tobytes() + probe_x.tobytes())
    sel = pidx[:20]
    (ROOT / 'scripts' / 'sketch_expected.json').write_text(json.dumps({
        'inputs': Xte[sel].round(5).tolist(),
        'logits': forward(Xte[sel])[-1].astype(float).round(6).tolist(),
    }))
    print(f'probe accuracy {float((forward(Xte[pidx])[-1].argmax(1) == Yte[pidx]).mean()):.4f} on {len(pidx)}; params {params}')


if __name__ == '__main__':
    main(sys.argv[1])
