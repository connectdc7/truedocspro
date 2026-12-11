// Client-side upload guard: checks the extension, size, and the file's actual
// leading bytes (so a renamed .exe can't pass as a .pdf). The storage bucket
// enforces the same limits server-side.
const MAX_MB = 25

const SIGNATURES = {
  pdf: [[0x25, 0x50, 0x44, 0x46]], // %PDF
  jpg: [[0xff, 0xd8, 0xff]],
  jpeg: [[0xff, 0xd8, 0xff]],
  png: [[0x89, 0x50, 0x4e, 0x47]],
}

export async function checkUpload(file) {
  if (!file) return 'Please choose a file.'
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  if (!SIGNATURES[ext]) return 'Only PDF, JPG, or PNG files are accepted.'
  if (file.size > MAX_MB * 1024 * 1024) return `That file is larger than ${MAX_MB} MB.`
  if (file.size === 0) return 'That file is empty.'
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const ok = SIGNATURES[ext].some((sig) => sig.every((b, i) => head[i] === b))
  if (!ok) return 'That file doesn’t look like a valid ' + ext.toUpperCase() + '. Please re-save it and try again.'
  return null
}

// Friendly, non-blocking quality check for photos of documents (JPG/PNG only).
// Returns a short warning string, or null when the photo looks fine or can't be checked.
export async function imageQualityWarning(file) {
  try {
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (!['jpg', 'jpeg', 'png'].includes(ext)) return null
    const bmp = await createImageBitmap(file)
    const { width, height } = bmp
    if (Math.min(width, height) < 900) {
      bmp.close?.()
      return 'This photo is small and may be hard to read. Try again closer, or use your phone’s highest quality.'
    }
    const scale = Math.min(1, 700 / Math.max(width, height))
    const w = Math.round(width * scale)
    const h = Math.round(height * scale)
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close?.()
    const { data } = ctx.getImageData(0, 0, w, h)
    const g = new Float32Array(w * h)
    let sum = 0
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      g[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
      sum += g[p]
    }
    if (sum / g.length < 70) return 'This photo looks dark. Try again with more light.'
    // Variance of the Laplacian: low values mean few sharp edges (blur)
    let n = 0
    let s = 0
    let s2 = 0
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]
        s += l
        s2 += l * l
        n++
      }
    }
    const variance = s2 / n - (s / n) ** 2
    if (variance < 40) return 'This photo looks blurry. Hold the phone steady, tap to focus, and try again.'
    return null
  } catch {
    return null
  }
}
