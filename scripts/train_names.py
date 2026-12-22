"""Train the name transformer: Latin letters in, Arabic letters out.

A small encoder-decoder transformer (Vaswani et al., 2017) written out in JAX:
2 + 2 layers, 4 heads, width 96. It reads a name one letter at a time and writes
it in Arabic one letter at a time. The page (src/js/names.js) runs the same
network by hand and draws its cross-attention.

  python scripts/train_names.py eval    # hold out names, print the honest score
  python scripts/train_names.py ship    # train on everything, export the weights

Data: scripts/data/names.txt (hand-written pairs) and the city names in CLDR,
through Babel. Needs: jax, numpy, babel.
"""
import json
import re
import sys
import time
from pathlib import Path

import jax
import jax.numpy as jnp
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
MODE = sys.argv[1] if len(sys.argv) > 1 else "eval"
STEPS = int(sys.argv[2]) if len(sys.argv) > 2 else 9000
D, H, FF, NENC, NDEC = 96, 4, 192, 2, 2
MAXI, MAXO = 16, 16
rng = np.random.default_rng(7)

# ---- data ------------------------------------------------------------
arabic_style, pairs = [], []
section = 0
for line in (ROOT / "scripts/data/names.txt").read_text(encoding="utf8").splitlines():
    if line.startswith("#"):
        section += 1
        continue
    for entry in filter(None, line.split(" | ")):
        ar, latin = entry.split(": ")
        for w in latin.split():
            pairs.append((w, ar, section <= 2))

SKEL = {"b": "ب", "d": "دضذ", "f": "ف", "g": "غجق", "h": "هح", "j": "جي", "k": "كقخ", "l": "ل", "m": "م", "n": "ن",
        "p": "ب", "q": "ق", "r": "ر", "s": "سصش", "t": "تطث", "v": "ف", "w": "و", "x": "كز", "z": "زظ", "c": "كسقت"}


def looks_transliterated(latin, ar):
    """Keep city names spelled by sound, drop translated ones."""
    cons = [c for c in latin if c in SKEL]
    if not cons or len(ar) > MAXO - 2 or " " in ar:
        return False
    j = hits = 0
    for c in cons:
        k = next((i for i in range(j, len(ar)) if ar[i] in SKEL[c]), None)
        if k is not None:
            hits += 1
            j = k + 1
    return hits / len(cons) > 0.74


try:
    from babel import Locale
    en, arl = Locale("en"), Locale("ar")
    n0 = len(pairs)
    ten = en.time_zones if hasattr(en, "time_zones") else {}
    seen = {p[0] for p in pairs}
    for zone, info in arl.time_zones.items():
        city = info.get("city")
        name = (ten.get(zone, {}).get("city") or zone.split("/")[-1].replace("_", " ")).lower()
        if city and re.fullmatch("[a-z]{3,14}", name) and name not in seen and looks_transliterated(name, city):
            pairs.append((name, city, False))
            seen.add(name)
    print("city names from CLDR:", len(pairs) - n0)
except ImportError:
    print("babel not installed: training on names.txt only")

chars = sorted({c for _, a, _ in pairs for c in a})
PAD, BOS, EOS = 0, 1, 2
OV = {c: i + 3 for i, c in enumerate(chars)}
VI, VO = 27, len(chars) + 3

