import { artURL } from './art.js'
import { engine } from './engine.js'

const stage = document.getElementById('map-stage')
const images = new Map()
const pending = new Map()
const maxTextures = 5
let selected, scene, backdrop, started = false

// The first map must be usable even before the engine script arrives. Hand
// that same Image to Phaser later, without a second fetch through its loader.
function browserImage(url, priority) {
  return new Promise(resolve => {
    const image = new Image()
    image.decoding = 'async'
    image.fetchPriority = priority
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = url
  })
}

function sceneImage(loader, name, url) {
  return new Promise(resolve => {
    const event = 'filecomplete-image-' + name
    const failed = file => { if (file.key === name) finish(null) }
    function finish(image) {
      loader.off(event, loaded)
      loader.off('loaderror', failed)
      resolve(image)
      // The renderer sleeps between map changes, so pump queued requests
      // on completion instead of waiting for a game-loop UPDATE.
      queueMicrotask(() => loader.update())
    }
    const loaded = (key, type, image) => finish(image)
    loader.once(event, loaded)
    loader.on('loaderror', failed)
    loader.image(name, url)
    if (loader.isLoading()) loader.update()
    else loader.start()
  })
}

function remember(name, image) {
  images.delete(name)
  images.set(name, image)
  if (images.size <= maxTextures) return
  for (const key of images.keys()) {
    // Never destroy the texture still referenced by a live scene object.
    if (key === selected || key === backdrop?.texture.key) continue
    images.delete(key)
    if (scene?.textures.exists(key)) scene.textures.remove(key)
    break
  }
}

function paint() {
  const image = images.get(selected)
  if (!image) return
  if (scene) {
    const { textures, scale, game } = scene
    try {
      if (!textures.exists(selected)) textures.addImage(selected, image)
      if (!backdrop) backdrop = scene.add.image(0, 0, selected).setOrigin(0)
      else backdrop.setTexture(selected)
      // Render at source resolution. CSS object-fit handles viewport changes
      // (including mobile browser chrome) without allocating another canvas.
      const { naturalWidth: w, naturalHeight: h } = image
      if (scale.width !== w || scale.height !== h) scale.resize(w, h)
      game.loop.tick()
      game.canvas.style.visibility = 'visible'
      stage.style.backgroundImage = 'none'
      return
    } catch {
      game.canvas.style.visibility = 'hidden'
      scene = backdrop = null
      // Destroying a scene immediately would strand in-flight warmMap calls
      // when Phaser drops their load listeners. New calls now use native images.
      Promise.allSettled([...pending.values()]).then(() => {
        game.destroy(true)
        game.loop.tick()
      })
    }
  }
  stage.style.backgroundImage = 'url("' + image.src + '")'
}

async function start() {
  const Phaser = await engine()
  class Landscape extends Phaser.Scene {
    create() {
      this.game.events.once('postrender', () => {
        this.game.loop.sleep()
        scene = this
        queueMicrotask(paint)
      })
    }
  }
  new Phaser.Game({
    type: Phaser.CANVAS, parent: stage, scene: Landscape,
    width: 1, height: 1, scale: { mode: Phaser.Scale.NONE, expandParent: false },
    canvasStyle: 'visibility:hidden;width:100%;height:100%;object-fit:cover;object-position:50% 38%',
    autoFocus: false, banner: false, audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false, windowEvents: false },
    loader: { imageLoadType: 'HTMLImageElement', maxParallelDownloads: 4 }
  })
}

async function fetchMap(name) {
  const url = artURL(name)
  const image = scene
    ? await sceneImage(scene.load, name, url)
    : await browserImage(url, name === selected ? 'high' : 'low')
  if (!image) return false
  if (image.decode) await image.decode().catch(() => {})
  remember(name, image)
  if (name === selected) paint()
  return true
}

export function warmMap(name) {
  if (images.has(name)) {
    remember(name, images.get(name))
    return Promise.resolve(true)
  }
  if (!pending.has(name)) {
    pending.set(name, fetchMap(name).catch(() => false).finally(() => pending.delete(name)))
  }
  return pending.get(name)
}

export function showMap(name) {
  if (selected !== name) {
    selected = name
    if (images.has(name)) paint()
    else {
      if (scene) scene.game.canvas.style.visibility = 'hidden'
      stage.style.backgroundImage = 'url("' + artURL(name, true) + '")'
    }
  }
  const ready = warmMap(name)
  if (!started) {
    started = true
    start().catch(() => {}) // Keep using the static layer when Phaser is unavailable.
  }
  return ready
}
