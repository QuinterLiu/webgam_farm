// Only needed when publishing new artwork. Run with Sharp 0.34.5 available.
const sharp = require('sharp')
const { createHash } = require('node:crypto')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const sha = data => createHash('sha256').update(data).digest('hex')

async function encode() {
  const manifest = {}
  mkdirSync('public/art', {recursive:true})
  for (const line of readFileSync('checks/approved.sha256','utf8').trim().split(/\r?\n/)) {
    const [digest, file] = line.split('  ')
    const source = readFileSync(file)
    if (sha(source) !== digest) throw Error('Unapproved art: '+file)
    const name = file.slice(7,-4)
    const {hasAlpha} = await sharp(source).metadata()
    const asset = manifest[name] = {source:digest}
    async function write(key, image, quality) {
      const data = await image.webp({quality,alphaQuality:100,effort:5,smartSubsample:true}).toBuffer()
      asset[key] = sha(data)
      writeFileSync('public/art/'+name+(key==='preview'?'-preview':'')+'.webp',data)
    }
    // Preserve atlas aspect ratios, padding and alpha. The soil tiles never fill the viewport.
    const width = { soil:640, sprites:832, ranch:768, familiars:960, locals:1200 }[name]
    const main = sharp(source).resize(width || (hasAlpha?1080:1100),null,{withoutEnlargement:true})
    await write('full',main,hasAlpha?84:76)
    if (!hasAlpha) await write('preview',sharp(source).resize(224),62)
  }
  writeFileSync('public/art/manifest.json',JSON.stringify(manifest,null,2)+'\n')
}
encode().catch(error=>{ console.error(error); process.exitCode=1 })
