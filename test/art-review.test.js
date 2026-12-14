import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'

test('所有发布的美术文件须与目视复审版本一致',()=>{
  const approved = new Map(readFileSync('checks/approved.sha256','utf8').trim().split(/\r?\n/)
    .map(line=>line.split('  ').reverse()))
  const files = readdirSync('public').filter(f=>/\.(png|jpe?g|webp|gif|svg)$/i.test(f)).map(f=>'public/'+f)
  assert.deepEqual(files.sort(),[...approved.keys()].sort(),'新增或移除素材，请按 ART-VILLAGE.md 复审')
  for (const file of files) {
    const digest = createHash('sha256').update(readFileSync(file)).digest('hex')
    assert.equal(digest,approved.get(file),file+' 已变动，请目视复审')
  }
})
