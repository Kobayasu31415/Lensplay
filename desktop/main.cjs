const { app, BrowserWindow, dialog, ipcMain, Menu, protocol, screen, session, systemPreferences } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')

const root = path.join(__dirname, '..', 'dist')
const page = 'lens://app/index.html'
const codeLimit = 1024 * 1024
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
}

const appCSP = [
  "default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self'", "connect-src 'self'",
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
  "media-src 'self' blob:"
].join('; ')
// Only the standalone filter worker evaluates user programs. It cannot load scripts or fetch.
const workerCSP = "default-src 'none'; script-src 'unsafe-eval'; worker-src 'none'; connect-src 'none'"

app.setName('Lensplay')
app.commandLine.appendSwitch('disable-background-networking')
protocol.registerSchemesAsPrivileged([{
  scheme: 'lens', privileges: { standard: true, secure: true, supportFetchAPI: true }
}])

async function serve(request) {
  const missing = () => new Response(null, { status: 404 })
  if (request.method !== 'GET' || !request.url.startsWith('lens://app/')) return missing()
  try {
    const name = decodeURIComponent(new URL(request.url).pathname)
    const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name))
    const mime = types[path.extname(file).toLowerCase()]
    if (!file.startsWith(root + path.sep) || !mime) return missing()
    const isWorker = file === path.join(root, 'filter-worker.js')
    return new Response(await fs.readFile(file), {
      headers: {
        'Content-Type': mime,
        'Content-Security-Policy': isWorker ? workerCSP : appCSP,
        'X-Content-Type-Options': 'nosniff',
        'Permissions-Policy': 'microphone=(), display-capture=(), geolocation=(), camera=(self)'
      }
    })
  } catch {
    return missing()
  }
}

function secureWindow(win) {
  const contents = win.webContents
  const ses = contents.session
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-frame-navigate', event => event.preventDefault())
  contents.on('will-attach-webview', event => event.preventDefault())
  ses.on('will-download', event => event.preventDefault())
  ses.webRequest.onBeforeRequest(({ url }, done) => {
    done({ cancel: !/^(lens:\/\/app\/|blob:lens:\/\/app\/|data:)/.test(url) })
  })
  const trusted = (sender, details) => sender === contents && details.isMainFrame &&
    contents.getURL() === page && details.requestingUrl === page

  ses.setPermissionCheckHandler((sender, permission, origin, details) =>
    trusted(sender, details) && (permission === 'clipboard-sanitized-write' ||
      (permission === 'media' && details.mediaType === 'video')))
  ses.setPermissionRequestHandler((sender, permission, done, details) => {
    done(trusted(sender, details) && (permission === 'clipboard-sanitized-write' ||
      (permission === 'media' && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'video')))
  })
}

// Open afresh on each poll so an editor can save by replacing the file atomically.
// Do not follow a replacement symlink or read more than the allowed code size.
async function readLinkedCode(filePath) {
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants
  const handle = await fs.open(filePath, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size > codeLimit) throw new Error('無効な連携ファイルです')
    const buffer = Buffer.alloc(stat.size + 1)
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
    if (bytesRead !== stat.size) return undefined // A write is still in progress.
    return buffer.toString('utf8', 0, bytesRead).replace(/^\uFEFF/, '')
  } finally {
    await handle.close()
  }
}

function registerLink(win, handle) {
  let generation = 0
  let timer
  function stop() {
    generation++
    clearTimeout(timer)
  }
  win.on('closed', stop)
  win.webContents.on('did-start-navigation', stop)
  win.webContents.on('render-process-gone', stop)
  handle('stop-link', stop)

  handle('start-link', async code => {
    if (typeof code !== 'string' || Buffer.byteLength(code) > codeLimit) {
      throw new Error('1 MB 以下のコードを指定してください')
    }
    const pending = generation
    const documents = app.getPath('documents')
    const skydive = path.join(documents, 'Skydive')
    const exists = await fs.lstat(skydive).then(stat => stat.isDirectory(), () => false)
    if (generation !== pending) return null
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: '連携する新しいファイルを作成',
      message: 'このファイルの変更をアプリに反映します。新しいファイル名を指定してください。',
      defaultPath: path.join(exists ? skydive : documents, 'Lensplay-' + Date.now() + '.js'),
      filters: [{ name: 'JavaScript', extensions: ['js'] }]
    })
    if (canceled || !filePath || generation !== pending) return null
    if (!path.isAbsolute(filePath) || !/\.js$/i.test(filePath)) {
      throw new Error('拡張子 .js のファイル名を指定してください')
    }
    try {
      await fs.writeFile(filePath, code, { flag: 'wx', mode: 0o600 })
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('同名のファイルがあります。新しい名前を指定してください')
      throw error
    }
    if (generation !== pending) return null
    stop()
    const current = generation
    let previous = code.replace(/^\uFEFF/, '')
    let missingSince
    const poll = async () => {
      try {
        const next = await readLinkedCode(filePath)
        if (generation !== current) return
        missingSince = undefined
        if (next !== undefined && next !== previous) {
          previous = next
          win.webContents.send('lens:linked-code', filePath, next)
        }
      } catch (error) {
        if (generation !== current) return
        missingSince ??= Date.now()
        if (error.code !== 'ENOENT' || Date.now() - missingSince >= 2000) {
          stop()
          if (!win.isDestroyed()) win.webContents.send('lens:linked-code', filePath, null)
          return
        }
      }
      timer = setTimeout(poll, 350)
    }
    timer = setTimeout(poll, 350)
    return filePath
  })
}

