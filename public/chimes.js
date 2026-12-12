import { goodsIcon } from './atlas.js'
import { change } from './items.js'

const prize = 28
const names = ['低','中','高']
const pitches = [293.66, 369.99, 440]

// The first phrase sounds each bell once. The last has six strikes plus a
// softer seventh echo that is never part of the submitted score.
export function chimeScore(day) {
  if (!Number.isSafeInteger(day) || day < 1) throw Error('日期无效')
  const start = day % 3
  const order = day % 2 ? 1 : 2
  const intro = [start, (start+order)%3, (start+order*2)%3]
  let seed = day
  function phrase(length) {
    return Array.from({length}, () => {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
      return Math.floor(seed / 4294967296 * 3)
    })
  }
  return [intro, phrase(5), phrase(6)]
}

export function applyChimes(farm, { day, notes }, clock) {
  if (day !== clock.day) throw Error('已是新的一天，请重听钟谱')
  if ((farm.chimeDay ?? 0) >= day) throw Error('今天的钟楼奖励已领取')
  const expected = chimeScore(day).flat()
  if (!Array.isArray(notes) || notes.length !== expected.length || expected.some((n,i) => n !== notes[i])) {
    throw Error('钟谱不符，回声不算一拍')
  }
  change(farm, 'bell', 1)
  farm.coins += prize
  farm.chimeDay = day
}

function createInstrument() {
  let context
  let muted = false
  function sound(note, echo) {
    if (muted || !window.AudioContext) return
    try {
      context ??= new AudioContext()
      if (context.state === 'suspended') context.resume().catch(() => {})
      const t = context.currentTime
      for (const [partial, strength, decay] of [[1,.13,1.2],[2.01,.052,.7],[3.92,.025,.4],[5.43,.009,.14]]) {
        const tone = context.createOscillator()
        const level = context.createGain()
        tone.frequency.value = pitches[note]*partial
        level.gain.setValueAtTime(0,t)
        level.gain.linearRampToValueAtTime(strength*(echo ? .27 : 1),t+.008)
        level.gain.exponentialRampToValueAtTime(.0001,t+decay)
        tone.connect(level).connect(context.destination)
        tone.start(t)
        tone.stop(t+decay)
      }
    } catch {
      // The light and text cues are sufficient even if audio is unavailable.
      stop()
    }
  }
  function stop() {
    context?.close().catch(() => {})
    context = undefined
  }
  function mute(value) {
    muted = value
    if (muted) stop()
  }
  return { sound, mute, stop }
}

