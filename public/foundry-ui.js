import { techniqueIcon } from './technique-atlas.js'
import { delveIcon } from './delve-atlas.js'
import { equipment, upgrades, errands } from './foundry.js'
import { items, count } from './items.js'
import { itemIcon } from './bag.js'
import { localIcon } from './atlas.js'
import { npcs } from './story.js'
import { minerals, veinEffects, caverns, pulseCost, dodgeCost, food } from './mine-rules.js'

function add(parent, tag, text, css) {
  const el = document.createElement(tag)
  if (css) el.className = css
  if (text) el.textContent = text
  parent.append(el)
  return el
}

function button(parent, text, handler) {
  const el = add(parent,'button',text)
  el.type = 'button'
  el.onclick = handler
  return el
}

const tabs = { gear:'装备', errands:'委托', guide:'矿洞指南' }
const controls = [
  ['走位','WASD','点地面移动。扑跳、声弹和落岩要离开圆圈。遇到地鸣躲进内圈或退远，遇到十字裂隙走斜角，躲冲刺则向侧面走。'],
  ['鸣铃 / 采矿','空格 / E','点矿灵或矿石，自动走近并持续鸣铃或采矿。空格和 E 可就近锁定。击碎不同矿石会获得以下效果。',[0,1]],
  ['闪避 / 金铃','Shift','消耗 '+dodgeCost+' 精力，短暂无敌。危险区变金时闪避会获得金铃。4.5 秒内下一击距离更远，伤害翻倍，还能打断普通矿灵。',[5,4]],
  ['晶甲','金铃 / 伙伴','首领前两层有一只带三层晶甲的矿灵，普通鸣铃和震波一次只能打掉一层，造成 1 点伤害。用金铃或伙伴技能直接击碎，另得 1 星晶。金铃会优先锁定它。',[6]],
  ['震波','Q','消耗 '+pulseCost+' 精力，震慑周围的普通矿灵。精力自动恢复。',[2]],
  ['伙伴','R','入矿带 40 默契，鸣铃命中 +10，采完一处矿 +25，完美闪避 +40。攒满 100 点亮伙伴技能。进下一层保留默契。'],
  ['补给 / 救援','F','吃共享背包里的料理回血。点倒下的队友可救援。全员倒下会回营地，保留掉落。']
]

