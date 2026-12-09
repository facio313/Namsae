"""Extract the ceramic body of one CC0 terracotta tile, without its grout."""
import argparse
import json
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('--cache', type=Path, required=True)
parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parents[1] / 'public/surfaces/pot-clay-surface.webp')
args = parser.parse_args()
args.cache.mkdir(parents=True, exist_ok=True)
asset = 'terracotta_floor_tiles'
agent = {'User-Agent': 'Namsae local botanical garden art'}


def read_url(address):
    with urlopen(Request(address, headers=agent), timeout=75) as response:
        return response.read()


def crop(channel):
    local = args.cache / ('terracotta-' + channel + '.jpg')
    if not local.exists():
        listing = json.loads(read_url('https://api.polyhaven.com/files/' + asset))
        local.write_bytes(read_url(listing[channel]['4k']['jpg']['url']))
    with Image.open(local) as source:
        x, y = source.size
        rect = (round(x * .230), round(y * .230), round(x * .324), round(y * .324))
        return np.asarray(source.crop(rect).resize((384, 384), Image.Resampling.LANCZOS), dtype=float) / 255


diffuse = crop('Diffuse')[..., :3]
light = diffuse @ np.array([.213, .715, .072])
tone = np.clip(.5 + (np.log2(np.maximum(light, .008)) - np.median(np.log2(np.maximum(light, .008)))) * .71, .12, .90)
normal = crop('nor_gl')[..., :2]
roughness = crop('Rough')
if roughness.ndim == 3:
    roughness = roughness[..., 0]
surface = np.dstack((tone, normal, roughness))
# Mirror the measured patch into a seamless square. The normal switches sign
# along the mirrored tangent so the measured pore rims keep their lighting.
right = surface[:, ::-1].copy()
right[..., 1] = 1 - right[..., 1]
strip = np.hstack((surface, right))
lower = strip[::-1].copy()
lower[..., 2] = 1 - lower[..., 2]
square = np.vstack((strip, lower))
image = Image.fromarray(np.uint8(np.rint(255 * np.clip(square, 0, 1))))
image.resize((512, 512), Image.Resampling.LANCZOS).save(args.out, quality=90, method=6, alpha_quality=95)
