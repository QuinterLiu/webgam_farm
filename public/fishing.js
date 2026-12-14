import { mountPond } from './fishing-scene.js'

const $=selector=>document.querySelector(selector)
const biteWindow=1800
export function setupFishing({act,getFarm,connected,now,period}) {
  const box=$('#activity'), pond=$('#pond'), perform=$('#perform')
  const state={phase:'idle',x:166,y:83,started:0,bite:0,changed:0,now}
  let view, alarm, gain=0, early=false, streak=0, generation=0, reaction=0
  function open() {
    close()
    view=mountPond($('#water'),state,period())
    $('#activity-title').textContent='湖心垂钓'
    perform.onclick=()=>tryRod()
    refresh()
    perform.focus({preventScroll:true})
  }
  function close() {
    view?.()
    view=null
  }
  function phase(value) {
    clearTimeout(alarm)
    state.phase=value
    state.changed=now()
    $('#lake span').textContent=value==='bite'?'快收竿':'钓鱼'
    refresh()
  }
  function refresh() {
    if (!box.open || !box.classList.contains('angling') || !getFarm()) return
    const p=state.phase
    const [blue,gold]=getFarm().catches
    const reward='湖鱼 +1'+(gain?' · 金币 +'+gain:'')
    const score=(reaction<=600?'精准收竿':'成功收竿')+' · '+(reaction/1000).toFixed(2)+' 秒'
    const [banner,message,button]={
      idle:['选个落点','点水面抛竿，等浮漂下沉再收竿','抛竿'],
      casting:['抛竿！','鱼线飞向湖心…','抛竿中'],
      waiting:['静候咬钩','鱼影靠近了，先别收竿…','提前收竿'],
      bite:['上钩了！','现在点水面，或按空格收竿！','收竿！'],
      pulling:['拉紧鱼线','正在收竿…','收竿中'],
      lost:['鱼溜了',early?'收早了，等浮漂沉下再拉！':'晚了一点，下一竿试试空格键','再抛一竿'],
      blue:[score,'钓到蓝鲫！'+reward,'再抛一竿'],
      gold:[score,'钓到锦鲤！'+reward,'再抛一竿']
    }[p]
    box.dataset.cast=p
    $('#fishing-cue').textContent=banner
    box.querySelector('p').textContent=connected()?message:'重新连接中…'
    box.querySelector('small').textContent='全队鱼获　蓝鲫 × '+blue+'　锦鲤 × '+gold+(streak>1?'　连钓 '+streak+' 尾':'')
    perform.disabled=!connected() || p==='casting' || p==='pulling'
    perform.textContent=button
    perform.classList.toggle('ready',p==='bite')
    pond.setAttribute('aria-label',p==='bite'?'上钩了，点水面收竿':p==='waiting'?'等待浮漂下沉':'点水面抛竿')
  }
  function timing() {
    const delay=state.bite-now()
    if (delay<=-biteWindow) {
      streak=0
      early=false
      phase('lost')
    } else if (delay<=0) {
      phase('bite')
      alarm=setTimeout(timing,biteWindow+delay)
    } else {
      phase('waiting')
      alarm=setTimeout(timing,delay)
    }
  }
  // The server owns both the bite deadline and rewards. Animation never grants fish.
  function cast({now:sent,wait}) {
    state.started=sent
    state.bite=sent+wait
    early=false
    timing()
  }
  function caught(rare,coins) {
    gain=coins
    streak++
    phase(rare?'gold':'blue')
  }
  async function tryRod(point) {
    if (!connected() || ['casting','pulling'].includes(state.phase)) return
    const request=++generation
    if (state.phase==='waiting' || state.phase==='bite') {
      early=now()<state.bite
      reaction=Math.max(0,now()-state.bite)
      phase('pulling')
      const ok=await act('reel')
      if (request===generation && !ok && state.phase==='pulling') {
        streak=0
        phase('lost')
      }
    } else {
      state.x=point?.x ?? 105+Math.random()*120
      state.y=point?.y ?? 71+Math.random()*31
      state.started=now()
      phase('casting')
      const ok=await act('cast')
      if (request===generation && !ok && state.phase==='casting') phase('idle')
    }
  }
  pond.onclick=e=>{
    const r=pond.getBoundingClientRect()
    tryRod(e.detail ? {
      x:Math.min(255,Math.max(65,(e.clientX-r.left)*288/r.width)),
      y:Math.min(115,Math.max(58,(e.clientY-r.top)*144/r.height))
    } : undefined)
  }
  box.addEventListener('keydown',e=>{
    if (!box.classList.contains('angling') || e.code!=='Space' || e.target.id==='back') return
    e.preventDefault()
    if (!e.repeat) tryRod()
  })
  return {open,close,refresh,cast,caught,reset(){
    generation++
    streak=0
    phase('idle')
  }}
}
