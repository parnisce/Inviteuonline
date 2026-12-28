// Client-side image preparation: decode whatever the browser can show, turn it the right way up,
// shrink it and re-save it as a clean JPEG (or PNG for logos that need transparency).
// This avoids upload failures caused by wrong/missing MIME types, huge phone photos, EXIF rotation
// or formats the storage bucket does not list (HEIC on Safari, GIF stills, ".jfif", ...).

export const MAX_EDGE = 2400

/** Scale (w, h) down so the longest side is at most `max`; never scales up. */
export function fitSize(w, h, max = MAX_EDGE) {
  const longest = Math.max(w, h)
  if (!longest || longest <= max) return { width: w, height: h }
  const k = max / longest
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }
}

const looksLikeImage = (file) => /^image\//i.test(file.type) || /\.(jpe?g|jfif|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || '')

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally { URL.revokeObjectURL(url) }
}

/**
 * @returns {Promise<{ blob: Blob, name: string, type: string }>}
 * Throws an Error with a plain-language message when the file is not a readable picture.
 */
export async function prepareImage(file, { maxEdge = MAX_EDGE, quality = 0.88, keepAlpha = false } = {}) {
  if (!file || !looksLikeImage(file)) throw new Error('That file is not a picture. Choose a JPG, PNG or WebP photo.')
  let src
  try { src = await decode(file) } catch { throw new Error('This browser could not open that picture. Try saving it as a JPG or PNG and upload it again.') }
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height
  const { width, height } = fitSize(sw, sh, maxEdge)
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const ctx = canvas.getContext('2d')
  const png = keepAlpha && /png|webp|gif/i.test(file.type || file.name)
  if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height) }
  ctx.drawImage(src, 0, 0, width, height)
  src.close?.()
  const type = png ? 'image/png' : 'image/jpeg'
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality))
  if (!blob) throw new Error('Could not process that picture. Try a smaller one.')
  const base = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo'
  return { blob, type, name: `${base}.${png ? 'png' : 'jpg'}` }
}
