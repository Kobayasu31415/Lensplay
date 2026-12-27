import {execFileSync} from 'node:child_process'
import {mkdtempSync, rmSync, mkdirSync} from 'node:fs'
import path from 'node:path'

const scratch=mkdtempSync(path.resolve('../lensplay-test-'))
// Use a moving crop of the bundled sample instead of any camera device.
const env={...process.env, QA_DIR:scratch}
try {
  execFileSync('ffmpeg',['-loglevel','error','-y','-loop','1','-i','public/demo.png','-vf',
    "crop=1176:882:'(in_w-out_w)/2+140*sin(2*PI*t/4)':(in_h-out_h)/2,scale=800:600,fps=24,format=yuv420p",
    '-t','4',scratch+'/fake.y4m'],{stdio:'inherit'})
  for (const file of ['association','crossing','multiple','smoke','links','video-crossing']) execFileSync(process.execPath,['qa/'+file+'.mjs'],{env,stdio:'inherit'})
} finally {
  if (!process.env.KEEP_TEST) rmSync(scratch,{recursive:true,force:true})
  else console.log('QA directory',scratch)
}
