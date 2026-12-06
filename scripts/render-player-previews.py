"""Render the game's integer color grids at native size or exact integer scale."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

data = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
players = data['players']
views = data['views']
poses = data['animations']
cosmetics = data['cosmetics']
actions = [('run', 'Run'), ('dribble', 'Moving dribble'), ('shoot', 'Jump shot'),
           ('dunk', 'Dunk'), ('defense', 'Defense')]
native_size = len(players[0]['grid'])
pose_size = len(poses[0]['run'])
prefix = f'players-{native_size}'
bg, text, muted, accent = '#101727', '#e6eaf3', '#9baccc', '#72e2c9'


def font(size, bold=False):
    for name in (('DejaVuSans-Bold.ttf', 'arialbd.ttf') if bold else ('DejaVuSans.ttf', 'arial.ttf')):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def tile(grid, scale=1):
    image = Image.new('RGBA', (len(grid[0]), len(grid)))
    for y, row in enumerate(grid):
        for x, color in enumerate(row):
            if color:
                image.putpixel((x, y), tuple(bytes.fromhex(color[1:])) + (255,))
    return image if scale == 1 else image.resize(
        (image.width * scale, image.height * scale), Image.Resampling.NEAREST)


def place(image, grid, x, y, scale=1):
    sprite = tile(grid, scale)
    image.paste(sprite, (x, y), sprite)


# Every native pixel is either fully opaque or fully transparent.
native = Image.new('RGBA', (native_size * len(players), native_size))
for i, player in enumerate(players):
    place(native, player['grid'], i * native_size, 0)
native.save(out / f'{prefix}-native.png')

atlas = Image.new('RGBA', (pose_size * len(poses), pose_size * len(actions)))
for row, (key, _) in enumerate(actions):
    for col, pose in enumerate(poses):
        place(atlas, pose[key], col * pose_size, row * pose_size)
atlas.save(out / f'{prefix}-poses.png')

gutter = 28
player_step = native_size * 2 + 10
pose_step = pose_size + 8
width = max(player_step * len(players), pose_step * len(views)) + gutter * 2
row_step = pose_size + 44
player_top = 96
views_top = player_top + native_size * 2 + 62
action_top = views_top + row_step + 10
outfit_top = action_top + len(actions) * row_step + 12
outfit_size = len(cosmetics[0]['grid'])
sheet = Image.new('RGB', (width, outfit_top + outfit_size + 68), bg)
draw = ImageDraw.Draw(sheet)
draw.text((gutter, 24), f'COURTVISION / {native_size}px player art', font=font(25, True), fill=text)
draw.text((gutter, 58), 'Native code-drawn pixel grids', font=font(16), fill=muted)
for i, player in enumerate(players):
    x = gutter + i * player_step
    place(sheet, player['grid'], x, player_top, 2)
    draw.text((x + 12, player_top + native_size * 2 + 5), player['name'], font=font(13), fill=text)
draw.text((gutter, views_top), 'Three-quarter stance and mirror', font=font(18, True), fill=accent)
for i, view in enumerate(views):
    x = gutter + i * pose_step
    place(sheet, view['grid'], x, views_top + 16)
    draw.text((x + 20, views_top + 12 + pose_size), view['name'], font=font(13), fill=text)
for row, (key, title) in enumerate(actions):
    y = action_top + row * row_step
    draw.text((gutter, y), title, font=font(17), fill=accent)
    for i, pose in enumerate(poses):
        place(sheet, pose[key], gutter + i * pose_step, y + 16)
draw.text((gutter, outfit_top), 'Saved outfits', font=font(18, True), fill=accent)
for i, piece in enumerate(cosmetics):
    x = gutter + i * player_step
    place(sheet, piece['grid'], x, outfit_top + 26)
    draw.text((x + 14, outfit_top + outfit_size + 28), piece['name'], font=font(13), fill=text)
sheet.save(out / f'{prefix}-sheet.png')

frames = []
for pose in poses:
    frame = Image.new('RGB', (gutter * 2 + pose_step * len(actions), pose_size + 86), bg)
    draw = ImageDraw.Draw(frame)
    draw.text((gutter, 16), f'COURTVISION / {native_size}px pixel animation', font=font(22, True), fill=text)
    for i, (key, title) in enumerate(actions):
        x = gutter + i * pose_step
        place(frame, pose[key], x, 42)
        draw.text((x + 20, pose_size + 43), title, font=font(14), fill=text)
    frames.append(frame)
# GIF intervals are in 10 ms units. Each eight-frame loop totals 500 ms.
frames[0].save(out / f'{prefix}.gif', save_all=True, append_images=frames[1:],
               duration=[60, 60, 70, 60, 60, 60, 70, 60], loop=0, disposal=2)
