"""Render the art review board locally without serving candidate images in the game."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse
from filecmp import cmp
import shutil

args = argparse.ArgumentParser()
args.add_argument('output', help='PNG screenshot of the review page')
args.add_argument('--root',type=Path,default=Path('public'),help='Candidate public/ directory')
opts = args.parse_args()
baseline = Path('public')
changes = {}
if opts.root.resolve() != baseline.resolve():
    for candidate in sorted(opts.root.glob('*.png')):
        original = baseline / candidate.name
        if not original.exists() or not cmp(original,candidate,shallow=False):
            changes[candidate.stem] = original.exists()
base = 'http://review.test/'
doc = """<!doctype html><html lang="zh-CN"><meta charset=utf-8>
<title>湖畔小筑 · 素材复审</title>
<style>
*{box-sizing:border-box}
body{font:16px "Noto Sans CJK SC";color:#53301e;margin:0;background:#ffedc0}
header{background:#462d22;color:#ffe8a6;padding:24px 36px;display:flex;align-items:center;justify-content:space-between}
h1{margin:0;font-size:30px} h2{margin:26px 0 12px;border-bottom:2px solid #c9a366;padding-bottom:7px}
main{padding:0 36px 30px}
section{display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap}
figure{display:grid;margin:0;place-items:center;gap:6px;padding:6px 0;font-weight:bold;font-size:14px}
figure img{display:block;width:100%;height:auto}
#characters figure{width:89px}
#characters span{width:86px}
#items figure{width:89px}
#items span,#techniques span{width:52px}
#seasons figure{width:270px}
#maps figure{width:178px}
#mines figure{width:32%}
#delve figure,#familiars figure{flex:1;background:#263e35;color:#fff0c7;border-radius:6px}
#delve span,#familiars span{width:74px}
#techniques figure{flex:1}
#extras figure{width:32%}
#extras img{max-height:164px;width:auto}
#changes figure{width:49%}
#changes figure:only-child{margin:auto}
#changes figure img{max-height:575px;object-fit:contain}
small{color:#7e563e;font-size:15px}
</style>
<header><h1>湖畔小筑　/　美术复审</h1>汀铃镇　·　场景与精灵对照</header>
<main>
<div id=diff hidden><h2>候选素材　<small>先对照原图，再检查下方的实际取样</small></h2><section id=changes></section></div>
<h2>四季农场　<small>同一视角下对照昼夜的屋瓦、湖岸与田地留白</small></h2><section id=seasons></section>
<h2>探索区　<small>广场、林地与码头的昼夜对应关系</small></h2><section id=maps></section>
<h2>回声矿洞　<small>苔光矿道、霜晶洞和熔心窟，精灵按同一尺寸比较</small></h2><section id=mines></section><section id=delve></section>
<h2>随行伙伴　<small>并排比较成长前后的花冠、冰晶与尾焰</small></h2><section id=familiars></section>
<h2>招式与状态　<small>对照两种铃和两双靴的轮廓，检查强化效果是否清晰</small></h2><section id=techniques></section>
<h2>十二位角色　<small>首版四位农夫与重绘后的八位居民按同一尺寸排列</small></h2><section id=characters></section>
<h2>采集、手作与料理　<small>深色外轮廓、短高光与大色块</small></h2><section id=items></section>
<h2>农场基准　<small>保留首版图集供逐件对照</small></h2><section id=extras></section>
</main>"""

def route(request):
    path = request.request.url.removeprefix(base)
    if not path:
        request.fulfill(content_type='text/html',body=doc)
    elif path.startswith('baseline/') and path.endswith('.png') and path.count('/')==1:
        request.fulfill(path=baseline / path.split('/')[1])
    elif path.endswith(('.js','.png')) and '/' not in path and (opts.root / path).is_file():
        request.fulfill(path=opts.root / path)
    else:
        request.abort()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width':1270,'height':840})
    page.route('**/*',route)
    page.goto(base)
    page.evaluate("""async changes => {
      const {localIcon,goodsIcon} = await import('/atlas.js')
      const {items} = await import('/items.js')
      const {npcs} = await import('/story.js')
      const add = (where,icon,name) => {
        const el = document.createElement('figure')
        el.append(icon,document.createTextNode(name))
        document.getElementById(where).append(el)
      }
      const load = async file => {
        const pic = new Image()
        pic.src = file+'.png'
        await pic.decode()
        return pic
      }
      for(const [id,hasOriginal] of Object.entries(changes)){
        document.querySelector('#diff').hidden = false
        if(hasOriginal) add('changes',await load('baseline/'+id),id+' · 现用')
        else add('changes',document.createElement('span'),id+' · 新增')
        add('changes',await load(id),id+' · 候选')
      }
      await Promise.all(['goods','locals','crafts','sprites'].map(load))
      for(const light of ['','-night']) {
        for(const [id,name] of Object.entries({lake:'春',summer:'夏',autumn:'秋',winter:'冬'})) {
          add('seasons',await load(id+light),name+(light?'夜':'日'))
        }
      }
      for(const [id,name] of Object.entries({town:'汀铃镇',woods:'松影林',pier:'归帆埠'})){
        for(const light of ['','-night']) add('maps',await load(id+light),name+(light?' · 夜':' · 昼'))
      }
      const {delveIcon} = await import('/delve-atlas.js')
      await load('delve')
      for(const [id,name] of Object.entries({moss:'苔光矿道',ice:'霜晶洞',ember:'熔心窟'})) {
        add('mines',await load('mine-'+id),name)
      }
      const labels = ['小苔灵','夜翼蝠','石甲虫','守护巨像','灰岩','铜矿','星晶矿','下层入口']
      labels.forEach((label,i)=>add('delve',delveIcon(i),label))
      const {companions} = await import('/companions.js')
      const {familiarIcon} = await import('/familiar-atlas.js')
      const {techniqueIcon} = await import('/technique-atlas.js')
      await Promise.all(['familiars','techniques'].map(load))
      companions.forEach(({name},i)=>{
        add('familiars',familiarIcon(i),name+' · 1–2 级')
        add('familiars',familiarIcon(i+companions.length),name+' · 3 级')
      })
      const techniques = ['鸣铃','采矿','震波','闪避','强化鸣铃','完美闪避','护盾','治愈']
      techniques.forEach((name,i)=>add('techniques',techniqueIcon(i),name))
      const farmers = [[40,17,256,322],[363,25,242,314],[675,19,218,320],[982,19,231,320]]
      farmers.forEach(([x,y,w,h],i)=>{
        const el = document.createElement('span')
        el.style.aspectRatio=1
        el.style.background='url(sprites.png) '+(x-(h-w)/2)*100/(1254-h)+'% '+y*100/(1254-h)+'% / '+125400/h+'% auto no-repeat'
        add('characters',el,['小麦','青禾','阿蓝','桃子'][i])
      })
      npcs.forEach((n,i)=>add('characters',localIcon(i),n.name))
      Object.values(items).slice(0,24).forEach((item,i)=>add('items',goodsIcon(i),item.name))
      for(const [id,title] of Object.entries({sprites:'农夫与作物',ranch:'湖钓与农具',soil:'干湿土块'})){
        add('extras',await load(id),title)
      }
      await document.fonts.ready
    }""",changes)
    page.screenshot(path=opts.output,full_page=True)
    browser.close()
