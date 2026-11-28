#!/usr/bin/env python3
"""Compose screenshot contact sheets for visual review."""
from PIL import Image, ImageDraw
import os

SHOTS = "/tmp/shots"
OUT = "/tmp/shots/sheets"
os.makedirs(OUT, exist_ok=True)

SHEETS = {
    "sheet-1-landing.jpg": [
        "landing-light-1440.png", "landing-dark-1440.png",
        "landing-light-375.png", "landing-dark-375.png",
    ],
    "sheet-2-auth.jpg": [
        "login-light-1440.png", "login-dark-1440.png",
        "register-light-1440.png", "register-dark-1440.png",
    ],
    "sheet-3-dash.jpg": [
        "dash-light-1440.png", "dash-dark-1440.png",
        "dash-light-375.png", "dash-dark-375.png",
    ],
    "sheet-4-record.jpg": [
        "patient-light-1440.png", "notes-light-1440.png",
        "plan-light-1440.png", "billing-light-1440.png",
    ],
    "sheet-5-chart.jpg": [
        "chart-light-1440.png", "chart-dark-1440.png",
        "imaging-light-1440.png", "chart-light-375.png",
    ],
    "sheet-6-schedule.jpg": [
        "appts-light-1440.png", "manage-light-1440.png",
        "newplan-light-1440.png", "rx-light-1440.png",
        "regpatient-light-1440.png",
    ],
    "sheet-7-admin.jpg": [
        "admin-users-light-1440.png", "admin-users-dark-1440.png",
        "admin-access-light-1440.png", "admin-audit-dark-1440.png",
        "admin-settings-dark-1440.png",
    ],
    "sheet-8-portal.jpg": [
        "portal-appts-light-1440.png", "portal-appts-dark-1440.png",
        "portal-chart-dark-1440.png", "portal-imaging-light-1440.png",
        "portal-notes-light-1440.png", "portal-plan-light-1440.png",
        "portal-request-dark-1440.png", "portal-profile-light-1440.png",
    ],
    "sheet-9-responsive.jpg": [
        "patients-light-375.png", "manage-dark-375.png",
        "billing-dark-375.png", "portal-appts-dark-375.png",
        "dash-light-768.png", "chart-dark-768.png",
        "billing-light-768.png", "dash-dark-1024.png",
        "patients-light-1024.png",
    ],
}

CELL_W = 760
CELL_H = 780
PAD = 14
LABEL_H = 26


def load_scaled(name: str) -> Image.Image:
    img = Image.open(os.path.join(SHOTS, name)).convert("RGB")
    scale = min(CELL_W / img.width, (CELL_H - LABEL_H) / img.height, 1.0)
    size = (max(1, int(img.width * scale)), max(1, int(img.height * scale)))
    return img.resize(size, Image.LANCZOS)


for out_name, files in SHEETS.items():
    cols = 2
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * CELL_W + PAD * (cols + 1),
                              rows * CELL_H + PAD * (rows + 1)), (24, 28, 34))
    draw = ImageDraw.Draw(sheet)
    for i, name in enumerate(files):
        r, c = divmod(i, cols)
        x = PAD + c * (CELL_W + PAD)
        y = PAD + r * (CELL_H + PAD)
        try:
            img = load_scaled(name)
        except FileNotFoundError:
            continue
        draw.text((x + 4, y + 4), name, fill=(255, 210, 120))
        sheet.paste(img, (x, y + LABEL_H))
    sheet.save(os.path.join(OUT, out_name), quality=72, optimize=True)
    print(out_name, sheet.size)
