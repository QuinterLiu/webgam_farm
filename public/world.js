import { companions } from './companions.js'
import { playChimes } from './chimes.js'
import { locations, clockAt, periods, starts, restWait } from './time.js'
import { showMap, warmMap } from './map-engine.js'
import { artURL } from './art.js'
import { caverns } from './mine-rules.js'
import { setupBag, itemIcon } from './bag.js'
import { localIcon } from './atlas.js'
import { npcs, chapters } from './story.js'
import { count, items } from './items.js'
import { materials, gatherKey, hearts, ending } from './adventure.js'
import { seasons } from './rules.js'
import { setupJournal } from './journal.js'
import { setupMine } from './mine.js'

const $ = selector => document.querySelector(selector)
const pad = n => String(n).padStart(2,'0')
const positions = [[24,54],[71,53],[40,65],[81,72],[19,73]]
const drops = [[12,44],[87,43],[17,81],[84,82],[50,42],[59,68]]

function button(parent,label,click) {
  const el = document.createElement('button')
  el.textContent = label
  el.onclick = click
  parent.append(el)
  return el
}

export function setupWorld(context) {
  const {getFarm, now, getSlot, act, log, notice} = context
  const getClock = ()=>clockAt(getFarm(),now())
  const bag = setupBag({...context,getClock})
  const mine = setupMine({...context,bag})
  const book = setupJournal({...context,getClock,bag,visit,wait,mine})
  let zone = 'farm', lastCycle, lastVote, targets = [], frame = '', walk
  const almanac = $('#almanac')
  const scene = $('#scene')
  const explore = $('#explore')
  const spotButtons = [...document.querySelectorAll('#travel button')]

  function mapName(place) {
    const f=getFarm()
    if (place==='mine') return caverns.findLast(c=>f.mine.best+1>=c.start).image
    return (place==='farm' ? seasons[f.round%4].image : place)+(getClock().period===3?'-night':'')
  }
  for (const btn of spotButtons) {
    const place=btn.dataset.zone
    const prepare=()=>{ if (getFarm() && place!==zone) warmMap(mapName(place)) }
    btn.onfocus=btn.onpointerdown=prepare
    let hover
    btn.onpointerenter=()=>{ hover=setTimeout(prepare,100) }
    btn.onpointerleave=()=>clearTimeout(hover)
    btn.onclick=()=>visit(place)
  }
  // A warm cache should not compete with the initial login, combat or an expensive connection.
  let warmed=false
  async function warmRoutes() {
    const net=navigator.connection
    if (warmed || net?.saveData || /2g/.test(net?.effectiveType)) return
    warmed=true
    const names=['town','woods','pier','mine'].map(mapName)
    for (const name of names) {
      if (document.hidden || zone==='mine') return
      const preview=new Image()
      preview.fetchPriority='low'
      preview.src=artURL(name,true)
      await preview.decode().catch(()=>{})
    }
    for (const name of names) {
      await new Promise(resolve=>setTimeout(resolve,1800))
      if (document.hidden || zone!=='farm' || $('dialog[open]')) return
      await warmMap(name)
    }
  }
  for (const btn of document.querySelectorAll('[data-bag]')) {
    btn.onclick = () => bag.open(btn.dataset.bag)
  }
  $('#season').onclick = () => {if (getFarm()) book.open('festival')}
  $('#clock').onclick = wait
  $('#journal').onclick = () => book.open()
  $('#almanac .dismiss').onclick = () => almanac.close()
  function wait() {
    if (!getFarm()) return
    almanac.showModal()
    showTimes()
  }
  function showTimes() {
    const {day,period,cycle} = getClock()
    $('#time-detail').textContent = '第 '+day+' 日 · '+periods[period]+'　商铺 06:00 – 21:00'
    $('#skip').replaceChildren()
    for (let i=1;i<=4;i++) {
      const target = (period+i)%4
      const label = (target<=period?'次日':'今天')+periods[target]+' '+pad(starts[target])+':00'
      const residents = npcs.filter(n=>n.places[target]!=='home').map(n=>n.name)
      const btn = button($('#skip'),label,()=>rest(target,cycle))
      btn.dataset.target=target
      const small = document.createElement('small')
      small.textContent = residents.join('、')
      btn.append(small)
    }
    updateWait()
  }
  function updateWait() {
    for (const btn of $('#skip').children) {
      const seconds=restWait(getFarm(),now(),Number(btn.dataset.target))
      btn.disabled=seconds>0
      if (seconds>0) btn.dataset.wait='还需 '+Math.floor(seconds/60)+':'+pad(seconds%60)
      else if (btn.dataset.wait) delete btn.dataset.wait
    }
  }
  async function rest(target,cycle) {
    if (await act('rest',{target,cycle})) almanac.close()
  }
  function vote(data) {
    lastVote = data
    const box = $('#vote')
    box.replaceChildren()
    box.hidden = false
    const voted = data.slots.includes(getSlot())
    button(box,(voted?'已提议 · ':'同意等到 ')+(data.target<=data.cycle%4?'次日':'')+periods[data.target]+' · '+data.slots.length+' 人',()=>rest(data.target,data.cycle)).disabled=voted
    button(box,'关闭',()=>box.hidden=true)
  }
  function visit(place) {
    if (!getFarm() || place===zone || !locations[place]) return
    clearTimeout(walk)
    warmMap(mapName(place))
    return act('travel',{zone:place})
  }
  function enter(place) {
    if (place===zone) return
    zone = place
    book.leave()
    frame = ''
    notice(zone==='mine' ? '' : zone==='farm' ? '回到自己的农场' : '点居民交谈，点发光的物品采集')
    tick()
  }
  function position(element,x,y,fn) {
    element.style.left = x+'%'
    element.style.top = y+'%'
    element.onclick = () => {
      clearTimeout(walk)
      act('move',{x:x+(x>50?-9:9), y:Math.min(86,y+4)})
      walk = setTimeout(fn,320)
    }
    targets.push({x,y,element})
  }
  function interact(player) {
    const distance = t=>Math.hypot(t.x-player.x,t.y-player.y)
    const nearest = targets.filter(t=>!t.element.disabled).sort((a,b)=>distance(a)-distance(b))[0]
    if (nearest) nearest.element.click()
  }
  function buildMap() {
    const {period} = getClock()
    $('main').dataset.zone = zone
    $('h1 span').textContent = zone==='farm' ? '湖畔小筑' : locations[zone]
    scene.setAttribute('aria-label',locations[zone])
    for (const b of spotButtons) b.setAttribute('aria-pressed',b.dataset.zone===zone)
    if (zone==='mine') {
      scene.dataset.period='underground'
      explore.replaceChildren()
      targets=[]
      mine.enter()
      return
    }
    mine.leave()
    showMap(mapName(zone)).then(ok=>{
      if (ok && !warmed) setTimeout(warmRoutes,2600)
    })
    scene.dataset.period = period
    explore.replaceChildren()
    targets = []
    if (zone==='farm') return
    let order = 0
    npcs.forEach((npc,i)=>{
      if (npc.places[period]!==zone) return
      const el = button(explore,'')
      el.className = 'local'
      el.dataset.npc = i
      el.setAttribute('aria-label','与'+npc.name+'交谈')
      const name = document.createElement('b')
      name.textContent = npc.name
      el.append(name,localIcon(i))
      const [x,y] = positions[order++]
      position(el,x,y,()=>book.meet(i))
    })
    for (const [index,id] of materials[zone].entries()) {
      const el = button(explore,'')
      el.className = 'find'
      el.dataset.id = id
      el.setAttribute('aria-label','采集'+items[id].name)
      el.title = items[id].name
      const tag = document.createElement('small')
      el.append(itemIcon(id),tag)
      const [x,y] = drops[index]
      position(el,x,y,()=>act('gather',{id}))
    }
    const badge = button(explore,'')
    badge.className = 'landmark'
    if (zone==='town') {
      badge.textContent = '钟楼 · 钟谱'
      badge.onclick = ()=>playChimes({...context,getClock})
    } else if (zone==='woods') {
      badge.textContent = '磨坊 · 手作'
      badge.onclick = ()=>bag.open('craft')
    } else {
      badge.textContent = '渔屋 · 抛竿'
      badge.onclick = ()=>$('#lake').click()
    }
    const hint = button(explore,'',()=>book.open('main'))
    hint.id = 'track'
  }
  function updateMarkers(f) {
    const quest = chapters[f.main.length]
    for (const el of explore.querySelectorAll('.local')) {
      const i = Number(el.dataset.npc)
      const friend = f.friends[i]
      el.dataset.hint = quest?.npc===i ? '!' : friend.lastScene!==getClock().day && friend.bond>=hearts[friend.path.length] ? '♥' : ''
    }
    const track = $('#track')
    if (track) track.textContent = quest ? '手记 · '+quest.title+'　› '+npcs[quest.npc].name : ending(f).title
  }
  function tick() {
    const f = getFarm()
    if (!f) return
    const {day,hour,minute,period,cycle} = getClock()
    if (lastVote && (lastVote.cycle!==cycle || lastVote.until<=now())) $('#vote').hidden = true
    const clock = $('#clock')
    const label = '第'+day+'日 · '+periods[period]+' '+pad(hour)+':'+pad(minute)+' ▾'
    if (clock.textContent!==label) {
      clock.textContent = label
      clock.dataset.period = period
      const time = hour+minute/60
      const dawn = Math.max(0,1-(time-6)/4)
      const dusk = (time-17)/4
      scene.style.setProperty('--glow',period===0?dawn:period===2?Math.sin(dusk*Math.PI):0)
      scene.style.setProperty('--dusk',period===2?dusk**2:0)
    }
    if (almanac.open) updateWait()
    if (lastCycle!==cycle) {
      clearTimeout(walk)
      if (lastCycle!==undefined) log('第 '+day+' 日 · '+periods[period]+'，居民已更新行程')
      lastCycle = cycle
      if (almanac.open) showTimes()
    }
    const next = zone==='mine' ? zone : [zone,period,f.round].join('/')
    if (frame!==next) {
      frame = next
      buildMap()
      updateMarkers(f)
    }
    for (const el of explore.querySelectorAll('.find')) {
      const id = el.dataset.id
      const seconds = Math.ceil((f.gathered[gatherKey(zone,id)]-now())/1000)
      if (el.disabled!==(seconds>0)) el.disabled = seconds>0
      const tag = seconds>0 ? seconds+'s' : items[id].name
      if (el.lastChild.textContent!==tag) el.lastChild.textContent = tag
    }
    bag.refresh()
    book.refresh(zone)
  }
  function update(data) {
    tick()
    mine.refresh()
    const f = getFarm()
    updateMarkers(f)
    if (data.action==='pet') {
      const level=f.pets.levels[data.id]
      log(companions[data.id].name+(level===1?'加入了农场！':'升至 '+level+' 级！'))
    }
    if (data.action==='festival') log('节会完成！全队获得 35 金币，查看手记中的节会印章。')
    if (data.action==='quest') log(npcs[data.npc].name+'的故事有了新进展，手记已更新')
    if (data.slot===getSlot() && data.action==='gather') notice('采集到'+items[data.id].name+' · 背包共 '+count(f,data.id))
  }
  setInterval(tick,300)
  return { enter, update, interact, vote, mine }
}
