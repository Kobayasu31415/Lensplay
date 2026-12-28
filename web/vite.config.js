import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { rmSync, copyFileSync } from 'node:fs'

const root = import.meta.dirname
const outDir = resolve(root, '../dist-web')
export default defineConfig({
  root, base: './', publicDir: '../public',
  server: { host:'127.0.0.1', port:5174 },
  preview: { host:'127.0.0.1', port:4174 },
  worker: { format:'es' },
  build: { outDir, emptyOutDir:true, target:'es2023' },
  plugins: [{
    name:'rooms-assets', apply:'build',
    writeBundle() {
      // Never ship the desktop code evaluator to a room.
      rmSync(resolve(outDir,'filter-worker.js'), {force:true})
      for (const name of ['ThirdPartyNotices.txt','WebNotices.txt'])
        copyFileSync(resolve(root,'..',name),resolve(outDir,name))
    }
  }]
})
