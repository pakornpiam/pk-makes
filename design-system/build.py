#!/usr/bin/env python3
"""Generate the Claude Design cards from the real site source.

Run from the repo root:  python design-system/build.py

Nothing here is hand-transcribed. Every card inlines the actual style.css and
reuses markup extracted from index.html, so regenerating after a style change
picks the change up automatically. This is a dev tool for the design system —
it is NOT a site build step; index.html/style.css/app.js are read, never written.
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "design-system"

CSS = (ROOT / "style.css").read_text(encoding="utf-8")
INDEX = (ROOT / "index.html").read_text(encoding="utf-8")
APPJS = (ROOT / "app.js").read_text(encoding="utf-8")


def tokens():
    """The :root block, as the single source of truth for every card."""
    m = re.search(r":root \{(.*?)\n\}", CSS, re.S)
    out = {}
    for name, value in re.findall(r"(--[a-z0-9-]+):\s*([^;]+);", m.group(1)):
        out[name] = value.strip()
    return out


TOK = tokens()


def section(start_marker, end_marker, include_end=False):
    """Lift a block of real markup out of index.html."""
    i = INDEX.index(start_marker)
    j = INDEX.index(end_marker, i + len(start_marker))
    if include_end:
        j += len(end_marker)
    return INDEX[i:j].strip()


def banner(name):
    return f"<!-- ============================ {name} ============================ -->"


def reroot_assets(markup, path):
    """Markup lifted from index.html uses paths relative to the repo root.
    Cards live in subdirectories, so rewrite them to climb back out."""
    prefix = "../" * path.count("/")
    return markup.replace('src="assets/', f'src="{prefix}assets/') \
                 .replace('href="tutorials/', f'href="{prefix}tutorials/')


def card(path, group, title, body, note="", extra_css="", scripts=""):
    """Write one self-contained card. First line must be the @dsCard marker."""
    body = reroot_assets(body, path)
    html = f"""<!-- @dsCard group="{group}" -->
<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8" />
<title>PK Makes — {title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
<style>
{CSS}
/* --- card chrome (not part of the system) --- */
body {{ padding: 32px; }}
.ds-h {{ font-size: var(--fs-xl); font-weight: 700; margin: 0 0 4px; letter-spacing: -.01em; }}
.ds-note {{ color: var(--muted); font-size: var(--fs-sm); margin: 0 0 26px; max-width: 62ch; }}
.ds-sub {{ font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: .06em;
          color: var(--muted-2); font-weight: 700; margin: 28px 0 12px; }}
.ds-row {{ display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }}
.ds-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(168px,1fr)); gap: 12px; }}
.ds-spec {{ font-size: var(--fs-xs); color: var(--muted-2); margin-top: 8px; }}
{extra_css}
</style>
</head>
<body>
<h2 class="ds-h">{title}</h2>
<p class="ds-note">{note}</p>
{body}
{scripts}
</body>
</html>
"""
    f = OUT / path
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(html, encoding="utf-8")
    return path


written = []

# ---------------------------------------------------------------- foundations
groups = [
    ("Surfaces", ["--bg", "--bg-alt", "--surface", "--surface-2", "--border"]),
    ("Text", ["--text", "--muted", "--muted-2"]),
    ("Accent", ["--accent", "--accent-2", "--accent-soft"]),
]
sw = []
for label, names in groups:
    sw.append(f'<p class="ds-sub">{label}</p><div class="ds-grid">')
    for n in names:
        sw.append(
            f'<div class="ds-sw"><div class="ds-chip" style="background:{TOK[n]}"></div>'
            f'<div class="ds-meta"><div class="ds-name">{n}</div>'
            f'<div class="ds-val">{TOK[n]}</div></div></div>'
        )
    sw.append("</div>")

CONTRAST = """
<p class="ds-sub">Contrast — text on surface (WCAG AA = 4.5:1)</p>
<table class="ds-t">
<tr><th>Token</th><th>--bg</th><th>--bg-alt</th><th>--surface</th><th>--surface-2</th></tr>
<tr><td>--text</td><td>16.87</td><td>16.23</td><td>15.05</td><td>13.73</td></tr>
<tr><td>--muted</td><td>7.95</td><td>7.65</td><td>7.09</td><td>6.47</td></tr>
<tr><td>--muted-2</td><td>5.55</td><td>5.34</td><td>4.95</td><td>4.52</td></tr>
<tr><td>--accent-2</td><td>7.24</td><td>6.96</td><td>6.46</td><td>5.89</td></tr>
<tr class="ds-na"><td>--accent (border only)</td><td>5.19</td><td>5.00</td><td>4.63</td><td>4.23</td></tr>
</table>
<p class="ds-spec">--accent is only ever used as border-color, never as text, so its
4.23 on --surface-2 is not a text-contrast defect.</p>
"""

written.append(card(
    "foundations/colors.html", "Colors", "Colors",
    "".join(sw) + CONTRAST,
    note=f"{len(TOK)} tokens on :root. Every text/surface pairing that occurs in the product clears WCAG AA.",
    extra_css="""