export function setupFoundry({getFarm,act}) {
  const dialog = add(document.body,'dialog')
  dialog.id = 'foundry'
  dialog.setAttribute('aria-label','矿工营地')
  const top = add(dialog,'div',null,'camp-top')
  add(top,'strong','矿工营地')
  const balance = add(top,'b')
  button(top,'返回',()=>dialog.close())
  const nav = add(dialog,'div',null,'camp-tabs')
  const page = add(dialog,'div',null,'camp-panel')
  const status = add(dialog,'div',null,'camp-status')
  status.setAttribute('role','status')

  let tab, selected, revision, pending = false
  const switches = {}
  for (const [id,name] of Object.entries(tabs)) switches[id] = button(nav,name,()=>open(id))

  function open(id='gear') {
    const mine = getFarm()?.mine
    if (!mine) return
    if (!dialog.open) dialog.showModal()
    tab = typeof id==='string' && Object.hasOwn(tabs,id) ? id : 'gear'
    selected = Math.min(mine.errands,errands.length-1)
    status.textContent = ''
    revision = null
    dialog.scrollTop = 0
    refresh()
  }

  async function submit(op,id,index,success) {
    if (pending) return
    pending = true
    status.textContent = '正在结算…'
    refresh()
    try {
      const ok = await act('foundry',{op,id,index})
      status.textContent = ok ? success : '未完成，请检查当前进度和共享库存。'
    } finally {
      pending = false
      refresh()
    }
  }

  function cost(parent,label,have,need) {
    const el = add(parent,'span',label+' '+have+'/'+need)
    el.className = have>=need ? 'met' : 'short'
  }

  function gear(farm) {
    const {mine} = farm
    for (const [id,spec] of Object.entries(equipment)) {
      const level = mine[id]
      const row = add(page,'div',null,'camp-gear')
      row.append(id==='bell'?techniqueIcon(0):id==='pick'?techniqueIcon(1):itemIcon(spec.icon))
      const detail = add(row,'div')
      const head = add(detail,'div',null,'camp-name')
      add(head,'strong',spec.name)
      const pips = add(head,'b',level+' 级')
      pips.title = '最高 '+upgrades.length+' 级'
      const value = level*spec.step
      const price = upgrades[level]
      add(detail,'small',spec.stat+' +'+value+(price?' → +'+(value+spec.step):''))
      const btn = button(row,price?'升级':'满级',()=>submit('upgrade',id,level,spec.name+'已升到 '+(level+1)+' 级，全队共享。'))
      btn.dataset.id = id
      btn.setAttribute('aria-label',spec.name+(price?'升级':'已满级'))
      if (!price) {
        btn.disabled = true
        continue
      }
      const held = count(farm,spec.material)
      const costs = add(row,'div',null,'camp-costs')
      cost(costs,'星晶',mine.shards,price.shards)
      cost(costs,items[spec.material].name,held,price.material)
      cost(costs,'金币',farm.coins,price.coins)
      btn.disabled = pending || held<price.material || mine.shards<price.shards || farm.coins<price.coins
    }
    add(page,'small','全队共享永久加成。费用按持有量 / 所需数量显示。','camp-note')
  }

  function letters(farm) {
    const {mine} = farm
    const job = errands[selected]
    const complete = selected<mine.errands
    const npc = npcs[job.npc]
    const steps = add(page,'div',null,'camp-steps')
    errands.forEach((entry,i)=>{
      const btn = button(steps,(i<mine.errands?'✓ ':'')+'第'+(i+1)+'幕',()=>{
        selected = i
        status.textContent = ''
        refresh()
      })
      btn.disabled = i>mine.errands || pending
      btn.setAttribute('aria-pressed',selected===i)
      if (i<=mine.errands) btn.title = entry.title
    })
    const strip = add(page,'div',null,'camp-letter')
    strip.append(localIcon(job.npc))
    const byline = add(strip,'div')
    add(byline,'strong',job.title)
    add(byline,'small',npc.role+' · '+npc.name)
    add(page,'p',job.text)
    const reward = [job.coins+' 金']
    if (job.shards) reward.push('星晶 ×'+job.shards)
    if (job.gift) reward.push(items[job.gift].name+' ×1')
    if (complete) {
      add(page,'p',npc.name+'的回信　'+job.reply,'camp-reply')
    } else {
      const costs = add(page,'div',null,'camp-costs')
      cost(costs,job.label,mine[job.goal],job.amount)
      cost(costs,'交付'+items[job.item].name,count(farm,job.item),1)
      costs.lastChild.prepend(itemIcon(job.item))
    }
    const pay = add(page,'div',null,'camp-reward')
    add(pay,'b',complete?'已领取':'报酬')
    for (const entry of reward) add(pay,'b',entry)
    if (job.gift) pay.lastChild.prepend(itemIcon(job.gift))
    if (!complete) {
      const index = selected
      const btn = button(page,'交付并领取',()=>submit('errand','errand',index,'委托已完成，报酬已放入共享库存。'))
      btn.dataset.id = 'errand'
      btn.disabled = pending || mine[job.goal]<job.amount || !count(farm,job.item)
    } else if (selected<errands.length-1) {
      button(page,'下一幕 · '+errands[selected+1].title,()=>{
        selected++
        status.textContent = ''
        refresh()
      })
    } else {
      add(page,'small','五幕委托全部完成。点上方的幕次可重读回信。','camp-note')
    }
  }

  function guide({mine}) {
    const progress = add(page,'div',null,'camp-route')
    for (const {title,start} of caverns) {
      const label = add(progress,'div')
      label.className = mine.best>=start-1 ? 'unlocked' : ''
      add(label,'b',title)
      add(label,'small',start+'–'+(start+4)+' 层')
    }
    add(page,'p','击退全部矿灵，挖两处矿，点梯子带队下层。第 5、10、15 层有守护巨像，挖一处矿即可。通关第 5、10 层后，可从下一层出发。')
    for (const [name,key,explanation,icons] of controls) {
      const row = add(page,'div',null,'camp-control')
      for (const i of icons || []) row.append(techniqueIcon(i))
      add(row,'strong',name)
      add(row,'kbd',key)
      add(row,'p',explanation)
      if (key==='空格 / E') {
        for (const [i,name] of minerals.entries()) {
          const vein=add(row,'small',name+' · '+veinEffects[i],'camp-vein')
          vein.prepend(delveIcon(i+4))
        }
      }
    }
    const meals = add(page,'div',null,'camp-meals')
    for (const [id,hp] of Object.entries(food)) {
      const meal = add(meals,'small',items[id].name)
      meal.prepend(itemIcon(id))
      add(meal,'b','+'+hp)
    }
    add(page,'small','采矿 '+mine.rocks+' 次 · 击退 '+mine.slain+' 只 · 首领 '+mine.cores+' 次 · 通关 '+mine.clears+' 次','camp-note')
  }

  function refresh() {
    const farm = getFarm()
    if (!dialog.open || !farm?.mine) return
    const {mine} = farm
    const key = [farm.version,tab,selected,pending].join('/')
    if (key===revision) return
    revision = key
    balance.textContent = '星晶 '+mine.shards+' · '+farm.coins+' 金'
    const job = errands[mine.errands]
    switches.errands.classList.toggle('has-post',!!job && mine[job.goal]>=job.amount && count(farm,job.item)>0)
    for (const [id,btn] of Object.entries(switches)) btn.setAttribute('aria-pressed',id===tab)
    page.replaceChildren()
    if (tab==='gear') gear(farm)
    if (tab==='errands') letters(farm)
    if (tab==='guide') guide(farm)
  }

  return {open,refresh}
}