function registerActions(win) {
  function handle(name, action) {
    ipcMain.handle('lens:' + name, (event, ...args) => {
      if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame ||
          event.senderFrame.url !== page) throw new Error('アクセスできません')
      return action(...args)
    })
  }

  registerLink(win, handle)
  // Read the macOS setting directly: getUserMedia alone cannot tell a denied
  // camera from a restricted or busy one. A fake test device needs no consent.
  const fakeCamera = app.commandLine.hasSwitch('use-fake-device-for-media-stream')
  handle('camera-access', () => fakeCamera ? 'granted' : systemPreferences.getMediaAccessStatus('camera'))
  handle('ask-camera-access', () => fakeCamera || systemPreferences.askForMediaAccess('camera'))
  handle('pin', pinned => {
    win.setAlwaysOnTop(pinned === true)
    return win.isAlwaysOnTop()
  })
  handle('open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'フィルターコードを開く',
      filters: [{ name: 'JavaScript・テキスト', extensions: ['js', 'txt'] }],
      properties: ['openFile']
    })
    if (canceled || !filePaths.length) return null
    const file = filePaths[0]
    const stat = await fs.stat(file)
    if (!stat.isFile() || !/\.(js|txt)$/i.test(file) || stat.size > codeLimit) {
      throw new Error('1 MB 以下の .js または .txt ファイルを選択してください')
    }
    return (await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '')
  })
  handle('save', async (kind, data, suggestedName) => {
    const photo = kind === 'png'
    const valid = photo
      ? data instanceof ArrayBuffer && data.byteLength <= 64 * 1024 * 1024 &&
        Buffer.from(data).subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      : kind === 'js' && typeof data === 'string' && Buffer.byteLength(data) <= codeLimit
    if (!valid) throw new Error('保存するデータの形式またはサイズを確認してください')
    const name = path.basename(typeof suggestedName === 'string' ? suggestedName : '')
      .replace(/\.(js|png)$/i, '').replace(/[:\x00-\x1f]/g, '').slice(0, 90) || 'Lensplay'
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: photo ? '写真を保存' : 'フィルターコードを保存',
      defaultPath: path.join(app.getPath(photo ? 'pictures' : 'documents'), name + '.' + kind),
      filters: [{ name: photo ? 'PNG 画像' : 'JavaScript', extensions: [kind] }]
    })
    if (canceled || !filePath) return false
    await fs.writeFile(filePath, photo ? Buffer.from(data) : data)
    return true
  })
}

function installMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Lensplay', submenu: [
      { role: 'about', label: 'Lensplay について' },
      { type: 'separator' },
      { role: 'hide', label: 'Lensplay を隠す' },
      { role: 'hideOthers', label: 'ほかを隠す' },
      { role: 'unhide', label: 'すべてを表示' },
      { type: 'separator' },
      { role: 'quit', label: 'Lensplay を終了' }
    ] },
    { label: '編集', submenu: [
      { role: 'undo', label: '取り消す' }, { role: 'redo', label: 'やり直す' },
      { type: 'separator' },
      { role: 'cut', label: 'カット' }, { role: 'copy', label: 'コピー' },
      { role: 'paste', label: 'ペースト' }, { role: 'selectAll', label: 'すべてを選択' }
    ] },
    { label: 'ウインドウ', submenu: [
      { role: 'minimize', label: 'しまう' }, { role: 'zoom', label: '拡大／縮小' },
      { role: 'togglefullscreen', label: 'フルスクリーンを切り替え' },
      { role: 'close', label: '閉じる' }
    ] }
  ]))
}

app.whenReady().then(async () => {
  session.defaultSession.protocol.handle('lens', serve)
  installMenu()
  const area = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    title: 'Lensplay',
    width: Math.min(1390, area.width), height: Math.min(886, area.height),
    minWidth: Math.min(1040, area.width), minHeight: Math.min(660, area.height),
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 19 },
    backgroundColor: '#161719', show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      webviewTag: false, spellcheck: false, devTools: !app.isPackaged
    }
  })
  secureWindow(win)
  registerActions(win)
  win.once('ready-to-show', () => win.show())
  await win.loadURL(page)
})

app.on('window-all-closed', () => app.quit())