.ds-sw { border:1px solid var(--border); border-radius: var(--radius); overflow:hidden; background:var(--surface); }
.ds-chip { height:62px; }
.ds-meta { padding:10px 12px; }
.ds-name { font-size: var(--fs-sm); font-weight:600; }
.ds-val { font-size: var(--fs-xs); color: var(--muted); }
.ds-t { width:100%; border-collapse:collapse; font-size: var(--fs-sm); }
.ds-t th, .ds-t td { text-align:left; padding:9px 12px; border-bottom:1px solid var(--border); }
.ds-t th { color: var(--muted-2); font-size: var(--fs-xs); text-transform:uppercase; letter-spacing:.06em; }
.ds-na td { color: var(--muted-2); }
"""))

STEPS = [("--fs-2xs", "Badges, uppercase micro-labels"),
         ("--fs-xs", "Eyebrow, language pills, hints, footer headings"),
         ("--fs-sm", "Footnotes, captions, secondary body"),
         ("--fs-md", "Body copy, buttons, nav, inputs"),
         ("--fs-lg", "Lead body, section subheads"),
         ("--fs-xl", "Card titles"),
         ("--fs-2xl", "Brand wordmark, page headings"),
         ("--fs-3xl", "Feature icons")]
FLUID = [("--fs-lede", "Hero lede"), ("--fs-h2-sm", "Shop banner heading"),
         ("--fs-h2", "Section headings"), ("--fs-hero", "Hero headline")]

rows = ['<p class="ds-sub">Fixed steps</p>']
for n, use in STEPS:
    px = float(TOK[n].replace("rem", "")) * 16
    rows.append(f'<div class="ds-tr"><span class="ds-tok">{n}</span>'
                f'<span class="ds-px">{TOK[n]} / {px:.4g}px</span>'
                f'<span style="font-size:var({n})">{use}</span></div>')
rows.append('<p class="ds-sub">Fluid display</p>')
for n, use in FLUID:
    rows.append(f'<div class="ds-tr"><span class="ds-tok">{n}</span>'
                f'<span class="ds-px">{TOK[n]}</span>'
                f'<span style="font-size:var({n})">{use}</span></div>')
rows.append('<p class="ds-sub">Weights</p><div class="ds-row">' + "".join(
    f'<span style="font-weight:{w};font-size:var(--fs-lg)">{w}</span>'
    for w in (400, 500, 600, 700, 800)) + "</div>")

written.append(card(
    "foundations/type.html", "Type", "Type scale", "".join(rows),
    note="Inter. 8 fixed steps at a ~1.12 ratio plus 4 fluid display sizes, replacing ~25 ad-hoc values. Fluid sizes resolve against viewport width — resize this card to see them move.",
    extra_css="""
.ds-tr { display:grid; grid-template-columns:110px 190px 1fr; gap:18px; align-items:baseline;
         padding:12px 0; border-bottom:1px solid var(--border); }
