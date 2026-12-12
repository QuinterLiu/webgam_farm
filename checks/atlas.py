"""Check the actual browser crop for all village portraits and inventory icons."""
from pathlib import Path
import argparse
import shutil

from PIL import Image
from playwright.sync_api import sync_playwright

args = argparse.ArgumentParser()
args.add_argument('--root',type=Path,default=Path('public'))
root = args.parse_args().root


def audit(name, cols, rows, crops):
    with Image.open(root / (name + '.png')) as image:
        assert image.mode == 'RGBA'
        width, height = image.size
        alpha = image.getchannel('A').point(lambda value: 255 if value >= 70 else 0)
        assert len(crops) == rows * cols
        for number, (url, size, position) in enumerate(crops):
            assert url.endswith('/' + name + '.png")'), url
            side = round(width * 100 / float(size.split('%')[0]))
            px, py = (float(part[:-1]) for part in position.split())
            x, y = round(px / 100 * (width-side)), round(py / 100 * (height-side))
            # The actual square must retain all the subject pixels of this grid cell.
            col, row = number % cols, number // cols
            cell_x, cell_y = round(col*width/cols), round(row*height/rows)
            cell = alpha.crop((cell_x, cell_y, round((col+1)*width/cols), round((row+1)*height/rows)))
            l, t, r, b = cell.getbbox()
            margin = min(cell_x+l-x, cell_y+t-y, x+side-cell_x-r, y+side-cell_y-b)
            assert margin >= 6, (name, number, margin)
            square = alpha.crop((x, y, x+side, y+side))
            # Counting the preserved pixels also catches bleed from adjoining cells.
            assert square.histogram()[255] == cell.histogram()[255], (name, number)
            print(name, number, [cell_x+l, cell_y+t, r-l, b-t], 'margin', margin)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page()
    page.route('http://atlas.test/', lambda route: route.fulfill(content_type='text/html', body='<main></main>'))
    page.route('http://atlas.test/atlas.js', lambda route: route.fulfill(path=root / 'atlas.js'))
    page.goto('http://atlas.test/')
    frames = page.evaluate("""async () => {
      const {goodsIcon,localIcon} = await import('/atlas.js')
      const icons = [...Array.from({length:24},(_,i)=>goodsIcon(i)),
                     ...Array.from({length:8},(_,i)=>localIcon(i))]
      return icons.map(icon=>{
        icon.style.width = '41px'
        document.querySelector('main').append(icon)
        const css = getComputedStyle(icon)
        if (css.width !== css.height) throw Error('Distorted sprite')
        return [css.backgroundImage, css.backgroundSize, css.backgroundPosition]
      })
    }""")
    browser.close()
audit('goods', 4, 3, frames[:12])
audit('crafts', 4, 3, frames[12:24])
audit('locals', 4, 2, frames[24:])
