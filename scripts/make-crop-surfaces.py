"""Rebuild the field-crop surface sheet from the documented CC0 photographs.

Requires Python, Pillow and NumPy. Run from any directory. The first run reads
the source images over HTTPS and retains them in the supplied local cache.
"""
import argparse
import json
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SAMPLES = 304
PADDING = 8
CELL = SAMPLES + 2 * PADDING
COLS = 4


def bilinear(image, x, y):
    pixels = np.asarray(image.convert("RGB"), dtype=np.float64)
    w, h = image.size
    x = np.clip(x * (w - 1), 0, w - 1.001)
    y = np.clip(y * (h - 1), 0, h - 1.001)
    ix, iy = x.astype(int), y.astype(int)
    dx, dy = (x - ix)[..., None], (y - iy)[..., None]
    first = pixels[iy, ix] * (1 - dx) + pixels[iy, ix + 1] * dx
    last = pixels[iy + 1, ix] * (1 - dx) + pixels[iy + 1, ix + 1] * dx
    return first * (1 - dy) + last * dy


def unfold(image, stations, inside):
    marks = np.array(stations)
    u = np.linspace(-1, 1, SAMPLES)[None, :]
    v = np.linspace(.04, .953, SAMPLES)
    t = marks[:, 0]
    i = np.clip(np.searchsorted(t, v) - 1, 0, len(t) - 2)
    width = t[i + 1] - t[i]
    f = (v - t[i]) / width

    def curve(column):
        y = marks[:, column]
        slope = np.gradient(y, t)
        p = (2*f**3 - 3*f**2 + 1) * y[i] + (f**3 - 2*f**2 + f) * width * slope[i]
        q = (-2*f**3 + 3*f**2) * y[i + 1] + (f**3 - f**2) * width * slope[i + 1]
        return (p + q)[:, None]

    def trace(left, mid, right):
        return mid + .88 * (np.maximum(0, -u) * (left-mid) + np.maximum(0, u) * (right-mid))

    plate = bilinear(image, trace(curve(1), curve(3), curve(5)), trace(curve(2), curve(4), curve(6)))
    if inside:
        return plate
    # Scan outward from the visible midrib. A run of three background pixels
    # marks a gap between teeth or a fold that crosses the photographed edge.
    red, green, blue = plate.transpose(2, 0, 1)
    middle = np.median(green[:, int(.28*SAMPLES):int(.72*SAMPLES)], axis=1)[:, None]
    valid = (green > red*.98) & (green > blue*1.09) & (green > middle*.55)
    x = np.arange(SAMPLES)
    center = SAMPLES // 2
    clean = np.empty_like(plate)
    for j in range(SAMPLES):
        limits = []
        for direction in (-1, 1):
            edge = 2 if direction < 0 else SAMPLES-3
            for k in range(center+direction*20, edge, direction):
                if not (valid[j,k] or valid[j,k+direction] or valid[j,k+2*direction]):
                    edge = k - direction*4
                    break
            limits.append(edge)
        source = np.interp(x, [0, center, SAMPLES-1], [limits[0], center, limits[1]])
        for channel in range(3):
            clean[j,:,channel] = np.interp(source, x, plate[j,:,channel])
    return clean


def palmate(image, chart, outline):
    # The same outline defines the world mesh. In each triangular sector the
    # recorded veins radiate from the actual petiole towards its measured rim.
    shape = np.asarray(outline)
    fx, offset, extent = chart["extent"]
    grid = np.linspace(0, 1, SAMPLES)
    x, z = np.meshgrid((grid-.5)/fx, grid*extent-offset)
    origin = np.array(chart["center"])
    photo_x = np.full(x.shape, float(origin[0]))
    photo_y = np.full(x.shape, float(origin[1]))
    step = np.linspace(0, 1, len(shape))
    for side, key in ((-1, "left"), (1, "right")):
        pins = np.asarray(chart[key], dtype=float)
        rim_x = np.interp(step, pins[:,0], pins[:,1])
        rim_y = np.interp(step, pins[:,0], pins[:,2])
        xx = x * side
        for i in range(len(shape)-1):
            ax, az = shape[i]
            bx, bz = shape[i+1]
            det = ax*bz - bx*az
            first = (xx*bz - bx*z) / det
            last = (ax*z - xx*az) / det
            keep = (xx >= 0) & (first >= -1e-8) & (last >= -1e-8)
            # Bleed the last in-leaf sample into outside texels for mipmaps.
            scale = chart["inset"] / np.maximum(1, first + last)
            for dest, rim, center in ((photo_x, rim_x, origin[0]), (photo_y, rim_y, origin[1])):
                value = center + scale * (first*(rim[i]-center) + last*(rim[i+1]-center))
                dest[keep] = value[keep]
    w, h = chart["frame"]
    return bilinear(image, photo_x/(w-1), photo_y/(h-1))


