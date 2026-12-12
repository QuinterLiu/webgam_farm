import { growth, guideDetail } from './growth.js'
import { itemIcon } from './bag.js'
import { localIcon } from './atlas.js'
import { delveIcon } from './delve-atlas.js'
import { techniqueIcon } from './technique-atlas.js'
import { familiarIcon } from './familiar-atlas.js'
import { chapters } from './story.js'

const $=selector=>document.querySelector(selector)
function add(parent,tag,cls,text) {
  const el=document.createElement(tag)
  if (cls) el.className=cls
  if (text) el.textContent=text
  parent.append(el)
  return el
}
function ranch(i) {
  const el=document.createElement('i')
  el.className='ranch r'+i
  return el
}
const icons={
  order:()=>itemIcon('carrot'),coop:()=>ranch(3),fish:()=>ranch(0),
  chest:()=>ranch(7),sprinkler:()=>ranch(6),story:()=>localIcon(0),
  mine:()=>delveIcon(7),bell:()=>techniqueIcon(0),pet:i=>familiarIcon(i??0),
  moss:()=>delveIcon(3),ice:()=>delveIcon(3),ember:()=>delveIcon(3)
}
function icon(parent,id,pet) {
  const image=icons[id](pet)
  image.setAttribute('aria-hidden','true')
  image.classList.add('goal-art')
  parent.append(image)
}

const selectors={
  post:'.local[data-npc="0"]',gear:'[data-foundry="gear"]',
  seed0:'#seeds button:nth-child(1)',seed1:'#seeds button:nth-child(2)',seed2:'#seeds button:nth-child(3)'
}
function highlight(action,scroll) {
  let nodes
  if (action?.plots) nodes=action.plots.map(index=>$('#field').children[index])
  else if (action) nodes=[selectors[action.target]?$(selectors[action.target]):document.getElementById(action.target)].filter(Boolean)
  else nodes=[]
  for (const el of document.querySelectorAll('.guide-target')) {
    if (!nodes.includes(el)) el.classList.remove('guide-target')
  }
  for (const el of nodes) el.classList.add('guide-target')
  if (scroll) nodes[0]?.scrollIntoView({block:'center',inline:'nearest'})
}