# hold out whole Arabic spellings, so no variant of a test name is ever trained on
forms = sorted({a for _, a, src in pairs})
rng.shuffle(forms)
held = set(forms[: len(forms) // 10]) if MODE == "eval" else set()
train = [p for p in pairs if p[1] not in held]
test = [p for p in pairs if p[1] in held]
print(f"{len(pairs)} pairs, {len(forms)} Arabic spellings, train {len(train)}, held out {len(test)}")


def respell(w, arabic):
    """Spelling variants that should not change the Arabic."""
    if rng.random() < 0.55:
        return w
    r = rng.random()
    if r < 0.4:
        i = rng.integers(len(w))
        if w[i] in "mnlstdbfr" and 0 < i < len(w) - 1 and len(w) < 14:
            return w[:i] + w[i] + w[i:] if w[i - 1] != w[i] and w[i + 1] != w[i] else w[:i] + w[i + 1:]
    if arabic:
        subs = [("ee", "i"), ("oo", "ou"), ("ou", "u"), ("ou", "oo"), ("ai", "ay"), ("ei", "ai"), ("aw", "au")]
        a, b = subs[rng.integers(len(subs))]
        if a in w:
            return w.replace(a, b, 1)
        if w.endswith("i"):
            return w[:-1] + "y"
        if w.endswith("y") and len(w) > 3:
            return w[:-1] + "i"
    return w


def encode(batch):
    X, Y = np.zeros((len(batch), MAXI), np.int32), np.zeros((len(batch), MAXO), np.int32)
    for i, (w, a) in enumerate(batch):
        w = w[:MAXI]
        X[i, : len(w)] = [ord(c) - 96 for c in w]
        y = [BOS] + [OV[c] for c in a] + [EOS]
        Y[i, : len(y)] = y
    return X, Y


# ---- model -----------------------------------------------------------
def init(key):
    ks = iter(jax.random.split(key, 200))
    p = {}

    def mat(name, a, b, s=1.0):
        p[name] = jax.random.normal(next(ks), (a, b)) * s / np.sqrt(a)

    p["ei"] = jax.random.normal(next(ks), (VI, D)) * 0.1
    p["eo"] = jax.random.normal(next(ks), (VO, D)) * 0.1
    p["pi"] = jax.random.normal(next(ks), (MAXI, D)) * 0.1
    p["po"] = jax.random.normal(next(ks), (MAXO, D)) * 0.1
    for side, n, atts in (("e", NENC, ("s",)), ("d", NDEC, ("s", "x"))):
        for l in range(n):
            for a in atts:
                for m in "qkv":
                    mat(f"{side}{l}{a}{m}", D, D)
                mat(f"{side}{l}{a}o", D, D, 0.5)
                p[f"{side}{l}{a}g"] = jnp.ones((D,))
            mat(f"{side}{l}f1", D, FF, 1.4)
            p[f"{side}{l}fb"] = jnp.zeros((FF,))
            mat(f"{side}{l}f2", FF, D, 0.5)
            p[f"{side}{l}fg"] = jnp.ones((D,))
    p["eg"], p["dg"] = jnp.ones((D,)), jnp.ones((D,))
    return p


def rms(x, g):
    return x * g / jnp.sqrt(jnp.mean(x * x, -1, keepdims=True) + 1e-6)


def att(p, n, q, kv, mask):
    B, Tq, _ = q.shape
    split = lambda t: t.reshape(B, -1, H, D // H).transpose(0, 2, 1, 3)
    Q, K, V = split(q @ p[n + "q"]), split(kv @ p[n + "k"]), split(kv @ p[n + "v"])
    s = Q @ K.transpose(0, 1, 3, 2) / np.sqrt(D // H)
    w = jax.nn.softmax(jnp.where(mask, s, -1e9), -1)
    return (w @ V).transpose(0, 2, 1, 3).reshape(B, Tq, D) @ p[n + "o"], w


def drop(key, x, r):
    return x if key is None else x * jax.random.bernoulli(key, 1 - r, x.shape) / (1 - r)


def apply(p, X, Yin, key=None, rate=0.2):
    ks = iter(jax.random.split(key, 40)) if key is not None else iter([None] * 40)
    mi = (X > 0)[:, None, None, :]
    h = drop(next(ks), p["ei"][X] + p["pi"][: X.shape[1]], rate)
    ff = lambda n, x: jax.nn.relu(x @ p[n + "f1"] + p[n + "fb"]) @ p[n + "f2"]
    for l in range(NENC):
        x = rms(h, p[f"e{l}sg"])
        h = h + drop(next(ks), att(p, f"e{l}s", x, x, mi)[0], rate)
        h = h + drop(next(ks), ff(f"e{l}", rms(h, p[f"e{l}fg"])), rate)
    h = rms(h, p["eg"])
    T = Yin.shape[1]
    causal = jnp.tril(jnp.ones((T, T), bool))[None, None]
    y = drop(next(ks), p["eo"][Yin] + p["po"][:T], rate)
    crosses = []
    for l in range(NDEC):
        x = rms(y, p[f"d{l}sg"])
        y = y + drop(next(ks), att(p, f"d{l}s", x, x, causal)[0], rate)
        a, w = att(p, f"d{l}x", rms(y, p[f"d{l}xg"]), h, mi)
        crosses.append(w)
        y = y + drop(next(ks), a, rate)
        y = y + drop(next(ks), ff(f"d{l}", rms(y, p[f"d{l}fg"])), rate)
    return rms(y, p["dg"]) @ p["eo"].T, crosses


def loss_fn(p, X, Y, key):
    lg, crosses = apply(p, X, Y[:, :-1], key)
    t, m = Y[:, 1:], (Y[:, 1:] > 0).astype(jnp.float32)
    lp = jax.nn.log_softmax(lg)
    ce = -(0.92 * jnp.take_along_axis(lp, t[..., None], -1)[..., 0] + 0.08 * lp.mean(-1))
    # guided attention (Tachibana et al., 2018): names are read in order, so nudge
    # the last layer's average cross-attention toward the diagonal
    w = crosses[-1].mean(1)
    li, lo = (X > 0).sum(-1)[:, None, None], m.sum(-1)[:, None, None]
    di = jnp.arange(X.shape[1])[None, None, :] / jnp.maximum(1, li - 1)
    do = jnp.arange(t.shape[1])[None, :, None] / jnp.maximum(1, lo - 1)
    g = (w * (1 - jnp.exp(-((di - do) ** 2) / (2 * 0.18**2)))).sum(-1)
    return (ce * m).sum() / m.sum() + 0.4 * (g * m).sum() / m.sum()


@jax.jit
def step(p, mu, nu, X, Y, key, i):
    l, g = jax.value_and_grad(loss_fn)(p, X, Y, key)
    lr = 2e-3 * jnp.minimum(1.0, i / 300) * 0.5 * (1 + jnp.cos(jnp.pi * jnp.minimum(1.0, i / STEPS)))
    mu = jax.tree.map(lambda m, g: 0.9 * m + 0.1 * g, mu, g)
    nu = jax.tree.map(lambda v, g: 0.98 * v + 0.02 * g * g, nu, g)
    up = lambda p, m, v: p - lr * (m / (1 - 0.9**i) / (jnp.sqrt(v / (1 - 0.98**i)) + 1e-8) + 0.01 * p)
    return jax.tree.map(up, p, mu, nu), mu, nu, l


@jax.jit
def logits(p, X, Y):
    return apply(p, X, Y)[0]


def greedy(p, words):
    X, _ = encode([(w, "") for w in words])
    Y = np.zeros((len(words), MAXO), np.int32)
    Y[:, 0] = BOS
    for t in range(MAXO - 1):
        nxt = np.asarray(logits(p, X, Y))[:, t].argmax(-1)
        Y[:, t + 1] = np.where((Y[:, t] == EOS) | (Y[:, t] == PAD), PAD, nxt)
    return ["".join(chars[c - 3] for c in row if c > 2) for row in Y]


def edit(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]


def score(p, items):
    out = greedy(p, [w for w, *_ in items])
    exact = np.mean([o == a for o, (_, a, *_) in zip(out, items)])
    near = np.mean([edit(o, a) <= 1 for o, (_, a, *_) in zip(out, items)])
    cer = sum(edit(o, a) for o, (_, a, *_) in zip(out, items)) / sum(len(a) for _, a, *_ in items)
    return exact, near, cer, out


params = init(jax.random.PRNGKey(3))
n_params = sum(int(v.size) for v in params.values())
print("params", n_params)
mu = jax.tree.map(jnp.zeros_like, params)
nu = jax.tree.map(jnp.zeros_like, params)
key, t0 = jax.random.PRNGKey(5), time.time()
# names count three times as often as cities
weights = np.array([1.0] * len(train)); weights /= weights.sum()
for i in range(1, STEPS + 1):
    idx = rng.choice(len(train), 128, p=weights)
    X, Y = encode([(respell(train[k][0], train[k][2]), train[k][1]) for k in idx])
    key, sub = jax.random.split(key)
    params, mu, nu, l = step(params, mu, nu, X, Y, sub, float(i))
    if i % 1500 == 0 or i == STEPS:
        tr = score(params, train[:400])
        msg = f"step {i} loss {float(l):.3f} train exact {tr[0]:.3f} {time.time() - t0:.0f}s"
        if test:
            te = score(params, test)
            msg += f" | held-out exact {te[0]:.3f} within one letter {te[1]:.3f} letter error {te[2]:.3f}"
        print(msg, flush=True)

if MODE == "eval":
    ex, near, cer, out = score(params, test)
    print("\n".join(f"{w:14} {a:12} {o:12} {'ok' if a == o else ''}" for (w, a, _), o in list(zip(test, out))[:70]))
    (ROOT / "scripts/names_eval.json").write_text(json.dumps({"heldOut": len(test), "exact": round(float(ex), 4), "withinOne": round(float(near), 4), "letterError": round(float(cer), 4)}))
else:
    # int8, one scale per matrix row; the page multiplies it back
    blob, manifest = bytearray(), []
    for name, v in params.items():
        a = np.asarray(v, np.float32)
        m = a if a.ndim == 2 else a[None]
        s = np.maximum(np.abs(m).max(1), 1e-8) / 127
        blob += s.astype("<f4").tobytes() + np.round(m / s[:, None]).astype(np.int8).tobytes()
        while len(blob) % 4:
            blob += b"\0"
        manifest.append([name, *m.shape])
    out = ROOT / "public/model"
    (out / "names.dat").write_bytes(bytes(blob))
    ev = json.loads((ROOT / "scripts/names_eval.json").read_text())
    (out / "names.json").write_text(json.dumps({"d": D, "heads": H, "enc": NENC, "dec": NDEC, "maxIn": MAXI, "maxOut": MAXO, "chars": "".join(chars),
                                                "params": n_params, "pairs": len(train), "eval": ev, "tensors": manifest}, ensure_ascii=False))
    words = [w for w, *_ in train][:: max(1, len(train) // 150)] + ["sophia", "khaled", "ahmed", "jonathan", "priya", "maryam"]
    (ROOT / "scripts/names_expected.json").write_text(json.dumps(dict(zip(words, greedy(params, words))), ensure_ascii=False))
    print("exported", n_params, "params", len(blob) // 1024, "KB; train exact", score(params, train)[0])
