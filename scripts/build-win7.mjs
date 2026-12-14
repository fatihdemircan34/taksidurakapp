// Windows 7 (32 bit) için uygulama klasörünü hazırlar: win7/app
// Kaynak kod Electron 22'nin Node 16'sında çalışacak tek bir CommonJS dosyasına paketlenir.
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const kok = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const hedef = path.join(kok, 'win7', 'app')
const pkg = JSON.parse(fs.readFileSync(path.join(kok, 'package.json'), 'utf8'))

fs.rmSync(hedef, { recursive: true, force: true })
fs.mkdirSync(hedef, { recursive: true })

await build({
  entryPoints: [path.join(kok, 'scripts', 'win7-entry.cjs')],
  outfile: path.join(hedef, 'main.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node16',
  external: ['electron', 'sharp', 'jimp', 'link-preview-js', 'audio-decode', 'better-sqlite3'],
  alias: {
    'baileys-core': path.join(kok, 'node_modules/baileys-core/dist/index.cjs'),
    // Node 16'da olmayan tracingChannel'ı kullanmayan sürüm
    'lru-cache': path.join(kok, 'node_modules/lru-cache/dist/esm/browser/index.min.js')
  },
  define: { 'import.meta.url': '__dosyaUrl' },
  banner: { js: "const __dosyaUrl = require('node:url').pathToFileURL(__filename).href;" },
  logLevel: 'warning'
})

const kopyala = (kaynak, ad) => fs.cpSync(path.join(kok, kaynak), path.join(hedef, ad), { recursive: true })
kopyala('node_modules/baileys-core/dist/wasm', 'wasm')
kopyala('src/renderer', 'renderer')
kopyala('src/assets', 'assets')
kopyala('src/preload.cjs', 'preload.cjs')

fs.writeFileSync(
  path.join(hedef, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      productName: pkg.productName,
      version: pkg.version,
      description: pkg.description,
      author: pkg.author,
      main: 'main.cjs'
    },
    null,
    2
  )
)
console.log('win7/app hazır.')
