// Windows 7 sürümü Electron 22 (Node 16) ile çalışır; Baileys'in beklediği
// yeni Node özelliklerini burada tamamlıyoruz.
const nodeCrypto = require('node:crypto')
if (!globalThis.crypto) globalThis.crypto = nodeCrypto.webcrypto
if (!globalThis.fetch) {
  const undici = require('undici')
  Object.assign(globalThis, {
    fetch: undici.fetch,
    Headers: undici.Headers,
    Request: undici.Request,
    Response: undici.Response,
    FormData: undici.FormData
  })
}
if (!globalThis.structuredClone) globalThis.structuredClone = v => require('node:v8').deserialize(require('node:v8').serialize(v))
if (!AbortSignal.timeout) {
  AbortSignal.timeout = ms => {
    const c = new AbortController()
    setTimeout(() => c.abort(new Error('TimeoutError')), ms).unref?.()
    return c.signal
  }
}
const asyncHooks = require('node:async_hooks')
if (!asyncHooks.AsyncLocalStorage.snapshot) {
  asyncHooks.AsyncLocalStorage.snapshot = () => {
    const kaynak = new asyncHooks.AsyncResource('snapshot')
    return (fn, ...args) => kaynak.runInAsyncScope(fn, undefined, ...args)
  }
}
if (!asyncHooks.AsyncLocalStorage.bind) {
  asyncHooks.AsyncLocalStorage.bind = fn => asyncHooks.AsyncResource.bind(fn)
}
