import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parent.parent


def build_package(destination, manifest, files):
    with NamedTemporaryFile(dir=destination.parent, delete=False) as temporary:
        staging = Path(temporary.name)

    try:
        with ZipFile(staging, "w", ZIP_DEFLATED) as archive:
            archive.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
            for file in files:
                archive.write(ROOT / file, file)
        staging.replace(destination)
    finally:
        staging.unlink(missing_ok=True)


def main():
    chromium = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    firefox = {
        **chromium,
        "background": {"scripts": ["course-data.js", chromium["background"]["service_worker"]]},
        "browser_specific_settings": {
            "gecko": {
                "id": "uiu-course-decoder@ssadidahmed01",
                "strict_min_version": "142.0",
                "data_collection_permissions": {"required": ["none"]},
            }
        },
    }
    files = (
        "LICENSE", "background.js", "content.js", "course-data.js", "courses.json",
        "popup.html", "popup.css", "popup.js", "icons/icon.png", *chromium["icons"].values(),
    )
    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    for browser, manifest in (("chromium", chromium), ("firefox", firefox)):
        destination = output / f"uiu-course-code-decoder-v{manifest['version']}-{browser}.zip"
        build_package(destination, manifest, files)
        print(destination.relative_to(ROOT))


if __name__ == "__main__":
    main()