def blur(data, radius):
    # Two 8-bit planes preserve sub-percent contrast in Pillow's fast blur.
    lo, hi = np.min(data), np.max(data)
    linear = np.round((data-lo) / max(1e-8, hi-lo) * 65535).astype(np.uint16)
    coarse = Image.fromarray((linear >> 8).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    fine = Image.fromarray((linear & 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    return (np.asarray(coarse, float)*256 + np.asarray(fine, float)) * (hi-lo)/65535 + lo


def pack(plate, strength=1):
    red, green, blue = plate.transpose(2, 0, 1) + 2
    light = np.log((.23*red + .69*green + .08*blue)/128)
    broad, local = blur(light, 31), blur(light, 3.2)
    diffuse = np.clip(.5 + (light-broad)*.73, .18, .84)
    relief = np.clip(.5 + (local-broad)*.53 + (light-local)*.70, .21, .81)
    hue = np.log(red/green)
    colour = np.clip(.5 + (hue-np.median(hue))*.74, .22, .86)
    return np.uint8(np.round(255*(.5+strength*(np.stack([diffuse, relief, colour], axis=-1)-.5))))


def main():
    global SAMPLES, CELL
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--cache", required=True, type=Path, help="Local directory for CC0 source photographs")
    cli.add_argument("--out", type=Path)
    cli.add_argument("--macro-leaves", action="store_true", help="Write full-colour macro leaf plates with 768 px cells")
    cli.add_argument("--review", type=Path, help="Optional sheet of the unlit samples for an art review")
    args = cli.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    plates = json.loads((ROOT/"scripts/cultivated-surface-studies.json").read_text())
    shapes = json.loads((ROOT/"src/crop-leaf-outlines.json").read_text())
    layout = json.loads((ROOT/"src/crop-study-layout.json").read_text())
    if args.macro_leaves:
        CELL = 768
        SAMPLES = CELL - 2*PADDING
        leaves = ["strawberry", "tomato", "eggplant", "lettuce", "squash", "pea", "corn", "taro",
                  "ginger", "rice", "lavender", "grape", "cactus-pad", "stipule", "tomato-skin"]
        layout = {name: (i % COLS, i // COLS, 1) for i, name in enumerate(leaves)}
        plates = [source for source in plates if source["plate"] in layout]
    rows = 1 + max(row for _, row, _ in layout.values())
    atlas = Image.new("RGB", (CELL*COLS, CELL*rows), (128, 128, 128))
    review = Image.new("RGB", atlas.size)
    for source in plates:
        if source["license"] != "CC0":
            raise ValueError(f'Not a CC0 photograph: {source["photo"]}')
        path = args.cache/f'{source["photo"]}-original.jpg'
        if not path.exists():
            request = Request(source["url"], headers={"User-Agent":"Namsae botanical material authoring"})
            with urlopen(request, timeout=40) as response:
                path.write_bytes(response.read())
        with Image.open(path) as raw:
            image = ImageOps.exif_transpose(raw).convert("RGB")
        if "fan" in source:
            sample = palmate(image, source["fan"], shapes[source["plate"]])
        else:
            sample = unfold(image, source["stations"], source.get("inside", False))
        # Colour and the broad light falloff are useful at macro scale. The
        # shader registers this layer to the same vein chart as the relief map.
        packed = np.uint8(np.clip(np.round(sample), 0, 255)) if args.macro_leaves else pack(sample, source.get("strength", 1))
        if source.get("periodic"):
            # Feather both ends of the photographed flank into the same seam
            # before it wraps around the back of the fruit.
            seam = (packed[:,0,:].astype(float) + packed[:,-1,:])/2
            for col in range(20):
                w = .5 + .5*np.cos(np.pi*col/20)
                for a in (col, SAMPLES-1-col):
                    packed[:,a,:] = np.round(w*seam + (1-w)*packed[:,a,:])
        col, row, breadth = layout[source["plate"]]
        width = round(breadth*CELL)-2*PADDING
        body = Image.fromarray(packed).resize((width, SAMPLES), Image.Resampling.LANCZOS)
        pixels = np.pad(np.asarray(body), ((PADDING,PADDING),(PADDING,PADDING),(0,0)), mode="edge")
        tile = (round(col*CELL), round(row*CELL))
        atlas.paste(Image.fromarray(pixels), tile)
        review.paste(Image.fromarray(np.uint8(sample)).resize((width, SAMPLES)), tile)
    if args.macro_leaves:
        atlas.save(args.out or ROOT/"public/surfaces/macro-leaves-color.webp", format="WEBP", quality=94, method=6)
    else:
        atlas.save(args.out or ROOT/"public/surfaces/cultivated-tissues-surface.webp", format="WEBP", lossless=True, method=6)
    if args.review:
        review.save(args.review)


if __name__ == "__main__":
    main()
