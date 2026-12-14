import { growth } from './growth.js'
import { hasStamp, festivals } from './festivals.js'
import { setupWorld } from './world.js'
import { setupFishing } from './fishing.js'
import { clockAt, locations } from './time.js'
import { crops, order, reward, stage, seasons, marketPrice, eggReward, eggSeconds } from './rules.js'

const $ = selector => document.querySelector(selector)
const makeRoom = () => [...crypto.getRandomValues(new Uint8Array(6))].map(n=>n.toString(16).padStart(2,'0')).join('')
const room = /^[a-z0-9]{12}$/.test(location.hash.slice(1)) ? location.hash.slice(1)
  : localStorage.getItem('farm') || makeRoom()
const recent = [room, ...(localStorage.getItem('recent') || '').split(',').filter(id => id!==room && /^[a-z0-9]{12}$/.test(id))].slice(0,8)
localStorage.setItem('recent',recent.join(','))
localStorage.setItem('farm',room)
history.replaceState(null,'','#'+room)
window.onhashchange = () => location.reload()

// Atlas rectangles include padding for the antialiased fringe.
const atlas = [
  [40,17,256,322],[363,25,242,314],[675,19,218,320],[982,19,231,320],
  [80,370,183,240],[377,386,192,223],[687,383,190,226],[980,417,232,170],
  [49,644,229,292],[344,658,255,273],[662,628,241,311],[982,681,224,249],
  [22,996,270,217],[361,976,207,254],[662,988,232,229],[969,969,256,261]
]
function art(index, node = document.createElement('i')) {
  const [x,y,w,h] = atlas[index]
  const side = Math.max(w,h)
  node.style.backgroundSize = 125400/side+'%'
  node.style.backgroundPosition = (x-(side-w)/2)*100/(1254-side)+'% '+(y-(side-h)/2)*100/(1254-side)+'%'
  return node
}
document.querySelectorAll('[data-art]').forEach(el => art(+el.dataset.art,el))

let farm, slot, token, offset = 0, selected = 0, players = []
let noticeTimer
function notice(message) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = message
  if (token) noticeTimer = setTimeout(() => $('#notice').textContent = '', 2400)
}
function log(message) {
  const p = document.createElement('p')
  p.textContent = message
  const box = $('#chat')
  box.append(p)
  if (box.children.length > 50) box.firstChild.remove()
  box.scrollTop = box.scrollHeight
}
async function act(action, fields = {}) {
  if (!token) return false
  try {
    const response = await fetch('/action', {
      method:'POST', headers:{'x-session':token},body:JSON.stringify({action,...fields})
    })
    if (!response.ok) {
      const message = await response.text()
      if (action === 'rename' && $('#settings').open) $('#feedback').textContent = message
      else {
        const error = $('dialog[open] .error')
        if (error) error.textContent = message
        else notice(message)
      }
    }
    return response.ok
  } catch {
    notice('网络异常，请稍后重试')
    return false
  }
}

