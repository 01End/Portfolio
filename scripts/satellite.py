"""The satellite pictures of the first lab (src/js/lab/earth.js).

Fetches five real passes of Sentinel-2 over Doha, each spoiled by clouds in a different place, and writes
  public/map/day1..5.webp   the five pictures, untouched except for the tone curve that makes them viewable
  public/map/cells.bin      what the model learns from: for every half-kilometre square and every day the mean
                            red, green, blue, near infrared, short-wave infrared and roughness, plus the kind of
                            land ESA WorldCover 2021 says is there. Raw deflate.
  public/map/close/*.webp   the close-ups it asks about, two kilometres wide, from one clear day
  src/data/map.json         sizes, dates, which squares the close-ups belong to

Data: Copernicus Sentinel-2 L2A (free and open; "Contains modified Copernicus Sentinel data 2023 and 2024"),
      ESA WorldCover 10 m 2021 v200 (CC BY 4.0). Both are read straight from their public buckets.

  pip install rasterio numpy scipy pillow
  python scripts/satellite.py [folder for the downloads]
"""
import json, os, re, sys, zlib, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import from_bounds as grid
from rasterio.warp import reproject
from rasterio.windows import from_bounds
from scipy.ndimage import uniform_filter

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES', VSI_CACHE='TRUE')
HERE = Path(__file__).resolve().parent.parent
KEEP = Path(sys.argv[1] if len(sys.argv) > 1 else 'satellite-downloads'); KEEP.mkdir(exist_ok=True)
S2 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
WC = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N24E051_Map.tif'
DAYS = ['20231110', '20231220', '20240129', '20240304', '20240314']
CLEAR = '20240119'
BANDS = ['B04', 'B03', 'B02', 'B08', 'B11']
X0, Y0, X1, Y1 = 503200, 2759000, 587200, 2815000  # metres, UTM zone 39 north: 84 by 56 km
COLS, ROWS, CELL = 168, 112, 500
UNCLEAR = {12983, 10988, 406, 9011, 4753, 18413, 4274, 2896, 14900, 13635, 8558, 5239}  # looked at by hand: a person could not name the middle of these
SEAM = 2790100, 2799800  # the two tiles overlap here; one fades into the other


def scene(day, tile):
    y, m = int(day[:4]), int(day[4:6])
    x = urllib.request.urlopen(f'{S2}?list-type=2&prefix=sentinel-s2-l2a-cogs/39/R/{tile}/{y}/{m}/&delimiter=/').read().decode()
    return re.search(rf'sentinel-s2-l2a-cogs/39/R/{tile}/{y}/{m}/S2[AB]_39R{tile}_{day}_0_L2A', x).group(0)


def read(path, band, res):
    w, h = round((X1 - X0) / res), round((Y1 - Y0) / res)
    out = np.zeros((h, w), np.float32)
    with rasterio.open(f'{S2}{path}/{band}.tif') as r:
        x0, x1, y0, y1 = max(X0, r.bounds.left), min(X1, r.bounds.right), max(Y0, r.bounds.bottom), min(Y1, r.bounds.top)
        c0, c1, r0, r1 = round((x0 - X0) / res), round((x1 - X0) / res), round((Y1 - y1) / res), round((Y1 - y0) / res)
        out[r0:r1, c0:c1] = r.read(1, window=from_bounds(x0, y0, x1, y1, r.transform), out_shape=(r1 - r0, c1 - c0), resampling=Resampling.average)
    return out


def band(day, b, res):
    f = KEEP / f'{day}_{b}_{res}.npy'
    if f.exists():
        return np.load(f).astype(np.float32)
    n, s = (read(scene(day, t), b, res) for t in ('WJ', 'WH'))
    y = np.linspace(Y1, Y0, n.shape[0])[:, None]
    w = np.clip((y - SEAM[0]) / (SEAM[1] - SEAM[0]), 0, 1)
    w = w * w * (3 - 2 * w)
    w = np.where(n <= 0, 0, np.where(s <= 0, 1, w))
    out = np.clip(n * w + s * (1 - w), 0, 30000)
    np.save(f, out.astype(np.uint16))
    return out


def tone(a):  # the sea is thirty times darker than the sand, so the curve lifts the dark end
    k = 0.09
    return np.clip(np.log1p(np.clip(a / 10000, 0, 1.5) / k) / np.log1p(0.62 / k), 0, 1)


def picture(a):
    return Image.fromarray((tone(a) * 255 + 0.5).astype(np.uint8).transpose(1, 2, 0))


