// Demo and starter content can carry its pictures inside the record itself (a small "data:image/..." address) instead of
// a file in storage, so a sample wedding can show real-looking photos without anyone uploading anything.
// Only image data addresses are accepted here. Web addresses are never passed through: a couple could otherwise make
// their invitation load a picture from any website (a tracking pixel) when guests open it.
export const isInlineImage = (path) => typeof path === 'string' && /^data:image\/(svg\+xml|png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(path)
