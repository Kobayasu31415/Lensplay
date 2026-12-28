import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { rmSync, copyFileSync, readFileSync } from 'node:fs'

const root = import.meta.dirname
const outDir = resolve(root, '../dist-web')
// Exercise the same response headers in the production preview and tests.
const headers = Object.fromEntries(readFileSync(resolve(root, '_headers'), 'utf8')
  .trim().split('\n').slice(1).map(line => {
    const colon = line.indexOf(':')
    return [line.slice(0, colon).trim(), line.slice(colon+1).trim()]
  }))
export default defineConfig(async ({mode})=>({
  root, base: './', publicDir: '../public',
  server: { host:'127.0.0.1', port:5174 },
  preview: { host:'127.0.0.1', port:4174, headers },
  // Keep QuickJS in one JS file. Split chunks can import the worker entry again.
  worker: { format:'es', rolldownOptions:{output:{codeSplitting:false}} },
  build: { outDir, emptyOutDir:true, target:'es2023' },
  plugins: [mode==='cloudflare'&&(await import('@cloudflare/vite-plugin')).cloudflare(),{
    name:'rooms-assets', apply:'build',
    writeBundle(options) {
      if(this.environment.name!=='client')return
      const outDir=options.dir
      // Never ship the desktop code evaluator to a room.
      rmSync(resolve(outDir,'filter-worker.js'), {force:true})
      copyFileSync(resolve(root,'_headers'),resolve(outDir,'_headers'))
      for (const name of ['ThirdPartyNotices.txt','WebNotices.txt'])
        copyFileSync(resolve(root,'..',name),resolve(outDir,name))
    }
  }]
}))
