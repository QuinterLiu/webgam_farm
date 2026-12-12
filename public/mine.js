import { setupMineSound } from './mine-sound.js'
import { setupFoundry } from './foundry-ui.js'
import { errands } from './foundry.js'
import { delveIcon } from './delve-atlas.js'
import { itemIcon } from './bag.js'
import { count, items } from './items.js'
import { cavern, caverns, closest, dodgeCost, food, maxLife, minerals, monsters, pulseCost } from './mine-rules.js'

const $ = s => document.querySelector(s)
function make(parent,tag,style,text='') {
  const e=document.createElement(tag)
  e.className=style
  e.textContent=text
  parent.append(e)
  return e
}
function write(node,text) {
  if (node.textContent!==text) node.textContent=text
}
function position(e,pt) {
  e.style.left=pt.x+'%'
  e.style.top=pt.y+'%'
}
const directions = { w:[0,-1],a:[-1,0],s:[0,1],d:[1,0],arrowup:[0,-1],arrowleft:[-1,0],arrowdown:[0,1],arrowright:[1,0] }
const commands = [
  ['ring','鸣铃','空格','bell'],['pick','采矿','E',5],['pulse','震波','Q','charm'],
  ['dash','闪避','Shift',1],['food','补给','F','bread']
]

export function setupMine(context) {
  const {act,art,getFarm,getSlot,getPlayers,log}=context
  const workshop=setupFoundry(context)
  const sounds=setupMineSound($('#mine-audio'))
  $('#mine-brew').onclick=()=>context.bag.open('craft','tea')
  const scene=$('#scene')
  const root=$('#mine')
  const camp=$('#mine-camp')
  const arena=$('#arena')
  const roster=$('#mine-crew')
  const keys=new Set()
  const pieces=new Map()
  const skills={}
  const name = slot => getPlayers().find(p=>p.slot===slot)?.name || '同伴'
  let cave,hero,active=false,screen='',crewKey='',chosen=1,commandAt=0
  function request(op,params={}) {
    if (!cave || !active) return
    commandAt=performance.now()
    return act('mine',{id:cave.id,op,...params})
  }
  function route() {
    let x=0,y=0
    for (const k of keys) {
      x+=directions[k][0]
      y+=directions[k][1]
    }
    return {x,y}
  }
  function skill(id) {
    if (!hero?.hp || skills[id].disabled) return
    if (id==='ring' || id==='pick') {
      const t=closest(hero,id==='ring'?cave.enemies:cave.rocks)
      if (t) request('aim',{target:t.id})
      else context.notice(id==='ring'?'本层矿灵已清完':'本层矿石已采完')
    } else if (id==='dash') request('dash',route())
    else request(id)
  }
  for (const [id,label,key,icon] of commands) {
    const b=make($('#mine-actions'),'button','skill')
    b.dataset.skill=id
    b.append(typeof icon==='number'?delveIcon(icon):itemIcon(icon))
    const words=make(b,'div','',label)
    make(words,'small','',key)
    b.title=label+' · '+key
    b.onclick=()=>skill(id)
    skills[id]=b
  }
  skills.pulse.title='震波 · Q · 消耗 '+pulseCost+' 精力，震慑周围的小型矿灵'
  skills.dash.title='闪避 · Shift · 消耗 '+dodgeCost+' 精力，短暂无敌'
  function walk() {
    if (!active || !hero?.hp || !keys.size || performance.now()-commandAt<80 || $('dialog[open]')) return
    const {x,y}=route()
    if (x || y) request('go',{x:hero.x+x*5,y:hero.y+y*5})
  }
  setInterval(walk,110)
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  window.addEventListener('blur',()=>keys.clear())
  function keyboard(event) {
    if (!active) return false
    const key=event.key.toLowerCase()
    if (hero && Object.hasOwn(directions,key)) {
      event.preventDefault()
      keys.add(key)
      walk()
    } else if (hero && [' ','e','q','f','shift'].includes(key)) {
      event.preventDefault()
      if (!event.repeat) skill(({' ':'ring',e:'pick',q:'pulse',f:'food',shift:'dash'})[key])
    }
    return true
  }
  arena.onclick=e=>{
    if (!hero?.hp || e.target!==arena) return
    const r=arena.getBoundingClientRect()
    request('go',{x:100*(e.clientX-r.x)/r.width,y:100*(e.clientY-r.y)/r.height})
  }
  $('#mine-retreat').onclick=()=>request('leave')
  $('#mine-start').onclick=()=>request('enter',{level:chosen})
  $('#mine-goal').onclick=()=>{if (cave?.gate?.open) request('aim',{target:'gate'})}
  for (const b of root.querySelectorAll('[data-foundry]')) b.onclick=()=>workshop.open(b.dataset.foundry)

  for (const entry of caverns) {
    const b=make($('#mine-routes'),'button','route')
    b.dataset.start=entry.start
    const tile=make(b,'span','mini-cave')
    tile.style.backgroundImage='url('+entry.image+'.png)'
    make(b,'b','',entry.title)
    make(b,'small','')
    b.onclick=()=>{chosen=entry.start; updateCamp()}
  }
  function updateCamp() {
    const {mine,version}=getFarm()
    const level=cave.level
    const key=[cave.id,chosen,level,version].join('-')
    if (camp.dataset.key===key) return
    camp.dataset.key=key
    scene.style.backgroundImage='url('+cavern(level || chosen).image+'.png)'
    const s=cave.summary
    const headline=level?'队友正在第 '+level+' 层' : s ? {down:'全队倒地 · 已救回',win:'钟声重现 · 矿洞通关',leave:'本次探矿结束'}[s.result] : '矿井升降梯'
    write($('#mine-headline'),headline)
    const tip=level?'加入同一矿层，一起采矿、击退矿灵。'
      :s?'第 '+s.level+' 层 · 星晶 +'+s.found.shards+' · 金币 +'+s.found.coins+' · 掉落已入库'
      :'每五层挑战守护巨像，通关解锁下一站。'
    write($('#mine-tip'),tip)
    for (const b of $('#mine-routes').children) {
      const start=Number(b.dataset.start)
      const locked=start>mine.best+1
      b.disabled=locked || !!level
      b.setAttribute('aria-pressed',start===cavern(level || chosen).start)
      write(b.lastChild,locked?'过 '+(start-1)+' 层解锁':start+' – '+(start+4)+' 层')
    }
    write($('#mine-start'),level?'加入第 '+level+' 层':'从第 '+chosen+' 层出发')
    const job=errands[mine.errands]
    $('[data-foundry=errands]').classList.toggle('has-post',!!job && mine[job.goal]>=job.amount && count(getFarm(),job.item)>0)
  }

  function report() {
    const f=getFarm()
    const m=f.mine
    const meals=Object.keys(food).reduce((n,id)=>n+count(f,id),0)
    write($('#mine-brew'),'泡茶 · 补给 '+meals+' 份')
    write($('#mine-best'),'最深 '+m.best+' / 15 层')
    write($('#mine-stats'),'星晶 '+m.shards+'　铜矿 '+count(f,'ore')+'　石料 '+count(f,'stone'))
    write($('#mine-levels'),'共鸣铃 '+m.bell+'　护身灯 '+m.lamp+'　矿镐 '+m.pick)
    const path=cave.heroes.map(h=>[h.slot,name(h.slot),h.hp,h.aim,Math.floor(h.aid*10)])
    const key=JSON.stringify([path,m.lamp,m.errands,m.rocks,m.slain,!!hero])
    if (crewKey===key) return
    crewKey=key
    roster.replaceChildren()
    if (cave.level) {
      for (const h of cave.heroes) {
        const node=make(roster,'div','miner-line')
        node.append(art(h.slot))
        make(node,'b','',name(h.slot))
        const action=h.hp?({e:'鸣铃',r:'采矿',h:'救援',g:'下层'})[h.aim?.[0]] || '探索':'待救援'
        make(node,'small','',action)
        make(node,'strong',h.hp?'':'low',h.hp+'/'+maxLife(m))
      }
    } else {
      make(roster,'b','',errands[m.errands]?.title || '矿工委托已全部完成')
      make(roster,'p','','采矿 '+m.rocks+' 次 · 击退 '+m.slain+' 只 · 首领 '+m.cores+' 次')
    }
    write($('#mine-party'),cave.level?'探矿队 · '+cave.heroes.length+' 人':'镇民委托 · '+m.errands+'/5')
    write($('#mine-hint'),hero?'点目标持续攻击或采矿，红圈亮起时移开或闪避。点倒地队友可救援。'
      :'每层掉落即时入库，最后一人离开时结束探矿。下次可从已解锁的升降梯出发。')
  }

  function track(id,tag,cls,build) {
    let node=pieces.get(id)
    if (!node) {
      node=make(arena,tag,cls)
      pieces.set(id,node)
      build?.(node)
    }
    node.visible=true
    return node
  }
  function actor(o,kind,now) {
    const friend=kind==='hero', enemy=kind==='enemy', down=friend && !o.hp
    const boss=enemy && o.kind===3
    const el=track(o.id,'button','piece '+kind+(boss?' boss':''),b=>{
      b.dataset.unit=o.id
      const frame=friend?art(o.slot):delveIcon(o.kind+(enemy?0:4))
      frame.classList.add('figure')
      b.append(frame)
      make(b,'small','nametag')
      make(make(b,'div','meter'),'div','')
      b.onclick=()=>request('aim',{target:o.id})
    })
    position(el,o)
    const label=friend ? name(o.slot) : (enemy?monsters:minerals)[o.kind]
    const info=down?'救援 '+label:friend?label:enemy?'锁定'+label:'开采'+label
    el.setAttribute('aria-label',info)
    el.title=info
    el.style.zIndex=(down?200:friend?110:0)+Math.round(o.y)
    el.disabled=friend && !down
    el.classList.toggle('down',down)
    el.classList.toggle('self',o.id===hero.id)
    el.classList.toggle('immune',friend && o.immune>now)
    el.classList.toggle('selected',hero.aim===o.id)
    el.classList.toggle('casting',!!o.wind)
    if (enemy) el.dataset.kind=o.kind
    const tag=el.querySelector('small')
    write(tag,down?(o.aid?'救援中':'救助'):boss && o.hp<=o.max/2?'巨像 · 激怒':label)
    const bar=el.lastChild
    bar.hidden=!friend && !enemy && o.hp===o.max || down && !o.aid
    bar.firstChild.style.width=(down?o.aid:o.hp/(friend?maxLife(getFarm().mine):o.max))*100+'%'
    if (o.wind) {
      const w=o.wind
      const warn=track('wind'+o.id,'div','warning',b=>make(b,'span',''))
      position(warn,w)
      warn.style.width=warn.style.height=2*w.size+'%'
      warn.firstChild.style.transform='scale('+Math.min(1,1-(w.at-now)/w.wait)+')'
    }
  }
  function showEffect(event) {
    const {type,text,size}=event
    sounds.play(type)
    const e=make(arena,'div','mine-fx '+type,text)
    if (size) {
      e.style.width=e.style.height=(2*size)+'%'
    }
    position(e,text?{x:Math.max(14,Math.min(86,event.x)),y:event.y-9}:event)
    setTimeout(()=>e.remove(),text?1050:470)
    if (type==='loot' || type==='heal') log(text)
  }
  function fight(now) {
    const f=getFarm()
    for (const el of pieces.values()) el.visible=false
    for (const r of cave.rocks) actor(r,'rock',now)
    for (const e of cave.enemies) actor(e,'enemy',now)
    for (const h of cave.heroes) actor(h,'hero',now)
    if (hero.goal) position(track('goal','div','footprint'),hero.goal)
    const gate=cave.gate
    const destination=cave.level===15?'凯旋回营':'前往下层'
    if (gate.open) {
      const entry=track('gate','button','piece stairs',b=>{
        b.append(delveIcon(7))
        make(b,'b','',destination)
        b.onclick=()=>request('aim',{target:'gate'})
      })
      position(entry,gate)
    }
    for (const [id,node] of pieces) {
      if (!node.visible) {
        node.remove()
        pieces.delete(id)
      }
    }
    const goal=$('#mine-goal')
    goal.disabled=!gate.open || !hero.hp
    write(goal,!hero.hp?'倒地 · 等待救援':gate.open?destination+' ›':
      '矿灵 '+cave.enemies.length+'　采矿 '+Math.min(cave.broken,cave.need)+'/'+cave.need)
    const life=maxLife(f.mine)
    $('#mine-hp').style.setProperty('--fill',hero.hp/life*100+'%')
    $('#mine-sp').style.setProperty('--fill',hero.energy+'%')
    write($('#mine-hp'),'♥ '+hero.hp+'/'+life)
    write($('#mine-sp'),'◆ '+Math.floor(hero.energy))
    const meal=Object.keys(food).find(id=>count(f,id))
    for (const [id,btn] of Object.entries(skills)) {
      const ready=id==='dash'?hero.dodge:id==='pulse'?hero.pulse:0
      const wait=Math.max(0,ready-now)
      btn.disabled=!hero.hp || wait>0 || (id==='dash' && hero.energy<dodgeCost) ||
        (id==='pulse' && hero.energy<pulseCost) || (id==='food' && (!meal || hero.hp===life)) ||
        (id==='ring' && !cave.enemies.length) || (id==='pick' && !cave.rocks.length)
      btn.classList.toggle('locked',!!hero.aim && (id==='ring' && hero.aim?.startsWith('e') || id==='pick' && hero.aim?.startsWith('r')))
      btn.dataset.wait=wait?Math.ceil(wait/1000)+'s':''
    }
    if (skills.food.dataset.meal!==(meal || '')) {
      skills.food.dataset.meal=meal || ''
      skills.food.firstChild.replaceWith(itemIcon(meal || 'bread'))
    }
    skills.food.title=meal?'食用共享'+items[meal].name+' · 生命 +'+food[meal]:'没有料理，可用药草泡茶'
    for (const event of cave.events) showEffect(event)
  }

  function receive(data) {
    if (!active) return
    cave=data.cave
    hero=cave.heroes.find(h=>h.slot===getSlot())
    const key=cave.id+'/'+!!hero
    if (screen!==key) {
      screen=key
      keys.clear()
      pieces.clear()
      arena.replaceChildren()
      root.dataset.mode=hero?'fight':'camp'
      camp.hidden=!!hero
      if (hero) {
        const region=cavern(cave.level)
        scene.style.backgroundImage='url('+region.image+'.png)'
        write($('h1 span'),region.title+' · '+cave.level+' 层')
        log('进入'+region.title+'第 '+cave.level+' 层')
      } else write($('h1 span'),'回声矿洞')
    }
    if (hero) fight(data.now)
    else updateCamp()
    report()
  }
  function refresh() {
    workshop.refresh()
    if (!active || !cave) return
    if (!hero) updateCamp()
    report()
  }
  function enter() {
    if (active) return
    active=true
    screen=crewKey=camp.dataset.key=''
    root.dataset.mode='loading'
    camp.hidden=true
    const mine=getFarm().mine
    chosen=caverns.findLast(r=>mine.best>=r.start-1).start
    scene.style.backgroundImage='url('+cavern(chosen).image+'.png)'
  }
  function leave() {
    if (!active) return
    keys.clear()
    active=false
    sounds.stop()
    cave=hero=null
    arena.replaceChildren()
    pieces.clear()
    $('#foundry').close()
  }
  return {enter,leave,refresh,receive,keyboard}
}
