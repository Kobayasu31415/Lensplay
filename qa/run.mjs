// node qa/run.mjs [name …] runs every check, or only the named ones.
import {execFileSync} from 'node:child_process'
import {mkdtempSync, rmSync} from 'node:fs'
import path from 'node:path'

const scratch=mkdtempSync(path.resolve('../lensplay-test-'))
const checks=['association','crossing','camera','multiple','smoke','links','video-crossing']
const chosen=process.argv.slice(2)
for(const name of chosen)if(!checks.includes(name))throw Error('Unknown check: '+name)
const env={...process.env, QA_DIR:scratch}
// Feed portraits to a virtual camera instead of opening a real one.
const film=(name,filter)=>execFileSync('ffmpeg',['-loglevel','error','-y','-loop','1','-i','qa/fixtures/'+name+'.png',
  '-vf',filter+',fps=24,format=yuv420p','-t','4',scratch+'/'+name+'.y4m'],{stdio:'inherit'})
try {
  film('solo',"crop=1176:882:'(in_w-out_w)/2+140*sin(2*PI*t/4)':(in_h-out_h)/2,scale=800:600")
  film('pair','crop=1364:1023,scale=1280:960')
  for (const file of chosen.length?chosen:checks) execFileSync(process.execPath,['qa/'+file+'.mjs'],{env,stdio:'inherit'})
} finally {
  if (!process.env.KEEP_TEST) rmSync(scratch,{recursive:true,force:true})
  else console.log('QA directory',scratch)
}
