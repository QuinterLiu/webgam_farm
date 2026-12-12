import { items, count, shopOpen } from './items.js'
import { goodsIcon } from './atlas.js'

const ids = Object.keys(items)
const tabs = { bag:'共享背包', craft:'手作与料理', shop:'镇上商铺' }
const recipes = ids.filter(id => items[id].ingredients)
const shelves = ids.filter(id => items[id].buy)
const pages = { bag:ids, craft:recipes, shop:shelves }

// Matches the inventory icons in the original crop atlas.
const cropRects = [
  [80,370,183,240], [377,386,192,223], [687,383,190,226]
]
export function itemIcon(id) {
  const icon = document.createElement('i')
  icon.setAttribute('aria-hidden','true')
  if (items[id].crop === undefined) {
    const sprite = goodsIcon(ids.indexOf(id))
    icon.style.background = 'none'
    sprite.style.width = '100%'
    sprite.style.display = 'block'
    icon.append(sprite)
  } else {
    const [x,y,w,h] = cropRects[items[id].crop]
    const side = Math.max(w,h)
    icon.style.backgroundSize = 125400/side + '%'
    icon.style.backgroundPosition = (x-(side-w)/2)*100/(1254-side)+'% '+(y-(side-h)/2)*100/(1254-side)+'%'
  }
  return icon
}

function button(text, click) {
  const node = document.createElement('button')
  node.type = 'button'
  node.textContent = text
  node.onclick = click
  return node
}

