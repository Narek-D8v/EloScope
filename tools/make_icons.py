"""Рисует иконки PWA для EloScope: 192, 512, maskable 512 и apple-touch-icon."""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'img', 'icons')
os.makedirs(OUT, exist_ok=True)

BG = (11, 14, 19)
BG2 = (21, 26, 34)
ACCENT = (126, 224, 168)
ACCENT_DIM = (30, 62, 48)


def font(size):
    for name in ('seguisym.ttf', 'DejaVuSans.ttf', 'arial.ttf'):
        path = os.path.join('C:/Windows/Fonts', name)
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def draw_icon(size, glyph_scale, rounded=True):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    radius = int(size * 0.22) if rounded else 0
    # фон с лёгким вертикальным градиентом
    bg = Image.new('RGBA', (size, size), BG + (255,))
    bd = ImageDraw.Draw(bg)
    for y in range(size):
        t = y / max(1, size - 1)
        c = tuple(int(BG[i] + (BG2[i] - BG[i]) * t) for i in range(3))
        bd.line([(0, y), (size, y)], fill=c + (255,))
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    img.paste(bg, (0, 0), mask)

    # рамка-акцент
    pad = int(size * 0.06)
    d.rounded_rectangle(
        [pad, pad, size - pad - 1, size - pad - 1],
        radius=int(radius * 0.75),
        outline=ACCENT + (110,),
        width=max(2, int(size * 0.014)),
        fill=ACCENT_DIM + (90,),
    )

    # знак коня
    f = font(int(size * glyph_scale))
    text = '♞'
    box = d.textbbox((0, 0), text, font=f)
    w, h = box[2] - box[0], box[3] - box[1]
    x = (size - w) / 2 - box[0]
    y = (size - h) / 2 - box[1]
    d.text((x, y), text, font=f, fill=ACCENT + (255,))
    return img


# обычные иконки: знак крупно
draw_icon(192, 0.62).save(os.path.join(OUT, 'icon-192.png'))
draw_icon(512, 0.62).save(os.path.join(OUT, 'icon-512.png'))
# maskable: знак в безопасной зоне (внутри 80% холста), фон на весь квадрат
draw_icon(512, 0.5, rounded=False).save(os.path.join(OUT, 'icon-maskable-512.png'))
# apple-touch-icon без прозрачности
draw_icon(180, 0.62, rounded=False).convert('RGB').save(os.path.join(OUT, 'apple-touch-icon.png'))
print('icons written to', OUT)
