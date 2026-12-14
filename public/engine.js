// Both scene families use the same local Phaser build. Do not block game login on it.
let loading
export function engine() {
  if (window.Phaser) return Promise.resolve(window.Phaser)
  return loading ??= new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='/vendor/phaser-3.90.0.min.js'
    script.async=true
    script.onload=()=>resolve(window.Phaser)
    script.onerror=()=>{
      script.remove()
      loading=null
      reject(Error('无法加载游戏引擎'))
    }
    document.head.append(script)
  })
}
