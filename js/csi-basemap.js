/* Shows a simple background map of Africa (Natural Earth country borders and
   names, public domain) when the online CARTO map can't be reached, e.g. because a
   school filter blocks it. If the online map loads normally, nothing changes. */
window.csiBasemap = function (L, map) {
  if (!window.CSI_BASEMAP) return;
  var shown = false, anyLoaded = false, layer = null, labels = [];

  function addStyles() {
    if (document.getElementById('csi-basemap-style')) return;
    var s = document.createElement('style');
    s.id = 'csi-basemap-style';
    s.textContent =
      '.csi-country-label{pointer-events:none;background:none;border:none}' +
      '.csi-country-label div{position:absolute;left:0;top:0;transform:translate(-50%,-50%);' +
      'white-space:nowrap;text-align:center;font:600 11px/1.15 Raleway,Helvetica,Arial,sans-serif;' +
      'color:#5c5c5c;letter-spacing:.02em;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 2px #fff}';
    document.head.appendChild(s);
  }

  // split long names onto up to three short lines
  function wrap(name) {
    var words = name.split(' ');
    if (name.length <= 12 || words.length < 2) return { html: name, width: name.length };
    var lines = Math.min(3, Math.ceil(name.length / 12)), target = Math.ceil(name.length / lines);
    var out = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var next = cur ? cur + ' ' + words[i] : words[i];
      if (cur && next.length > target && out.length < lines - 1) { out.push(cur); cur = words[i]; }
      else cur = next;
    }
    out.push(cur);
    var width = 0;
    for (var j = 0; j < out.length; j++) width = Math.max(width, out[j].length);
    return { html: out.join('<br>'), width: width };
  }

  function addLabels() {
    var data = window.CSI_BASEMAP_LABELS || [];
    addStyles();
    for (var i = 0; i < data.length; i++) {
      var d = data[i], w = wrap(d.n);
      var m = L.marker([d.lat, d.lng], {
        icon: L.divIcon({ className: 'csi-country-label', html: '<div>' + w.html + '</div>', iconSize: [0, 0] }),
        clickable: false, keyboard: false, zIndexOffset: -1000
      });
      labels.push({ marker: m, km: Math.sqrt(d.km2), textPx: w.width * 6.2 });
    }
    update();
    map.on('zoomend', update);
  }

  // show a label only when its country is big enough on screen for the name to fit
  function update() {
    var pxPerKm = 256 * Math.pow(2, map.getZoom()) / 40075;
    for (var i = 0; i < labels.length; i++) {
      var l = labels[i], fits = l.km * pxPerKm >= l.textPx * 0.6;
      if (fits && !map.hasLayer(l.marker)) l.marker.addTo(map);
      else if (!fits && map.hasLayer(l.marker)) map.removeLayer(l.marker);
    }
  }

  function show() {
    if (shown) return;
    shown = true;
    map.getContainer().style.background = '#d4dadc';
    layer = L.geoJson(window.CSI_BASEMAP, {
      clickable: false,
      style: function () {
        return { color: '#a9a9a9', weight: 0.8, opacity: 1, fillColor: '#f4f3f0', fillOpacity: 1, clickable: false };
      }
    }).addTo(map);
    layer.bringToBack();
    addLabels();
    if (map.attributionControl) map.attributionControl.addAttribution('Natural Earth');
  }

  // keep the background underneath the elephant data, which loads afterwards
  map.on('layeradd', function (e) {
    if (layer && e.layer !== layer && !(e.layer instanceof L.TileLayer) && !(e.layer instanceof L.Marker)) {
      setTimeout(function () { layer.bringToBack(); }, 0);
    }
  });

  function watch(t) {
    if (!(t instanceof L.TileLayer) || t._csiWatched) return;
    t._csiWatched = true;
    t.on('tileload', function () { anyLoaded = true; });
    t.on('tileerror', show);
  }
  for (var id in map._layers) watch(map._layers[id]);
  map.on('layeradd', function (e) { watch(e.layer); });

  // a filter may also just hang the connection: fall back after a few seconds
  setTimeout(function () { if (!anyLoaded) show(); }, 4000);
};
