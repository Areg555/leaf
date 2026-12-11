import { cpSync, mkdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const base = fileURLToPath(new URL('../', import.meta.url))
for (const folder of ['cmaps', 'standard_fonts']) {
  const source = join(base, 'node_modules', 'pdfjs-dist', folder)
  const target = join(base, 'public', 'pdf-assets', folder)
  if (existsSync(source)) {
    mkdirSync(target, { recursive: true })
    cpSync(source, target, { recursive: true })
  }
}
