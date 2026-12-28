"""Builds Chromium and Firefox zip packages into dist/."""
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
PACKAGED = ["courses.json", "data/aliases.json", "data/calendar", "data/meta.json", "data/offerings.json", "data/programs.json", "LICENSE", "icons", "src"]


def package_files():
    for name in PACKAGED:
        path = ROOT / name
        if path.is_file():
            yield path
        elif path.is_dir():
            yield from sorted(p for p in path.rglob("*") if p.is_file())


def build(destination, manifest):
    with NamedTemporaryFile(dir=destination.parent, delete=False) as temporary:
        staging = Path(temporary.name)
    try:
        with ZipFile(staging, "w", ZIP_DEFLATED) as archive:
            archive.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
            for path in package_files():
                archive.write(path, path.relative_to(ROOT).as_posix())
        staging.replace(destination)
    finally:
        staging.unlink(missing_ok=True)


def main():
    chromium = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    firefox = {
        **{key: value for key, value in chromium.items() if key != "minimum_chrome_version"},
        # Firefox runs the background as an event page with the same module.
        "background": {"scripts": [chromium["background"]["service_worker"]], "type": "module"},
        "browser_specific_settings": {
            "gecko": {
                "id": "uiu-course-decoder@ssadidahmed01",
                "strict_min_version": "142.0",
                "data_collection_permissions": {"required": ["none"]},
            },
            # With this line, addons.mozilla.org offers the extension for Firefox on Android too. 142 is the first version there that knows the line above.
            "gecko_android": {"strict_min_version": "142.0"},
        },
    }
    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    for browser, manifest in (("chromium", chromium), ("firefox", firefox)):
        destination = output / f"uiu-course-code-decoder-v{manifest['version']}-{browser}.zip"
        build(destination, manifest)
        print(destination.relative_to(ROOT))


if __name__ == "__main__":
    main()