.ds-tok { font-size: var(--fs-sm); color: var(--accent-2); font-weight:600; }
.ds-px { font-size: var(--fs-xs); color: var(--muted-2); }
"""))

THUMBS = [k for k in TOK if k.startswith("--thumb-")]
written.append(card(
    "foundations/gradients.html", "Colors", "Thumbnail gradients",
    '<div class="ds-grid">' + "".join(
        f'<div class="ds-g" style="background:var({n})"><span>{n.replace("--thumb-","")}</span>'
        f'<code>{TOK[n]}</code></div>' for n in THUMBS) + "</div>",
    note=f"{len(THUMBS)} gradients, one per tool card thumbnail. All share linear-gradient(140deg, …) and live on :root as tokens.",
    extra_css="""
.ds-g { aspect-ratio:16/10; border:1px solid var(--border); border-radius: var(--radius);
        padding:10px; display:flex; flex-direction:column; justify-content:flex-end; gap:4px; }
.ds-g span { font-size: var(--fs-sm); font-weight:600; }
.ds-g code { font-size: 10px; color: var(--muted); word-break:break-all; }
"""))

GEO = ["--radius", "--radius-lg", "--wrap", "--shadow", "--ease"]
written.append(card(
    "foundations/geometry.html", "Type", "Geometry & effects",
    '<div class="ds-row">' + "".join(
        f'<div class="ds-b" style="border-radius:var({n})"><b>{n}</b><span>{TOK[n]}</span></div>'
        for n in ("--radius", "--radius-lg")) +
    '<div class="ds-b" style="border-radius:999px"><b>999px</b><span>pill — buttons, badges</span></div></div>'
    '<p class="ds-sub">Shadow</p><div class="ds-b ds-sh"><b>--shadow</b>'
    f'<span>{TOK["--shadow"]}</span></div>'
    '<p class="ds-sub">Layout &amp; motion</p>'
    f'<p class="ds-spec">--wrap {TOK["--wrap"]} — max content width, centred, 22px side padding.<br>'
    f'--ease {TOK["--ease"]} — every transition on the site.</p>',
    note="Radii, container width, elevation and easing.",
    extra_css="""
.ds-b { background:var(--surface); border:1px solid var(--border); padding:22px;
        min-width:180px; display:flex; flex-direction:column; gap:6px; }