function item(parent, tag, html) {
  const el = document.createElement(tag)
  el.innerHTML = html
  parent.append(el)
  return el
}
const seeds = crops.map(({name,cost,seconds,price},crop) => {
  const btn = item($('#seeds'),'button', '<span>'+name+'<small>'+(cost ? cost+' 金' : '免费')+' · '+seconds+'秒</small></span>')
  btn.prepend(art(crop+4))
  btn.title = name+' · 售价 '+price+' 金'
  btn.onclick = () => {
    selected = crop
    seeds.forEach((el,i) => el.setAttribute('aria-pressed', i===crop))
  }
  const goal = item($('#order'),'div','<b></b>')
  goal.prepend(art(crop+4))
  goal.title = name
  const row = item($('#stock'),'div','<span>'+name+'</span><b></b><button>卖出 +'+price+'</button>')
  row.prepend(art(crop+4))
  row.lastChild.onclick = () => act('sell',{crop})
  return btn
})
seeds[0].click()
$('#deliver').onclick = () => act('deliver',{round:farm.round})
const tiles = Array.from({length:24},(_,index) => {
  const tile = item($('#field'),'button','')
  tile.onclick = () => {
    if (!farm) return
    const plot = farm.plots[index]
    const action = stage(plot,Date.now()+offset)
    if (action === 'grow') return notice(crops[plot.crop].name+'正在生长')
    act(action,{index,crop:selected})
  }
  return tile
})
function drawPlots() {
  if (!farm) return
  const now = Date.now()+offset
  farm.plots.forEach((plot,i) => {
    const tile = tiles[i]
    const state = stage(plot,now)
    const left = Math.max(0,Math.ceil((plot?.ready-now)/1000)) || 0
    const key = [state,plot?.crop,left].join('-')
    if (key === tile.dataset.key) return
    tile.dataset.key = key
    tile.className = state+(tile.classList.contains('guide-target')?' guide-target':'')
    const label = {plant:'播种',water:'浇水',grow:left+'秒',harvest:'收获'}[state]
    tile.title = (plot ? crops[plot.crop].name+' · ' : '')+label
    tile.setAttribute('aria-label', (i+1)+'号地 '+tile.title)
    tile.replaceChildren()
    if (!plot) return
    if (state === 'harvest') tile.append(art(8+plot.crop),art(13))
    if (state === 'water') tile.append(art(7),art(12))
    if (state === 'grow') {
      tile.append(art(left > crops[plot.crop].seconds/2 ? 7 : 11))
      item(tile,'small',left+'s')
    }
  })
}
function render(data) {
  farm = data.farm
  $('#journal').disabled = false
  offset = data.now-Date.now()
  drawPlots()
  $('#coins').textContent = farm.coins
  $('#picked').textContent = '累计收获 '+farm.picked
  $('#round').textContent = '第 '+(farm.round+1)+' 单'
  const season = seasons[farm.round % seasons.length]
  const year = Math.floor(farm.round / seasons.length)+1
  const market = season.crop===null ? '冬藏 · 平价' : crops[season.crop].name+' 售价 +50%'
  $('#season').textContent = '第 '+year+' 年 · '+season.name+'　'+market
  $('#season').title = '点击查看'+festivals[farm.round%4].title
  seeds.forEach((btn,i)=>{
    const {cost,seconds}=crops[i]
    btn.querySelector('small').textContent = (cost?cost+' 金':'免费')+' · '+seconds*(hasStamp(farm,3) ? 0.8 : 1)+'秒'
  })
  world.update(data)
  const need = order(farm.round)
  farm.stock.forEach((n,i) => {
    const goal = $('#order').children[i]
    goal.querySelector('b').textContent = n+' / '+need[i]
    goal.classList.toggle('done',n>=need[i])
    const row = $('#stock').children[i]
    row.querySelector('b').textContent = '× '+n
    const price = marketPrice(i,farm.round)
    row.querySelector('button').textContent = '卖出 +'+price
    seeds[i].title = crops[i].name+' · 售价 '+price+' 金'
    row.querySelector('button').disabled = !n
  })
  $('#deliver').disabled = need.some((n,i) => farm.stock[i]<n)
  $('#deliver span').textContent = '+'+(reward(farm.round)+(hasStamp(farm,2)?10:0))
}
setInterval(()=>{ if (!document.hidden && farm?.plots.some(p=>p?.ready>1)) drawPlots() },400)

