"""README hero and the three cards, light and dark, English and Chinese.  python3 make_art.py"""
from pathlib import Path

THEMES = {
    "light": dict(bg="#F7F6FB", fg="#1D1B26", muted="#6B6780", line="#E4E1EE", card="#FFFFFF", fill="#E9E7F0",
                  accent="#7A5AF0", kicker="#6446D8", accent_soft="#EEE9FF", orange="#9E540B", orange_soft="#FCEFDF", red="#C93A40", red_soft="#FCEBEC"),
    "dark": dict(bg="#15141B", fg="#EEECF5", muted="#9C98AF", line="#2C2A36", card="#1E1D26", fill="#34323F",
                 accent="#A48BFF", kicker="#A48BFF", accent_soft="#2C2643", orange="#F0A046", orange_soft="#3A2A16", red="#F07C80", red_soft="#3A1E24"),
}
SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, monospace"

TEXT = {
    "en": dict(
        eyebrow="OBSIDIAN PLUGIN · FOR TASKNOTES", line1="Days left is the easy part.", line2="Can you still make it?",
        trust="free · read-only · no network",
        desc="A deadline five days away: 75% of the time gone, tight at 1.5 hours a day, one step that should already have started and one waiting on an advisor.",
        task="Graduate application", unit="days left", gone="75% of the time gone", tight="Tight", pace="5 steps left · 1.5 h a day",
        s1="Translate transcript", w1="Start overdue", s2="Recommendation letter", w2="Waiting 6 days",
        cards=["The pace it needs", "When to start", "Who to chase"], steps="5 steps left", day="1.5 h a day",
        cards_title="What TaskNotes Countdown shows",
        cards_desc="The pace it needs: 5 steps left, tight at 1.5 hours a day. When to start: Translate transcript, start overdue. Who to chase: Recommendation letter, waiting 6 days.",
        kspace=2, title_size=60),
    "zh": dict(
        eyebrow="OBSIDIAN 插件 · 配合 TASKNOTES", line1="剩几天谁都会算，", line2="难的是：还来得及吗？",
        trust="免费 · 只读 · 不联网",
        desc="五天后截止的申请：时间已过 75%，每天要 1.5 小时，有一步该开始了，还有一步在等导师。",
        task="研究生申请", unit="天", gone="时间已过 75%", tight="很紧", pace="还剩 5 步 · 每天 1.5 小时",
        s1="翻译成绩单", w1="该开始了", s2="导师推荐信", w2="已等 6 天",
        cards=["每天要多少", "哪天开始", "该催谁"], steps="还剩 5 步", day="每天 1.5 小时",
        cards_title="TaskNotes Countdown 能看到什么",
        cards_desc="每天要多少：还剩 5 步，每天 1.5 小时，很紧。哪天开始：翻译成绩单，该开始了。该催谁：导师推荐信，已等 6 天。",
        kspace=0.5, title_size=60),
}

CARD = """<g font-family="{sans}">
    <rect x="740" y="44" width="400" height="312" rx="22" fill="{card}" stroke="{line}"/>
    <text x="768" y="88" font-size="21" font-weight="600" fill="{fg}">{task}</text>
    <path d="M1100 74 V90 M1093 81 L1100 74 L1107 81 M1092 86 V96 H1108 V86" fill="none" stroke="{muted}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="764" y="160" font-size="76" font-weight="700" letter-spacing="-2" fill="{fg}">5</text>
    <text x="816" y="158" font-size="20" fill="{muted}">{unit}</text>
    <rect x="768" y="182" width="344" height="6" rx="3" fill="{fill}"/>
    <rect x="768" y="182" width="258" height="6" rx="3" fill="{muted}"/>
    <text x="768" y="210" font-size="15" fill="{muted}">{gone}</text>
    <path d="M768 228 H1112" stroke="{line}"/>
    <rect x="768" y="242" width="{tight_w}" height="26" rx="13" fill="{orange_soft}"/>
    <text x="{tight_x}" y="260" font-size="15" font-weight="600" text-anchor="middle" fill="{orange}">{tight}</text>
    <text x="{pace_x}" y="260" font-size="16" fill="{muted}">{pace}</text>
    <circle cx="774" cy="296" r="5" fill="{red}"/>
    <text x="788" y="302" font-size="17" fill="{fg}">{s1}</text>
    <text x="1112" y="302" font-size="15" font-weight="600" text-anchor="end" fill="{red}">{w1}</text>
    <circle cx="774" cy="330" r="4.5" fill="none" stroke="{accent}" stroke-width="2"/>
    <text x="788" y="336" font-size="17" fill="{fg}">{s2}</text>
    <text x="1112" y="336" font-size="15" text-anchor="end" fill="{muted}">{w2}</text>
  </g>"""

HERO = """<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400" role="img" aria-labelledby="t d">
  <title id="t">TaskNotes Countdown</title>
  <desc id="d">{desc}</desc>
  <rect width="1200" height="400" rx="28" fill="{bg}"/>
  <g font-family="{sans}">
    <text x="64" y="112" font-family="{mono}" font-size="17" letter-spacing="{kspace}" fill="{kicker}">{eyebrow}</text>
    <text x="62" y="190" font-size="{title_size}" font-weight="700" letter-spacing="-1.5" fill="{fg}">TaskNotes Countdown</text>
    <text x="64" y="248" font-size="29" fill="{muted}">{line1}</text>
    <text x="64" y="288" font-size="29" fill="{fg}">{line2}</text>
    <text x="64" y="344" font-family="{mono}" font-size="17" fill="{muted}">{trust}</text>
  </g>
  {card_g}
</svg>
"""

