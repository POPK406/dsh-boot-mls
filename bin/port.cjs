'use strict';
// Generic MLS cold-start overlay porter for dsh-desktop-next shells.
//
//   node port.cjs <appDir> <outDir>
//
// Reads the *installed* resources/app.asar, extracts lib/main.js and
// lib/web-document.js, applies the four transforms that mount the MLS boot
// overlay, and writes the ported files into <outDir>:
//
//   1) `screen` added to the electron import when missing
//   2) MLS block (payload/mls-block.js) inserted after WINDOWS_CAPTION_FILL
//   3) the primary window's ready-to-show handler wrapped in mlsBootOverlay
//   4) web-document.js marks sessionStorage so the in-page loader stays out
//
// Anchor-tolerant on purpose: shells move code around between releases, so every
// step locates its anchor semantically and fails loudly instead of guessing.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const [appDirArg, outDirArg] = process.argv.slice(2);
if (!appDirArg || !outDirArg) throw new Error('usage: node port.cjs <appDir> <outDir>');

const resources = path.join(appDirArg, 'resources');
const asarPath = path.join(resources, 'app.asar');
const blockPath = path.join(ROOT, 'payload', 'mls-block.js');
const outDir = outDirArg;

// ---------------------------------------------------------------- asar reader
function readArchive(file) {
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(16);
  fs.readSync(fd, head, 0, 16, 0);
  const pickleSize = head.readUInt32LE(4);
  const jsonLen = head.readUInt32LE(12);
  const jsonBuf = Buffer.alloc(jsonLen);
  fs.readSync(fd, jsonBuf, 0, jsonLen, 16);
  const header = JSON.parse(jsonBuf.toString('utf8'));
  // payload starts at 8 + pickleSize (JSON header padded to a 4-byte boundary)
  const payloadStart = 8 + pickleSize;
  return {
    header,
    read(entryPath) {
      let node = header;
      for (const part of entryPath.split('/').filter(Boolean)) {
        node = node.files && node.files[part];
        if (!node) throw new Error('entry not found: ' + entryPath);
      }
      if (node.files) throw new Error('entry is a directory: ' + entryPath);
      const buf = Buffer.alloc(node.size);
      fs.readSync(fd, buf, 0, buf.length, payloadStart + Number(node.offset));
      return buf;
    },
    close() { fs.closeSync(fd); }
  };
}

// ------------------------------------------------------------------ transform 1
function ensureScreenImport(main) {
  const importRe = /^import \{([^}]*)\} from "electron";$/m;
  const match = importRe.exec(main);
  if (!match) throw new Error('electron import not found');
  const names = match[1].split(',').map((s) => s.trim()).filter(Boolean);
  if (names.includes('screen')) return main;
  const next = 'import {' + [names[0], 'screen', ...names.slice(1)].join(', ') + '} from "electron";';
  return main.slice(0, match.index) + next + main.slice(match.index + match[0].length);
}

// ------------------------------------------------------------------ transform 2
function insertBlock(main, block) {
  if (main.includes('function mlsBootOverlay(')) throw new Error('already ported (mlsBootOverlay present)');
  const anchors = [
    'const WINDOWS_CAPTION_FILL = "#00000000";',
    'const WINDOWS_CAPTION_FILL ='
  ];
  const anchor = anchors.find((a) => main.includes(a));
  if (!anchor) throw new Error('WINDOWS_CAPTION_FILL anchor not found');
  if (anchor.endsWith(';')) return main.replace(anchor, anchor + '\n' + block);
  // fall back: insert after the whole statement line
  const at = main.indexOf(anchor);
  const lineEnd = main.indexOf('\n', at);
  return main.slice(0, lineEnd + 1) + block + '\n' + main.slice(lineEnd + 1);
}

// ------------------------------------------------------------------ transform 3
function wrapReadyToShow(main) {
  const createAt = main.indexOf('function createWindow(');
  if (createAt < 0) throw new Error('createWindow not found');
  const marker = 'window.once("ready-to-show", () => {';
  const start = main.indexOf(marker, createAt);
  if (start < 0) throw new Error('ready-to-show handler not found inside createWindow');
  if (main.slice(Math.max(0, start - 400), start).includes('mlsBootOverlay')) {
    throw new Error('ready-to-show already wrapped');
  }
  // handler closes at the first "\n\t});" after the opening line
  const bodyStart = start + marker.length;
  const closeAt = main.indexOf('\n\t});', bodyStart);
  if (closeAt < 0) throw new Error('ready-to-show handler end not found');
  const body = main.slice(bodyStart, closeAt); // starts with "\n", lines at two tabs

  const indented = body
    .split('\n')
    .map((line, index) => (index === 0 || line.length === 0 ? line : '\t' + line))
    .join('\n');

  const replacement = [
    marker,
    '\t\tconst reveal = () => {',
    indented.replace(/^\n/, '').replace(/\t\t/g, '\t\t\t'),
    '\t\t};',
    '\t\tif (primary && process.platform === "win32") {',
    '\t\t\tmlsBootOverlay({ win: window, reveal });',
    '\t\t\treturn;',
    '\t\t}',
    '\t\treveal();'
  ].join('\n');

  return main.slice(0, start) + replacement + main.slice(closeAt);
}

// ------------------------------------------------------------------ transform 4
function markBootPlayed(webDoc) {
  const anchor = 'body.toString().replace("<head>", "<head>" + LOADING_STYLE + APP_BOOT_SCRIPT)';
  if (!webDoc.includes(anchor)) throw new Error('web-document boot injection anchor not found');
  const extra = ' + "<script>try{sessionStorage.setItem(\\"mar.boot.played\\",\\"1\\")}catch(e){}</script>"';
  return webDoc.replace(anchor, anchor + extra);
}

// ----------------------------------------------------------------------- main
const archive = readArchive(asarPath);
const pkg = JSON.parse(archive.read('package.json').toString('utf8'));
const mainStock = archive.read('lib/main.js').toString('utf8');
const webStock = archive.read('lib/web-document.js').toString('utf8');
const block = fs.readFileSync(blockPath, 'utf8');
archive.close();

let main = ensureScreenImport(mainStock);
main = insertBlock(main, block);
main = wrapReadyToShow(main);
const webDoc = markBootPlayed(webStock);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'main.js'), main);
fs.writeFileSync(path.join(outDir, 'web-document.js'), webDoc);
fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({
  product: pkg.name,
  version: pkg.version,
  stockBytes: { 'lib/main.js': Buffer.byteLength(mainStock), 'lib/web-document.js': Buffer.byteLength(webStock) }
}, null, 2) + '\n');

const checks = {
  'mlsBootOverlay defined': /function mlsBootOverlay\(/.test(main),
  'screen imported': /import \{[^}]*\bscreen\b[^}]*\} from "electron"/.test(main),
  'overlay wired': /mlsBootOverlay\(\{ win: window, reveal \}\)/.test(main),
  'boot played marked': webDoc.includes('mar.boot.played')
};
for (const [name, ok] of Object.entries(checks)) if (!ok) throw new Error('post-check failed: ' + name);

console.log(JSON.stringify({
  product: pkg.name,
  version: pkg.version,
  'main.js': Buffer.byteLength(main),
  'web-document.js': Buffer.byteLength(webDoc),
  checks
}, null, 2));
