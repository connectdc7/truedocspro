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
