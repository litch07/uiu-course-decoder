from html.parser import HTMLParser
from pathlib import Path
from shutil import copy2


ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "website"
OUTPUT = ROOT / "dist" / "website"
PAGES = ("index.html", "manual.html")


class PageAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, _tag, attributes):
        for key, path in attributes:
            if key in {"src", "href", "data-dark-src"} and path and path.startswith(("assets/", "icons/")):
                self.paths.add(path)


def main():
    assets = PageAssets()
    for name in PAGES:
        assets.feed((SOURCE / name).read_text(encoding="utf-8"))
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name in (*PAGES, "site.css", "manual.css", "site.js"):
        copy2(SOURCE / name, OUTPUT / name)
    for name in sorted(assets.paths):
        target = OUTPUT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        copy2(ROOT / name, target)
    print(OUTPUT)


if __name__ == "__main__":
    main()
