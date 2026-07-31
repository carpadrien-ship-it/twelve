"""Server-side case report PDF (O). Renders the validated fact base — every fact
with its source citation — into a simple, paginated PDF via reportlab."""
from __future__ import annotations

from datetime import datetime
from io import BytesIO


def case_report_pdf(case) -> bytes:
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.units import inch
    from reportlab.pdfgen import canvas

    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    width, height = letter
    left = 0.9 * inch
    right = width - 0.9 * inch
    y = height - 1.0 * inch

    def line(text, dy=14, font="Helvetica", size=9, color=(0.1, 0.1, 0.1)):
        nonlocal y
        if y < 1.0 * inch:
            c.showPage()
            y = height - 1.0 * inch
        c.setFillColorRGB(*color)
        c.setFont(font, size)
        c.drawString(left, y, text[:110])
        y -= dy

    def wrap(text, width_chars=105, **kw):
        text = " ".join((text or "").split())
        while text:
            line(text[:width_chars], **kw)
            text = text[width_chars:]

    # header
    c.setFont("Helvetica-Bold", 18)
    c.drawString(left, y, "Twelve — Case Report")
    y -= 24
    line(f"Case: {case.name}", size=11, font="Helvetica-Bold")
    line(f"Type: {case.case_type}   ·   Status: {case.status.value}", color=(0.35, 0.35, 0.35))
    line(f"Generated: {datetime.utcnow().isoformat(timespec='seconds')}Z", color=(0.35, 0.35, 0.35))
    y -= 6

    result = case.result or {}
    summary = result.get("summary") or {}
    if summary:
        line("Summary", size=11, font="Helvetica-Bold")
        line("   " + "   ".join(f"{k}: {v}" for k, v in summary.items()), color=(0.35, 0.35, 0.35))
        y -= 6

    facts = result.get("facts") or []
    line(f"Validated facts ({len(facts)})", size=11, font="Helvetica-Bold")
    y -= 2
    for i, f in enumerate(facts, 1):
        cit = f.get("citation") or {}
        src = f"[{cit.get('bates', '?')} p.{cit.get('page', '?')}]"
        verified = "verified" if f.get("verified") else "unverified"
        wrap(f"{i}. {f.get('text', '')}  {src}", font="Helvetica", size=9)
        excerpt = cit.get("excerpt")
        if excerpt:
            wrap(f'    “{excerpt}”', size=8, color=(0.4, 0.4, 0.4))
        line(f"    {f.get('status', '')} · {verified} · confidence {f.get('confidence', 0):.2f}",
             size=8, color=(0.5, 0.5, 0.5))
        y -= 2

    if not facts:
        line("No validated facts yet.", color=(0.5, 0.5, 0.5))

    c.showPage()
    c.save()
    return buf.getvalue()
