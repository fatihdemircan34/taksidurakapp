// Uygulama simgesini üretir: sarı zemin, siyah dama şeridi (taksi). Çalıştır: node scripts/make-icon.mjs
import zlib from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const kok = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const N = 256
const SARI = [247, 198, 0]
const SIYAH = [22, 24, 29]

function piksel(x, y) {
  const r = 44 // köşe yuvarlaklığı
  const dx = Math.max(r - x, x - (N - 1 - r), 0)
  const dy = Math.max(r - y, y - (N - 1 - r), 0)
  if (dx * dx + dy * dy > r * r) return [0, 0, 0, 0]
  const kare = 32
  if (y >= 96 && y < 160) {
    const koyu = (Math.floor(x / kare) + Math.floor((y - 96) / kare)) % 2 === 0
    return [...(koyu ? SIYAH : SARI), 255]
  }
  return [...SARI, 255]
}

const ham = Buffer.alloc(N * (N * 4 + 1))
for (let y = 0; y < N; y++) {
  ham[y * (N * 4 + 1)] = 0
  for (let x = 0; x < N; x++) ham.set(piksel(x, y), y * (N * 4 + 1) + 1 + x * 4)
}

const crcTablo = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = buf => {
  let c = 0xffffffff
  for (const b of buf) c = crcTablo[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const parca = (tur, veri) => {
  const govde = Buffer.concat([Buffer.from(tur), veri])
  const uzunluk = Buffer.alloc(4)
  uzunluk.writeUInt32BE(veri.length)
  const toplam = Buffer.alloc(4)
  toplam.writeUInt32BE(crc(govde))
  return Buffer.concat([uzunluk, govde, toplam])
}
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(N, 0)
ihdr.writeUInt32BE(N, 4)
ihdr.set([8, 6, 0, 0, 0], 8)
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  parca('IHDR', ihdr),
  parca('IDAT', zlib.deflateSync(ham, { level: 9 })),
  parca('IEND', Buffer.alloc(0))
])
for (const hedef of ['src/assets/icon.png', 'build/icon.png']) {
  fs.mkdirSync(path.dirname(path.join(kok, hedef)), { recursive: true })
  fs.writeFileSync(path.join(kok, hedef), png)
}
console.log('Simge yazıldı.')
