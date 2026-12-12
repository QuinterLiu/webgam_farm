import { items, change, count } from './public/items.js'
import { bounds, caverns, closest, distance, dodgeCost, food, maxLife, pulseCost } from './public/mine-rules.js'

// Ephemeral floor simulation. Only ore, defeats, upgrades and resolved floors
// belong to the farm snapshot. Clients submit intent, never hits or drops.
export function emptyCave() {
  return {id:0,level:0,heroes:[],events:[],seq:0,summary:null}
}

function emit(cave, point, type, text, size=0) {
  cave.events.push({seq:++cave.seq,x:point.x,y:point.y,type,text,size})
  if (cave.events.length>24) cave.events.shift()
}

function reset(cave, result) {
  const {id,seq,level,found} = cave
  for (const k of Object.keys(cave)) delete cave[k]
  Object.assign(cave,emptyCave(),{id:id+1,seq,summary:{result,level,found}})
}

function place(slot) {
  return {x:[44,56,32,68][slot],y:77}
}
function addHero(cave,farm,slot,now) {
  cave.heroes.push({
    slot,id:'h'+slot,...place(slot),hp:maxLife(farm.mine),energy:100,immune:now+2000,
    next:0,pulse:0,dodge:0,dx:0,dy:-1,aim:null,goal:null,aid:0
  })
}

function floor(cave,level,now) {
  cave.id++
  cave.level = level
  cave.last = now
  cave.events = []
  cave.broken = 0
  cave.gate = {id:'gate',x:50,y:31,open:false}
  cave.rocks = []
  cave.enemies = []
  const boss = level%5===0
  cave.need = boss ? 1 : 2
  const tier = Math.floor((level-1)/5)
  function rand(n) {
    cave.seed = (Math.imul(cave.seed,1664525)+1013904223)>>>0
    return Math.floor(cave.seed/4294967296*n)
  }
  function shuffle(array) {
    for (let i=array.length-1;i>0;i--) {
      const j=rand(i+1)
      ;[array[i],array[j]]=[array[j],array[i]]
    }
    return array
  }
  // Keep the entrance, bottom spawn line and centre lane clear.
  const pads = shuffle([[13,38],[87,38],[12,60],[88,60],[22,76],[78,76],[35,53],[65,53]])
  const ores = shuffle(boss ? [2,2,1,0] : [0,1,1,2,0,2].slice(0,5+level%2))
  ores.forEach((kind,i)=>{
    const [x,y] = pads[i]
    const hp = [2,3,4][kind]+tier
    cave.rocks.push({id:'r'+i,kind,x:x+rand(5)-2,y:y+rand(5)-2,hp,max:hp})
  })
  const spots = [[26,39],[74,39],[50,55],[50,40]]
  function spirit(kind,[x,y],i) {
    const hp = [10,8,15,42][kind]+Math.floor((level-1)*.8)+(kind===3?tier*16:0)
    cave.enemies.push({
      id:'e'+i,kind,x,y,hp,max:hp,next:now+1800+i*370,wind:null,stun:0
    })
  }
  if (boss) {
    spirit(3,[50,43],0)
    for (let i=0;i<tier;i++) spirit((i+tier)%3,spots[i],i+1)
  } else {
    const num = Math.min(4,2+tier+(level%5===4?1:0))
    for (let i=0;i<num;i++) spirit((level-1+i)%3,spots[i],i)
  }
}

function stop(hero) {
  hero.goal=null
  hero.aim=null
}
export function withdraw(cave,slot) {
  if (!cave.level) return
  cave.heroes = cave.heroes.filter(h=>h.slot!==slot)
  if (!cave.heroes.some(h=>h.hp)) reset(cave,cave.heroes.length ? 'down' : 'leave')
}
const clamp = (n,min,max) => Math.min(max,Math.max(min,n))
function translate(point,x,y) {
  point.x=clamp(x,bounds.left,bounds.right)
  point.y=clamp(y,bounds.top,bounds.bottom)
}
function towards(point,to,step) {
  const d=distance(to,point)
  if (d<.001) return
  const dx=(to.x-point.x)/d, dy=(to.y-point.y)/d
  if ('dx' in point) Object.assign(point,{dx,dy})
  translate(point,point.x+dx*Math.min(step,d),point.y+dy*Math.min(step,d))
}
function target(cave,id) {
  if (id==='gate' && cave.gate.open) return cave.gate
  return cave.rocks.find(r=>r.id===id && r.hp) || cave.enemies.find(e=>e.id===id && e.hp)
    || cave.heroes.find(h=>h.id===id && !h.hp)
}

