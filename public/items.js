// The first 24 IDs follow the goods atlas. Farm produce keeps the original stock slots.
function material(name, source, buy, description) {
  return { name, source, buy, sell: Math.floor(buy / 2), description }
}

function recipe(name, ingredients, sell, description, seconds = 0) {
  return { name, ingredients, sell, description, seconds }
}

export const items = {
  wood: material('木材', '林地', 4, '松枝晾干后就能锯成板，锯末也带一点甜香。'),
  stone: material('石料', '林地、镇上', 4, '镇上人挑圆石装进护符，走到哪里也记得脚下的路。'),
  herb: material('药草', '林地、镇上', 3, '掐断茎秆就能闻到薄荷味。可泡茶，也可煮汤。'),
  berry: material('野莓', '林地', 5, '指尖沾上一点果汁，要洗好几回才褪色。'),
  mushroom: material('蘑菇', '林地', 5, '雨后从倒木下探出伞盖，煮汤时最后下锅。'),
  shell: material('贝壳', '码头', 4, '薄壳能透过烛光，磨成白粉能调墨色。'),
  reed: material('芦苇', '码头', 3, '顺着纤维剖开，搓绳和织布都合用。'),
  ore: material('铜矿', '林地', 8, '石缝里透出一线赤红。熔出的铜能铸铃，也能做灯架。'),
  pearl: material('珍珠', '码头', 20, '把珠子贴在耳边，连风声都像潮水。'),
  fish: material('湖鱼', '码头、钓鱼', 8, '去骨后配上胡萝卜丁，正好做一张派。'),
  egg: material('鸡蛋', '镇上、鸡舍', 6, '蛋黄颜色深，刷在面包上烤出来格外金亮。'),
  flour: material('面粉', '镇上', 4, '磨坊清早送来的细粉，还留着石磨的微温。'),
  plank: recipe('木板', { wood: 2 }, 6, '刨平的松木板。背面画着木匠量过的刻度。'),
  rope: recipe('麻绳', { reed: 2 }, 4, '三股交绞的绳子，遇水反而收得更紧。'),
  tea: recipe('药草茶', { herb: 2 }, 4, '热茶入口微苦，咽下去却能尝到清甜。', 45),
  bread: recipe('面包', { flour: 1, egg: 1 }, 7, '外皮酥脆，撕开时还冒着热气。', 75),
  soup: recipe('蘑菇汤', { mushroom: 2, herb: 1 }, 9, '用慢火把整片林子的鲜味熬进碗里。', 105),
  lantern: recipe('风灯', { plank: 1, ore: 1, shell: 1 }, 14, '留在背包里，夜间采集收获翻倍。多盏不叠加。'),
  bell: recipe('铜铃', { ore: 2, rope: 1 }, 16, '轻碰一下，余音会沿着湖面传到对岸。'),
  ink: recipe('墨水', { berry: 2, shell: 1 }, 9, '贝粉调出的蓝黑墨，淋过雨仍能认清笔画。'),
  pie: recipe('湖鱼派', { fish: 1, flour: 1, carrot: 1 }, 14, '派皮上的三道刀口，是老船工教的波浪纹。', 130),
  cloth: recipe('麻布', { rope: 1, reed: 3 }, 9, '织得细密，放在阳光底下几乎不漏光。'),
  cake: recipe('草莓蛋糕', { strawberry: 1, egg: 1, flour: 1 }, 22, '每一层都夹着切得薄薄的新鲜草莓。', 180),
  charm: recipe('护符', { pearl: 1, rope: 1, stone: 1 }, 21, '留在背包里，赠礼获得的好感翻倍。多个不叠加。'),
  carrot: { name: '胡萝卜', crop: 0, description: '种子免费，既能交订单，也能烤派。' },
  strawberry: { name: '草莓', crop: 1, description: '熟透时最甜，留一颗给蛋糕。' },
  corn: { name: '玉米', crop: 2, description: '鸡舍里的小鸡最喜欢吃玉米。' }
}

export function initialBag() {
  return { wood: 2, herb: 2, reed: 3, flour: 1, egg: 1 }
}

function entry(id) {
  if (typeof id !== 'string' || !Object.hasOwn(items, id)) throw Error('没有这种物品')
  return items[id]
}

export function count(farm, id) {
  const { crop } = entry(id)
  return crop === undefined ? farm.bag[id] ?? 0 : farm.stock[crop]
}

export function change(farm, id, delta) {
  const { crop, name } = entry(id)
  const next = count(farm, id) + delta
  if (!Number.isSafeInteger(delta) || !Number.isSafeInteger(next)) throw Error('数量无效')
  if (next < 0) throw Error(name + '不足')
  if (crop === undefined) farm.bag[id] = next
  else farm.stock[crop] = next
}

export function shopOpen(clock) {
  return clock.hour >= 6 && clock.hour < 21
}

// Run on the server's candidate snapshot. Only catalog prices and recipes apply.
export function itemAction(farm, { op, id }, clock, now = Date.now()) {
  const item = entry(id)
  if (op === 'buy' || op === 'sell') {
    if (!shopOpen(clock)) throw Error('商铺营业时间为 06:00 至 21:00')
    if (op === 'buy') {
      if (!item.buy) throw Error('这件物品不在货架上')
      if (farm.coins < item.buy) throw Error('金币不足')
      change(farm, id, 1)
      farm.coins -= item.buy
    } else {
      if (!item.sell) throw Error('请从农场仓库出售作物')
      change(farm, id, -1)
      farm.coins += item.sell
    }
  } else if (op === 'craft') {
    if (!item.ingredients) throw Error('没有这种配方')
    const costs = Object.entries(item.ingredients)
    for (const [key, amount] of costs) {
      if (count(farm, key) < amount) throw Error(items[key].name + '不足')
    }
    for (const [key, amount] of costs) change(farm, key, -amount)
    change(farm, id, 1)
  } else if (op === 'eat') {
    if (!item.seconds) throw Error('这件物品不能食用')
    change(farm, id, -1)
    farm.buffUntil = Math.max(now, farm.buffUntil || 0) + item.seconds * 1000
  } else {
    throw Error('没有这种物品操作')
  }
}