export function playChimes({getFarm, getClock, act}) {
  if (document.querySelector('#chimes[open]') || !getFarm()) return
  const dialog = document.createElement('dialog')
  dialog.id = 'chimes'
  dialog.setAttribute('aria-labelledby','chime-title')
  dialog.innerHTML = `
    <div class="chime-top">
      <small></small><button class="chime-exit">返回</button>
    </div>
    <h2 id="chime-title">雾里的第七声</h2>
    <p class="chime-legend">七年前的渡船听见了七声钟。山会重复，回声不计入旋律。</p>
    <div class="chime-rounds"><span>一 · 辨音</span><span>二 · 回谷</span><span>三 · 引航</span></div>
    <div class="chime-deck">
      <div class="chime-bells"></div>
      <div class="chime-notes"></div>
      <p class="chime-cue" role="status"></p>
    </div>
    <div class="chime-controls">
      <button class="chime-mute" aria-pressed="false">静音</button>
      <button class="chime-play"></button>
      <button class="chime-slow" aria-pressed="false">慢速</button>
    </div>
    <small class="chime-help">先听示范，再按顺序点铃或按键 1、2、3。静音时可看文字和亮光。</small>`
  document.body.append(dialog)
  const pick = selector => dialog.querySelector(selector)
  const cue = pick('.chime-cue')
  const play = pick('.chime-play')
  const instrument = createInstrument()
  const timers = new Set()
  const day = getClock().day
  const score = chimeScore(day)
  const awarded = () => (getFarm().chimeDay ?? 0) >= day
  let phrase = 0
  let answers = []
  let current = []
  let state = 'ready'
  let slow = false
  let practice = awarded()
  const bells = names.map((name,n) => {
    const key = document.createElement('button')
    key.dataset.note = n
    key.innerHTML = '<span>'+name+'音　'+(n+1)+'</span>'
    key.prepend(goodsIcon(18))
    key.onclick = () => strike(n)
    pick('.chime-bells').append(key)
    return key
  })

  function after(delay, fn) {
    const id = setTimeout(() => {
      timers.delete(id)
      if (dialog.open) fn()
    },delay)
    timers.add(id)
  }
  function off() {
    for (const key of bells) key.classList.remove('lit','echo')
  }
  function ring(n, echo = false) {
    off()
    const lamp = echo ? 'echo' : 'lit'
    bells[n].classList.add(lamp)
    instrument.sound(n,echo)
    after(300, () => bells[n].classList.remove(lamp))
  }
  function phase(next, message, label) {
    state = next
    dialog.dataset.state = state
    for (const key of bells) key.disabled = state !== 'input'
    cue.textContent = message
    play.textContent = label
    play.disabled = ['demo','saving'].includes(state)
    pick('.chime-slow').disabled = state === 'demo'
    if (state === 'input') bells[0].focus({preventScroll:true})
    else if (dialog.open && !play.disabled) play.focus({preventScroll:true})
    pick('.chime-top small').textContent = '钟楼 · 第 '+day+' 天　'+(practice ? '今日已领奖 · 练习' : '全队 '+prize+' 金 + 铜铃 ×1')
    Array.from(pick('.chime-rounds').children).forEach((node,i) => {
      node.className = i<phrase || state==='done' ? 'passed' : i===phrase ? 'now' : ''
    })
  }
  function notes(values) {
    const slots = score[phrase].map((_,i) => {
      const span = document.createElement('span')
      span.textContent = names[values[i]] || '·'
      if (i<values.length) span.className = 'filled'
      return span
    })
    pick('.chime-notes').replaceChildren(...slots)
  }
  function demonstrate() {
    if (state === 'done') {
      phrase = 0
      answers = []
    }
    if (state === 'next') phrase++
    current = []
    notes([])
    phase('demo','听清每一击，再跟着敲。','示范中')
    const tempo = slow ? 1100 : 660
    const example = score[phrase]
    let delay = 0
    for (const [i,n] of example.entries()) {
      function beat() {
        ring(n)
        notes(example.slice(0,i+1))
        cue.textContent = '第 '+(i+1)+' 拍 · '+names[n]+'音'
      }
      if (i===0) beat()
      else after(delay, beat)
      delay += tempo
      if ((phrase===1 && i===1) || (phrase===2 && i===5)) {
        after(delay, () => {
          ring(n,true)
          cue.textContent = '山谷回声 · '+names[n]+'音，不用敲'
        })
        delay += tempo
      }
    }
    after(delay, () => {
      notes([])
      phase('input','轮到你了，依次敲响 '+example.length+' 次。','重新听')
    })
  }

  async function strike(n) {
    if (state !== 'input') return
    ring(n)
    const i = current.length
    current.push(n)
    notes(current)
    if (n !== score[phrase][i]) {
      phase('miss','第 '+(i+1)+' 拍应为'+names[score[phrase][i]]+'音，再听一次吧。','重听本段')
      return
    }
    cue.textContent = '第 '+(i+1)+' 拍 · '+names[n]+'音'
    if (current.length < score[phrase].length) return
    answers.push(...current)
    if (phrase < score.length-1) {
      phase('next',phrase===0?'三只铃都认得了。下一段留心山谷的回声。':'分得清回声了！最后一段，替渡船引航。','听下一段')
      return
    }
    if (getClock().day !== day) {
      phase('changed','天亮了，钟谱已经换新。','听新钟谱')
      return
    }
    const practiceText = '六声响，渡船归。今天的团队奖励已领取。'
    if (practice || awarded()) {
      practice = true
      phase('done',practiceText,'再次练习')
      return
    }
    phase('saving','六声钟响，山谷送来第七声。','结算中')
    const ok = await act('chimes',{day,notes:answers})
    if (!dialog.open) return
    if (ok || awarded()) {
      practice = true
      phase('done',ok ? '船靠岸了！全队获得 '+prize+' 金和一枚铜铃。' : practiceText,'再次练习')
    } else {
      phase('changed','未能结算，请重开钟谱并检查连接。','重开钟谱')
    }
  }

  play.onclick = () => {
    if (state === 'changed' || day !== getClock().day) {
      dialog.addEventListener('close', () => playChimes({ getFarm, getClock, act }), { once:true })
      dialog.close()
      return
    }
    demonstrate()
  }
  const mute = pick('.chime-mute')
  mute.onclick = () => {
    const muted = mute.getAttribute('aria-pressed')!=='true'
    instrument.mute(muted)
    mute.setAttribute('aria-pressed',muted)
    mute.textContent = muted ? '开声' : '静音'
  }
  const tempo = pick('.chime-slow')
  tempo.onclick = () => {
    slow = !slow
    tempo.setAttribute('aria-pressed',slow)
    tempo.textContent = slow ? '常速' : '慢速'
  }
  dialog.onkeydown = e => {
    if (!e.repeat && ['1','2','3'].includes(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault()
      strike(Number(e.key)-1)
    }
  }
  pick('.chime-exit').onclick = () => dialog.close()
  dialog.onclose = () => {
    for (const id of timers) clearTimeout(id)
    instrument.stop()
    dialog.remove()
  }
  notes([])
  phase('ready','听听低、中、高三只铜铃的声音。','听第一段')
  dialog.showModal()
  play.focus()
}