# Phone width: GitHub's column is about 358 px, so text is drawn twice as large and stacked.
K = 1.55
HERO_NARROW = """<svg xmlns="http://www.w3.org/2000/svg" width="720" height="960" viewBox="0 0 720 960" role="img" aria-labelledby="t d">
  <title id="t">TaskNotes Countdown</title>
  <desc id="d">{desc}</desc>
  <rect width="720" height="960" rx="36" fill="{bg}"/>
  <g font-family="{sans}">
    <text x="50" y="96" font-family="{mono}" font-size="24" letter-spacing="{kspace}" fill="{kicker}">{eyebrow}</text>
    <text x="48" y="172" font-size="58" font-weight="700" letter-spacing="-1.5" fill="{fg}">TaskNotes Countdown</text>
    <text x="50" y="246" font-size="40" fill="{muted}">{line1}</text>
    <text x="50" y="300" font-size="40" fill="{fg}">{line2}</text>
    <text x="50" y="360" font-family="{mono}" font-size="26" fill="{muted}">{trust}</text>
  </g>
  <g transform="translate({cx} {cy}) scale({k})">{card_g}</g>
</svg>
"""


def snippet(i, t, c, x, y, s=1.0):
    """The real UI line each card points at: two rows, the second one coloured like the plugin."""
    f = lambda v: round(v * s, 1)
    if i == 0:
        w = (62 if t is TEXT["en"] else 52) * s
        return (f'<text x="{x}" y="{y}" font-size="{f(22)}" fill="{c["muted"]}">{t["steps"]}</text>'
                f'<rect x="{x}" y="{y + f(18)}" width="{w}" height="{f(30)}" rx="{f(15)}" fill="{c["orange_soft"]}"/>'
                f'<text x="{x + w / 2}" y="{y + f(39)}" font-size="{f(18)}" font-weight="600" text-anchor="middle" fill="{c["orange"]}">{t["tight"]}</text>'
                f'<text x="{x + w + f(12)}" y="{y + f(40)}" font-size="{f(22)}" fill="{c["fg"]}">{t["day"]}</text>')
    if i == 1:
        return (f'<circle cx="{x + f(6)}" cy="{y - f(7)}" r="{f(6)}" fill="{c["red"]}"/>'
                f'<text x="{x + f(22)}" y="{y}" font-size="{f(22)}" fill="{c["fg"]}">{t["s1"]}</text>'
                f'<text x="{x}" y="{y + f(40)}" font-size="{f(22)}" font-weight="600" fill="{c["red"]}">{t["w1"]}</text>')
    return (f'<circle cx="{x + f(6)}" cy="{y - f(7)}" r="{f(5.5)}" fill="none" stroke="{c["accent"]}" stroke-width="{f(2.4)}"/>'
            f'<text x="{x + f(22)}" y="{y}" font-size="{f(22)}" fill="{c["fg"]}">{t["s2"]}</text>'
            f'<text x="{x}" y="{y + f(40)}" font-size="{f(22)}" fill="{c["muted"]}">{t["w2"]}</text>')


def cards(t, c, narrow=False):
    W, H = (720, 3 * 212 + 12) if narrow else (1200, 190)
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t d">',
             f'<title id="t">{t["cards_title"]}</title>', f'<desc id="d">{t["cards_desc"]}</desc>', f'<g font-family="{SANS}">']
    for i, title in enumerate(t["cards"]):
        if narrow:
            x, y, w, h, s = 20, 12 + i * 212, 680, 196, 1.35
            parts += [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="28" fill="{c["bg"]}" stroke="{c["line"]}"/>',
                      f'<text x="{x + 36}" y="{y + 56}" font-size="32" font-weight="700" fill="{c["fg"]}">{title}</text>',
                      snippet(i, t, c, x + 36, y + 110, s)]
        else:
            x = 24 + i * 392
            parts += [f'<rect x="{x}" y="16" width="368" height="158" rx="22" fill="{c["bg"]}" stroke="{c["line"]}"/>',
                      f'<text x="{x + 28}" y="58" font-size="25" font-weight="700" fill="{c["fg"]}">{title}</text>',
                      snippet(i, t, c, x + 28, 104)]
    return "\n".join(parts + ["</g></svg>\n"])


if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent
    for lang, t in TEXT.items():
        sfx = "" if lang == "en" else "-zh"
        tight_w = 62 if lang == "en" else 52
        geo = dict(tight_w=tight_w, tight_x=768 + tight_w / 2, pace_x=768 + tight_w + 12)
        for name, c in THEMES.items():
            card_g = CARD.format(sans=SANS, **geo, **t, **c)
            (out / f"hero{sfx}-{name}.svg").write_text(HERO.format(sans=SANS, mono=MONO, card_g=card_g, **t, **c), encoding="utf-8")
            narrow = HERO_NARROW.format(sans=SANS, mono=MONO, card_g=card_g, k=K, cx=round(50 - 740 * K, 1), cy=round(420 - 44 * K, 1), **t, **c)
            (out / f"hero{sfx}-narrow-{name}.svg").write_text(narrow, encoding="utf-8")
            (out / f"cards{sfx}-{name}.svg").write_text(cards(t, c), encoding="utf-8")
            (out / f"cards{sfx}-narrow-{name}.svg").write_text(cards(t, c, narrow=True), encoding="utf-8")
    print("wrote", sorted(p.name for p in out.glob("*.svg")))
