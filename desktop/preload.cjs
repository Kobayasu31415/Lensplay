const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('lensplay', {
  save: (kind, data, suggestedName) => ipcRenderer.invoke('lens:save', kind, data, suggestedName),
  openCode: () => ipcRenderer.invoke('lens:open'),
  startLink: code => ipcRenderer.invoke('lens:start-link', code),
  stopLink: () => ipcRenderer.invoke('lens:stop-link'),
  onLinkedCode: callback => {
    const listener = (_event, filePath, code) => callback(filePath, code)
    ipcRenderer.on('lens:linked-code', listener)
    return () => { ipcRenderer.removeListener('lens:linked-code', listener) }
  },
  cameraAccess: () => ipcRenderer.invoke('lens:camera-access'),
  askCameraAccess: () => ipcRenderer.invoke('lens:ask-camera-access'),
  setPinned: pinned => ipcRenderer.invoke('lens:pin', pinned)
})
