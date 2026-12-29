"""Builds the website into dist/website: the landing page, the ten pages of the guide and the pictures they use.

A guide page is website/guide/<name>.html and holds only its sections. website/guide/_page.html is the frame around
them. Two short forms place a picture:
  [[shot name|What it shows]]   a page of the extension, from assets/img/extension/light and dark
  [[wide path|What it shows]]   a wide picture, from assets/img/extension
A phone gets assets/img/site/<name>-phone.png instead of a wide picture, if there is one. The class pic-<name> lets
manual.css choose the part of the other wide pictures that a phone shows.
The build stops when a link, a section or a picture is missing.
"""
import re
import sys
from html import escape, unescape
from html.parser import HTMLParser
from pathlib import Path
from shutil import copy2
from struct import unpack
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "website"
OUTPUT = ROOT / "dist" / "website"
FILES = ("site.css", "manual.css", "site.js")
EXTENSION = "assets/img/extension/"
SITE = "https://litch07.github.io/uiu-course-decoder/"

# name, title, what the page is about
GUIDE = (
    ("start", "Get started", "Set up the extension and see what is where."),
    ("classes", "Save your classes", "From UCAM, the registration PDF, pasted text, or manually."),
    ("week", "Your week and dates", "Classes, holidays, make-up days, and your week as an image or on paper."),
    ("calendar", "Add to your calendar", "The steps for Google, Apple, Outlook and Samsung."),
    ("exams", "Exams", "Tentative exam days, and your exam routine with dates and rooms."),
    ("plan", "Plan your next trimester", "Credits, exam clashes, electives and a sheet for your advisor."),
    ("results", "Results", "Your completed and remaining courses."),
    ("web-pages", "Course codes on web pages", "The display modes, the course card and the course alerts."),
    ("catalog", "Course catalog", "Search, edit, add and share courses."),
    ("settings", "Settings, backup and help", "The reminder, updates, backups and your data."),
)
TITLES = {name: title for name, title, _ in GUIDE}


def picture_size(path):
    with open(ROOT / path, "rb") as file:
        return unpack(">II", file.read(24)[16:])


def picture(match):
    kind, name, alt = match.groups()
    light = f"{EXTENSION}{name}.png" if kind == "wide" else f"{EXTENSION}light/{name}.png"
    dark = light.replace("/light/", "/dark/")
    width, height = picture_size(light)
    source = f'src="../{light}"' + (f' data-dark-src="../{dark}"' if dark != light else "")
    link = "" if dark == light else " data-image-link"
    name = name.rsplit("/", 1)[-1]
    style = f"guide-{kind} pic-{name}" + (" is-ucam" if light.startswith(EXTENSION + "ucam/") else "")
    image = f'<img {source} width="{width}" height="{height}" alt="{alt}" loading="lazy">'
    phone = f"assets/img/site/{name}-phone.png"
    if kind == "wide" and (ROOT / phone).is_file():
        width, height = picture_size(phone)
        image = (f'<picture><source media="(max-width: 34rem)" srcset="../{phone}" data-dark-src="../{phone.replace(".png", "-dark.png")}" '
                 f'width="{width}" height="{height}">{image}</picture>')
        style += " has-phone"
    return f'<figure class="{style}"><a{link} href="../{light}">{image}</a></figure>'


def guide_menu(current, sections):
    here = ' aria-current="page"'
    items = [f'<a href="index.html"{here if current == "index" else ""}>All pages</a>']
    for name, title, _ in GUIDE:
        if name != current:
            items.append(f'<a href="{name}.html">{escape(title)}</a>')
            continue
        items.append(f'<a href="{name}.html"{here}>{escape(title)}</a>')
        items += [f'<a class="guide-part" href="#{part}">{heading}</a>' for part, heading in sections]
    return "\n".join(items)


def steps(name):
    names = [item[0] for item in GUIDE]
    at = names.index(name)
    before = f'<a href="{names[at - 1]}.html" rel="prev"><span>Before</span>{escape(TITLES[names[at - 1]])}</a>' if at else ""
    after = f'<a href="{names[at + 1]}.html" rel="next"><span>Next</span>{escape(TITLES[names[at + 1]])}</a>' if at + 1 < len(names) else ""
    return f'<nav class="guide-steps" aria-label="Other pages">{before}{after}</nav>'


def guide_page(frame, name, title, about, body, sections):
    parts = {"title": escape(title), "topic": "All pages" if name == "index" else escape(title), "about": escape(about), "address": f"{SITE}guide/{name}.html", "menu": guide_menu(name, sections), "body": body}
    return re.sub(r"{{(\w+)}}", lambda match: parts[match[1]], frame)


def guide_pages():
    """{ "guide/start.html": the whole page }"""
    frame = (SOURCE / "guide" / "_page.html").read_text(encoding="utf-8")
    pages = {}
    for name, title, about in GUIDE:
        body = (SOURCE / "guide" / f"{name}.html").read_text(encoding="utf-8")
        sections = re.findall(r'<section id="([\w-]+)">\s*<h2>(.+?)</h2>', body)
        body = re.sub(r"\[\[(shot|wide) ([\w/-]+)\|([^\]]+)\]\]", picture, body)
        pages[f"guide/{name}.html"] = guide_page(frame, name, title, about, body + steps(name), sections)
    cards = "".join(f'<li><a href="{name}.html">{escape(title)}</a><p>{escape(about)}</p></li>' for name, title, about in GUIDE)
    pages["guide/index.html"] = guide_page(frame, "index", "Guide", "Ten short pages about UIU Course Code Decoder.",
                                           f'<ol class="guide-pages">{cards}</ol>', [])
    return pages


class Links(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.links, self.files, self.ids = [], [], []
        self.feed(text)

    def handle_starttag(self, tag, attributes):
        for key, value in attributes:
            if key == "id":
                self.ids.append(value)
            elif key == "href" and tag == "a":
                self.links.append(unescape(value))
            elif key in ("src", "srcset", "href", "data-dark-src"):
                self.files.append(value)
            elif key == "content" and value.startswith(SITE + "assets/"):
                self.files.append(value.replace(SITE, "/"))  # the picture for shared links has a whole address


def main():
    pages = {name: (SOURCE / name).read_text(encoding="utf-8") for name in ("index.html", "manual.html")}
    pages.update(guide_pages())
    found = {name: Links(text) for name, text in pages.items()}
    problems, files = [], set()
    for name, page in found.items():
        problems += [f"{name}: the id {part} is used twice" for part in set(page.ids) if page.ids.count(part) > 1]
        for address in [*page.files, *page.links]:
            if urlsplit(address).scheme:
                continue
            path, _, part = urljoin(f"/{name}", address).lstrip("/").partition("#")
            if path in pages:
                if part and part not in found[path].ids:
                    problems.append(f"{name}: no section {path}#{part}")
            elif path in FILES:
                continue
            elif (ROOT / path).is_file():
                files.add(path)
            else:
                problems.append(f"{name}: no file {path}")
    if problems:
        sys.exit("\n".join(problems))
    for name, text in pages.items():
        (OUTPUT / name).parent.mkdir(parents=True, exist_ok=True)
        (OUTPUT / name).write_text(text, encoding="utf-8", newline="\n")
    for name in FILES:
        copy2(SOURCE / name, OUTPUT / name)
    for name in sorted(files):
        (OUTPUT / name).parent.mkdir(parents=True, exist_ok=True)
        copy2(ROOT / name, OUTPUT / name)
    print(OUTPUT)


if __name__ == "__main__":
    main()
