import { companions, petGoal, petPower } from './companions.js'
import { familiarIcon } from './familiar-atlas.js'
import { itemIcon } from './bag.js'
import { items } from './items.js'
import { delveIcon } from './delve-atlas.js'

function add(parent,tag,cls,text) {
  const el=document.createElement(tag)
  if (cls) el.className=cls
  if (text) el.textContent=text
  parent.append(el)
  return el
}

function effect(id,level) {
  const p=petPower(id,level)
  if (id===0) return '全队回复 '+p.heal+' 生命'+(p.shield?'，护盾补至 '+p.shield:'')
  if (id===1) return '冻结矿灵 '+p.freeze/1000+' 秒并打断蓄力'+(p.energy?'，全队恢复 '+p.energy+' 精力':'')
  return '所有矿灵受到 '+p.damage+' 点伤害'+(p.follow?'，再对最近一只追加 '+p.follow+' 点伤害':'')
}

export function setupCompanions({getFarm,act,getPet,selectPet,bag}) {
  const dialog=add(document.body,'dialog')
  dialog.id='companions'
  dialog.setAttribute('aria-label','伙伴小屋')
  const header=add(dialog,'div','pet-bar')
  add(header,'strong',null,'伙伴小屋')
  add(header,'small',null,'共享养成 · 各自选伴')
  const close=add(header,'button',null,'返回')
  close.onclick=()=>dialog.close()
  const nav=add(dialog,'div','pet-roster')
  const detail=add(dialog,'div','pet-detail')
  const status=add(dialog,'small','pet-status')
  status.setAttribute('role','status')
  const guide=add(dialog,'details','pet-help')
  add(guide,'summary',null,'怎样使用伙伴技能？')
  add(guide,'p',null,'入矿自带 40 默契，鸣铃命中 +10，击碎矿石 +25，完美闪避 +40。攒满 100 后按 R 或点伙伴头像释放技能。默契各自积累，进入下一层时保留。')
  add(guide,'p',null,'带伙伴下矿，打败矿灵并采够矿石就能开启下层阶梯。同层出战多只同种伙伴只计一次。回营地或农场后，用共享材料喂养升级。')
  let focus=0, revision, pending=false
  const roster=companions.map((pet,id)=>{
    const b=add(nav,'button')
    b.dataset.pet=id
    b.onclick=()=>{
      focus=id
      status.textContent=''
      refresh()
    }
    return b
  })

  function open(id) {
    const farm=getFarm()
    if (!farm?.pets) return
    focus=Number.isInteger(id) && companions[id]?id:getPet()
    if (!companions[focus]) focus=0
    status.textContent=''
    revision=null
    guide.open=false
    refresh(true)
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop=0
  }

  async function raise(id,index) {
    if (pending) return
    pending=true
    status.textContent='正在准备…'
    refresh()
    try {
      const ok=await act('pet',{id,index})
      const name=companions[id].name
      status.textContent=ok ? [name+'加入了农场，点「带它出战」一起下矿。',name+'学会了更强的'+companions[id].skill+'！',name+'长大了，解锁新外形和额外技能效果！'][index] : '未能完成，请检查材料和伙伴进度。'
    } finally {
      pending=false
      refresh()
    }
  }

  function rewards(goal,level) {
    const row=add(detail,'div','pet-goal')
    add(row,'b',null,['邀请到农场','喂养至 2 级','喂养至 3 级 · 新外形'][level])
    if (goal.need) {
      const label=add(row,'small',goal.trips>=goal.need?'met':'','随队开梯 '+Math.min(goal.trips,goal.need)+'/'+goal.need)
      const marks=add(label,'span','pet-marks')
      for (let j=0;j<goal.need;j++) add(marks,'span',j<goal.trips?'lit':'')
    }
    const tray=add(detail,'div','pet-food')
    for (const {key,have,name,cost} of goal.supplies) {
      const crystal=key==='shards'
      const recipe=items[key]?.ingredients
      const btn=add(tray,'button',have>=cost?'met':'short')
      btn.dataset.item=key
      btn.append(crystal?delveIcon(6):itemIcon(key))
      const label=add(btn,'div')
      add(label,'b',null,name+' '+have+'/'+cost)
      add(label,'small',null,crystal?'开采星晶矿':recipe?'查看配方 ›':items[key].crop!==undefined?'农场种植 ›':'查看来源 ›')
      if (crystal) btn.onclick=()=>{status.textContent='开采蓝色星晶矿或击退守护巨像可获得星晶。'}
      else btn.onclick=()=>bag?.open(recipe?'craft':'bag',key)
    }
  }

  function refresh(initial=false) {
    if (!dialog.open && !initial) return
    const farm=getFarm()
    if (!farm?.pets) return
    const active=getPet()
    const {levels,trips}=farm.pets
    const pet=companions[focus], level=levels[focus]
    const goal=petGoal(farm,focus)
    // Ignore unrelated changes such as crops sold or harvested by another player.
    const ready=companions.map((_,i)=>!!petGoal(farm,i)?.ready)
    const key=JSON.stringify([focus,active,levels,trips,goal,pending,ready])
    if (key===revision) return
    revision=key
    roster.forEach((b,id)=>{
      const state=levels[id]
      b.disabled=pending
      b.setAttribute('aria-pressed',id===focus)
      b.classList.toggle('has-post',ready[id])
      if (b.dataset.state===state+'-'+active) return
      b.dataset.state=state+'-'+active
      b.replaceChildren(familiarIcon(id+(state===3?3:0)))
      const label=add(b,'div')
      add(label,'b',null,companions[id].name)
      add(label,'small',null,!state?'待邀请':active===id?'出战中':state+' 级')
    })

    detail.replaceChildren()
    const bio=add(detail,'div','pet-bio')
    const portrait=add(bio,'div','pet-portrait')
    portrait.style.backgroundImage='var(--art-mine-'+pet.habitat+')'
    portrait.append(familiarIcon(focus+(level===3?3:0)))
    const info=add(bio,'div')
    const title=add(info,'div','pet-title')
    add(title,'strong',null,pet.name)
    add(title,'b',null,level?level+' 级':'待邀请')
    add(info,'b','pet-skill',pet.skill+' · '+pet.description)
    add(info,'div',null,effect(focus,level || 1))
    add(detail,'p','pet-note',pet.notes[level])
    if (goal) {
      if (level) {
        const next=add(detail,'small','pet-next','下一级　'+effect(focus,level+1))
        if (level===2) next.prepend(familiarIcon(focus+3))
      }
      rewards(goal,level)
    } else {
      add(detail,'p','pet-mature','已长大 · 一起开启了 '+trips[focus]+' 次阶梯')
    }
    const actions=add(detail,'div','pet-actions')
    if (level) {
      const pick=add(actions,'button','',active===focus?'正在出战':'带它出战')
      pick.dataset.op='select'
      pick.disabled=pending || active===focus
      pick.onclick=()=>{
        selectPet(focus)
        status.textContent=pet.name+'将陪你一起下矿。'
        refresh()
      }
    }
    if (goal) {
      const feed=add(actions,'button','pet-feed',level?'喂养升级':'邀请'+pet.name)
      feed.dataset.op='raise'
      feed.disabled=pending || !goal.ready
      feed.onclick=()=>raise(focus,level)
    }
  }
  return {open,refresh}
}
