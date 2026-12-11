#!/usr/bin/env python3
"""Build site/index.html from the modular sources in site/src/.

  site/src/site.json        page settings ("vars") and the ordered section list
  site/src/layout.html      the page shell: head, header
  site/src/footer.html      the footer
  site/src/sections/*.html  one file per section

Each entry in "sections" names a file in sections/ (without .html). Give it a
"nav" label to put it in the header menu; the link goes to the section's
id="...". Add "hide": true to leave a section out without deleting it.
{{name}}-style placeholders in the layout and in sections are filled from "vars".

  python3 tools/build_site.py           write site/index.html
  python3 tools/build_site.py --check   exit 1 if site/index.html is out of date

Standard library only.
"""
import html
import json
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
SRC = SITE / "src"
OUT = SITE / "index.html"
PLACEHOLDER = re.compile(r"\{\{\s*(\w+)\s*\}\}")
FIRST_ID = re.compile(r"""^\s*<\w+[^>]*\sid=["']([^"']+)["']""")


def fill(text, values, where):
    def sub(m):
        if m.group(1) not in values:
            sys.exit(f"{where}: unknown placeholder {{{{{m.group(1)}}}}} "
                     f"(known: {', '.join(sorted(values))})")
        return values[m.group(1)]
    return PLACEHOLDER.sub(sub, text)


def build():
    config = json.loads((SRC / "site.json").read_text())
    values = dict(config.get("vars", {}))
    parts, nav, seen = [], [], set()
    for entry in config["sections"]:
        if entry.get("hide"):
            continue
        name = entry["file"]
        path = SRC / "sections" / f"{name}.html"
        if not path.is_file():
            sys.exit(f"site.json: section file {path.relative_to(SITE.parent)} does not exist")
        body = fill(path.read_text(), values, path.name).strip("\n")
        if "nav" in entry:
            m = FIRST_ID.match(body)
            if not m:
                sys.exit(f"{path.name}: has a nav label but its first tag has no id")
            nav.append(f'      <a href="#{m.group(1)}">{html.escape(entry["nav"])}</a>')
        anchor = FIRST_ID.match(body)
        if anchor:
            if anchor.group(1) in seen:
                sys.exit(f"{path.name}: id \"{anchor.group(1)}\" is used by another section")
            seen.add(anchor.group(1))
        parts.append(body)
    values["footer"] = fill((SRC / "footer.html").read_text(), values, "footer.html").strip("\n")
    values["nav"] = "\n".join(nav)
    values["sections"] = "\n\n".join(parts)
    return fill((SRC / "layout.html").read_text(), values, "layout.html")


def main():
    page = build()
    if "--check" in sys.argv[1:]:
        if not OUT.is_file() or OUT.read_text() != page:
            sys.exit("site/index.html is out of date: run python3 tools/build_site.py")
        print("site/index.html is up to date")
        return
    OUT.write_text(page)
    print(f"wrote {OUT.relative_to(SITE.parent)} ({len(page.splitlines())} lines)")


if __name__ == "__main__":
    main()
