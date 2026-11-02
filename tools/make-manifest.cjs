/* Regenerates payload/manifest.json from an installed DSH NEXT shell.
 *
 *   node tools/make-manifest.cjs --app "C:\Users\you\AppData\Local\Programs\DSH NEXT"
 *   node tools/make-manifest.cjs            (auto-detect the install, same rules as install.cjs)
 *
 * Reads resources/app.asar without unpacking it, records the product name, the shell
 * version and the SHA-256 of the two files the patch replaces. bin/install.cjs uses
 * those hashes to refuse to patch a shell it was not built for.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { readArchive, findInstall } = require('../bin/asar.cjs')

const ROOT = path.resolve(__dirname, '..')
const MANIFEST = path.join(ROOT, 'payload', 'manifest.json')

const argv = process.argv.slice(2)
const appIndex = argv.indexOf('--app')
const appDir = findInstall(appIndex >= 0 ? argv[appIndex + 1] : null)
if (!appDir) {
  console.error('找不到 DSH NEXT 安装目录，请用 --app "<安装目录>" 指定（该目录下应有 resources\\app.asar）')
  process.exit(2)
}

const stock = path.join(appDir, 'resources', 'app.asar')
if (!fs.existsSync(stock)) {
  console.error('这个目录下没有 resources\\app.asar：' + appDir)
  process.exit(2)
}

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex')

const archive = readArchive(stock)
const pkg = JSON.parse(archive.read('package.json').toString('utf8'))
const main = archive.read('lib/main.js')
const webDocument = archive.read('lib/web-document.js')
archive.close()

if (!main || !webDocument) {
  console.error('app.asar 里缺少 lib/main.js 或 lib/web-document.js，不是 DSH NEXT 的壳')
  process.exit(2)
}
if (main.toString('utf8').includes('const MLS_BOOT_HTML = ')) {
  console.error('这个 app.asar 看起来已经打过补丁（含 MLS_BOOT_HTML）。请对原版壳生成清单：resources\\app.asar.stock-mls')
  process.exit(2)
}

const manifest = {
  product: pkg.name,
  version: pkg.version,
  generated: new Date().toISOString(),
  stock: {
    'lib/main.js': sha256(main),
    'lib/web-document.js': sha256(webDocument)
  }
}

fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n')
console.log('安装目录 : ' + appDir)
console.log('shell    : ' + pkg.name + ' ' + pkg.version)
console.log('main.js  : ' + main.length + ' bytes ' + manifest.stock['lib/main.js'])
console.log('web-doc  : ' + webDocument.length + ' bytes ' + manifest.stock['lib/web-document.js'])
console.log('已写入   : ' + MANIFEST)
console.log('')
console.log('下一步：如果壳结构变了，先用 bin/port.cjs 重新生成 payload/main.js，再跑 bin/install.cjs。')
