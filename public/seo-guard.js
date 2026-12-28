// Part of the search-engine HTML: the pre-rendered text belongs to one address only. If the same file is served
// for a different address (the app's fallback page), remove it before it can be seen.
(function () {
  var e = document.getElementById('seo-static')
  if (!e) return
  var p = location.pathname.replace(/\/+$/, '') || '/'
  if (p !== e.getAttribute('data-path')) e.parentNode.removeChild(e)
})()
