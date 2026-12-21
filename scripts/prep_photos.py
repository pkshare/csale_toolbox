#!/usr/bin/env python3
"""Safely auto-rotate, resize, and rename clothing photos for resale listings.

Safety guarantees:
- NEVER modifies, moves, or deletes original photos in inbox_photos/.
- Always writes clean JPEG copies into processed_photos/<ITEM-ID>/.
- Supports --dry-run to preview actions before writing any files.

Example:
    python3 scripts/prep_photos.py --item ITEM-001 --input inbox_photos/blue_sweater --dry-run
    python3 scripts/prep_photos.py --item ITEM-001 --input inbox_photos/blue_sweater
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}


def find_images(input_path: Path) -> list[Path]:
    if not input_path.exists():
        raise FileNotFoundError(f"Input path does not exist: {input_path}")
    if input_path.is_file():
        return [input_path] if input_path.suffix.lower() in SUPPORTED_EXTENSIONS else []
    return sorted(
        p
        for p in input_path.iterdir()
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Create neatly named, auto-rotated, web-sized JPEG copies of clothing photos "
            "without touching originals in inbox_photos/."
        )
    )
    parser.add_argument(
        "--item",
        required=True,
        help="Item ID used to name the output folder and files (for example: ITEM-001).",
    )
    parser.add_argument(
        "--input",
        required=True,
        help="Folder (or single image file) containing original photos (for example: inbox_photos/sweater).",
    )
    parser.add_argument(
        "--output-root",
        default="processed_photos",
        help="Base output folder (default: processed_photos).",
    )
    parser.add_argument(
        "--max-size",
        type=int,
        default=1600,
        help="Maximum width or height in pixels for resized copies (default: 1600).",
    )
    parser.add_argument(
        "--quality",
        type=int,
        default=88,
        help="JPEG quality from 1 to 95 (default: 88).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview what would be created without writing any files.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    repo_root = Path(__file__).resolve().parent.parent

    input_path = Path(args.input)
    if not input_path.is_absolute():
        input_path = repo_root / input_path

    output_root = Path(args.output_root)
    if not output_root.is_absolute():
        output_root = repo_root / output_root

    item_id = args.item.strip().replace(" ", "_")
    output_dir = output_root / item_id

    try:
        images = find_images(input_path)
    except FileNotFoundError as exc:
        print(f"Error: {exc}")
        return 1

    if not images:
        print(
            f"No supported image files ({', '.join(sorted(SUPPORTED_EXTENSIONS))}) "
            f"were found in: {input_path}"
        )
        return 1

    print(f"Found {len(images)} photo(s) for {item_id} in {input_path}")
    print(f"Output folder: {output_dir}")
    if args.dry_run:
        print("\n[DRY RUN] Preview only — no files will be created:\n")
        for idx, src in enumerate(images, start=1):
            dest = output_dir / f"{item_id}_{idx:02d}.jpg"
            print(f"  {src.name}  -->  {dest.relative_to(repo_root)} (max {args.max_size}px JPEG)")
        print("\nOriginals in inbox_photos/ will never be modified or deleted.")
        return 0

    try:
        from PIL import Image, ImageOps
    except ImportError:
        print(
            "Pillow is needed to resize and auto-rotate images.\n"
            "Ask your Antigravity agent (or run): pip install -r scripts/requirements.txt"
        )
        return 1

    output_dir.mkdir(parents=True, exist_ok=True)
    processed_count = 0

    for idx, src in enumerate(images, start=1):
        dest = output_dir / f"{item_id}_{idx:02d}.jpg"
        with Image.open(src) as img:
            fixed = ImageOps.exif_transpose(img)
            if fixed.mode not in ("RGB",):
                fixed = fixed.convert("RGB")
            fixed.thumbnail((args.max_size, args.max_size), Image.Resampling.LANCZOS)
            fixed.save(dest, format="JPEG", quality=args.quality, optimize=True)
            print(
                f"  [SAVED] {dest.relative_to(repo_root)} "
                f"({fixed.width}x{fixed.height}, from {src.name})"
            )
            processed_count += 1

    print(
        f"\nDone! Saved {processed_count} clean copy/copies to {output_dir.relative_to(repo_root)}.\n"
        "Your original photos were left completely untouched."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
