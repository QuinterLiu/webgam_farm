"""Validate familiar icon sampling and review the two stages at game sizes."""
import argparse
import shutil
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

args = argparse.ArgumentParser()
args.add_argument('--root', type=Path, default=Path('public'), help='Candidate public/ directory')
args.add_argument('--preview', help='Optional screenshot of all six companions')
opts = args.parse_args()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 720, 'height': 696})
    board = """<!doctype html><style>
        body { margin: 0 }
        section { display: grid; grid-template-columns: repeat(6,1fr); height: 116px; place-items: center }
    </style><main></main>"""
    page.route('http://familiar.test/', lambda route: route.fulfill(content_type='text/html', body=board))
    page.route('http://familiar.test/familiar-atlas.js', lambda route: route.fulfill(path=opts.root / 'familiar-atlas.js'))
    page.route('http://familiar.test/familiars.png', lambda route: route.fulfill(path=opts.root / 'familiars.png'))
    page.goto('http://familiar.test/')
    samples = page.evaluate("""async () => {
      const {familiarIcon} = await import('/familiar-atlas.js')
      const image = new Image()
      image.src = 'familiars.png'
      await image.decode()
      const sizes = [[24,'#385852'],[34,'#254473'],[35,'#477443'],
                     [43,'#ffda85'],[48,'#673830'],[96,'#ffedc0']]
      return sizes.map(([width,background]) => {
        const row = document.createElement('section')
        row.style.background = background
        document.querySelector('main').append(row)
        return Array.from({length:6},(_,i) => {
          const icon = familiarIcon(i)
          icon.style.width = width+'px'
          row.append(icon)
          const css = getComputedStyle(icon)
          if (css.width !== css.height || parseFloat(css.width) !== width ||
              !css.backgroundImage.endsWith('/familiars.png")') || css.backgroundRepeat !== 'no-repeat')
            throw Error('Invalid familiar '+i)
          return [css.backgroundSize,css.backgroundPosition]
        })
      })
    }""")
    if opts.preview:
        page.screenshot(path=opts.preview)
    browser.close()

assert all(row == samples[0] for row in samples)
with Image.open(opts.root / 'familiars.png') as atlas:
    w, h = atlas.size
    assert atlas.mode == 'RGBA' and (w, h) == (1536, 1024)
    alpha = atlas.getchannel('A').point(lambda n: 255 if n >= 70 else 0)
    for i, (size, position) in enumerate(samples[0]):
        side = round(w * 100 / float(size.split('%')[0]))
        px, py = (float(s[:-1]) / 100 for s in position.split())
        x, y = round(px * (w-side)), round(py * (h-side))
        assert 0 <= x <= w-side and 0 <= y <= h-side
        left, top = i % 3 * 512, i // 3 * 512
        cell = alpha.crop((left, top, left+512, top+512))
        l, t, r, b = cell.getbbox()
        margin = min(left+l-x, top+t-y, x+side-left-r, y+side-top-b)
        assert margin >= 8, (i, margin)
        frame = alpha.crop((x, y, x+side, y+side))
        assert frame.histogram()[255] == cell.histogram()[255], i
        assert abs((left+(l+r)/2-x)/side - .5) < .01, i
        assert abs((top+b-y)/side - .93) < .01, i
        # Changing growth stages must retain character scale.
        if i >= 3:
            assert size == samples[0][i-3][0], i
        print('familiar', i, [left+l, top+t, r-l, b-t], 'margin', margin)