const world = setupWorld({
  getFarm:()=>farm, now:()=>Date.now()+offset, getSlot:()=>slot, getPlayers:()=>players, art, act, log, notice
})
const stream = new EventSource('/events?room='+room+'&clock=2')
function on(event,fn) {
  stream.addEventListener(event, e => fn(JSON.parse(e.data)))
}
on('welcome',data => {
  fishing.reset()
  token = data.token
  slot = data.slot
  art(slot,$('#portrait'))
  const name = localStorage.getItem('nickname')
  if (name) act('rename',{text:name})
  render(data)
  updateActivity()
  const {steps,current}=growth(farm)
  const goal=steps.find(s=>s.id===current)
  notice(goal?'成长手记 · 下一步「'+goal.title+'」':'欢迎回到湖畔')
})
on('farm',data => {
  const old = farm
  render(data)
  const change = farm.coins-old.coins
  if (data.action === 'deliver') log('订单完成！大家赚到了 '+change+' 金币，进入'+seasons[farm.round%4].name+'季')
  if (data.action === 'reel' && data.slot === slot) {
    fishing.caught(farm.catches[1]>old.catches[1],change)
  }
  updateActivity()
  if (data.slot !== slot) return
  if (data.action === 'harvest') {
    const ready=!farm.round && order(0).every((n,i)=>farm.stock[i]>=n)
    notice(ready?'首单已备齐，点「交付订单」':crops[old.plots[data.index].crop].name+' +1')
  } else if (data.action==='deliver' && farm.round===1) {
    const {steps,current}=growth(farm)
    const next=steps.find(s=>s.id===current)
    notice('首单 +'+change+' 金'+(next?' · 下一步「'+next.title+'」':''))
  }
  else if (change>0) notice('金币 +'+change)
  else if (data.action === 'plant' && !farm.sprinkler) notice('再点一次浇水')
})
on('vote',world.vote)
on('cave',world.mine.receive)
on('players',list => {
  const previous=players
  players = list
  const me = list.find(p=>p.slot===slot)
  const movedZone=previous.find(p=>p.slot===slot)?.zone!==me.zone
  const write=(el,text)=>{ if (el.textContent!==text) el.textContent=text }
  write($('#online'),list.length+' / 4 在线')
  write($('#me'),me.name)
  world.enter(me.zone)
  write($('#zones'),list.length>1 ? [...new Set(list.map(p=>locations[p.zone]))].join(' · ') : '')
  for (const node of [...$('#people').children]) {
    if (!list.some(p=>p.slot===+node.dataset.slot)) node.remove()
  }
  for (const p of list) {
    const old=previous.find(v=>v.slot===p.slot)
    if (!movedZone && old && old.x===p.x && old.y===p.y && old.name===p.name && old.zone===p.zone) continue
    let node = $('#player'+p.slot)
    if (!node) {
      node = item($('#people'),'div','<span></span>')
      node.id = 'player'+p.slot
      node.dataset.slot = p.slot
      node.append(art(p.slot))
    }
    write(node.firstChild,p.name+(p.slot===slot?' · 我':''))
    node.style.left = p.x+'%'
    node.style.top = p.y+'%'
    node.hidden = p.zone!==me.zone
    node.classList.toggle('overlap', p.zone==='farm' && p.y>43)
  }
})
on('chat',({slot,text}) => {
  const player = players.find(p=>p.slot===slot)
  if (!player) return
  log(player.name+'：'+text)
  const node = $('#player'+slot)
  node.querySelector('b')?.remove()
  const bubble = item(node,'b','')
  bubble.textContent = text
  setTimeout(()=>bubble.remove(),4000)
})
stream.onerror = () => {
  token = null
  fishing.reset()
  players=[]
  $('#online').textContent = '重连中'
  notice('连接中断，正在重试…')
}
on('full',() => {
  stream.close()
  $('#online').textContent = '房间已满'
  notice('已有四人，点击这里新建农场')
  $('#notice').classList.add('full')
  $('#notice').onclick = () => { location.hash = makeRoom() }
})
$('#scene').onclick = e => {
  if (e.target !== $('#scene')) return
  const rect = $('#scene').getBoundingClientRect()
  act('move',{x:(e.clientX-rect.left)*100/rect.width,y:(e.clientY-rect.top)*100/rect.height})
}
$('form').onsubmit = async e => {
  e.preventDefault()
  const input = $('form input')
  if (await act('say',{text:input.value})) input.value = ''
}
$('#invite').onclick = () => {
  $('dialog input').value = location.href
  $('#copy').textContent = '复制链接'
  $('dialog').showModal()
}
$('#close').onclick = () => $('dialog').close()
$('#copy').onclick = async () => {
  $('dialog input').select()
  try {
    await navigator.clipboard.writeText(location.href)
    $('#copy').textContent = '已复制'
  } catch { $('#copy').textContent = '请手动复制' }
}

