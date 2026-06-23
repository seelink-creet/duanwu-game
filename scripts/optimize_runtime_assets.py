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


@dataclass(frozen=True)
class AtlasItem:
    id: str
    source_rel: str


ITEM_CELL_SIZE = 32
ITEM_ATLAS_COLUMNS = 4
CHARACTER_FRAME_SIZE = 64
BOAT_RUNTIME_WIDTH = 100
SHIELD_RUNTIME_WIDTH = 100


ITEMS: tuple[AtlasItem, ...] = (
    AtlasItem("zongzi", "frames/item_zongzi.png"),
    AtlasItem("mugwort", "frames/item_mugwort.png"),
    AtlasItem("sachet", "frames/item_sachet.png"),
    AtlasItem("rope", "frames/item_rope.png"),
    AtlasItem("cloud", "frames/item_cloud.png"),
    AtlasItem("bug", "frames/item_bug.png"),
    AtlasItem("letter_l", "frames/link_letters/item_letter_l.png"),
    AtlasItem("letter_i", "frames/link_letters/item_letter_i.png"),
    AtlasItem("letter_n", "frames/link_letters/item_letter_n.png"),
    AtlasItem("letter_k", "frames/link_letters/item_letter_k.png"),
    AtlasItem("buff_x2", "buff/buff_x2.png"),
    AtlasItem("buff_x3", "buff/buff_x3.png"),
    AtlasItem("buff_speed", "buff/buff_speed.png"),
    AtlasItem("buff_hudun", "buff/buff_hudun.png"),
    AtlasItem("buff_small", "buff/buff_small.png"),
)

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
CATALOG_ITEM_NAMES = ["zongzi", "mugwort", "sachet", "rope"]


def main() -> None:
    RUNTIME.mkdir(exist_ok=True)
    manifest: dict[str, dict[str, int]] = {}

    for name in BACKGROUND_NAMES:
        target = RUNTIME / "04_backgrounds" / f"{name}.webp"
        image = load_rgba(ASSETS / "04_backgrounds" / f"{name}.png")
        image = resize_to_fit(image, 900, 1600)
        save_webp(image, target)
        manifest[f"04_backgrounds/{name}.webp"] = dimensions(image)

    manifest.update(optimize_boat_atlas())

    item_manifest = optimize_item_atlas()
    manifest.update(item_manifest)
    manifest.update(optimize_catalog_item_icons())

    manifest.update(optimize_character_atlas())

    manifest_path = RUNTIME / "runtime_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


