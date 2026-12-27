import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import { access, cp, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import manifest from './package.json' with { type: 'json' }
import electron from 'electron/package.json' with { type: 'json' }

if (process.platform !== 'darwin') throw new Error('アプリの署名には macOS が必要です。')

const root = import.meta.dirname
const out = resolve(root, '..', 'packaged')
const icon = join(root, 'desktop', 'Lensplay.icns')
const { name, productName, version, main } = manifest
await Promise.all([access(icon), access(join(root, 'dist', 'index.html'))])

// The renderer is already bundled by Vite. Only the native shell and its static assets ship.
const stage = await mkdtemp(resolve(root, '..', '.lensplay-stage-'))
try {
  await mkdir(join(stage, 'desktop'))
  await Promise.all([
    cp(join(root, 'dist'), join(stage, 'dist'), { recursive: true }),
    ...['main.cjs', 'preload.cjs'].map(file =>
      cp(join(root, 'desktop', file), join(stage, 'desktop', file))),
    writeFile(join(stage, 'package.json'), JSON.stringify({ name, productName, version, main }))
  ])

  const [dir] = await packager({
    dir: stage, out, name: productName,
    electronVersion: electron.version,
    platform: 'darwin', arch: 'arm64',
    icon, overwrite: true, asar: true, prune: false,
    appBundleId: 'local.lensplay.studio',
    appCategoryType: 'public.app-category.photography',
    appVersion: version,
    usageDescription: {
      Camera: '顔の動きに合わせてフィルターを描画します。映像はこのMac内でのみ処理されます。'
    },
    extendInfo: {
      CFBundleDevelopmentRegion: 'ja',
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false }
    }
  })

  // Electron ships generic usage strings for hardware Lensplay never requests.
  const bundle = join(dir, productName + '.app')
  const plist = join(bundle, 'Contents', 'Info.plist')
  const licenseDir=join(bundle, 'Contents', 'Resources', 'Notices')
  await mkdir(licenseDir)
  for (const name of ['LICENSE','LICENSES.chromium.html']) {
    await cp(join(dir,name),join(licenseDir, name==='LICENSE'?'Electron-LICENSE.txt':name))
  }
  await cp(join(root,'ThirdPartyNotices.txt'),join(licenseDir,'ThirdPartyNotices.txt'))
  const info = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist]))
  // Give the Finder icon the product name rather than Electron's placeholder.
  const resource=join(bundle,'Contents','Resources')
  const iconName=productName+'.icns'
  if(info.CFBundleIconFile !== iconName) {
    await rename(join(resource,info.CFBundleIconFile),join(resource,iconName))
    execFileSync('/usr/bin/plutil',['-replace','CFBundleIconFile','-string',iconName,plist])
  }
  for (const key of ['NSMicrophoneUsageDescription', 'NSAudioCaptureUsageDescription',
    'NSBluetoothAlwaysUsageDescription', 'NSBluetoothPeripheralUsageDescription']) {
    if (Object.hasOwn(info, key)) execFileSync('/usr/bin/plutil', ['-remove', key, plist])
  }

  // Local ad-hoc signature for this Mac. No distribution certificate or notarization.
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', bundle],
    { stdio: 'inherit' })
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=1', bundle],
    { stdio: 'inherit' })
  console.log(bundle)
} finally {
  await rm(stage, { recursive: true })
}