export function setupBag({ getFarm, getClock, act, now }) {
  const dialog = document.createElement('dialog')
  dialog.id = 'bag'
  dialog.setAttribute('aria-label','物品与制作')
  dialog.innerHTML = `
    <div class="bag-top">
      <strong>汀铃杂货铺</strong><b></b><button type="button">返回</button>
    </div>
    <div class="bag-tabs"></div>
    <div class="bag-body">
      <div class="bag-grid"></div>
      <div class="bag-info">
        <div class="bag-line"><div><strong></strong><small></small></div></div>
        <p></p>
        <small class="bag-source"></small>
        <div class="bag-cost"></div>
        <div class="bag-ops"></div>
      </div>
    </div>
    <small class="bag-note" role="status"></small>`
  document.body.append(dialog)
  const pick = selector => dialog.querySelector(selector)
  const grid = pick('.bag-grid')
  const note = pick('.bag-note')
  const costs = pick('.bag-cost')
  const ops = pick('.bag-ops')
  const buttons = new Map()
  const tabButtons = new Map()
  let page, selected, pending = false, revision, notice = '', noticeTimer

  pick('.bag-top button').onclick = () => dialog.close()
  for (const [tab,title] of Object.entries(tabs)) {
    const node = button(title, () => show(tab, selected))
    tabButtons.set(tab,node)
    pick('.bag-tabs').append(node)
  }

  function show(tab, id) {
    page = tab
    dialog.dataset.tab = page
    notice = ''
    revision = null
    selected = pages[page].includes(id) ? id : pages[page][0]
    for (const [key, node] of tabButtons) node.setAttribute('aria-pressed',key===page)
    grid.replaceChildren()
    buttons.clear()
    for (const key of pages[page]) {
      const tile = button(items[key].name, () => {
        selected = key
        notice = ''
        refresh()
      })
      tile.dataset.id = key
      tile.prepend(itemIcon(key))
      tile.append(document.createElement('b'))
      buttons.set(key,tile)
      grid.append(tile)
    }
    refresh()
    const target = buttons.get(selected)
    grid.scrollTop = 0
    if (target.offsetTop+target.offsetHeight > grid.offsetTop+grid.clientHeight) {
      grid.scrollTop = target.offsetTop-grid.offsetTop-8
    }
  }

  async function perform(op, id, result) {
    if (pending) return
    clearTimeout(noticeTimer)
    pending = true
    notice = '正在处理…'
    refresh()
    try {
      const ok = await act('item',{op,id})
      notice = ok ? result : '操作未完成，请检查营业时间、金币和共享库存。'
    } finally {
      noticeTimer = setTimeout(() => {
        notice = ''
        refresh()
      }, 3000)
      pending = false
      refresh()
    }
  }

  function describe(farm, trading) {
    const id = selected
    const item = items[id]
    const held = count(farm,id)
    const effect = item.seconds ? ' 食用后 '+item.seconds+' 秒内采集额外获得 1 件，时间可累加。' : ''
    const title = pick('.bag-line')
    title.querySelector('i')?.remove()
    title.prepend(itemIcon(id))
    title.querySelector('strong').textContent = item.name
    title.querySelector('small').textContent = '持有 '+held+' 件'+(item.sell ? '  ·  回收 '+item.sell+' 金' : '  ·  农场仓库')
    pick('.bag-info p').textContent = item.description+effect
    const source = pick('.bag-source')
    costs.replaceChildren()
    ops.replaceChildren()

    function action(label, op, enabled, result) {
      const node = button(label, () => perform(op,id,result))
      node.dataset.op = op
      node.disabled = pending || !enabled
      ops.append(node)
    }

    if (page === 'craft') {
      source.textContent = '材料 · 持有量 / 所需量'
      let ready = true
      for (const [key,n] of Object.entries(item.ingredients)) {
        const stock = count(farm,key)
        const link = button(items[key].name+' '+stock+'/'+n, () => show('bag',key))
        if (stock < n) {
          ready = false
          link.classList.add('missing')
        }
        costs.append(link)
      }
      action((item.seconds?'烹饪':'制作')+' 1 份','craft',ready,'已制成'+item.name+'，收进共享背包。')
      return
    }

    if (item.source) source.textContent = '可在'+item.source+'获取，或在商铺购买。'
    else if (item.ingredients) source.textContent = '手作与料理 · '+Object.entries(item.ingredients).map(([key,n])=>items[key].name+'×'+n).join('、')
    else source.textContent = '在农场种植和出售，与仓库共用库存。'
    for (const key of recipes.filter(key => items[key].ingredients[id])) {
      costs.append(button('做'+items[key].name, () => show('craft',key)))
    }

    if (page === 'shop') {
      action('买入 −'+item.buy+' 金','buy',trading && farm.coins>=item.buy,'已买入'+item.name+'，花费 '+item.buy+' 金。')
    } else {
      if (item.seconds) action('食用','eat',held,'已分享'+item.name+'，全队采集增益延长 '+item.seconds+' 秒。')
      if (item.ingredients) ops.append(button('查看配方', () => show('craft',id)))
      if (item.buy) ops.append(button('去购买', () => show('shop',id)))
    }
    if (item.sell) action('售出 +'+item.sell+' 金','sell',trading && held,'已售出'+item.name+'，获得 '+item.sell+' 金。')
  }

  function refresh() {
    const farm = getFarm()
    if (!dialog.open || !farm || !selected) return
    const clock = getClock()
    const trading = shopOpen(clock)
    const key = [farm.version,page,selected,trading,pending].join('/')
    if (revision !== key) {
      revision = key
      pick('.bag-top b').textContent = farm.coins+' 金'
      for (const [id,node] of buttons) {
        const n = count(farm,id)
        node.setAttribute('aria-pressed',id===selected)
        node.classList.toggle('empty',page==='bag' && !n)
        const badge = node.querySelector('b')
        if (page === 'craft') {
          const available = Math.min(...Object.entries(items[id].ingredients)
            .map(([key,cost]) => Math.floor(count(farm,key)/cost)))
          badge.classList.toggle('can-make',available > 0)
          badge.textContent = available ? '可做 '+available : '缺料'
        } else {
          badge.textContent = page==='shop' ? items[id].buy+' 金' : '×'+n
        }
      }
      describe(farm,trading)
    }
    const left = Math.max(0,Math.ceil((farm.buffUntil-now())/1000))
    const state = trading ? '营业中' : '已打烊'
    const message = notice || '全队共用 · 商铺 '+state+' 06:00–21:00'
    const text = message+(left ? '　采集 +1 剩余 '+left+' 秒' : '')
    if (note.textContent !== text) note.textContent = text
  }

  function open(tab = 'bag', id) {
    if (!getFarm()) return
    if (!dialog.open) dialog.showModal()
    show(Object.hasOwn(tabs,tab) ? tab : 'bag',id)
  }

  return { open, refresh }
}