def optimize_boat_atlas() -> dict[str, dict[str, int]]:
    boat_crop = (21, 158, 608, 472)
    back = resize_to_fit(load_rgba(ASSETS / "01_boat" / "dragon_back.png").crop(boat_crop), BOAT_RUNTIME_WIDTH, None)
    front = resize_to_fit(load_rgba(ASSETS / "01_boat" / "dragon_front.png").crop(boat_crop), BOAT_RUNTIME_WIDTH, None)
    shield = resize_to_fit(trim_transparent(load_rgba(ASSETS / "01_boat" / "hudun.png")), SHIELD_RUNTIME_WIDTH, None)

    layers = (
        ("back", back),
        ("front", front),
        ("shield", shield),
    )
    atlas = Image.new("RGBA", (BOAT_RUNTIME_WIDTH * len(layers), max(image.height for _, image in layers)), (0, 0, 0, 0))
    layers_json: dict[str, dict[str, int]] = {}
    for index, (name, image) in enumerate(layers):
        x = index * BOAT_RUNTIME_WIDTH
        y = 0
        atlas.alpha_composite(image, (x, y))
        layers_json[name] = {"x": x, "y": y, "w": image.width, "h": image.height}

    target = RUNTIME / "01_boat" / "boat_atlas.png"
    save_png(atlas, target)
    (RUNTIME / "01_boat" / "boat_atlas.json").write_text(
        json.dumps(
            {
                "image": "boat_atlas.png",
                "width": atlas.width,
                "height": atlas.height,
                "layers": layers_json,
            },
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf8",
    )
    return {
        "01_boat/boat_atlas.png": dimensions(atlas),
        "01_boat/boat_atlas.json": dimensions(atlas),
    }


def optimize_character_atlas() -> dict[str, dict[str, int]]:
    atlas = Image.new(
        "RGBA",
        (CHARACTER_FRAME_SIZE * 2, CHARACTER_FRAME_SIZE * len(CHARACTERS)),
        (0, 0, 0, 0),
    )
    manifest: dict[str, dict[str, int]] = {}

    for row, character in enumerate(CHARACTERS):
        frames, original_json = create_character_frames(character)
        target_dir = RUNTIME / "02_characters" / character
        target_frames_dir = target_dir / "frames"
        target_sheet_dir = target_dir / "sprite-sheet"

        for index, frame in enumerate(frames, start=1):
            frame_x = (index - 1) * CHARACTER_FRAME_SIZE
            frame_y = row * CHARACTER_FRAME_SIZE
            atlas.alpha_composite(frame, (frame_x, frame_y))
            target = target_frames_dir / f"frame_{index:03d}.png"
            save_png(frame, target)
            manifest[f"02_characters/{character}/frames/frame_{index:03d}.png"] = dimensions(frame)

        duration_ms = int(original_json.get("duration_ms", 150))
        sheet_json = {
            "image": "../../characters_atlas.png",
            "format": "fixed-grid",
            "frame_count": len(frames),
            "columns": 2,
            "rows": len(CHARACTERS),
            "cell_width": CHARACTER_FRAME_SIZE,
            "cell_height": CHARACTER_FRAME_SIZE,
            "width": atlas.width,
            "height": atlas.height,
            "duration_ms": duration_ms,
            "frames": [
                {
                    "index": index,
                    "name": f"frame_{index + 1:03d}.png",
                    "duration_ms": int(original_json["frames"][index].get("duration_ms", duration_ms)),
                    "frame": {
                        "x": index * CHARACTER_FRAME_SIZE,
                        "y": row * CHARACTER_FRAME_SIZE,
                        "w": CHARACTER_FRAME_SIZE,
                        "h": CHARACTER_FRAME_SIZE,
                    },
                    "sprite": {
                        "x": index * CHARACTER_FRAME_SIZE,
                        "y": row * CHARACTER_FRAME_SIZE,
                        "w": CHARACTER_FRAME_SIZE,
                        "h": CHARACTER_FRAME_SIZE,
                    },
                    "source_size": {"w": CHARACTER_FRAME_SIZE, "h": CHARACTER_FRAME_SIZE},
                }
                for index in range(len(frames))
            ],
        }
        target_sheet_dir.mkdir(parents=True, exist_ok=True)
        (target_sheet_dir / "sheet.json").write_text(
            json.dumps(sheet_json, ensure_ascii=False, indent=2) + "\n",
            encoding="utf8",
        )

    save_png(atlas, RUNTIME / "02_characters" / "characters_atlas.png")
    manifest["02_characters/characters_atlas.png"] = dimensions(atlas)
    return manifest


def create_character_frames(character: str) -> tuple[list[Image.Image], dict[str, object]]:
    source_dir = ASSETS / "02_characters" / character / "frames"
    frame_paths = [source_dir / "frame_001.png", source_dir / "frame_002.png"]
    frames = [load_rgba(path) for path in frame_paths]
    crop_box = union_alpha_bbox(frames)
    cropped = [frame.crop(crop_box) for frame in frames]
    final_size = (CHARACTER_FRAME_SIZE, CHARACTER_FRAME_SIZE)
    resized = [resize_to_canvas(frame, final_size) for frame in cropped]
    original_json = json.loads((ASSETS / "02_characters" / character / "sprite-sheet" / "sheet.json").read_text("utf8"))
    return resized, original_json


def optimize_item_atlas() -> dict[str, dict[str, int] | dict[str, dict[str, object]]]:
    rows = (len(ITEMS) + ITEM_ATLAS_COLUMNS - 1) // ITEM_ATLAS_COLUMNS
    atlas = Image.new(
        "RGBA",
        (ITEM_ATLAS_COLUMNS * ITEM_CELL_SIZE, rows * ITEM_CELL_SIZE),
        (0, 0, 0, 0),
    )
    items_json: dict[str, dict[str, object]] = {}

    for index, item in enumerate(ITEMS):
        source = create_runtime_item_image(ASSETS / "03_items" / item.source_rel)
        column = index % ITEM_ATLAS_COLUMNS
        row = index // ITEM_ATLAS_COLUMNS
        x = column * ITEM_CELL_SIZE
        y = row * ITEM_CELL_SIZE
        atlas.alpha_composite(source, (x, y))
        runtime_item_target = RUNTIME / "03_items" / item.source_rel
        save_png(source, runtime_item_target)
        items_json[item.id] = {
            "source": {"x": x, "y": y, "w": ITEM_CELL_SIZE, "h": ITEM_CELL_SIZE},
            "visible": dimensions(source),
            "sourcePath": item.source_rel,
        }

    target = RUNTIME / "03_items" / "items_atlas.png"
    save_png(atlas, target)
    atlas_json = {
        "image": "items_atlas.png",
        "cellSize": ITEM_CELL_SIZE,
        "columns": ITEM_ATLAS_COLUMNS,
        "rows": rows,
        "width": atlas.width,
        "height": atlas.height,
        "items": items_json,
    }
    (RUNTIME / "03_items" / "items_atlas.json").write_text(
        json.dumps(atlas_json, ensure_ascii=False, indent=2) + "\n",
        encoding="utf8",
    )

    return {
        "03_items/items_atlas.png": dimensions(atlas),
        "03_items/items_atlas.json": {"width": atlas.width, "height": atlas.height},
        **{
            f"03_items/{item.source_rel}": {"width": ITEM_CELL_SIZE, "height": ITEM_CELL_SIZE}
            for item in ITEMS
        },
    }


def create_runtime_item_image(source_path: Path) -> Image.Image:
    source = trim_transparent(load_rgba(source_path))
    source = resize_to_fit(source, ITEM_CELL_SIZE, ITEM_CELL_SIZE)
    canvas = Image.new("RGBA", (ITEM_CELL_SIZE, ITEM_CELL_SIZE), (0, 0, 0, 0))
    canvas.alpha_composite(
        source,
        (
            (ITEM_CELL_SIZE - source.width) // 2,
            (ITEM_CELL_SIZE - source.height) // 2,
        ),
    )
    return canvas


def optimize_catalog_item_icons() -> dict[str, dict[str, int]]:
    manifest: dict[str, dict[str, int]] = {}
    for name in CATALOG_ITEM_NAMES:
        image = load_rgba(ASSETS / "03_items" / f"item_{name}.png")
        image = remove_purple_background(image)
        image = trim_transparent(image)
        image = resize_to_fit(image, 512, 512)
        target = RUNTIME / "03_items" / "catalog" / f"item_{name}.png"
        save_png(image, target)
        manifest[f"03_items/catalog/item_{name}.png"] = dimensions(image)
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


def remove_purple_background(image: Image.Image) -> Image.Image:
    pixels = image.load()
    for y in range(image.height):
      for x in range(image.width):
        r, g, b, a = pixels[x, y]
        if a > 0 and r >= 150 and b >= 150 and g <= 150 and r > g + 45 and b > g + 45:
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


def resize_to_canvas(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    resized = resize_to_fit(image, size[0], size[1])
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    canvas.alpha_composite(
        resized,
        (
            (size[0] - resized.width) // 2,
            (size[1] - resized.height) // 2,
        ),
    )
    return canvas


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
