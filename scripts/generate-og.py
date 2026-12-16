#!/usr/bin/env python3
"""Generate the static 1200x630 Open Graph preview image at public/og.png.

Usage:
    python3 scripts/generate-og.py

Requirements:
    - Python 3.10+
    - Pillow (PIL)
    - Optional: DejaVu or Liberation TrueType fonts under /usr/share/fonts/truetype/
      (falls back to Pillow's default font if unavailable).
"""

from pathlib import Path
import math
from PIL import Image, ImageDraw, ImageFont

WIDTH = 1200
HEIGHT = 630

SERIF_BOLD_CANDIDATES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
)

SANS_CANDIDATES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
)

SANS_BOLD_CANDIDATES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
)


def load_font(candidates: tuple[str, ...], size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in candidates:
        path = Path(candidate)
        if path.is_file():
            return ImageFont.truetype(str(path), size=size)
    return ImageFont.load_default(size=size)


def lerp_color(top: tuple[int, int, int], bottom: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        int(top[0] + (bottom[0] - top[0]) * t),
        int(top[1] + (bottom[1] - top[1]) * t),
        int(top[2] + (bottom[2] - top[2]) * t),
    )


def draw_vertical_gradient(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    top: tuple[int, int, int],
    bottom: tuple[int, int, int],
) -> None:
    x0, y0, x1, y1 = box
    span = max(1, y1 - y0)
    for y in range(y0, y1):
        t = (y - y0) / span
        draw.line([(x0, y), (x1, y)], fill=lerp_color(top, bottom, t))


def draw_snowflake(draw: ImageDraw.ImageDraw, cx: int, cy: int, radius: int, color: tuple[int, int, int]) -> None:
    for i in range(6):
        angle = math.radians(i * 60)
        ex = cx + int(round(math.cos(angle) * radius))
        ey = cy + int(round(math.sin(angle) * radius))
        draw.line([(cx, cy), (ex, ey)], fill=color, width=2)

        branch = radius * 0.42
        bx = cx + math.cos(angle) * (radius * 0.58)
        by = cy + math.sin(angle) * (radius * 0.58)
        for offset in (-35, 35):
            ba = angle + math.radians(offset)
            draw.line(
                [(int(round(bx)), int(round(by))), (int(round(bx + math.cos(ba) * branch)), int(round(by + math.sin(ba) * branch)))],
                fill=color,
                width=2,
            )


def draw_star(draw: ImageDraw.ImageDraw, cx: int, cy: int, outer: int, inner: int, color: tuple[int, int, int]) -> None:
    points: list[tuple[float, float]] = []
    for i in range(8):
        r = outer if i % 2 == 0 else inner
        angle = math.radians(i * 45 - 90)
        points.append((cx + math.cos(angle) * r, cy + math.sin(angle) * r))
    draw.polygon(points, fill=color)


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    out_path = repo_root / "public" / "og.png"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    img = Image.new("RGB", (WIDTH, HEIGHT), (22, 66, 51))
    draw = ImageDraw.Draw(img)

    # Evergreen festive gradient backdrop
    draw_vertical_gradient(draw, (0, 0, WIDTH, HEIGHT), (22, 66, 51), (11, 36, 27))

    # Subtle snow dots & geometric accents in the margins
    snow_dots = [
        (78, 86, 4), (146, 190, 3), (62, 340, 5), (112, 488, 3), (88, 560, 4),
        (240, 44, 3), (960, 48, 3), (1095, 118, 4), (1140, 270, 3), (1080, 420, 5),
        (1130, 534, 4), (1010, 578, 3), (210, 576, 4),
    ]
    for sx, sy, sr in snow_dots:
        draw.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=(90, 128, 112))

    draw_snowflake(draw, 95, 165, 22, (112, 154, 136))
    draw_snowflake(draw, 1105, 470, 24, (112, 154, 136))
    draw_star(draw, 1088, 136, 16, 5, (228, 201, 138))
    draw_star(draw, 114, 495, 14, 4, (228, 201, 138))

    # Centered cream greeting card
    card_x0, card_y0, card_x1, card_y1 = 156, 76, 1044, 554
    card_mask = Image.new("L", (WIDTH, HEIGHT), 0)
    mask_draw = ImageDraw.Draw(card_mask)
    mask_draw.rounded_rectangle((card_x0, card_y0, card_x1, card_y1), radius=28, fill=255)

    card_layer = Image.new("RGB", (WIDTH, HEIGHT), (255, 250, 243))
    card_draw = ImageDraw.Draw(card_layer)
    draw_vertical_gradient(card_draw, (card_x0, card_y0, card_x1, card_y1), (255, 250, 243), (244, 231, 210))
    img.paste(card_layer, (0, 0), card_mask)

    draw.rounded_rectangle(
        (card_x0, card_y0, card_x1, card_y1),
        radius=28,
        outline=(228, 201, 138),
        width=3,
    )
    draw.rounded_rectangle(
        (card_x0 + 18, card_y0 + 18, card_x1 - 18, card_y1 - 18),
        radius=18,
        outline=(217, 188, 122),
        width=2,
    )

    kicker_font = load_font(SANS_BOLD_CANDIDATES, 22)
    title_font = load_font(SERIF_BOLD_CANDIDATES, 76)
    tagline_font = load_font(SANS_CANDIDATES, 27)

    cx = WIDTH // 2

    # Kicker with flanking rules
    kicker = "MERRY CHRISTMAS"
    draw.text((cx, 168), kicker, font=kicker_font, fill=(159, 29, 29), anchor="mm")
    kicker_bbox = draw.textbbox((cx, 168), kicker, font=kicker_font, anchor="mm")
    draw.line([(card_x0 + 72, 168), (kicker_bbox[0] - 24, 168)], fill=(217, 188, 122), width=2)
    draw.line([(kicker_bbox[2] + 24, 168), (card_x1 - 72, 168)], fill=(217, 188, 122), width=2)

    # Main title & tagline
    draw.text((cx, 286), "Merry Wish Card", font=title_font, fill=(44, 33, 24), anchor="mm")
    draw.text(
        (cx, 372),
        "Write a Christmas wish and share it as a card — no login.",
        font=tagline_font,
        fill=(92, 74, 56),
        anchor="mm",
    )

    # Festive geometric holly / ornament emblem at card bottom
    draw.ellipse((cx - 10, 444, cx + 10, 464), fill=(159, 29, 29))
    draw.polygon([(cx - 14, 454), (cx - 40, 444), (cx - 32, 464)], fill=(30, 92, 66))
    draw.polygon([(cx + 14, 454), (cx + 40, 444), (cx + 32, 464)], fill=(30, 92, 66))
    draw_star(draw, cx, 492, 10, 4, (217, 178, 95))

    img.save(out_path, format="PNG", optimize=True)


if __name__ == "__main__":
    main()
