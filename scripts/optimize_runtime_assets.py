from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
RUNTIME = ROOT / "assets_runtime"

NEAREST = Image.Resampling.NEAREST


@dataclass(frozen=True)
class RuntimeImage:
    source: Path
    target: Path
    max_width: int | None = None
    max_height: int | None = None
    crop: tuple[int, int, int, int] | None = None
    trim: bool = True
    output: str = "png"


ITEMS: dict[str, tuple[str, int]] = {
    "frames/item_zongzi.png": ("frames/item_zongzi.png", 96),
    "frames/item_mugwort.png": ("frames/item_mugwort.png", 96),
    "frames/item_sachet.png": ("frames/item_sachet.png", 96),
    "frames/item_rope.png": ("frames/item_rope.png", 96),
    "frames/item_cloud.png": ("frames/item_cloud.png", 96),
    "frames/item_bug.png": ("frames/item_bug.png", 96),
    "frames/link_letters/item_letter_l.png": ("frames/link_letters/item_letter_l.png", 128),
    "frames/link_letters/item_letter_i.png": ("frames/link_letters/item_letter_i.png", 128),
    "frames/link_letters/item_letter_n.png": ("frames/link_letters/item_letter_n.png", 128),
    "frames/link_letters/item_letter_k.png": ("frames/link_letters/item_letter_k.png", 128),
    "buff/buff_x2.png": ("buff/buff_x2.png", 128),
    "buff/buff_x3.png": ("buff/buff_x3.png", 128),
    "buff/buff_speed.png": ("buff/buff_speed.png", 128),
    "buff/buff_hudun.png": ("buff/buff_hudun.png", 128),
}

CHARACTERS = ["white_zongzi_row", "green_zongzi_row", "child_drummer"]
BACKGROUND_NAMES = [
    "home_bg",
    "game_bg",
    "result_bg",
    "result_bg_01",
    "result_bg_02",
    "result_bg_03",
    "result_bg_04",
]


def main() -> None:
    RUNTIME.mkdir(exist_ok=True)
    manifest: dict[str, dict[str, int]] = {}

    for name in BACKGROUND_NAMES:
        target = RUNTIME / "04_backgrounds" / f"{name}.webp"
        image = load_rgba(ASSETS / "04_backgrounds" / f"{name}.png")
        image = resize_to_fit(image, 900, 1600)
        save_webp(image, target)
        manifest[f"04_backgrounds/{name}.webp"] = dimensions(image)

    boat_crop = (21, 158, 608, 472)
    for name in ["dragon_back", "dragon_front"]:
        image = load_rgba(ASSETS / "01_boat" / f"{name}.png").crop(boat_crop)
        image = resize_to_fit(image, 512, None)
        target = RUNTIME / "01_boat" / f"{name}.png"
        save_png(image, target)
        manifest[f"01_boat/{name}.png"] = dimensions(image)

    shield = trim_transparent(load_rgba(ASSETS / "01_boat" / "hudun.png"))
    shield = resize_to_fit(shield, 512, None)
    save_png(shield, RUNTIME / "01_boat" / "hudun.png")
    manifest["01_boat/hudun.png"] = dimensions(shield)

    for source_rel, (target_rel, max_size) in ITEMS.items():
        image = trim_transparent(load_rgba(ASSETS / "03_items" / source_rel))
        image = resize_to_fit(image, max_size, max_size)
        target = RUNTIME / "03_items" / target_rel
        save_png(image, target)
        manifest[f"03_items/{target_rel}"] = dimensions(image)

    for character in CHARACTERS:
        character_manifest = optimize_character(character)
        manifest.update(character_manifest)

    manifest_path = RUNTIME / "runtime_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


