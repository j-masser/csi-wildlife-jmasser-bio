/* Lets the maps work when the site is opened straight from a folder (file://),
   where browsers block loading the .geojson files. Each map file also has a
   copy at data/NAME.geojson.js that is loaded as a script instead.
   Has no effect when the site is served from a web address. */
(function () {
  if (location.protocol !== 'file:' || !window.jQuery) return;
  var waiting = {};
  window.csiGeo = function (url, data) {
    var list = waiting[url] || [];
    waiting[url] = [];
    list.forEach(function (fn) { fn(data); });
  };
  var original = jQuery.getJSON;
  jQuery.getJSON = function (url, a, b) {
    if (!/\.geojson$/.test(url)) return original.apply(this, arguments);
    var done = typeof a === 'function' ? a : b;
    (waiting[url] = waiting[url] || []).push(done);
    var s = document.createElement('script');
    s.src = url + '.js';
    document.head.appendChild(s);
    return { done: function () { return this; }, fail: function () { return this; } };
  };
})();
