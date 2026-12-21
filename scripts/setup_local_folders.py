#!/usr/bin/env python3
"""Safely create all local-only (git-ignored) folders for csale_toolbox.

This script never overwrites existing files or inventory data.
Run from the repository root:
    python3 scripts/setup_local_folders.py
"""

from pathlib import Path
import shutil

LOCAL_FOLDERS = [
    "inbox_photos",
    "processed_photos",
    "local_inventory",
    "exports",
    "private_data",
]


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    print(f"Setting up private local folders in: {repo_root}\n")

    for folder_name in LOCAL_FOLDERS:
        folder_path = repo_root / folder_name
        if folder_path.exists():
            print(f"  [OK]      {folder_name}/ (already exists)")
        else:
            folder_path.mkdir(parents=True, exist_ok=True)
            print(f"  [CREATED] {folder_name}/")

    template_csv = repo_root / "templates" / "inventory_template.csv"
    local_csv = repo_root / "local_inventory" / "inventory.csv"

    if local_csv.exists():
        print("\n  [KEPT]    local_inventory/inventory.csv (existing tracker untouched)")
    elif template_csv.exists():
        shutil.copy2(template_csv, local_csv)
        print("\n  [CREATED] local_inventory/inventory.csv (from templates/inventory_template.csv)")
    else:
        print("\n  [WARN]    templates/inventory_template.csv not found; skipped creating inventory.csv")

    print(
        "\nAll set! Everything inside those folders is ignored by Git so your photos "
        "and personal spreadsheets stay private."
    )


if __name__ == "__main__":
    main()