function hit(cave,farm,enemy,amount,now,stun=false) {
  const damage=Math.min(enemy.hp,amount)
  enemy.hp-=damage
  emit(cave,enemy,'hit','−'+damage)
  if (stun && enemy.kind!==3) {
    enemy.wind=null
    enemy.stun=now+1000
  }
  if (enemy.hp) return
  const boss=enemy.kind===3
  const coins=boss ? 30 : 4+enemy.kind
  farm.mine.slain++
  cave.found.slain++
  farm.coins+=coins
  cave.found.coins+=coins
  if (boss) {
    farm.mine.cores++
    farm.mine.shards+=5
    cave.found.shards+=5
    change(farm,'pearl',1)
  }
  emit(cave,enemy,'loot',boss?'星晶 +5 · 珍珠 +1 · 30 金':'金币 +'+coins)
}

function mineRock(cave,farm,rock) {
  rock.hp=Math.max(0,rock.hp-1-farm.mine.pick)
  if (rock.hp) return emit(cave,rock,'chip','')
  const qty=2
  cave.broken++
  farm.mine.rocks++
  const key=['stone','ore','shards'][rock.kind]
  if (rock.kind===2) farm.mine.shards+=qty
  else change(farm,key,qty)
  cave.found[key]+=qty
  emit(cave,rock,'loot',(rock.kind===2?'星晶':items[key].name)+' +'+qty)
}

function checkGate(cave,farm) {
  cave.enemies=cave.enemies.filter(e=>e.hp)
  cave.rocks=cave.rocks.filter(r=>r.hp)
  if (cave.gate.open || cave.broken<cave.need || cave.enemies.length) return
  cave.gate.open=true
  farm.mine.best=Math.max(farm.mine.best,cave.level)
  if (cave.level===15) {
    farm.mine.clears++
    farm.coins+=100
    cave.found.coins+=100
  }
  emit(cave,cave.gate,'loot',cave.level===15?'通关 · +100 金':'下层已开启')
}

// Mutate private copies only. Return true when a durable farm write is needed.
export function mineCommand(cave,farm,slot,cmd,now) {
  const {op,id} = cmd
  if (id!==cave.id) throw Error('矿层已变动，请重新选择')
  const hero=cave.heroes.find(h=>h.slot===slot)
  if (op==='enter') {
    if (hero) throw Error('已经在矿道中')
    if (!cave.level) {
      const level=cmd.level
      if (!caverns.some(c=>c.start===level) || level>farm.mine.best+1) throw Error('升降梯尚未解锁')
      cave.seed=Math.floor(Math.random()*4294967296)
      cave.found={stone:0,ore:0,shards:0,slain:0,coins:0}
      cave.summary=null
      floor(cave,level,now)
    }
    addHero(cave,farm,slot,now)
    return false
  }
  if (!hero) throw Error('请先进入矿道')
  if (op==='leave') {
    withdraw(cave,slot)
    return false
  }
  if (!hero.hp) throw Error('等待队友救助或返回营地')
  if (op==='go') {
    if (![cmd.x,cmd.y].every(Number.isFinite)) throw Error('请选择落脚点')
    hero.goal={}
    translate(hero.goal,cmd.x,cmd.y)
    hero.aim=null
  } else if (op==='aim') {
    const choice=target(cave,cmd.target)
    if (!choice) throw Error('目标已离开')
    hero.goal=null
    hero.aim=choice.id
  } else if (op==='stop') {
    stop(hero)
  } else if (op==='dash') {
    if (hero.energy<dodgeCost || hero.dodge>now) throw Error('闪避还未准备好')
    const enemy=closest(hero,cave.enemies)
    if (Number.isFinite(cmd.x) && Number.isFinite(cmd.y) && Math.hypot(cmd.x,cmd.y)>.01) {
      const angle=Math.atan2(cmd.y,cmd.x)
      hero.dx=Math.cos(angle)
      hero.dy=Math.sin(angle)
    } else if (enemy && distance(hero,enemy)>.01) {
      hero.dx=(hero.x-enemy.x)/distance(hero,enemy)
      hero.dy=(hero.y-enemy.y)/distance(hero,enemy)
    }
    stop(hero)
    emit(cave,hero,'dash','')
    translate(hero,hero.x+15*hero.dx,hero.y+15*hero.dy)
    hero.energy-=dodgeCost
    hero.immune=now+750
    hero.dodge=now+1300
  } else if (op==='pulse') {
    if (hero.energy<pulseCost || hero.pulse>now) throw Error('震波还未准备好')
    hero.energy-=pulseCost
    hero.pulse=now+3500
    emit(cave,hero,'pulse','',23)
    const victims=cave.enemies.filter(e=>distance(e,hero)<=23)
    for (const e of victims) hit(cave,farm,e,9+farm.mine.bell*2,now,true)
    checkGate(cave,farm)
    return victims.some(e=>!e.hp)
  } else if (op==='food') {
    if (hero.hp===maxLife(farm.mine)) throw Error('生命已满')
    const key=Object.keys(food).find(k=>count(farm,k))
    if (!key) throw Error('暂无料理，可制作药草茶或面包')
    change(farm,key,-1)
    const add=Math.min(maxLife(farm.mine)-hero.hp,food[key])
    hero.hp+=add
    emit(cave,hero,'heal',items[key].name+' +'+add)
    return true
  } else throw Error('未知矿洞操作')
  return false
}
