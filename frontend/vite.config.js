import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'bundle-notices',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          const notices = [
            'react',
            'react-dom',
            'scheduler',
            'lucide-react',
            'pdfjs-dist',
            '@fontsource-variable/inter',
            '@fontsource-variable/manrope',
          ]
            .map((pkg) => pkg + '\n' + readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'))
            .join('\n\n')
          return html + '\n<!-- Third-party notices\n' + notices.replaceAll('-->', '-- >') + '\n-->'
        },
      },
    },
  ],
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } },
    fs: { allow: ['..'] },
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 5500 },
})
