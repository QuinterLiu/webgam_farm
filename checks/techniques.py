"""Check all eight technique icon samples before adding a new atlas to the game."""
import argparse
import shutil
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

args = argparse.ArgumentParser()
args.add_argument('--root', type=Path, default=Path('public'), help='Candidate public/ directory')
args.add_argument('--preview', help='Optional PNG of the browser review board')
opts = args.parse_args()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 960, 'height': 464})
    board = """<!doctype html><style>
        body { margin: 0 }
        section { display: grid; grid-template-columns: repeat(8,1fr); height: 25vh; place-items: center }
    </style><main></main>"""
    page.route('http://techniques.test/', lambda route: route.fulfill(content_type='text/html', body=board))
    page.route('http://techniques.test/technique-atlas.js', lambda route: route.fulfill(path=opts.root / 'technique-atlas.js'))
    page.route('http://techniques.test/techniques.png', lambda route: route.fulfill(path=opts.root / 'techniques.png'))
    page.goto('http://techniques.test/')
    samples = page.evaluate("""async () => {
      const {techniqueIcon} = await import('/technique-atlas.js')
      const image = new Image()
      image.src = 'techniques.png'
      await image.decode()
      return [20,32,48,96].map((width,index) => {
        const row = document.createElement('section')
        row.style.background = ['#ffe6a8','#ffbd4b','#254473','#fff2ca'][index]
        document.querySelector('main').append(row)
        return Array.from({length:8},(_,i) => {
          const icon = techniqueIcon(i)
          icon.style.width = width+'px'
          row.append(icon)
          const css = getComputedStyle(icon)
          if (css.width !== css.height || parseFloat(css.width) !== width ||
              !css.backgroundImage.endsWith('/techniques.png")') || css.backgroundRepeat !== 'no-repeat')
            throw Error('Invalid sprite '+i)
          return [css.backgroundSize,css.backgroundPosition]
        })
      })
    }""")
    if opts.preview:
        page.screenshot(path=opts.preview)
    browser.close()

assert all(row == samples[0] for row in samples)
with Image.open(opts.root / 'techniques.png') as atlas:
    w, h = atlas.size
    assert atlas.mode == 'RGBA' and (w, h) == (1774, 887)
    alpha = atlas.getchannel('A').point(lambda n: 255 if n >= 70 else 0)
    for i, (size, position) in enumerate(samples[0]):
        side = round(w * 100 / float(size.split('%')[0]))
        px, py = (float(s[:-1]) / 100 for s in position.split())
        x, y = round(px * (w-side)), round(py * (h-side))
        assert 0 <= x <= w-side and 0 <= y <= h-side
        col, row = i % 4, i // 4
        left, top = round(col*w/4), round(row*h/2)
        cell = alpha.crop((left, top, round((col+1)*w/4), round((row+1)*h/2)))
        l, t, r, b = cell.getbbox()
        # Check that all pixels from this cell fit and none from a neighbour leak in.
        margin = min(left+l-x, top+t-y, x+side-left-r, y+side-top-b)
        assert margin >= 8, (i, margin)
        frame = alpha.crop((x, y, x+side, y+side))
        assert frame.histogram()[255] == cell.histogram()[255], i
        assert abs((left+(l+r)/2-x)/side - .5) < .01, i
        assert abs((top+(t+b)/2-y)/side - .5) < .01, i
        print('techniques', i, [left+l, top+t, r-l, b-t], 'margin', margin)