export function setupGuide({book,getFarm,now,notice,visit,wait,mine,open}) {
  let page,preview,revision,tracking,zone

  async function closeAndGo(id,{zone:where,target,pet}) {
    if (target.startsWith('step:')) return select(target.slice(5))
    if (target==='clock') return wait()
    if (target==='main' || target==='friends') return open(target)
    book.close()
    if (mine.fighting()) return
    if (target==='companion' && (zone==='farm' || zone==='mine')) {
      mine.showPet(pet)
      return
    }
    const journey={id,where,origin:zone,first:true}
    tracking=journey
    if (zone===where) follow()
    else if (!await visit(where) && tracking===journey && journey.first) tracking=null
  }

  // Mark controls only after the server confirms the new location. Recompute
  // targets when another player harvests a plot or completes the delivery.
  function follow() {
    if (!tracking) return
    const {id,where,origin,first}=tracking
    // The local clock and other farmers can refresh the old scene in transit.
    if (first && zone===origin && where!==origin) return
    const f=getFarm()
    const {action}=guideDetail(f,id,now())
    if (zone!==where || !action || action.zone!==zone || action.target.startsWith('step:') || mine.fighting()) {
      tracking=null
      highlight(null)
      return
    }
    if (action.target==='companion') {
      tracking=null
      mine.showPet(action.pet)
      return
    }
    const moved=tracking.target!==action.target
    if (first || moved) {
      tracking.first=false
      tracking.target=action.target
      const prompt=action.plots?'按金框操作地块':action.target==='deliver'?'作物已齐，点「交付订单」':action.label
      notice(prompt)
    }
    highlight(action,first || moved)
  }

  function select(id) {
    preview=id===growth(getFarm()).current?null:id
    draw()
    book.scrollTop=0
  }

  function draw() {
    const f=getFarm(), time=now()
    const {steps,current,total}=growth(f)
    const id=preview || current
    const step=steps.find(s=>s.id===id)
    const index=steps.indexOf(step)
    const storyLeft=f.main.length<chapters.length
    const detail=step?guideDetail(f,id,time):{
      text:storyLeft?'农场和矿洞已步入正轨。回到镇上，继续追查钟楼的秘密。':'回到镇上，翻阅居民的行程和喜好，解锁每个人的羁绊故事。',
      gain:'十二个目标已全部完成',needs:[],
      action:storyLeft?{target:'main',label:'继续主线'}:{target:'friends',label:'查看居民'}
    }
    // Time-dependent hints change at harvest, egg readiness and NPC shifts.
    // Keep the focused button intact while only the countdown is changing.
    const fighting=mine.fighting()
    const key=JSON.stringify([total,current,id,steps.map(s=>s.done),detail,fighting])
    if (key!==revision) {
      revision=key
      const active=book.contains(document.activeElement)?document.activeElement.dataset:null
      const scroll=book.scrollTop
      page.replaceChildren()
      const row=add(page,'div','guide-head')
      add(row,'strong','','成长路线')
      const progress=add(row,'progress')
      progress.max=steps.length
      progress.value=total
      progress.setAttribute('aria-label','全队成长进度')
      add(row,'b','','全队 '+total+' / '+steps.length)
      const card=add(page,'section','guide-card')
      card.id='guide-current'
      card.setAttribute('aria-live','polite')
      const heading=add(card,'div','guide-title')
      icon(heading,id || 'chest',detail.pet)
      const title=add(heading,'div')
      const caption=!step?'全队达成':step.done?'已完成':preview?'目标预览':'下一步'
      add(title,'small','',caption+(step?' · '+String(index+1).padStart(2,'0'):''))
      add(title,'strong','',step?.title || '湖畔生活家')
      if (preview) {
        const back=add(heading,'button','guide-resume',current?'回到当前':'返回总览')
        back.onclick=()=>select(null)
      }
      add(card,'p','',detail.text)
      if (detail.needs.length) {
        const needs=add(card,'div','goal-needs')
        for (const {label,have,need} of detail.needs) {
          const chip=add(needs,'b',have>=need?'met':'',label+' '+have+'/'+need)
          if (have>=need) chip.prepend('✓ ')
        }
      }
      if (detail.until) add(card,'small','guide-timer')
      add(card,'div','goal-gain',(step?.done?'达成效果　':'')+detail.gain)
      if (detail.action) {
        const go=add(card,'button','guide-go',fighting?'收起手记 · 战斗仍在进行':detail.action.label+'　›')
        go.dataset.go=detail.action.target
        go.onclick=()=>fighting?book.close():closeAndGo(id,detail.action)
      }
      const label=add(page,'div','guide-index')
      add(label,'b','','全部目标')
      add(label,'small','','按推荐顺序排列，也可自由选做')
      const list=add(page,'div','guide-steps')
      steps.forEach((s,i)=>{
        const b=add(list,'button',s.done?'complete':'')
        b.dataset.step=s.id
        b.setAttribute('aria-pressed',id===s.id)
        if (s.id===current) b.setAttribute('aria-current','step')
        add(b,'small','',s.done?'✓':String(i+1).padStart(2,'0'))
        icon(b,s.id,s.id==='pet'?detail.pet:null)
        add(b,'b','',s.title)
        b.onclick=()=>select(s.id)
      })
      if (active?.step) page.querySelector('[data-step="'+active.step+'"]')?.focus({preventScroll:true})
      else if (active?.go) page.querySelector('[data-go]')?.focus({preventScroll:true})
      book.scrollTop=scroll
    }
    if (detail.until) {
      const timer=page.querySelector('.guide-timer')
      const text='距收蛋约 '+Math.ceil((detail.until-time)/1000)+' 秒'
      if (timer.textContent!==text) timer.textContent=text
    }
  }
  function show() {
    tracking=null
    highlight(null)
    preview=revision=null
    page=add(book,'section')
    page.id='guide'
    draw()
  }
  function tick(place) {
    zone=place
    if (tracking) follow()
    if (book.open && page?.isConnected) draw()
  }
  return {show,tick}
}
