// 生成 public/videos/manifest.json:扫描该目录全部 MP4,供彩蛋自动组合运行时解析。
// 自动组合约定:文件名形如「关键词-任意名.mp4」(第一个 - 前为关键词)的视频,
// 放入 public/videos/ 后重新 npm run dev/build(本脚本自动执行),播放器播放含该关键词
// 的 MP3 超阈值即自动触发彩蛋;无 - 的文件(如 8.mp4)不自动成组,由 config 显式组合使用。
import { readdirSync, writeFileSync, existsSync } from 'fs'
import path from 'path'

const VIDEO_DIR = path.resolve('public/videos')
const out = path.join(VIDEO_DIR, 'manifest.json')

if (!existsSync(VIDEO_DIR)) {
  console.log('[video-manifest] public/videos 不存在,跳过')
  process.exit(0)
}

const files = readdirSync(VIDEO_DIR)
  .filter((f) => /\.mp4$/i.test(f) && f !== 'manifest.json')
  .sort()

const manifest = files.map((file) => ({ file }))

writeFileSync(out, JSON.stringify(manifest, null, 2), 'utf8')
console.log(`[video-manifest] 收录 ${manifest.length} 个视频 → public/videos/manifest.json`)
