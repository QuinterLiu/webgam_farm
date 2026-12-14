import urls from './art-index.js'

export function artURL(name,preview=false) {
  const art=urls[name]
  return (preview && art.preview) || art.full
}
