import { bindings } from '@cloudflare/config/public'

export default {
  worker: {
    name: 'lensplay',
    entrypoint: './worker/index.js',
    compatibilityDate: '2026-12-28',
    workersDev: true,
    previewUrls: false,
    observability: { enabled: true, traces: { enabled: false } },
    // OPENAI_API_KEY is an optional Worker secret, never a Vite variable.
    env: {
      PROMPT_RATE: bindings.rateLimit({namespace:'1001',simple:{limit:5,period:60}}),
    },
  },
}
