import { petPower, companions } from './public/companions.js'
import { cast, inDanger, threat, perfectWindow } from './public/hazards.js'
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
function addHero(cave,farm,slot,now,pet) {
  if (cave.away[slot]) {
    // The same slot keeps its charge, location, health and cooldowns. Changing
    // the selected pet in camp cannot reset any expedition resource.
    cave.away[slot].pet=pet
    cave.heroes.push(cave.away[slot])
    delete cave.away[slot]
    return
  }
  cave.heroes.push({
    slot,pet,id:'h'+slot,...place(slot),hp:maxLife(farm.mine),energy:100,immune:now+2000,
    next:0,pulse:0,dodge:0,counter:0,shield:0,bond:40,dx:0,dy:-1,aim:null,goal:null,aid:0
  })
}

function floor(cave,level,now) {
  cave.id++
  cave.level = level
  cave.last = now
  cave.events = []
  cave.away = {}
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
    const hp = [10,8,15,42+Math.max(0,cave.heroes.length-1)*(20+8*tier)][kind]+Math.floor((level-1)*.8)+(kind===3?tier*16:0)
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
    // Put a visible crystal shell on one spirit just before each boss.
    if (level%5>=3) cave.enemies[rand(num)].shell=3
  }
}

function stop(hero) {
  hero.goal=null
  hero.aim=null
}
export function withdraw(cave,slot) {
  if (!cave.level) return
  const h=cave.heroes.find(h=>h.slot===slot)
  if (!h) return
  stop(h)
  cave.away[slot]=h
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

// Only active shatters preserve the crystal. Mark the shell spent before
// processing a second hero's action, even if the spirit survives the hit.
function shatter(cave,farm,enemy) {
  if (!enemy.shell) return false
  enemy.shell=0
  farm.mine.shards++
  cave.found.shards++
  emit(cave,enemy,'shatter','破甲 · 星晶 +1')
  return true
}

function hit(cave,farm,enemy,amount,now,stun=false) {
  if (enemy.shell) {
    enemy.shell--
    amount=1
  }
  const damage=Math.min(enemy.hp,amount)
  enemy.hp-=damage
  emit(cave,enemy,'hit','−'+damage)
  if (stun && enemy.kind!==3) {
    enemy.wind=null
    enemy.stun=Math.max(enemy.stun,now+1000)
  }
  if (enemy.hp) return
  const boss=enemy.kind===3
  // Enemy IDs are stable within a floor. Remember frontier payouts immediately
  // so retreating before opening the stairs cannot restore a first-kill prize.
  const first = cave.level > farm.mine.best && !farm.mine.paid?.includes(enemy.id)
  if (first) (farm.mine.paid ??= []).push(enemy.id)
  const coins = first ? (boss ? 30 : 4+enemy.kind) : (boss ? 6 : 1)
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
  emit(cave,enemy,'loot',boss?'星晶 +5 · 珍珠 +1 · '+coins+' 金':'金币 +'+coins)
}

function mineRock(cave,farm,rock,hero,now) {
  rock.hp=Math.max(0,rock.hp-1-farm.mine.pick)
  if (rock.hp) return emit(cave,rock,'chip','')
  const qty=2
  cave.broken++
  hero.bond=Math.min(100,hero.bond+25)
  if (rock.kind===0) {
    hero.shield=Math.min(8,hero.shield+4)
  } else if (rock.kind===1) {
    hero.counter=now+4500
    hero.next=now
  } else {
    hero.pulse=0
    hero.energy=Math.min(100,hero.energy+25)
  }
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
  for (const pet of new Set(cave.heroes.map(h=>h.pet))) farm.pets.trips[pet]++
  if (cave.level > farm.mine.best) {
    farm.mine.best=cave.level
    delete farm.mine.paid
  }
  if (cave.level===15) {
    const prize=farm.mine.clears ? 20 : 100
    farm.mine.clears++
    farm.coins+=prize
    cave.found.coins+=prize
    emit(cave,cave.gate,'loot','通关 · +'+prize+' 金')
  } else emit(cave,cave.gate,'loot','下层已开启')
}

// Mutate private copies only. Return true when a durable farm write is needed.
export function mineCommand(cave,farm,slot,cmd,now) {
  const {op,id} = cmd
  if (id!==cave.id) throw Error('矿层已变动，请重新选择')
  const hero=cave.heroes.find(h=>h.slot===slot)
  if (op==='enter') {
    if (hero) throw Error('已经在矿道中')
    const pet=cmd.pet===undefined?0:cmd.pet
    if (!Number.isInteger(pet) || !farm.pets.levels[pet]) throw Error('请先邀请这位伙伴')
    if (!cave.level) {
      const level=cmd.level
      if (!caverns.some(c=>c.start===level) || level>farm.mine.best+1) throw Error('升降梯尚未解锁')
      cave.seed=Math.floor(Math.random()*4294967296)
      cave.found={stone:0,ore:0,shards:0,slain:0,coins:0}
      cave.summary=null
      floor(cave,level,now)
    }
    addHero(cave,farm,slot,now,pet)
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
    const w=threat(cave,hero,now)
    if (w && w.at-now<=perfectWindow) {
      hero.counter=now+4500
      hero.next=now
      hero.bond=Math.min(100,hero.bond+40)
      emit(cave,hero,'perfect','完美闪避')
    }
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
  } else if (op==='assist') {
    return assist(cave,farm,hero,now)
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

function assist(cave,farm,hero,now) {
  if (hero.bond<100) throw Error('默契未满，鸣铃、采矿或完美闪避可积累')
  const power=petPower(hero.pet,farm.pets.levels[hero.pet])
  const team=cave.heroes.filter(h=>h.hp)
  const before=cave.enemies.length
  const elite=cave.enemies.find(e=>e.shell)
  if (!power.heal && !before) throw Error('本层已无矿灵')
  const cap=maxLife(farm.mine)
  if (power.heal && !elite && !team.some(h=>h.hp<cap || h.shield<power.shield)) throw Error('队伍状态良好')
  // Capture the targets before a final blow removes a spirit from the floor.
  const targets=(power.heal?team:cave.enemies).map(({x,y})=>({x,y}))
  if (elite) shatter(cave,farm,elite)
  if (power.heal) {
    for (const h of team) {
      const amount=Math.min(cap-h.hp,power.heal)
      const guard=Math.max(0,power.shield-h.shield)
      h.hp+=amount
      h.shield+=guard
      if (amount || guard) emit(cave,h,'heal',[amount && '生命 +'+amount,guard && '护盾 +'+guard].filter(Boolean).join(' · '))
    }
  } else if (power.freeze) {
    for (const e of cave.enemies) {
      e.wind=null
      e.stun=Math.max(e.stun,now+power.freeze)
      e.frozen=e.stun
    }
    for (const h of team) h.energy=Math.min(100,h.energy+power.energy)
  } else {
    for (const e of cave.enemies) hit(cave,farm,e,power.damage,now)
    if (power.follow) {
      const next=closest(hero,cave.enemies.filter(e=>e.hp))
      if (next) hit(cave,farm,next,power.follow,now)
    }
  }
  hero.bond=0
  emit(cave,hero,'assist',companions[hero.pet].skill)
  Object.assign(cave.events.at(-1),{pet:hero.pet,targets,slot:hero.slot})
  checkGate(cave,farm)
  return !!elite || cave.enemies.length<before
}

function enemyTurn(cave,e,now,dt) {
  if (e.stun>now) return
  // The cast location freezes when the warning appears. Movement and dashes
  // really evade damage, even when a different player drew the creature.
  if (e.wind) {
    const w=e.wind
    if (w.at>now) return
    e.wind=null
    e.next=now+[1700,2100,1650,1200][e.kind]
    if (e.kind===0 || e.kind===2) translate(e,w.x,w.y)
    emit(cave,w,'blast','',w.size)
    cave.events.at(-1).shape=w
    for (const h of cave.heroes) {
      if (!h.hp || h.immune>now || !inDanger(w,h)) continue
      const incoming=[4,3,6,9][e.kind]+Math.floor(cave.level/5)
      const blocked=Math.min(h.shield,incoming)
      const damage=Math.min(h.hp,incoming-blocked)
      h.shield-=blocked
      h.hp-=damage
      h.immune=now+500
      if (damage) emit(cave,h,'hurt','−'+damage)
      else emit(cave,h,'guard','格挡')
      if (!h.hp) {
        stop(h)
        emit(cave,h,'help','倒地')
      }
    }
    return
  }
  const prey=closest(e,cave.heroes.filter(h=>h.hp))
  if (!prey) return
  const reach=[9,28,14,20][e.kind]
  if (distance(e,prey)>reach) {
    towards(e,prey,[6.5,9,5.5,7][e.kind]*dt)
  } else if (now>=e.next) {
    e.wind=cast(e,prey,cave.level,now)
  }
}

function descend(cave,farm,now) {
  if (cave.level===15) return reset(cave,'win')
  const full=cave.level%5===0
  for (const h of cave.heroes) {
    stop(h)
    Object.assign(h,place(h.slot),{energy:100,immune:now+2000,next:0,pulse:0,dodge:0,counter:0,shield:0,aid:0,
      hp:full?maxLife(farm.mine):Math.min(maxLife(farm.mine),h.hp+8)})
  }
  floor(cave,cave.level+1,now)
}

export function stepCave(cave,farm,now) {
  if (!cave.level || now<=cave.last) return false
  const dt=Math.min(.2,(now-cave.last)/1000)
  cave.last=now
  let save=false
  for (const h of cave.heroes) {
    if (!h.hp) continue
    h.energy=Math.min(100,h.energy+dt*8)
    if (h.goal) {
      towards(h,h.goal,32*dt)
      if (distance(h,h.goal)<.01) stop(h)
      continue
    }
    if (!h.aim) continue
    const t=target(cave,h.aim)
    if (!t) {
      stop(h)
      continue
    }
    const enemy=t.id.startsWith('e')
    const empowered=enemy && h.counter>now
    if (distance(h,t)>(empowered?34:enemy?12:7)) {
      towards(h,t,32*dt)
      continue
    }
    if (t===cave.gate) {
      descend(cave,farm,now)
      return save
    }
    if (t.id.startsWith('h')) {
      t.aid+=dt
      if (t.aid>=.99) {
        t.hp=Math.ceil(maxLife(farm.mine)/2)
        t.immune=now+2500
        t.aid=0
        stop(h)
        emit(cave,t,'heal','救起 +'+t.hp)
      }
      continue
    }
    if (h.next>now) continue
    h.next=now+(enemy ? 550 : 420)
    emit(cave,h,enemy?'ring':'swing','',enemy?12:0)
    if (enemy) {
      h.bond=Math.min(100,h.bond+10)
      if (empowered) {
        if (shatter(cave,farm,t)) save=true
        h.counter=0
        emit(cave,h,'counter','')
        cave.events.at(-1).to={x:t.x,y:t.y}
      }
      hit(cave,farm,t,(5+2*farm.mine.bell)*(empowered?2:1),now,empowered)
    } else mineRock(cave,farm,t,h,now)
    if (!t.hp) {
      stop(h)
      save=true
    }
  }
  checkGate(cave,farm)
  for (const e of cave.enemies) enemyTurn(cave,e,now,dt)
  if (!cave.heroes.some(h=>h.hp)) reset(cave,'down')
  return save
}
