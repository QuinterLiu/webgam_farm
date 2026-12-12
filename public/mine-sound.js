// Synthesize the bell and cavern responses locally. No sound files or playback
// without a user gesture. In a party, merge simultaneous rings of the same kind.
const voices = {
  ring:[[659,660,.28],[1320,1317,.14]],
  pulse:[[220,440,.28],[660,880,.35]],
  chip:[[1350,370,.065],[230,142,.09]],
  loot:[[784,784,.12],[987,987,.2,.07],[1175,1175,.3,.15]],
  hurt:[[185,70,.18]],
  dash:[[390,1100,.1]],
  heal:[[440,440,.19],[660,660,.24,.11]],
  perfect:[[784,1046,.11],[1568,1568,.22,.06]],
  counter:[[1046,1046,.24],[1568,1568,.34,.04]],
  shatter:[[1174,1760,.13],[1568,2093,.18,.07]],
  guard:[[523,659,.17]],
  assist:[[523,523,.1],[659,659,.12,.06],[784,784,.21,.12]],
  blast:[[135,49,.24]]
}
export function setupMineSound(toggle) {
  let ac
  const last = new Map()
  const label=()=>{
    toggle.setAttribute('aria-pressed',!!ac)
    toggle.textContent=ac?'音效开':'音效关'
  }
  function play(type) {
    if (!ac || !voices[type]) return
    const time=ac.currentTime
    if (time-last.get(type)<.08) return
    last.set(type,time)
    for (const [from,to,duration,delay=0] of voices[type]) {
      const osc=ac.createOscillator()
      const gain=ac.createGain()
      const start=time+delay
      osc.frequency.setValueAtTime(from,start)
      osc.frequency.exponentialRampToValueAtTime(to,start+duration)
      gain.gain.setValueAtTime(.001,start)
      gain.gain.linearRampToValueAtTime(.062,start+.008)
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
      osc.connect(gain).connect(ac.destination)
      osc.start(start)
      osc.stop(start+duration)
    }
  }
  function stop() {
    ac?.close().catch(()=>{})
    ac=null
    last.clear()
    label()
  }
  label()
  toggle.hidden=!window.AudioContext
  toggle.onclick=()=>{
    if (ac) return stop()
    try {
      ac=new AudioContext()
      ac.resume().catch(stop)
      play('ring')
      label()
    } catch { stop() }
  }
  return {play,stop}
}
