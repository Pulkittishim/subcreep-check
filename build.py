"""Build the static site locally using only the Python standard library."""
from pathlib import Path
from shutil import copyfile
from runpy import run_path

ROOT = Path(__file__).resolve().parent
ASSETS = {
    "app.js": "app.js",
    "engine.js": "engine.js",
    "exports.js": "exports.js",
    "sample.js": "sample.js",
    "style.css": "style.css",
    "icon.png": "icon.png",
    "og-card.png": "og-card.png",
    "expense.js": "expense.js",
    "expense-ui.js": "expense-ui.js"
}

if __name__ == "__main__":
    for source, relative in ASSETS.items():
        output = ROOT / "dist" / relative
        output.parent.mkdir(exist_ok=True, parents=True)
        copyfile(ROOT / source, output)
    run_path(str(ROOT / "make_pages.py"), run_name="__main__")
