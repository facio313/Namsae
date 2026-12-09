"""Render the two in-game flowering stems onto transparent herbarium plates."""
import json
import math
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
MODELS = """
import {cutFlowerStemForm} from './src/cut-flower-3d.js';
const models = {};
for (const id of ['iris', 'daisy']) {
  const {positions, colors, indices} = cutFlowerStemForm(id);
  models[id] = {positions, colors, indices};
}
console.log(JSON.stringify(models));
"""


def triples(values):
    return list(zip(values[::3], values[1::3], values[2::3]))


def dried_color(linear):
    def srgb(channel):
        return 12.92 * channel if channel <= .0031308 else 1.055 * channel ** (1 / 2.4) - .055

    rgb = [min(1, max(0, srgb(c))) for c in linear]
    gray = sum(c * w for c, w in zip(rgb, (.30, .59, .11)))
    return tuple(round(255 * (.66 * c + .20 * gray + .14 * paper) * tint)
                 for c, paper, tint in zip(rgb, (.75, .65, .43), (.94, .91, .84)))


def render(model, path):
    # A slightly downward view exposes the daisy's disk and the markings on the iris falls.
    pitch = math.radians(36)
    points = [(x, y * math.cos(pitch) - z * math.sin(pitch),
               y * math.sin(pitch) + z * math.cos(pitch))
              for x, y, z in triples(model['positions'])]
    colors = triples(model['colors'])
    xs, ys, _ = zip(*points)
    w, h, sample = 220, 260, 3
    scale = min((w - 18) / (max(xs) - min(xs)), (h - 18) / (max(ys) - min(ys)))
    center_x, center_y = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    xy = [((w / 2 + (x - center_x) * scale) * sample,
           (h / 2 - (y - center_y) * scale) * sample) for x, y, _ in points]
    canvas = Image.new('RGBA', (w * sample, h * sample))
    draw = ImageDraw.Draw(canvas)
    for triangle in sorted(triples(model['indices']), key=lambda tri: sum(points[i][2] for i in tri)):
        color = dried_color(tuple(sum(colors[i][c] for i in triangle) / 3 for c in range(3)))
        draw.polygon([xy[i] for i in triangle], fill=color)
    canvas.resize((w, h), Image.Resampling.LANCZOS).save(path, 'WEBP', lossless=True, method=6)


if __name__ == '__main__':
    data = subprocess.check_output(['node', '--input-type=module', '--eval', MODELS], cwd=ROOT)
    for species, model in json.loads(data).items():
        render(model, ROOT / 'public' / 'specimens' / f'pressed-{species}.webp')