def optimize_character(character: str) -> dict[str, dict[str, int]]:
    source_dir = ASSETS / "02_characters" / character / "frames"
    target_dir = RUNTIME / "02_characters" / character
    target_frames_dir = target_dir / "frames"
    target_sheet_dir = target_dir / "sprite-sheet"
    frame_paths = [source_dir / "frame_001.png", source_dir / "frame_002.png"]
    frames = [load_rgba(path) for path in frame_paths]
    crop_box = union_alpha_bbox(frames)
    cropped = [frame.crop(crop_box) for frame in frames]
    first = resize_to_fit(cropped[0], 192, 192)
    final_size = first.size
    resized = [first, *[frame.resize(final_size, NEAREST) for frame in cropped[1:]]]

    manifest: dict[str, dict[str, int]] = {}
    for index, frame in enumerate(resized, start=1):
        target = target_frames_dir / f"frame_{index:03d}.png"
        save_png(frame, target)
        manifest[f"02_characters/{character}/frames/frame_{index:03d}.png"] = dimensions(frame)

    sheet = Image.new("RGBA", (final_size[0] * len(resized), final_size[1]), (0, 0, 0, 0))
    for index, frame in enumerate(resized):
        sheet.alpha_composite(frame, (index * final_size[0], 0))
    save_png(sheet, target_sheet_dir / "sheet.png")
    manifest[f"02_characters/{character}/sprite-sheet/sheet.png"] = dimensions(sheet)

    original_json = json.loads((ASSETS / "02_characters" / character / "sprite-sheet" / "sheet.json").read_text("utf8"))
    duration_ms = int(original_json.get("duration_ms", 150))
    sheet_json = {
        "image": "sheet.png",
        "format": "fixed-grid",
        "frame_count": len(resized),
        "columns": len(resized),
        "rows": 1,
        "cell_width": final_size[0],
        "cell_height": final_size[1],
        "width": sheet.width,
        "height": sheet.height,
        "duration_ms": duration_ms,
        "frames": [
            {
                "index": index,
                "name": f"frame_{index + 1:03d}.png",
                "duration_ms": int(original_json["frames"][index].get("duration_ms", duration_ms)),
                "frame": {
                    "x": index * final_size[0],
                    "y": 0,
                    "w": final_size[0],
                    "h": final_size[1],
                },
                "sprite": {
                    "x": index * final_size[0],
                    "y": 0,
                    "w": final_size[0],
                    "h": final_size[1],
                },
                "source_size": {"w": final_size[0], "h": final_size[1]},
            }
            for index in range(len(resized))
        ],
    }
    target_sheet_dir.mkdir(parents=True, exist_ok=True)
    (target_sheet_dir / "sheet.json").write_text(
        json.dumps(sheet_json, ensure_ascii=False, indent=2) + "\n",
        encoding="utf8",
    )
    return manifest


def load_rgba(path: Path) -> Image.Image:
    return remove_magenta(Image.open(path).convert("RGBA"))


def remove_magenta(image: Image.Image) -> Image.Image:
    pixels = image.load()
    for y in range(image.height):
      for x in range(image.width):
        r, g, b, a = pixels[x, y]
        if a > 0 and r >= 240 and g <= 40 and b >= 240:
            pixels[x, y] = (r, g, b, 0)
    return image


def trim_transparent(image: Image.Image) -> Image.Image:
    bbox = image.getchannel("A").getbbox()
    if not bbox:
        return image
    return image.crop(bbox)


def union_alpha_bbox(images: Iterable[Image.Image]) -> tuple[int, int, int, int]:
    left = top = 10**9
    right = bottom = -1
    for image in images:
        bbox = image.getchannel("A").getbbox()
        if not bbox:
            continue
        left = min(left, bbox[0])
        top = min(top, bbox[1])
        right = max(right, bbox[2])
        bottom = max(bottom, bbox[3])
    if right < left or bottom < top:
        raise ValueError("Character frames have no visible pixels.")
    return left, top, right, bottom


def resize_to_fit(image: Image.Image, max_width: int | None, max_height: int | None) -> Image.Image:
    scale = 1.0
    if max_width is not None:
        scale = min(scale, max_width / image.width)
    if max_height is not None:
        scale = min(scale, max_height / image.height)
    if scale >= 1:
        return image
    width = max(1, round(image.width * scale))
    height = max(1, round(image.height * scale))
    return image.resize((width, height), NEAREST)


def save_png(image: Image.Image, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, "PNG", optimize=True)


def save_webp(image: Image.Image, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    image.convert("RGB").save(target, "WEBP", quality=78, method=6)


def dimensions(image: Image.Image) -> dict[str, int]:
    return {"width": image.width, "height": image.height}


if __name__ == "__main__":
    main()
