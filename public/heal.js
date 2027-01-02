// Self-repair after a deploy. While a new version is going live, a browser can be handed the new page but get an
// HTML "not found" page where a stylesheet or script should be (and keep it for a few minutes). The page then loads
// unstyled or blank. When a built file of this site (under /assets/) fails to load, fetch it again from the network
// (which also replaces the bad copy in the browser cache) and, once the real file arrives, reload the page.
// It tries a few times, reloads at most twice per visit, and does nothing when everything loads normally.
(function () {
  var KEY = 'nuptera.heal', MAX_RELOADS = 2, WAITS = [2000, 5000, 10000], seen = {}

  function reloads() { try { return Number(sessionStorage.getItem(KEY)) || 0 } catch (e) { return 0 } }
  function remember() { try { sessionStorage.setItem(KEY, String(reloads() + 1)) } catch (e) { /* storage blocked: the reload limit then relies on one attempt per address */ } }

  // What to look for, or null when the failed element is not one of our built files.
  function wanted(el) {
    if (!el || (el.tagName !== 'LINK' && el.tagName !== 'SCRIPT')) return null
    var u
    try { u = new URL(el.tagName === 'LINK' ? el.href : el.src, location.href) } catch (e) { return null }
    if (u.origin !== location.origin || u.pathname.indexOf('/assets/') !== 0) return null
    if (el.tagName === 'LINK' && String(el.rel).toLowerCase() !== 'stylesheet') return null
    return { url: u.href, type: el.tagName === 'LINK' ? /css/i : /javascript|ecmascript/i }
  }

  function attempt(w, n) {
    function retry() { if (n < WAITS.length) setTimeout(function () { attempt(w, n + 1) }, WAITS[n]) }
    fetch(w.url, { cache: 'reload' }).then(function (r) {
      if (r.ok && w.type.test(r.headers.get('content-type') || '')) { remember(); location.reload() } else retry()
    }).catch(retry)
  }

  // Resource errors do not bubble, so listen in the capture phase.
  window.addEventListener('error', function (e) {
    var w = wanted(e.target)
    if (!w || seen[w.url] || reloads() >= MAX_RELOADS) return
    seen[w.url] = true
    attempt(w, 0)
  }, true)
})()
