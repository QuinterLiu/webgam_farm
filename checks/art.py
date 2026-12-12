"""Read-only PNG atlas checks. Run from the repository root with Pillow."""
from PIL import Image
from pathlib import Path
import argparse

args = argparse.ArgumentParser()
args.add_argument('--root',type=Path,default=Path('public'))
root = args.parse_args().root
for name in ('lake', 'summer', 'autumn', 'winter', 'town', 'woods', 'pier', 'town-night', 'woods-night', 'pier-night',
             'lake-night', 'summer-night', 'autumn-night', 'winter-night',
             'mine-moss', 'mine-ice', 'mine-ember'):
    with Image.open(root / (name + '.png')) as im:
        assert im.size == (1254, 1254) and im.mode == 'RGB'
        im.verify()
        print(name, '1254 x 1254 RGB')

for name, xs, ys in (
    ('sprites', [0,322,628,940,1254], [0,354,625,951,1254]),
    ('ranch', [0,418,836,1254], [0,418,836,1254]),
    ('soil', [0,887,1774], [0,887]),
):
    with Image.open(root / (name + '.png')) as im:
        assert im.size == (xs[-1],ys[-1]) and im.mode == 'RGBA'
        alpha = im.getchannel('A').point(lambda v: 255 if v > 70 else 0)
        for y, bottom in zip(ys,ys[1:]):
            for x, right in zip(xs,xs[1:]):
                cell = alpha.crop((x,y,right,bottom))
                l,t,r,b = cell.getbbox()
                margin = min(l,t,cell.width-r,cell.height-b)
                fraction = cell.histogram()[255] / (cell.width * cell.height)
                print(name, x+l,y+t,r-l,b-t,'margin',margin)
                assert margin >= 8 and .12 < fraction < .9