const activity = $('#activity')
const perform = $('#perform')
let current, lastPanel
const fishing=setupFishing({
  act, getFarm:()=>farm, connected:()=>!!token, now:()=>Date.now()+offset,
  period:()=>clockAt(farm,Date.now()+offset).period
})
on('cast',fishing.cast)
function updateActivity() {
  if (!farm) return
  const seconds = Math.max(0, Math.ceil((farm.eggsAt-Date.now()-offset)/1000))
  const eggs = farm.eggsAt && !seconds
  const bonus = !farm.bonus && farm.round && farm.nests && farm.catches.some(Boolean)
  const key=[farm.version,current,activity.open,seconds,!!token].join('/')
  if (lastPanel===key) return
  lastPanel=key
  $('#coop span').textContent = eggs ? '收蛋' : seconds ? seconds+'s' : '鸡舍'
  $('#coop').classList.toggle('ready',!!eggs)
  $('#shop span').textContent = farm.sprinkler ? '已开启' : '喷灌'
  $('#chest').classList.toggle('ready',!!bonus)
  if (!activity.open) return
  function panel(title, icon, message, detail, label, action, disabled=false) {
    activity.querySelector('h2').textContent = title
    activity.querySelector('i').className = 'ranch r'+icon
    activity.querySelector('p').textContent = message
    activity.querySelector('small').textContent = detail
    perform.textContent = label
    perform.disabled = disabled || !token
    perform.classList.remove('ready')
    perform.onclick = async () => {
      const ok = await act(action)
      if (ok && current!== 'lake' && activity.open) activity.close()
      updateActivity()
    }
  }
  if (current === 'lake') {
    fishing.refresh()
  } else if (current === 'coop') {
    panel('小鸡的家', eggs?4:seconds?3:5, eggs?'鸡蛋可以收取啦！':seconds?'还有 '+seconds+' 秒产蛋':'喂一根玉米，'+eggSeconds+' 秒后得 '+eggReward(farm)+' 金和一枚蛋',
      '玉米库存 × '+farm.stock[2]+'　累计收蛋 '+farm.nests+' 窝', eggs?'收蛋':seconds?'产蛋中':'喂食', eggs?'eggs':'feed', !!seconds || (!eggs && !farm.stock[2]))
  } else if (current === 'shop') {
    panel('自动喷灌器',6,'全场自动浇水，购买后永久生效','共享余额 '+farm.coins+' 金币',farm.sprinkler?'已开启':'购买 · 120 金','upgrade',farm.sprinkler || farm.coins<120)
  } else if (current === 'chest') {
    const goal = (done,label) => (done?'✓ ':'○ ')+label
    panel('农场初体验',7,'合作完成目标，领取 100 金币',
      [goal(farm.round,'交付订单'),goal(farm.nests,'收取鸡蛋'),goal(farm.catches.some(Boolean),'钓到鱼')].join('　'),
      farm.bonus?'已领取':'领取奖励','bonus',!bonus)
  }
}
for (const spot of document.querySelectorAll('.spot')) {
  spot.onclick = () => {
    if (!token) return
    current = spot.id
    lastPanel=null
    activity.classList.toggle('angling',current==='lake')
    $('#fishing').hidden=current!=='lake'
    activity.showModal()
    if (current==='lake') fishing.open()
    updateActivity()
  }
}
$('#back').onclick = () => activity.close()
activity.addEventListener('close',()=>{ if (!activity.open) fishing.close() })
setInterval(()=>{ if (farm?.eggsAt || activity.open) updateActivity() },400)

const settings = $('#settings')
$('#me').onclick = () => {
  if (!token) return
  $('#feedback').textContent = ''
  $('#settings input').value = $('#me').textContent
  $('#recent').replaceChildren()
  for (const id of recent) {
    const link = item($('#recent'),'a','')
    link.href = '#'+id
    link.textContent = (id===room ? '当前 · ' : '进入 · ')+id
  }
  settings.showModal()
}
$('#settings form').onsubmit = async event => {
  event.preventDefault()
  const text = $('#settings input').value.trim()
  if (await act('rename',{text})) {
    localStorage.setItem('nickname',text)
    settings.close()
  }
}
$('#leave').onclick = () => settings.close()
$('#create').onclick = () => { location.hash = makeRoom() }

const steps = {
  ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0],
  w:[0,-1], s:[0,1], a:[-1,0], d:[1,0]
}
let lastMove = 0
window.addEventListener('keydown',event => {
  if (event.target.matches('input') || $('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return
  if (world.mine.keyboard(event)) return
  const player = players.find(p=>p.slot===slot)
  const step = steps[event.key]
  if (player && (event.key==='e' || event.key==='E')) return world.interact(player)
  if (!player || !Array.isArray(step)) return
  event.preventDefault()
  if (Date.now()-lastMove<90) return
  lastMove = Date.now()
  act('move',{x:player.x+step[0]*3,y:player.y+step[1]*3})
})