# a measurement as one byte, on the logarithmic scale the features use anyway
def byte(v, top=20000, soft=300):
    return np.clip(np.round(255 * np.log1p(v / soft) / np.log1p(top / soft)), 0, 255).astype(np.uint8)


def main():
    jobs = [(d, b, 20) for d in DAYS for b in BANDS] + [(CLEAR, b, 10) for b in BANDS[:3]]
    with ThreadPoolExecutor(6) as ex:
        got = dict(zip(jobs, ex.map(lambda j: band(*j), jobs)))
    out = HERE / 'public' / 'map'
    (out / 'close').mkdir(parents=True, exist_ok=True)

    k = CELL // 20
    cells = np.zeros((5, 6, ROWS, COLS), np.uint8)
    for i, d in enumerate(DAYS):
        a = np.stack([got[d, b, 20] for b in BANDS])
        full = Image.fromarray((tone(a[:3]) * 255 + 0.5).astype(np.uint8).transpose(1, 2, 0))
        full.resize((1344, 896), Image.LANCZOS).save(out / f'day{i + 1}.webp', quality=74, method=6)
        for b in range(5):
            cells[i, b] = byte(a[b].reshape(ROWS, k, COLS, k).mean((1, 3)))
        l = np.log(a[0] + 400)
        rough = (l - uniform_filter(l, 9)).reshape(ROWS, k, COLS, k).std((1, 3))
        cells[i, 5] = np.clip(np.round(255 * np.log1p(rough / 0.01) / np.log1p(100)), 0, 255)

    t = np.zeros((ROWS * 50, COLS * 50), np.uint8)
    with rasterio.open(WC) as r:
        reproject(rasterio.band(r, 1), t, dst_transform=grid(X0, Y0, X1, Y1, COLS * 50, ROWS * 50), dst_crs='EPSG:32639', resampling=Resampling.nearest)
    f = np.stack([np.isin(t, c).reshape(ROWS, 50, COLS, 50).mean((1, 3)) for c in ((0, 80), (50,), (60,), (10, 20, 30, 40, 90, 95))])
    # a square is green or city when a quarter of it is: streets, yards and the sand between houses are bare ground to a satellite
    truth = np.where(f[3] > 0.25, 3, np.where(f[1] > 0.25, 1, np.where(f[0] > 0.5, 0, 2))).astype(np.uint8)

    # squares whose close-up a person can name: mostly one kind of land, spread over the map
    good = np.maximum.reduce([(f[0] > 0.95) * 1, (f[1] > 0.7) * 1, (f[2] > 0.95) * 1, (f[3] > 0.6) * 1]).astype(bool)
    good[:2] = good[-2:] = False
    good[:, :2] = good[:, -2:] = False
    rng = np.random.default_rng(7)
    pool = []
    for c, n in enumerate((22, 30, 32, 20)):
        at = np.argwhere(good & (truth == c))
        got_c = [at[rng.integers(len(at))]]
        while len(got_c) < n:  # each new one far from those already chosen, but not always the farthest
            some = at[rng.choice(len(at), min(12, len(at)), replace=False)]
            gap = [min(((p - q) ** 2).sum() for q in got_c) for p in some]
            if max(gap) == 0: continue
            got_c.append(some[int(np.argmax(gap))])
        pool += [int(r * COLS + q) for r, q in got_c]
    pool = [p for p in pool if p not in UNCLEAR]
    near = np.stack([got[CLEAR, b, 10] for b in BANDS[:3]])
    for old in (out / 'close').glob('*.webp'):
        old.unlink()
    for p in pool:
        y, x = (p // COLS) * 50 - 75, (p % COLS) * 50 - 75
        picture(near[:, y:y + 200, x:x + 200]).save(out / 'close' / f'{p}.webp', quality=78, method=6)

    c = np.diff(cells.astype(np.int16), axis=3, prepend=0).astype(np.uint8)  # neighbours are alike, so differences pack better
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    packed = z.compress(c.tobytes() + truth.tobytes()) + z.flush()
    (out / 'cells.bin').write_bytes(packed)
    json.dump({'cols': COLS, 'rows': ROWS, 'cellKm': CELL / 1000, 'days': [f'{d[:4]}-{d[4:6]}-{d[6:]}' for d in DAYS], 'pool': pool}, open(HERE / 'src/data/map.json', 'w'), separators=(',', ':'))
    print('cells', len(packed), 'pool', len(pool), 'pictures', sum(p.stat().st_size for p in out.glob('*.webp')), 'close-ups', sum(p.stat().st_size for p in (out / 'close').glob('*.webp')), 'land', np.bincount(truth.ravel()))


main()
