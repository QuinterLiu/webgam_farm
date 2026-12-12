import { setupCompanions } from './companions-ui.js'
import { companions, petGoal, petPower } from './companions.js'
import { familiarIcon } from './familiar-atlas.js'
import { techniqueIcon } from './technique-atlas.js'
import { patterns, perfectWindow, threat } from './hazards.js'
import { tell, impact, linkPet } from './mine-signals.js'
import { setupMineSound } from './mine-sound.js'
import { setupFoundry } from './foundry-ui.js'
import { errands } from './foundry.js'
import { delveIcon } from './delve-atlas.js'
import { itemIcon } from './bag.js'
import { count, items } from './items.js'
import { cavern, caverns, closest, dodgeCost, food, maxLife, minerals, monsters, pulseCost, veinEffects } from './mine-rules.js'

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
  ['ring','鸣铃','空格',0],['pick','采矿','E',1],['pulse','震波','Q',2],
  ['dash','闪避','Shift',3],['assist','春露','R'],['food','补给','F']
]

function portrait(farm,id) {
  return id+(farm.pets.levels[id]===3?3:0)
}

function replaceIcon(node,frame,create) {
  if (node.dataset.frame===String(frame)) return
  node.dataset.frame=frame
  const icon=create(frame)
  if (node.firstChild) node.firstChild.replaceWith(icon)
  else node.append(icon)
}

