// 生成 public/music/manifest.json:扫描该目录全部 MP3,自动收录内置音乐。
// 标题优先取 config.js 的 MUSIC_LIBRARY 映射(music-NN 编号),否则用文件名(去扩展名)。
// 用户后续往 public/music/ 放新 MP3,重新 npm run dev/build(本脚本自动执行)即自动入列。
import { readdirSync, writeFileSync, existsSync } from 'fs'
import path from 'path'
import { MUSIC_LIBRARY } from '../src/config.js'

const MUSIC_DIR = path.resolve('public/music')
const out = path.join(MUSIC_DIR, 'manifest.json')

if (!existsSync(MUSIC_DIR)) {
  console.log('[music-manifest] public/music 不存在,跳过')
  process.exit(0)
}

// 编号 → 标题映射(music-01.mp3 → 「下一站」…)
const titleByFile = {}
for (const t of MUSIC_LIBRARY) titleByFile[t.file] = t.title

const files = readdirSync(MUSIC_DIR)
  .filter((f) => /\.mp3$/i.test(f) && f !== 'manifest.json')
  .sort()

const manifest = files.map((file) => ({
  file,
  title: titleByFile[file] || file.replace(/\.mp3$/i, ''),
}))

writeFileSync(out, JSON.stringify(manifest, null, 2), 'utf8')
console.log(`[music-manifest] 收录 ${manifest.length} 首 → public/music/manifest.json`)
