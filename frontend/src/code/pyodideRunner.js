import { runStandaloneEvaluator } from './clientPaperToCode'

let _pyodidePromise = null

async function getPyodide() {
  if (_pyodidePromise) return _pyodidePromise
  _pyodidePromise = (async () => {
    if (typeof window === 'undefined') throw new Error('No window')
    if (!window.loadPyodide) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script')
        s.src = 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js'
        s.async = true
        s.onload = resolve
        s.onerror = () => reject(new Error('Pyodide CDN unavailable'))
        document.head.appendChild(s)
      })
    }
    const py = await window.loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/' })
    await py.loadPackage('numpy')
    return py
  })().catch((err) => {
    _pyodidePromise = null
    throw err
  })
  return _pyodidePromise
}

export async function runInBrowserPython(code, params = {}) {
  const t0 = performance.now()
  try {
    const py = await getPyodide()
    py.globals.set('__PL_CODE__', code)
    py.globals.set('__PL_PARAMS_JSON__', JSON.stringify(params || {}))
    const raw = await py.runPythonAsync(`
import io, json, math, contextlib
import numpy as np
PARAMS = json.loads(__PL_PARAMS_JSON__)
__PAPERLOOP_RESULT__ = {}
def emit_result(obj):
    if isinstance(obj, dict):
        __PAPERLOOP_RESULT__.update(obj)
_buf = io.StringIO()
with contextlib.redirect_stdout(_buf):
    exec(__PL_CODE__, globals())
json.dumps({
    "stdout": _buf.getvalue()[:24000],
    "result": __PAPERLOOP_RESULT__,
}, default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o))
`)
    const parsed = JSON.parse(raw)
    return {
      ok: true,
      status: 'tested',
      runner: 'Pyodide (WASM Python + NumPy)',
      stdout: parsed.stdout || 'Executed cleanly in Pyodide.',
      stderr: '',
      errorExplanation: '',
      result: parsed.result,
      executionMs: Math.round(performance.now() - t0),
    }
  } catch (err) {
    const msg = String(err?.message || err || '')
    if (msg.includes('Pyodide CDN unavailable') || msg.includes('Failed to fetch')) {
      const fb = runStandaloneEvaluator(code, params)
      return { ...fb, runner: 'Browser JS Evaluator (Offline Fallback)' }
    }
    return {
      ok: false,
      status: 'runtime_error',
      runner: 'Pyodide (WASM Python + NumPy)',
      stdout: '',
      stderr: msg,
      errorExplanation: 'Check syntax, indentation, and NumPy array shapes.',
      result: null,
      executionMs: Math.round(performance.now() - t0),
    }
  }
}
