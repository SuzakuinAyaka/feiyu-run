import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { messages } from '../src/i18n.js';

const root = resolve(import.meta.dirname, '..');
const originals = resolve(root, 'assets/originals');
const html = await readFile(resolve(root, 'index.html'), 'utf8');
const css = await readFile(resolve(root, 'styles.css'), 'utf8');
const game = await readFile(resolve(root, 'src/game.js'), 'utf8');
for (const [, id] of game.matchAll(/\$\('([^']+)'\)/g)) {
  assert.ok(html.includes(`id="${id}"`), `页面缺少 #${id}`);
}
for (const [, file] of html.matchAll(/(?:href|src)="(\.\/[^"?#]+)"/g)) {
  assert.ok((await stat(resolve(root, file))).isFile(), `缺少资源 ${file}`);
}
assert.ok(!/(?:src|href)="\/(?!\/)/.test(html), '项目站点不得使用站点根路径');
assert.ok(!/https?:\/\//.test(html + css + game), '首屏不应依赖远程资源');

// 按可直接发布的文件估算冷启动响应体；文本用 gzip，图片按原体积计。
const publicFiles = [resolve(root, 'index.html'), resolve(root, 'styles.css')];
for (const directory of ['src', 'assets']) {
  const entries = await readdir(resolve(root, directory), { withFileTypes: true, recursive: true });
  for (const entry of entries) {
    if (!entry.isFile() || entry.parentPath === originals || entry.parentPath.startsWith(originals + sep)) continue;
    publicFiles.push(join(entry.parentPath, entry.name));
  }
}
let startupBytes = 0;
for (const file of publicFiles) {
  const data = await readFile(file);
  startupBytes += /\.(html|css|js|svg)$/.test(file) ? gzipSync(data).length : data.length;
  if (/[\\/]feiyu-(?:sprites|run-cycle)\..+\.webp$/.test(file)) {
    const hash = createHash('sha256').update(data).digest('hex').slice(0, 12);
    assert.ok(file.endsWith(`.${hash}.webp`), `${file} 的文件名必须包含内容哈希`);
    assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8X', `${file} 应为扩展 WebP`);
    assert.ok(data[20] & 0x10, `${file} 应带 alpha 通道`);
  }
}
assert.ok(startupBytes <= 300_000, `冷启动资源 ${startupBytes} B 超出 300000 B 下载预算`);

for (const [, key] of html.matchAll(/data-i18n(?:-aria-label|-content)?="([^"]+)"/g)) {
  for (const locale of Object.keys(messages)) assert.ok(messages[locale][key], `${locale} 缺少文案 ${key}`);
}
for (const name of ['feiyu-sprites.png', 'feiyu-run-cycle.png']) {
  const png = await readFile(resolve(originals, name));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 1536);
  assert.equal(png.readUInt32BE(20), 1024);
  assert.equal(png[25], 6, '角色素材应带 alpha 通道');
}
console.log(`页面引用、子路径、素材和下载预算校验通过（${startupBytes} / 300000 B）。`);
