// Vite 配置
// 构建产物为单文件内联：所有 JS/CSS 内联进 dist/index.html，
// 不依赖外部 <script type="module">，因此可以直接双击用 file:// 打开，
// 也能在任意子路径下部署（图片路径均为相对路径）。
import { defineConfig } from 'vite'

function inlineSingleFile() {
  return {
    name: 'inline-single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlEntry = Object.values(bundle).find(
        (a) => a.type === 'asset' && a.fileName.endsWith('.html')
      )
      if (!htmlEntry) return
      let html = htmlEntry.source.toString()

      // 内联 CSS
      for (const key of Object.keys(bundle)) {
        const asset = bundle[key]
        if (asset.type !== 'asset' || !key.endsWith('.css')) continue
        const src = `./${key}`
        const re = new RegExp(
          `<link[^>]*href=["']${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`
        )
        html = html.replace(re, () => `<style>${asset.source.toString()}</style>`)
        delete bundle[key]
      }

      // 内联 JS 分块（rollupOptions.output.codeSplitting: false 保证只有一个 chunk）
      for (const key of Object.keys(bundle)) {
        const chunk = bundle[key]
        if (chunk.type !== 'chunk') continue
        const src = `./${key}`
        const re = new RegExp(
          `<script[^>]*src=["']${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>\\s*</script>`
        )
        html = html.replace(re, () => `<script type="module">${chunk.code}</script>`)
        delete bundle[key]
      }

      htmlEntry.source = html
    },
  }
}

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    modulePreload: false,
    rollupOptions: {
      output: { codeSplitting: false },
    },
  },
  plugins: [inlineSingleFile()],
})