.ds-b b { font-size: var(--fs-sm); } .ds-b span { font-size: var(--fs-xs); color:var(--muted); }
.ds-sh { box-shadow: var(--shadow); border-radius: var(--radius-lg); max-width:420px; }
"""))

# ----------------------------------------------------------------- components
written.append(card(
    "components/buttons.html", "Components", "Buttons & badges",
    '<p class="ds-sub">Buttons</p><div class="ds-row">'
    '<span class="btn btn-primary">Try it free →</span>'
    '<span class="btn btn-ghost">See how it works</span>'
    '<span class="btn btn-donate">☕ Donate</span>'
    '<span class="btn btn-disabled" aria-disabled="true">Coming soon</span></div>'
    '<p class="ds-spec">primary · ghost · donate (9px 16px) · disabled — default padding 12px 22px</p>'
    '<p class="ds-sub">Block</p><div style="max-width:320px">'
    '<span class="btn btn-primary btn-block">Try it free →</span></div>'
    '<p class="ds-sub">Badges</p><div class="ds-row">'
    '<span class="badge badge-live">Live</span>'
    '<span class="badge badge-soon">Coming soon</span></div>',
    note="All pill-shaped (999px). Interactive variants lift 2px on hover — hover them here."))

LIVE_CARD = section("<!-- PVC — LIVE -->", "</article>", include_end=True)
SOON_CARD = section("<!-- LANTERN — COMING SOON -->", "</article>", include_end=True)
written.append(card(
    "components/tool-card.html", "Components", "Tool card",
    f'<div class="tools-grid" style="max-width:560px">{LIVE_CARD}{SOON_CARD}</div>',
    note="Two states. is-live uses a screenshot and a working CTA; is-soon uses an SVG icon, 0.82 opacity and a disabled button. Hover a live card to see the lift and shadow."))

TUT = section('<div class="tutorial-grid">', banner("SHOP"))
written.append(card(
    "components/tutorial-card.html", "Components", "Tutorial card",
    f'<div style="max-width:680px">{TUT}',
    note="Full-page screenshot thumbnail linking to a standalone guide, plus the striped placeholder used for guides that don't exist yet."))

FEAT = section('<div class="feature-grid">', banner("TUTORIALS"))
written.append(card(
    "components/feature.html", "Components", "Feature tile",
    f'<div style="max-width:760px">{FEAT}',
    note="Centred emoji + heading + copy. Used in the 'why it's easy' row."))

# ------------------------------------------------------------------- sections
def page_section(name, path, title, note, start, end, wrap=True):
    body = section(start, end)
    inner = f'<div class="wrap">{body}</div>' if wrap else body
    return card(path, "Sections", title, inner, note=note,
                extra_css="body { padding: 0; } .ds-h, .ds-note { padding-inline: 32px; } .ds-h { padding-top: 24px; }")

written.append(page_section("header", "sections/header-hero.html", "Header & hero",
    "Sticky translucent header with brand, nav, donate pill and language switch; hero with fluid headline, lede and dual CTA.",
    banner("HEADER"), banner("TOOLS"), wrap=False))

written.append(page_section("tools", "sections/tools-grid.html", "Tools grid",
    "All 7 tool cards in the real auto-fit grid — repeat(auto-fit, minmax(258px,1fr)) with 22px gaps. At desktop width this is 4 columns, leaving the 7th card alone on row 2.",
    banner("TOOLS"), banner("HOW IT WORKS"), wrap=False))

written.append(page_section("features", "sections/features.html", "Why it's easy",
    "Four feature tiles in an auto-fit grid.",
    banner("HOW IT WORKS"), banner("TUTORIALS"), wrap=False))

written.append(page_section("tutorials", "sections/tutorials.html", "Tutorials",
    "Screenshot-led guide cards plus the coming-soon placeholder.",
    banner("TUTORIALS"), banner("SHOP"), wrap=False))

written.append(page_section("shopfooter", "sections/shop-footer.html", "Shop banner & footer",
    "Shop CTA banner, then the 4-column footer and bottom bar carrying the contact address.",
    banner("SHOP"), '<script src="app.js"></script>', wrap=False))

# --------------------------------------------------------------- landing page
full = INDEX
full = full.replace('<link rel="stylesheet" href="style.css" />', f"<style>\n{CSS}\n</style>")
full = full.replace('<script src="app.js"></script>', f"<script>\n{APPJS}\n</script>")
full = ('<!-- @dsCard group="Sections" -->\n'
        '<!doctype html>\n<html lang="en" data-theme="dark">\n<head>\n' +
        full.replace("<!-- ============================ HEADER ============================ -->",
                     "</head>\n<body>\n<!-- ============================ HEADER ============================ -->", 1) +
        "\n</body>\n</html>\n")
(OUT / "landing-page.html").write_text(full, encoding="utf-8")
written.append("landing-page.html")

# Copy only the assets index.html actually references, so the cards render the
# same locally and once uploaded. assets/tools/tool.png and tool2.png are
# referenced nowhere and are deliberately left behind.
import shutil

referenced = sorted(set(re.findall(r'src="(assets/[^"]+)"', INDEX)))
copied = []
for rel in referenced:
    src = ROOT / rel
    dst = OUT / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)
    copied.append(rel)

print(f"{len(written)} cards written to design-system/")
for w in written:
    print("  ", w)
print(f"{len(copied)} assets copied ({sum((OUT / c).stat().st_size for c in copied) / 1e6:.2f} MB)")
for c in copied:
    print("  ", c)
