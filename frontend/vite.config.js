import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { env } from 'node:process'

const selectedApiPort = Number(env.PAROQUIA_API_PORT || 3000)
const apiPort = Number.isInteger(selectedApiPort) && selectedApiPort > 0 && selectedApiPort <= 65535 ? selectedApiPort : 3000
const proxy = { '/api': `http://127.0.0.1:${apiPort}` }

function privatePageHeaders(server) {
  server.middlewares.use((req, res, next) => {
    if (/^\/(?:secretaria(?:\/|\?|$)|fiel\/?(?:\?|$))/.test(req.url || '')) res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    next()
  })
}

export default defineConfig({
  plugins: [react(), { name: 'private-page-headers', configureServer: privatePageHeaders, configurePreviewServer: privatePageHeaders }],
  cacheDir: env.PAROQUIA_VITE_CACHE_DIR || 'node_modules/.vite',
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    proxy,
  },
  preview: { proxy },
})
