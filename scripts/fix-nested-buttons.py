#!/usr/bin/env python3
"""Replace <Link ...><Button ...>children</Button></Link> with a single
<Link ... className="btn btn-*">children</Link>.

A <button> inside an <a> is invalid HTML and a double-interactive target for
assistive tech. Buttons with onClick are NOT transformed (the click handler
would be lost) — those are reported for manual follow-up.
"""
import re
import sys

PATH = "src/pages.tsx"
text = open(PATH, encoding="utf-8").read()

pattern = re.compile(
    r"<Link\s+(?P<link>[^>]*?)>\s*"
    r"<Button(?P<btn>[^>]*)>(?P<children>[\s\S]*?)</Button>\s*"
    r"</Link>",
    re.MULTILINE,
)

transformed = 0
skipped = []


def attrs_dict(s: str) -> dict[str, str]:
    """Parse JSX-ish attributes: name="v", name={expr}, name, name={`...`}."""
    out = {}
    for m in re.finditer(r'(\w+)=("([^"]*)"|\{[^}]*\})', s):
        name, raw = m.group(1), m.group(2)
        out[name] = raw
    return out


def repl(m: re.Match) -> str:
    global transformed
    link_attrs = m.group("link").strip()
    btn_attrs = m.group("btn").strip()
    children = m.group("children").rstrip()

    b = attrs_dict(btn_attrs)
    if "onClick" in btn_attrs or "type=\"submit\"" in btn_attrs:
        skipped.append(m.group(0)[:80])
        return m.group(0)

    variant = "primary"
    if 'variant="secondary"' in btn_attrs:
        variant = "secondary"
    elif 'variant="ghost"' in btn_attrs:
        variant = "ghost"
    elif 'variant="danger"' in btn_attrs:
        variant = "danger"

    classes = [f"btn btn-{variant}"]
    extra = b.get("className", "")
    if extra:
        inner = extra[1:-1] if extra.startswith('"') else extra.strip("{}")
        classes.append(inner.strip('`"'))

    # Merge className into the link attrs.
    cls = " ".join(classes)
    if "className=" in link_attrs:
        lm = re.search(r'className="([^"]*)"', link_attrs)
        if lm:
            merged = (lm.group(1) + " " + cls).strip()
            link_attrs = link_attrs.replace(lm.group(0), f'className="{merged}"')
        else:
            link_attrs += f' className="{cls}"'
    else:
        link_attrs += f' className="{cls}"'

    transformed += 1
    return f"<Link {link_attrs}>{children}</Link>"


new_text = pattern.sub(repl, text)
open(PATH, "w", encoding="utf-8").write(new_text)
print(f"Transformed {transformed} Link+Button pairs")
print(f"Skipped {len(skipped)} (onClick/submit inside):")
for s in skipped:
    print("  -", s.replace("\n", " "))
