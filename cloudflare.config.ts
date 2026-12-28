// Static assets only. The camera, filter VM and WebRTC run in the browser.
export default {
  worker: {
    name: 'lensplay',
    compatibilityDate: '2026-12-28',
    workersDev: true,
    previewUrls: false,
    observability: { enabled: true, traces: { enabled: true } },
  },
}
