"""Export the held-out probe set used by the live network on the site.

1,000 images sampled without replacement from the MNIST *test* split
(numpy seed 42), so every accuracy the site shows is measured on digits
the model never saw in training (train_digits.py trains on x_train only).

Output:
  public/model/probe.dat   uint8 bytes: [1000 labels][1000 x 784 pixels]
"""

from pathlib import Path

import numpy as np
from tensorflow import keras

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "model" / "probe.dat"
N = 1000

(_, _), (x_test, y_test) = keras.datasets.mnist.load_data()
idx = np.sort(np.random.default_rng(42).choice(len(x_test), N, replace=False))
blob = np.concatenate([y_test[idx].astype(np.uint8), x_test[idx].reshape(-1).astype(np.uint8)])
OUT.write_bytes(blob.tobytes())
print(f"wrote {OUT} ({blob.size} bytes, class counts {np.bincount(y_test[idx]).tolist()})")