export function setupMine(context) {
  const {act,art,getFarm,getSlot,getPlayers,log}=context
  const workshop=setupFoundry(context)
  const petKey='companion'+location.hash
  let choice=Number(localStorage.getItem(petKey))
  const getPet=()=>getFarm()?.pets.levels[choice]?choice:0
  const stable=setupCompanions({...context,getPet,selectPet:id=>{
    choice=id
    localStorage.setItem(petKey,id)
    refresh()
  }})
  const farmPet=$('#farm-pet')
  const minePet=$('#mine-pet')
  minePet.onclick=()=>stable.open()
  function companionsView() {
    stable.refresh()
    const farm=getFarm()
    if (!farm?.pets) return
    const id=getPet(), level=farm.pets.levels[id]
    const feed=companions.findIndex((_,i)=>farm.pets.levels[i] && petGoal(farm,i)?.ready)
    const invite=companions.findIndex((_,i)=>!farm.pets.levels[i] && petGoal(farm,i)?.ready)
    const ready=feed>=0 || invite>=0
    const key=[id,level,feed,invite].join('/')
    if (farmPet.dataset.key===key) return
    farmPet.dataset.key=key
    farmPet.hidden=false
    farmPet.onclick=()=>stable.open(feed>=0?feed:invite>=0?invite:id)
    farmPet.classList.toggle('ready',ready)
    farmPet.replaceChildren(familiarIcon(portrait(farm,id)))
    make(farmPet,'b','',feed>=0?'伙伴可喂养':invite>=0?'伙伴可邀请':'伙伴 · '+level+'级')
    minePet.classList.toggle('has-post',ready)
    minePet.replaceChildren(familiarIcon(portrait(farm,id)))
    make(minePet,'b','',companions[id].name)
    farmPet.title=minePet.title='伙伴小屋 · '+companions[id].name+' · '+companions[id].description
  }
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
      const priority=id==='ring' && skills.ring.classList.contains('primed') && cave.enemies.find(e=>e.shell)
      const t=priority || closest(hero,id==='ring'?cave.enemies:cave.rocks)
      if (t) request('aim',{target:t.id})
      else context.notice(id==='ring'?'本层矿灵已清完':'本层矿石已采完')
    } else if (id==='dash') request('dash',route())
    else request(id)
  }
  for (const [id,label,key,icon] of commands) {
    const b=make($('#mine-actions'),'button','skill')
    b.dataset.skill=id
    b.append(id==='food'?itemIcon('bread'):id==='assist'?familiarIcon(0):techniqueIcon(icon))
    const words=make(b,'div','')
    make(words,'b','',label)
    make(words,'small','',key)
    b.title=label+' · '+key
    b.onclick=()=>skill(id)
    skills[id]=b
  }
  const gauge=make(skills.assist,'span','bond')
  gauge.setAttribute('aria-hidden','true')
  $('#mine-guard').append(techniqueIcon(6),document.createElement('span'))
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
    } else if (hero && [' ','e','q','f','r','shift'].includes(key)) {
      event.preventDefault()
      if (!event.repeat) skill(({' ':'ring',e:'pick',q:'pulse',r:'assist',f:'food',shift:'dash'})[key])
    }
    return true
  }
  arena.onclick=e=>{
    if (!hero?.hp || e.target!==arena) return
    const r=arena.getBoundingClientRect()
    request('go',{x:100*(e.clientX-r.x)/r.width,y:100*(e.clientY-r.y)/r.height})
  }
  $('#mine-retreat').onclick=()=>request('leave')
  $('#mine-start').onclick=()=>request('enter',{level:chosen,pet:getPet()})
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
    const path=cave.heroes.map(h=>[h.slot,name(h.slot),h.hp,h.aim,h.pet,h.shield,h.bond,f.pets.levels[h.pet],Math.floor(h.aid*10)])
    const key=JSON.stringify([path,m.lamp,m.errands,m.rocks,m.slain,!!hero])
    if (crewKey===key) return
    crewKey=key
    roster.replaceChildren()
    if (cave.level) {
      for (const h of cave.heroes) {
        const node=make(roster,'div','miner-line')
        node.append(art(h.slot))
        const pet=familiarIcon(portrait(f,h.pet))
        pet.title=companions[h.pet].name+' · 默契 '+h.bond+' / 100'
        const mate=make(node,'div','crew-pet')
        mate.classList.toggle('charged',h.bond===100)
        mate.style.setProperty('--bond',h.bond+'%')
        mate.append(pet)
        make(node,'b','',name(h.slot))
        const action=h.hp?({e:'鸣铃',r:'采矿',h:'救援',g:'下层'})[h.aim?.[0]] || '探索':'待救援'
        make(node,'small','',action)
        if (h===hero) make(node,'small','bond-count','默契 '+h.bond)
        make(node,'strong',h.hp?'':'low',h.hp+'/'+maxLife(m)+(h.shield?' +'+h.shield:''))
      }
    } else {
      make(roster,'b','',errands[m.errands]?.title || '矿工委托已全部完成')
      make(roster,'p','','采矿 '+m.rocks+' 次 · 击退 '+m.slain+' 只 · 首领 '+m.cores+' 次')
    }
    write($('#mine-party'),cave.level?'探矿队 · '+cave.heroes.length+' 人':'镇民委托 · '+m.errands+'/5')
    write($('#mine-hint'),hero?'点目标持续鸣铃或采矿，金色预警时闪避可反击。点倒地队友救援。默契满后点伙伴施放技能。'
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
    el.setAttribute('aria-label',o.shell?info+' · 晶甲 '+o.shell:info)
    el.title=friend || enemy?info:info+' · '+veinEffects[o.kind]
    // The feet still sort within each layer, but foreground ore cannot hide
    // a casting spirit or intercept a tap on a locked enemy.
    el.style.zIndex=(down?240:friend?160:enemy?80:0)+Math.round(o.y)
    el.disabled=friend && !down
    el.classList.toggle('down',down)
    el.classList.toggle('self',o.id===hero.id)
    el.classList.toggle('immune',friend && o.immune>now)
    el.classList.toggle('selected',hero.aim===o.id)
    el.classList.toggle('casting',!!o.wind)
    if (enemy) {
      el.dataset.kind=o.kind
      let shell=el.querySelector('.shell')
      if (o.shell) {
        if (!shell) {
          shell=document.createElement('div')
          shell.className='shell'
          shell.append(techniqueIcon(6),document.createElement('b'))
          el.insertBefore(shell,el.lastChild)
        }
        write(shell.lastChild,String(o.shell))
        el.title=info+' · 用金铃或伙伴技能破甲，额外获得星晶'
      } else shell?.remove()
    }
    const frozen=o.frozen>now
    el.classList.toggle('frozen',frozen)
    el.classList.toggle('guarded',o.shield>0)
    if (o.id===hero.id) {
      let pet=el.querySelector('.follower')
      if (!pet) {
        pet=document.createElement('div')
        pet.className='follower'
        el.insertBefore(pet,el.lastChild)
      }
      replaceIcon(pet,portrait(getFarm(),o.pet),familiarIcon)
      pet.classList.toggle('charged',o.bond===100)
    }
    const tag=el.querySelector('small')
    write(tag,frozen?'冰冻 '+((o.frozen-now)/1000).toFixed(1)+'s':down?(o.aid?'救援中':'救助'):boss && o.hp<=o.max/2?'巨像激怒':label)
    const bar=el.lastChild
    bar.hidden=!friend && !enemy && o.hp===o.max || down && !o.aid
    bar.firstChild.style.width=(down?o.aid:o.hp/(friend?maxLife(getFarm().mine):o.max))*100+'%'
    if (o.wind) {
      const warn=track('wind'+o.id,'div','warning')
      tell(warn,o.wind,now,o.wind===windowCast)
    }
  }
  let windowCast
  let rally
  function showEffect(event,now) {
    const {type,text,size}=event
    sounds.play(type)
    if (type==='counter' || type==='blast') {
      const flash=make(arena,'div','impact '+type)
      impact(flash,event)
      setTimeout(()=>flash.remove(),380)
      return
    }
    if (type==='assist') {
      const pet=companions[event.pet]
      rally={until:now+1400,text:pet.name+' · '+pet.skill+' · '+pet.description}
      log(name(event.slot)+'的'+pet.name+'使出了'+pet.skill)
      for (const target of event.targets) {
        const trail=make(arena,'div','pet-trail')
        linkPet(trail,event,target)
        setTimeout(()=>trail.remove(),580)
      }
      return
    }
    const e=make(arena,'div','mine-fx '+type,text)
    if (type==='heal') e.prepend(techniqueIcon(7))
    if (type==='shatter') e.prepend(techniqueIcon(6))
    if (size) {
      e.style.width=e.style.height=(2*size)+'%'
    }
    if (text) {
      // Float numbers beside the target. Keep the name, health and safe zone
      // under its feet clear, even when the last hit also grants loot.
      const number=type==='hit' || type==='hurt'
      const side=event.x>74?-1:1
      const x=event.x+(number?side*8:0)
      const y=event.y-(number?5:type==='shatter'?2:12)
      const margin=number?6:(e.offsetWidth+8)*50/arena.clientWidth
      position(e,{x:Math.max(margin,Math.min(100-margin,x)),y:Math.max(22,y)})
    } else position(e,event)
    setTimeout(()=>e.remove(),text?1050:470)
    if (type==='loot' || type==='heal' || type==='shatter') log(text)
  }
  function fight(now) {
    const f=getFarm()
    const danger=hero.hp && threat(cave,hero,now)
    const canDash=hero.dodge<=now && hero.energy>=dodgeCost
    windowCast=danger && danger.at-now<=perfectWindow && canDash?danger:null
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
    const guard=$('#mine-guard')
    guard.hidden=!hero.shield
    write(guard.lastChild,'护盾 '+hero.shield)
    const pet=companions[hero.pet]
    const power=petPower(hero.pet,f.pets.levels[hero.pet])
    const armored=cave.enemies.some(e=>e.shell)
    const canUse=armored || (power.heal?cave.heroes.some(h=>h.hp && (h.hp<life || h.shield<power.shield)):!!cave.enemies.length)
    const readyPet=hero.bond===100 && canUse
    const gold=hero.counter>now && cave.enemies.length>0
    replaceIcon(skills.ring,gold?4:0,techniqueIcon)
    skills.ring.classList.toggle('primed',gold)
    write(skills.ring.querySelector('b'),gold?'金铃':'鸣铃')
    replaceIcon(skills.dash,windowCast?5:3,techniqueIcon)
    skills.dash.classList.toggle('primed',!!windowCast)
    const assist=skills.assist
    replaceIcon(assist,portrait(f,hero.pet),familiarIcon)
    assist.classList.toggle('primed',readyPet)
    write(assist.querySelector('b'),pet.skill)
    assist.title=pet.name+' · '+pet.description+' · 默契 '+hero.bond+'/100'
    assist.setAttribute('aria-label',assist.title)
    gauge.style.setProperty('--bond',hero.bond+'%')
    for (const event of cave.events) showEffect(event,now)
    const ore=cave.rocks.find(r=>r.id===hero.aim)
    const cue=$('#mine-cue')
    cue.dataset.state=windowCast?'gold':danger?'danger':gold?'gold':''
    const pattern=danger && patterns[danger.shape]
    cue.classList.toggle('timing',!!danger)
    if (danger) {
      cue.style.setProperty('--timing',Math.max(0,100-(danger.at-now)*100/danger.wait)+'%')
      cue.style.setProperty('--target',canDash?(100-perfectWindow*100/danger.wait)+'%':'100%')
    }
    write(cue,!hero.hp?'等待队友靠近救援':windowCast?pattern[0]+' · 现在闪避可反击！':
      danger?pattern[0]+' · '+pattern[1]:rally?.until>now?rally.text:
      gold && armored?'按金铃破甲 · 星晶 +1':gold?'金铃 · 远程双倍 '+Math.ceil((hero.counter-now)/1000)+'s':
      gate.open?'阶梯已开 · '+pet.name+'已开梯 '+f.pets.trips[hero.pet]+' 次':ore?minerals[ore.kind]+' · '+veinEffects[ore.kind]:
      armored?(readyPet?'用'+pet.skill+'破甲 · 星晶 +1':'晶甲 · 采铜或闪避蓄金铃'):
      readyPet?pet.skill+'就绪 · '+pet.description:!cave.enemies.length?'点矿石开采，解锁阶梯':
      !hero.aim?'点击矿灵鸣铃，或采矿蓄力':pet.name+' · 默契 '+hero.bond+'/100')
    const meal=Object.keys(food).find(id=>count(f,id))
    for (const [id,btn] of Object.entries(skills)) {
      const ready=id==='dash'?hero.dodge:id==='pulse'?hero.pulse:0
      const wait=Math.max(0,ready-now)
      btn.disabled=!hero.hp || wait>0 || (id==='dash' && hero.energy<dodgeCost) ||
        (id==='pulse' && hero.energy<pulseCost) || (id==='food' && (!meal || hero.hp===life)) ||
        (id==='assist' && !readyPet) || (id==='ring' && !cave.enemies.length) || (id==='pick' && !cave.rocks.length)
      btn.classList.toggle('locked',!!hero.aim && (id==='ring' && hero.aim?.startsWith('e') || id==='pick' && hero.aim?.startsWith('r')))
      btn.dataset.wait=wait?Math.ceil(wait/1000)+'s':''
    }
    if (skills.food.dataset.meal!==(meal || '')) {
      skills.food.dataset.meal=meal || ''
      skills.food.firstChild.replaceWith(itemIcon(meal || 'bread'))
    }
    skills.food.title=meal?'食用共享'+items[meal].name+' · 生命 +'+food[meal]:'没有料理，可用药草泡茶'
  }

  function receive(data) {
    if (!active) return
    cave=data.cave
    hero=cave.heroes.find(h=>h.slot===getSlot())
    const key=cave.id+'/'+!!hero
    if (screen!==key) {
      screen=key
      rally=null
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
    companionsView()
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
  return {enter,leave,refresh,receive,keyboard,showPet:stable.open,fighting:()=>!!hero}
}
