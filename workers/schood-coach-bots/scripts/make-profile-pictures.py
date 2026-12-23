"""Draws Schood Coach's Telegram pictures from the brand kit (the mark is used as it is).

  python workers/schood-coach-bots/scripts/make-profile-pictures.py <path to brand-materials>

photo.jpg    the bot's profile photo (Telegram takes a JPG and crops it to a circle)
welcome.png  the 640 x 360 picture above the description in an empty chat (BotFather only)
coach-welcome.png  the same at 1280 x 720, above the coach's first message (served by apps/schood-ai)
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

KIT = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'profile'
NAVY, PAPER, TEAL = (15, 23, 42), (246, 241, 232), (70, 217, 207)
MARK = Image.open(KIT / '01-identity/logos/mark-color.png').convert('RGBA')


def mark(width):
    return MARK.resize((width, round(width * MARK.height / MARK.width)), Image.LANCZOS)


def font(name, size):
    return ImageFont.truetype(str(next((KIT / '01-identity/fonts').rglob(name))), size)


OUT.mkdir(exist_ok=True)
photo = Image.new('RGB', (1280, 1280), NAVY)
m = mark(840)
photo.paste(m, ((1280 - m.width) // 2, (1280 - m.height) // 2), m)
photo.save(OUT / 'photo.jpg', quality=95, subsampling=0)

S = 3
wide = Image.new('RGB', (640 * S, 360 * S), NAVY)
draw = ImageDraw.Draw(wide)
big, small = font('Manrope-ExtraBold.ttf', 82 * S), font('Manrope-Regular.ttf', 40 * S)
m = mark(168 * S)
gap = 30 * S
text = draw.textbbox((0, 0), 'Schood', font=big)
left = (wide.width - m.width - gap - (text[2] - text[0])) // 2
wide.paste(m, (left, (wide.height - m.height) // 2), m)
x = left + m.width + gap
draw.text((x - text[0], 180 * S + 14 * S), 'Schood', font=big, fill=PAPER, anchor='ls')
draw.text((x, 180 * S + 62 * S), 'Coach', font=small, fill=TEAL, anchor='ls')
wide.resize((640, 360), Image.LANCZOS).save(OUT / 'welcome.png', optimize=True)
APP = Path(__file__).resolve().parents[3] / 'apps/schood-ai/public/telegram'
APP.mkdir(parents=True, exist_ok=True)
wide.resize((1280, 720), Image.LANCZOS).save(APP / 'coach-welcome.png', optimize=True)
