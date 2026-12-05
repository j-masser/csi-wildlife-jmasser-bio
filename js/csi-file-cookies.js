/* When the site is opened straight from a folder (file://), browsers don't keep
   cookies, so the "case solved" progress would be lost. This keeps it in
   localStorage instead. Has no effect when the site is served from a web address. */
(function () {
  if (location.protocol !== 'file:') return;
  try {
    var KEY = 'csi-wildlife-cookies';
    var load = function () { return JSON.parse(localStorage.getItem(KEY) || '{}'); };
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: function () {
        var c = load();
        return Object.keys(c).map(function (k) { return k + '=' + c[k]; }).join('; ');
      },
      set: function (v) {
        var pair = String(v).split(';')[0];
        var i = pair.indexOf('=');
        if (i < 1) return;
        var name = pair.slice(0, i).trim(), value = pair.slice(i + 1).trim();
        var c = load();
        if (/expires=Thu, 01 Jan 1970/i.test(v) || /max-age=-?0\b/i.test(v)) delete c[name];
        else c[name] = value;
        localStorage.setItem(KEY, JSON.stringify(c));
      }
    });
  } catch (e) {}
})();
