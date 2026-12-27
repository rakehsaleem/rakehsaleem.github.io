/* Rakeh Saleem, homepage masthead background: bridge inspection
   Self-contained: add this file to assets/ and one line to index.html, right
   after main.js:   <script src="assets/scenes.js"></script>
   It creates its own canvas inside <section class="mast">, adds its own CSS,
   and hides the old line-art bridge. To remove it, delete that one line.

   A point-cloud cable-stayed bridge; a modelled drone flies a real
   inspection route, its gimbal tracking each element, and damage, live load
   and strain are detected along the way.

   Three more scenes (agents, forecasting, models) and a scene switcher
   lived here until Dec 2026. They are kept in git under the tag
   scenes-four-v1:   git show scenes-four-v1:assets/scenes.js

   Colors come from the site's CSS variables, so light/dark just works.
   Pauses when scrolled away or the tab is hidden; reduced-motion users get
   one still frame; slower machines automatically get a lighter point cloud. */
(function () {
  /* ---------- set itself up: canvas, styles, retire the old line art ---------- */
  var mast = document.querySelector('.mast');
  if (!mast) return;
  var cv = document.getElementById('heroScan');
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'heroScan'; cv.setAttribute('aria-hidden', 'true'); mast.insertBefore(cv, mast.firstChild); }
  if (!cv.getContext) return;
  mast.classList.add('has-scan');
  if (!document.getElementById('heroScanCSS')) {
    var css = document.createElement('style'); css.id = 'heroScanCSS';
    css.textContent =
      '.mast.has-scan{padding-bottom:150px}' +
      '.mast.has-scan #heroScan{position:absolute;inset:0;width:100%;height:100%;z-index:-2;pointer-events:none;' +
        '-webkit-mask-image:linear-gradient(to bottom,#000 82%,transparent);mask-image:linear-gradient(to bottom,#000 82%,transparent)}' +
      '.mast.has-scan::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;' +
        'background:radial-gradient(ellipse 36% 44% at 50% 40%,color-mix(in srgb,var(--paper) 90%,transparent) 0%,color-mix(in srgb,var(--paper) 60%,transparent) 55%,transparent 100%)}' +
      '.hero-shell .hero-bg-inner img,.hero-shell #fallbackArt{display:none}' +
      '@media (max-width:760px){.mast.has-scan{padding-bottom:110px}' +
        '.mast.has-scan::after{background:linear-gradient(to bottom,color-mix(in srgb,var(--paper) 85%,transparent) 0%,color-mix(in srgb,var(--paper) 70%,transparent) 60%,transparent 74%)}}';
    document.head.appendChild(css);
  }
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONO = '"IBM Plex Mono", ui-monospace, monospace';
  var DENSE = window.innerWidth >= 760 ? 1 : 0.6;           // phones: ~40% fewer points

  /* ---------- colors from the site's CSS variables ---------- */
  var rgb = {};
  function hex(h) { h = (h || '#000').trim().replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function readColors() {
    var s = getComputedStyle(root);
    ['paper', 'card', 'tint', 'ink', 'faint', 'muted', 'line', 'teal', 'teal-bright'].forEach(function (k) { rgb[k] = hex(s.getPropertyValue('--' + k)); });
  }
  function rgba(k, a) { var c = rgb[k]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }
  function mix(k1, k2, t, a) {
    var c1 = rgb[k1], c2 = rgb[k2];
    return 'rgba(' + Math.round(c1[0] + (c2[0] - c1[0]) * t) + ',' + Math.round(c1[1] + (c2[1] - c1[1]) * t) + ',' + Math.round(c1[2] + (c2[2] - c1[2]) * t) + ',' + (a == null ? 1 : a).toFixed(3) + ')';
  }
  function isDark() { return root.getAttribute('data-theme') === 'dark'; }

  /* ---------- world: units, y up, deck runs along x ---------- */
  var L = 86, HW = 6.2, PY = 46, TOP = 36, WATER = -12;
  var LOAD_SPEED = 0.0042;
  function camber(x) { return 1.2 * (1 - (x / L) * (x / L)); }
  // point types: 0 deck, 1 pylon, 2 cable, 3 pier, 4 water, 5 reflection, 6 rail/lane, 7 truck(local), 10+ defect clusters
  var cableMid = function () { var px = PY, i = 3, ay = TOP - 1 - i * 0.82, ex = px + (4 + i * 3.2), f = 0.6; return { x: px + (ex - px) * f, y: ay + (camber(ex) - ay) * f, z: 1.6 + (HW - 1.6) * f }; }();
  var DEFECTS = [
    { x: -PY + 0.4, y: 12, z: 5.6, label: 'crack' },
    { x: -14, y: camber(-14) - 1.2, z: HW + 0.05, label: 'spalling' },
    { x: cableMid.x, y: cableMid.y, z: cableMid.z, label: 'cable corrosion' },
    { x: PY + 0.3, y: -3.4, z: 4.6, label: 'bearing wear' }
  ];
  var SENSORS = [-70, -30, -8, 22, 58];                       // strain gauges along the girder face toward the viewer

  /* ---------- the inspection route ----------
     Each stop: p = drone position, g = where the camera looks, l = what it is
     inspecting, d = ms to fly there from the previous stop. The drone eases
     into each stop, so it reads as deliberate, waypoint-to-waypoint flight.
     Written with the near side as +z for readability, then mirrored below: the
     viewer's camera sits on the -z side, so that is the side facing the visitor. */
  var PACE = 0.9;
  function cablePt(px, dir, i, step, f) {                   // a point a fraction f down a stay cable
    var ay = TOP - 1 - i * 0.82, ex = px + dir * (4 + i * step);
    return [px + (ex - px) * f, ay + (camber(ex) - ay) * f, 1.6 + (HW - 1.6) * f];
  }
  var ROUTE = [
    { p: [-72, -3, 15],    g: [-64, -6.5, 3.8],  l: 'pier',            d: 0 },
    { p: [-68, -7, 13.5],  g: [-64, -10, 3.8],   l: 'pier',            d: 2200 },
    { p: [-57, 3.6, 14.5], g: [-56, camber(-56) - 1.2, HW], l: 'deck girder', d: 2100 },
    { p: [-49.5, 3, 14.5], g: [-46.5, 2, 6.4],   l: 'tower leg',       d: 1800 },
    { p: [-49.5, 14, 15],  g: [-46.4, 12, 5.6],  l: 'tower leg',       d: 2500 },
    { p: [-49, 30, 15],    g: [-46, 29, 2.8],    l: 'tower leg',       d: 2300 },
    { p: [-50.5, 34.5, 13], g: cablePt(-PY, -1, 3, 3.2, 0.06), l: 'cable anchorage', d: 1700 },
    { p: [-58.5, 10.5, 15], g: cablePt(-PY, -1, 3, 3.2, 0.8),  l: 'stay cable', d: 3000 },
    { p: [-15, 3.8, 15],   g: [-14, camber(-14) - 1.2, HW], l: 'deck girder', d: 2400 },
    { p: [14, 3.8, 15],    g: [14, camber(14) - 1.2, HW],   l: 'deck girder', d: 3300 },
    { p: [41, 0.6, 13.5],  g: [PY + 0.3, -3.4, 4.6], l: 'bearing',       d: 2600 },
    { p: [50, 19, 15],     g: cablePt(PY, 1, 3, 3.2, 0.3), l: 'stay cable', d: 2400 },
    { p: [57, 10, 15],     g: cablePt(PY, 1, 3, 3.2, 0.62), l: 'stay cable', d: 1900 },
    { p: [68, -3, 13],     g: [64, -6.5, 3.8],   l: 'pier',            d: 2200 },
    { p: [68, -8, 12],     g: [64, -10, 3.8],    l: 'pier',            d: 1700 },
    { p: [82, 2, -4],      g: [70, -1, -HW],     l: 'far girder',      d: 1500 },
    { p: [62, 2.5, -18],   g: [62, camber(62) - 1.2, -HW], l: 'far girder', d: 1500 },
    { p: [-62, 2.5, -18],  g: [-62, camber(-62) - 1.2, -HW], l: 'far girder', d: 7600 },
    { p: [-82, 0, -4],     g: [-70, -1, -HW],    l: 'far girder',      d: 1500 },
    { p: [-72, -3, 15],    g: [-64, -6.5, 3.8],  l: 'pier',            d: 1700 }
  ];
  ROUTE.forEach(function (r) { r.p = [r.p[0], r.p[1], -r.p[2]]; r.g = [r.g[0], r.g[1], -r.g[2]]; });
  DEFECTS.forEach(function (d) { d.z = -d.z; });           // damage on the visible face too
  var CUM = [0], TOTAL = 0;
  ROUTE.forEach(function (r, i) { if (i) { TOTAL += r.d * PACE; CUM.push(TOTAL); } });
  function lerp3(a, b, e) { return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]; }
  function routeAt(t) {
    var tt = ((t % TOTAL) + TOTAL) % TOTAL, i = 1;
    while (i < CUM.length - 1 && CUM[i] < tt) i++;
    var u = (tt - CUM[i - 1]) / (CUM[i] - CUM[i - 1]);
    var e = 0.3 * u + 0.7 * u * u * (3 - 2 * u);              // ease into each stop
    return { p: lerp3(ROUTE[i - 1].p, ROUTE[i].p, e), g: lerp3(ROUTE[i - 1].g, ROUTE[i].g, e), l: ROUTE[i].l, seg: i };
  }

  var P, N;
  (function build() {
    var a = [], x, y, z, t, i, s, d = DENSE;
    function add(x, y, z, k) { a.push(x, y, z, k); }
    function rnd() { return Math.random() - 0.5; }
    for (x = -L; x <= L; x += 0.5 / d) {                      // deck top + girder faces + soffit
      for (z = -HW; z <= HW + 0.01; z += 0.78 / d) add(x + rnd() * 0.25, camber(x), z + rnd() * 0.15, 0);
      for (y = 0; y >= -2.4; y -= 0.4 / d) { add(x, camber(x) + y, HW, 0); add(x, camber(x) + y, -HW, 0); }
      if (Math.random() < 0.6 * d) add(x, camber(x) - 2.4, rnd() * 2 * HW, 0);
      add(x, camber(x) + 0.9, HW - 0.2, 6); add(x, camber(x) + 0.9, -HW + 0.2, 6);   // parapet rails
      if ((Math.floor(x / 3) % 2) === 0) add(x, camber(x) + 0.02, 0, 6);               // lane dashes
    }
    [-PY, PY].forEach(function (px) {                         // A-frame pylons (+ their reflections)
      for (t = 0; t <= 1; t += 0.006 / d) {
        y = WATER + (TOP - WATER) * t; var zo = 7.2 - 5.6 * t;
        for (s = -0.7; s <= 0.71; s += 0.35) {
          add(px + s, y, zo, 1); add(px + s, y, -zo, 1); add(px, y, zo + s * 0.6, 1); add(px, y, -zo - s * 0.6, 1);
          if (Math.random() < 0.35) { add(px + s, 2 * WATER - y, zo, 5); add(px + s, 2 * WATER - y, -zo, 5); }
        }
      }
      for (z = -6.8; z <= 6.8; z += 0.32) { add(px, -3.2, z, 1); add(px, -3.6, z, 1); add(px, TOP - 9, z * 0.38, 1); }
      var inward = px > 0 ? -1 : 1;
      for (i = 1; i <= 12; i++) {                             // stay cables: both fans, both planes
        var ay = TOP - 1 - i * 0.82;
        [[inward, 3.55], [-inward, 3.2]].forEach(function (f) {
          var ex = px + f[0] * (4 + i * f[1]);
          [-1, 1].forEach(function (side) {
            for (t = 0; t <= 1; t += 1 / (64 * d)) add(px + (ex - px) * t, ay + (camber(ex) - ay) * t, side * (1.6 + (HW - 1.6) * t), 2);
          });
        });
      }
    });
    [-64, -78, 64, 78].forEach(function (px) {                // approach piers
      for (y = WATER; y <= -2.2; y += 0.34) for (z = -4; z <= 4.01; z += 1.0) { add(px, y, z, 3); add(px + 1.2, y, z, 3); }
    });
    for (x = -120; x <= 120; x += 2.4 / d) for (z = -52; z <= 40; z += 2.4 / d) add(x + rnd(), WATER, z + rnd(), 4);   // water
    DEFECTS.forEach(function (df, j) {                        // dense clusters that light up when found
      for (i = 0; i < 70; i++) add(df.x + rnd() * 2.4, df.y + rnd() * 1.6, df.z + rnd() * 0.4, 10 + j);
    });
    P = new Float32Array(a); N = a.length / 4;
  })();

  /* ---------- the truck (live load): a small semi-trailer mesh, flat-shaded like the drone ----------
     Local frame: x forward along the deck, y up from the road, z across.
     Every face is wound to point away from its part's centre, so faces
     turned away from the camera can be skipped. */
  var TRUCK = (function () {
    var F = [];
    function face(v, col, c) {                                // orient the face outward from c
      var a = v[0], b = v[1], d = v[2];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      var n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], m = [0, 0, 0];
      v.forEach(function (p) { m[0] += p[0] / v.length; m[1] += p[1] / v.length; m[2] += p[2] / v.length; });
      if (n[0] * (m[0] - c[0]) + n[1] * (m[1] - c[1]) + n[2] * (m[2] - c[2]) < 0) v = v.slice().reverse();
      F.push({ v: v, c: col });
    }
    function box(x0, x1, y0, y1, z0, z1, col, rake) {        // rake: how far the top front edge sits back
      var xf = x1 - (rake || 0), c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
      face([[x0, y1, z0], [xf, y1, z0], [xf, y1, z1], [x0, y1, z1]], col, c);   // top
      face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], col, c);   // bottom
      face([[x0, y0, z0], [x1, y0, z0], [xf, y1, z0], [x0, y1, z0]], col, c);   // side
      face([[x0, y0, z1], [x1, y0, z1], [xf, y1, z1], [x0, y1, z1]], col, c);   // side
      face([[x1, y0, z0], [x1, y0, z1], [xf, y1, z1], [xf, y1, z0]], col, c);   // front
      face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], col, c);   // back
    }
    function wheel(cx, cz, r, w, n) {                         // axle across the deck
      var z0 = cz - w / 2, z1 = cz + w / 2, c = [cx, r, cz], o = [], i = [];
      for (var k = 0; k < n; k++) {
        var a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2;
        var p0 = [cx + r * Math.cos(a0), r + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), r + r * Math.sin(a1)];
        face([[p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1]], 'tyre', c);
        o.push([p0[0], p0[1], z1]); i.push([p0[0], p0[1], z0]);
      }
      face(o, 'tyre', c); face(i, 'tyre', c);
      face([[cx - 0.17, r - 0.17, z1 + 0.01], [cx + 0.17, r - 0.17, z1 + 0.01], [cx + 0.17, r + 0.17, z1 + 0.01], [cx - 0.17, r + 0.17, z1 + 0.01]], 'hub', c);
      face([[cx - 0.17, r - 0.17, z0 - 0.01], [cx + 0.17, r - 0.17, z0 - 0.01], [cx + 0.17, r + 0.17, z0 - 0.01], [cx - 0.17, r + 0.17, z0 - 0.01]], 'hub', c);
    }
    box(-3.9, 3.4, 0.6, 0.92, -0.86, 0.86, 'dark');           // chassis
    [-3.15, -2.3, 2.0, 2.95].forEach(function (x) { wheel(x, -0.86, 0.44, 0.34, 12); wheel(x, 0.86, 0.44, 0.34, 12); });
    box(-3.9, 1.3, 0.95, 3.0, -1.12, 1.12, 'body');           // trailer
    box(1.5, 3.45, 0.92, 1.72, -1.04, 1.04, 'cab');           // cab: lower body + hood
    box(1.5, 3.02, 1.72, 2.55, -0.98, 0.98, 'cab', 0.36);     // cab: upper, raked windshield
    var decals = [];                                          // drawn on top of the body, only when their face is in view
    function decal(v, col, c) { face(v, col, c); decals.push(F.pop()); }
    decal([[3.03, 1.79, -0.84], [3.03, 1.79, 0.84], [2.7, 2.48, 0.84], [2.7, 2.48, -0.84]], 'glass', [2.2, 2.1, 0]);   // windshield
    [-1, 1].forEach(function (sd) {
      decal([[2.02, 1.84, sd * 0.99], [2.86, 1.84, sd * 0.99], [2.68, 2.42, sd * 0.99], [2.02, 2.42, sd * 0.99]], 'glass', [2.2, 2.1, 0]);   // side windows
      decal([[-3.7, 1.22, sd * 1.13], [1.1, 1.22, sd * 1.13], [1.1, 1.4, sd * 1.13], [-3.7, 1.4, sd * 1.13]], 'stripe', [-1.3, 2, 0]);    // copper stripe
    });
    return { faces: F, decals: decals, lights: [[3.47, 1.15, -0.72], [3.47, 1.15, 0.72]], tail: [[-3.92, 1.05, -0.95], [-3.92, 1.05, 0.95]] };
  })();

  /* ---------- the drone: a small quadcopter mesh, flat-shaded ---------- */
  var DRONE = (function () {
    var F = [];                                               // faces: {v:[[x,y,z]...], c:'body'|'dark'|'accent'}
    function quad(a, b, c, d, col) { F.push({ v: [a, b, c, d], c: col }); }
    function box(cx, cy, cz, sx, sy, sz, col, taper) {
      var x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, k = taper || 0;
      var tx0 = x0 + k, tx1 = x1 - k, tz0 = z0 + k * 0.6, tz1 = z1 - k * 0.6;
      quad([tx0, y1, tz0], [tx1, y1, tz0], [tx1, y1, tz1], [tx0, y1, tz1], col);                    // top
      quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], col);                            // bottom
      quad([x0, y0, z0], [x1, y0, z0], [tx1, y1, tz0], [tx0, y1, tz0], col);                       // back z0
      quad([x1, y0, z1], [x0, y0, z1], [tx0, y1, tz1], [tx1, y1, tz1], col);                       // front z1
      quad([x1, y0, z0], [x1, y0, z1], [tx1, y1, tz1], [tx1, y1, tz0], col);                       // +x
      quad([x0, y0, z1], [x0, y0, z0], [tx0, y1, tz0], [tx0, y1, tz1], col);                       // -x
    }
    function cyl(cx, cy, cz, r, h, n, col) {
      var top = [], bot = [];
      for (var i = 0; i < n; i++) {
        var a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
        quad([cx + r * Math.cos(a0), cy - h / 2, cz + r * Math.sin(a0)], [cx + r * Math.cos(a1), cy - h / 2, cz + r * Math.sin(a1)],
             [cx + r * Math.cos(a1), cy + h / 2, cz + r * Math.sin(a1)], [cx + r * Math.cos(a0), cy + h / 2, cz + r * Math.sin(a0)], col);
        top.push([cx + r * Math.cos(a0), cy + h / 2, cz + r * Math.sin(a0)]); bot.unshift([cx + r * Math.cos(a0), cy - h / 2, cz + r * Math.sin(a0)]);
      }
      F.push({ v: top, c: col }); F.push({ v: bot, c: col });
    }
    // body (x is forward): tapered shell, top cover, battery
    box(0, 0, 0, 2.6, 0.62, 1.25, 'body', 0.22);
    box(-0.1, 0.42, 0, 1.6, 0.22, 0.85, 'body', 0.12);
    box(-1.05, 0.05, 0, 0.5, 0.42, 0.9, 'dark');
    // four arms in an X, motors at the tips
    var M = [[1.75, 1.75], [1.75, -1.75], [-1.75, 1.75], [-1.75, -1.75]];
    M.forEach(function (m) {
      var len = Math.hypot(m[0], m[1]), ux = m[0] / len, uz = m[1] / len, w = 0.13, h = 0.16, y = 0.12;
      var px = -uz * w, pz = ux * w, ex = m[0], ez = m[1], sx = ux * 0.5, sz = uz * 0.5;
      quad([sx + px, y + h, sz + pz], [ex + px, y + h, ez + pz], [ex - px, y + h, ez - pz], [sx - px, y + h, sz - pz], 'body');
      quad([sx - px, y - h, sz - pz], [ex - px, y - h, ez - pz], [ex + px, y - h, ez + pz], [sx + px, y - h, sz + pz], 'body');
      quad([sx + px, y - h, sz + pz], [ex + px, y - h, ez + pz], [ex + px, y + h, ez + pz], [sx + px, y + h, sz + pz], 'body');
      quad([sx - px, y + h, sz - pz], [ex - px, y + h, ez - pz], [ex - px, y - h, ez - pz], [sx - px, y - h, sz - pz], 'body');
      cyl(m[0], 0.38, m[1], 0.24, 0.42, 10, 'dark');
      cyl(m[0], -0.12, m[1], 0.09, 0.5, 6, 'body');          // landing foot under each motor
    });
    // gimbal yoke, fixed under the nose
    box(1.08, -0.4, 0, 0.26, 0.26, 0.26, 'dark');
    var body = F;
    // gimbal camera head: built around its own pivot, facing +x; it pans and tilts each frame
    F = [];
    box(0.02, 0, 0, 0.5, 0.44, 0.56, 'dark', 0.04);
    var n = 12, r = 0.19, x0 = 0.27, x1 = 0.43, ring0 = [], ring1 = [];
    for (var i = 0; i < n; i++) {
      var a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      quad([x0, r * Math.cos(a0), r * Math.sin(a0)], [x1, r * Math.cos(a0), r * Math.sin(a0)], [x1, r * Math.cos(a1), r * Math.sin(a1)], [x0, r * Math.cos(a1), r * Math.sin(a1)], 'dark');
      ring1.push([x1 + 0.005, r * 0.78 * Math.cos(a0), r * 0.78 * Math.sin(a0)]);
    }
    F.push({ v: ring1, c: 'accent' });                        // lens glass
    return { faces: body, head: F, pivot: [1.12, -0.66, 0], lensTip: [0.46, 0, 0], motors: M };
  })();

  /* ---------- layout: keep the pylons outside the text column ---------- */
  var W = 0, H = 0, DPR = 1, cam = {}, BR = {}, SH = {};
  function layout() {
    var r = mast.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var mob = W < 760, half = 0, k0, deckY;
    var chips = mast.querySelector('.mast-chips');
    if (chips) [].forEach.call(chips.children, function (el) {   // widest chip row = the text column
      var cr = el.getBoundingClientRect();
      half = Math.max(half, Math.abs(cr.left - r.left - W / 2), Math.abs(cr.right - r.left - W / 2));
    });
    SH.mob = mob;
    if (mob) { k0 = (W * 0.40) / PY; deckY = H - 50; }
    else {
      k0 = Math.max(W * 0.36, half + 56) / PY; deckY = H - 96;
      k0 = Math.min(k0, (deckY - 46) / (TOP + 4));          // pylon tops stay clear of the nav
    }
    BR.D = 190; BR.f = k0 * BR.D; BR.cx = W / 2; BR.cy0 = deckY + camber(0) * k0;
  }

  var mouse = { x: 0.5, y: 0.5 }, sm = { x: 0.5, y: 0.5 };
  window.addEventListener('mousemove', function (e) { mouse.x = e.clientX / window.innerWidth; mouse.y = e.clientY / window.innerHeight; }, { passive: true });

  function project(x, y, z) {
    var x1 = x * cam.c - z * cam.s, z1 = x * cam.s + z * cam.c;
    var y2 = y * cam.cp - z1 * cam.sp, z2 = y * cam.sp + z1 * cam.cp;
    var depth = z2 + cam.D; if (depth < 4) return null;
    var k = cam.f / depth;
    return [cam.cx + x1 * k, cam.cy0 - y2 * k, k, depth];
  }
  function camSpace(x, y, z) {                                // for shading: rotate into camera space
    var x1 = x * cam.c - z * cam.s, z1 = x * cam.s + z * cam.c;
    return [x1, y * cam.cp - z1 * cam.sp, y * cam.sp + z1 * cam.cp];
  }

  /* ---------- live load: deflection + strain under the truck ---------- */
  var truckX = 0;
  function support(x) {                                       // zero at pylons and piers, 1 mid-span
    var ax = Math.abs(x);
    return Math.min(1, Math.abs(ax - PY) / 16, Math.abs(ax - 64) / 9);
  }
  function deflect(x) {
    var d = x - truckX;
    return -1.25 * Math.exp(-d * d / 300) * support(x);       // exaggerated, like an FEA plot
  }
  function strain(x) { var d = x - truckX; return Math.exp(-d * d / 60) * support(x); }

  var dets = [], found = {}, pulses = {}, lastTruck = -999, STRIDE = 1, ema = 16, prevT = 0;
  var seen = new Float32Array(N).fill(-1e9);                // when the camera last saw each point
  var heading = 0.42, hudLabel = '', hudT = 0;
  var SCAN_R = 3.6, TRAIL = 3500;            // coverage trail: what the camera saw glows, then fades
  var bins = { w: [], r: [], s: [], h: [], d: [], g: [] };
  function bin(store, x, y, r, a) { var lv = Math.max(1, Math.min(16, Math.round(a * 16))); (store[lv] || (store[lv] = [])).push(x, y, r); }
  function flush(store, key) {
    for (var lv = 1; lv <= 16; lv++) {
      var arr = store[lv]; if (!arr || !arr.length) continue;
      ctx.fillStyle = rgba(key, lv / 16);
      for (var j = 0; j < arr.length; j += 3) { var r = arr[j + 2]; ctx.fillRect(arr[j] - r / 2, arr[j + 1] - r / 2, r, r); }
      arr.length = 0;
    }
  }

  var DRONE_S = 1.95;                                         // drone size in world units
  var gPan = 0, gTilt = -0.6;                                 // gimbal angles, eased like a stabilized gimbal
  function droneFrame(t, pos, heading) {
    var pitch = -0.09, roll = 0.06 + Math.sin(t * 0.0017) * 0.04, yaw = heading, S = DRONE_S;
    var cyw = Math.cos(yaw), syw = Math.sin(yaw), cpt = Math.cos(pitch), spt = Math.sin(pitch), crl = Math.cos(roll), srl = Math.sin(roll);
    return {
      toWorld: function (v) {                                  // drone-local -> world
        var x = v[0] * S, y = v[1] * S, z = v[2] * S;
        var y1 = y * crl - z * srl, z1 = y * srl + z * crl;    // roll about x
        var x2 = x * cpt - y1 * spt, y2 = x * spt + y1 * cpt;  // pitch nose-down
        return [pos[0] + x2 * cyw - z1 * syw, pos[1] + y2, pos[2] + x2 * syw + z1 * cyw];
      },
      toLocalDir: function (d) {                               // world direction -> drone-local direction
        var x2 = d[0] * cyw + d[2] * syw, z1 = -d[0] * syw + d[2] * cyw, y2 = d[1];
        var x = x2 * cpt + y2 * spt, y1 = -x2 * spt + y2 * cpt;
        return [x, y1 * crl + z1 * srl, -y1 * srl + z1 * crl];
      }
    };
  }
  function gimbalPoint(v) {                                    // gimbal-head point -> drone-local (tilt, then pan, about the pivot)
    var ct = Math.cos(gTilt), st = Math.sin(gTilt), cp = Math.cos(gPan), sp = Math.sin(gPan);
    var x1 = v[0] * ct - v[1] * st, y1 = v[0] * st + v[1] * ct, z1 = v[2];
    return [DRONE.pivot[0] + x1 * cp - z1 * sp, DRONE.pivot[1] + y1, DRONE.pivot[2] + x1 * sp + z1 * cp];
  }
  function aimGimbal(t, pos, heading, g, snap) {               // turn the camera head toward the inspection target
    var fr = droneFrame(t, pos, heading), pv = fr.toWorld(DRONE.pivot);
    var d = fr.toLocalDir([g[0] - pv[0], g[1] - pv[1], g[2] - pv[2]]);
    var pan = Math.atan2(d[2], d[0]), tilt = Math.max(-1.55, Math.min(0.5, Math.atan2(d[1], Math.hypot(d[0], d[2]))));
    var k = snap ? 1 : 0.14;
    gPan += Math.atan2(Math.sin(pan - gPan), Math.cos(pan - gPan)) * k;
    gTilt += (tilt - gTilt) * k;
  }
  // flat-shaded faces, far to near; cull: skip every face turned away (closed, outward-wound meshes)
  var LIGHT = (function () { var l = [-0.35, 0.85, 0.4], n = Math.hypot(l[0], l[1], l[2]); return [l[0] / n, l[1] / n, l[2] / n]; })();
  function paintFaces(parts, toWorld, cull) {
    var dk = isDark(), faces = [];
    parts.forEach(function (f) {
      var w = f.v.map(toWorld), sp = [], cs = [], depth = 0;
      for (var i = 0; i < w.length; i++) { var p = project(w[i][0], w[i][1], w[i][2]); if (!p) return; sp.push(p); cs.push(camSpace(w[i][0], w[i][1], w[i][2])); depth += p[3]; }
      // normal in camera space; skip faces pointing away
      var a = cs[0], b = cs[1], c = cs[2];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      var facing = nx * -a[0] + ny * -a[1] + nz * (-cam.D - a[2]);   // toward the eye
      if (facing < 0 && (cull || sp.length > 4)) return;
      var lam = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] - nz * LIGHT[2]);
      faces.push({ sp: sp, d: depth / w.length, lam: lam, c: f.c });
    });
    faces.sort(function (p, q) { return q.d - p.d; });
    faces.forEach(function (f) {
      var shade = 0.35 + 0.65 * f.lam, fill, c = f.c;
      if (c === 'accent') fill = mix('ink', 'teal', 0.5 + 0.5 * f.lam);
      else if (c === 'stripe') fill = mix('teal', 'teal-bright', 0.2 + 0.6 * f.lam);
      else if (c === 'glass') fill = dk ? mix('paper', 'muted', 0.35 + 0.3 * f.lam) : mix('ink', 'muted', 0.3 + 0.35 * f.lam);
      else if (c === 'dark' || c === 'tyre') fill = dk ? mix('paper', 'muted', 0.25 + 0.3 * shade) : mix('ink', 'muted', 0.15 + 0.35 * shade);
      else if (c === 'hub') fill = dk ? mix('muted', 'ink', 0.3 + 0.4 * shade) : mix('muted', 'paper', 0.2 + 0.5 * shade);
      else if (c === 'cab') fill = dk ? mix('muted', 'ink', 0.35 + 0.55 * shade) : mix('faint', 'tint', 0.15 + 0.7 * shade);
      else fill = dk ? mix('muted', 'ink', 0.25 + 0.6 * shade) : mix('faint', 'paper', 0.05 + 0.75 * shade);
      ctx.fillStyle = fill;
      ctx.strokeStyle = dk ? rgba('paper', 0.35) : rgba('ink', 0.35);
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(f.sp[0][0], f.sp[0][1]);
      for (var i = 1; i < f.sp.length; i++) ctx.lineTo(f.sp[i][0], f.sp[i][1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  }
  function glow(q, key, a, r) {
    var p = project(q[0], q[1], q[2]); if (!p) return;
    var g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
    g.addColorStop(0, rgba(key, a)); g.addColorStop(1, rgba(key, 0));
    ctx.fillStyle = g; ctx.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r);
  }
  function drawTruck() {
    // sits on the deflected deck and pitches gently with the road
    var y0 = camber(truckX) + deflect(truckX);
    var sl = (camber(truckX + 2.5) - camber(truckX - 2.5) + 0.25 * (deflect(truckX + 2.5) - deflect(truckX - 2.5))) / 5;   // the bend is exaggerated, so follow only a little of it
    var c = 1 / Math.hypot(1, sl), s = sl * c;
    var toWorld = function (v) { return [truckX + v[0] * c - v[1] * s, y0 + v[0] * s + v[1] * c, -2.4 + v[2]]; };
    paintFaces(TRUCK.faces, toWorld, true);
    paintFaces(TRUCK.decals, toWorld, true);
    TRUCK.lights.forEach(function (q) { glow(toWorld(q), 'teal-bright', 0.75, 6); });
    TRUCK.tail.forEach(function (q) { glow(toWorld(q), 'teal', 0.5, 4); });
  }
  function drawDrone(t, pos, heading, lensOnly) {
    var dk = isDark();
    var toWorld = droneFrame(t, pos, heading).toWorld;
    if (lensOnly) return toWorld(gimbalPoint(DRONE.lensTip));
    paintFaces(DRONE.faces.concat(DRONE.head.map(function (f) { return { v: f.v.map(gimbalPoint), c: f.c }; })), toWorld, false);
    // spinning props: blurred discs + two blades each
    DRONE.motors.forEach(function (m, j) {
      var hub = toWorld([m[0], 0.64, m[1]]), dir = j % 2 ? 1 : -1, n = 22;
      ctx.beginPath();
      for (var i = 0; i <= n; i++) {
        var ang = i / n * Math.PI * 2, q = toWorld([m[0] + Math.cos(ang) * 1.12, 0.64, m[1] + Math.sin(ang) * 1.12]);
        var p = project(q[0], q[1], q[2]); if (!p) return;
        i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
      }
      ctx.fillStyle = rgba(dk ? 'ink' : 'muted', 0.09); ctx.fill();
      ctx.strokeStyle = rgba(dk ? 'ink' : 'muted', 0.28); ctx.lineWidth = 0.7; ctx.stroke();
      var spin = t * 0.045 * dir + j;
      ctx.strokeStyle = rgba(dk ? 'ink' : 'ink', 0.38); ctx.lineWidth = 1.2;
      for (var b = 0; b < 2; b++) {
        var an = spin + b * Math.PI;
        var e1 = toWorld([m[0] + Math.cos(an) * 1.05, 0.64, m[1] + Math.sin(an) * 1.05]);
        var hp = project(hub[0], hub[1], hub[2]), ep = project(e1[0], e1[1], e1[2]);
        if (hp && ep) { ctx.beginPath(); ctx.moveTo(hp[0], hp[1]); ctx.lineTo(ep[0], ep[1]); ctx.stroke(); }
      }
    });
    // nav lights: front copper, rear blinking
    var blink = (Math.floor(t / 700) % 2) === 0;
    [[1.75, 1.75, 'teal-bright', 1], [1.75, -1.75, 'teal-bright', 1], [-1.75, 1.75, 'teal', blink ? 1 : 0.2], [-1.75, -1.75, 'teal', blink ? 1 : 0.2]].forEach(function (l) {
      var q = toWorld([l[0], 0.12, l[1]]), p = project(q[0], q[1], q[2]); if (!p) return;
      var g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 7);
      g.addColorStop(0, rgba(l[2], 0.9 * l[3])); g.addColorStop(1, rgba(l[2], 0));
      ctx.fillStyle = g; ctx.fillRect(p[0] - 7, p[1] - 7, 14, 14);
    });
    return toWorld(gimbalPoint(DRONE.lensTip));
  }

  function box2(x0, y0, w, h, a, label) {                     // corner-bracket detection box + tag
    var c = Math.min(8, w * 0.2);
    ctx.strokeStyle = rgba('teal', a); ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + c); ctx.lineTo(x0, y0); ctx.lineTo(x0 + c, y0);
    ctx.moveTo(x0 + w - c, y0); ctx.lineTo(x0 + w, y0); ctx.lineTo(x0 + w, y0 + c);
    ctx.moveTo(x0 + w, y0 + h - c); ctx.lineTo(x0 + w, y0 + h); ctx.lineTo(x0 + w - c, y0 + h);
    ctx.moveTo(x0 + c, y0 + h); ctx.lineTo(x0, y0 + h); ctx.lineTo(x0, y0 + h - c);
    ctx.stroke();
    var tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = rgba('teal', a); ctx.fillRect(x0, y0 - 18, tw, 15);
    ctx.fillStyle = rgba('paper', a); ctx.fillText(label, x0 + 6, y0 - 7);
  }

  function footprint(lens, g, size) {                         // camera footprint: a small square facing the drone
    var vx = g[0] - lens[0], vy = g[1] - lens[1], vz = g[2] - lens[2], vl = Math.hypot(vx, vy, vz) || 1;
    vx /= vl; vy /= vl; vz /= vl;
    var al = Math.hypot(vx, vz) || 1, ax = -vz / al, az = vx / al;                 // side = view x up
    var bx = -vx * vy / al, by = (vx * vx + vz * vz) / al, bz = -vz * vy / al;      // image-plane up
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (k) {
      var h = k[1] * 0.75;
      return project(g[0] + (ax * k[0] + bx * h) * size, g[1] + by * h * size, g[2] + (az * k[0] + bz * h) * size);
    });
  }

  var brSnap = true;
  function drawInspection(t) {
    var dk = isDark();
    var yaw = -0.17 + Math.sin(t * 0.00005) * 0.07 + (sm.x - 0.5) * 0.14;
    var pitch = 0.13 + (sm.y - 0.5) * 0.06;
    setCam(BR, yaw, pitch);
    var tcycle = 2 * L + 30; truckX = -L - 10 + ((t * LOAD_SPEED + 60) % tcycle);
    SENSORS.forEach(function (sx) { if (lastTruck < sx && truckX >= sx) pulses[sx] = t; });
    lastTruck = truckX;

    // where the drone is, where its camera looks, what it's inspecting
    var R = routeAt(t), g = R.g, dpos = [R.p[0], R.p[1] + Math.sin(t * 0.002) * 0.35, R.p[2]];
    var ahead = routeAt(t + 120).p, vx = ahead[0] - R.p[0], vz = ahead[2] - R.p[2], want = heading;
    if (Math.abs(vx) > 0.02 || Math.abs(vz) > 0.02) want = Math.abs(vx) >= Math.abs(vz) ? (vx >= 0 ? 0.42 : Math.PI - 0.42) : Math.atan2(vz, vx);
    var dh = Math.atan2(Math.sin(want - heading), Math.cos(want - heading)); heading += dh * 0.06;
    if (R.l !== hudLabel) { hudLabel = R.l; hudT = t; }

    // damage is found when the camera reaches it
    DEFECTS.forEach(function (d, j) {
      if (Math.hypot(g[0] - d.x, g[1] - d.y, g[2] - d.z) < 4.6 && !(found[j] && t - found[j] < TOTAL * 0.6)) { found[j] = t; dets.push({ j: j, t0: t }); }
    });
    dets = dets.filter(function (q) { return t - q.t0 < 4200; });
    var lit = {}; dets.forEach(function (q) { lit[q.j] = 1 - Math.max(0, (t - q.t0 - 3000) / 1200); });

    var behind = dpos[2] > 0;                                  // far-side leg: drone sits behind the bridge
    aimGimbal(t, dpos, heading, g, brSnap || reduce); brSnap = false;
    if (behind) drawDrone(t, dpos, heading);

    var sA = dk ? 0.42 : 0.5, sB = dk ? 0.26 : 0.27, r2s = SCAN_R * SCAN_R;
    for (var i = 0; i < N; i += STRIDE) {
      var o = i * 4, x = P[o], y = P[o + 1], z = P[o + 2], k = P[o + 3];
      if (k === 4 || k === 5) y += Math.sin(x * 0.16 + t * 0.0011) * 0.38 + Math.cos(z * 0.21 + t * 0.0009) * 0.3;
      if (k === 5) x += Math.sin(y * 0.9 + t * 0.002) * 0.35;
      var onDeck = k === 0 || k === 6;
      if (onDeck) y += deflect(x);
      var p = project(x, y, z); if (!p) continue;
      if (p[0] < -4 || p[0] > W + 4 || p[1] < -4 || p[1] > H + 4) continue;
      var near = Math.max(0, Math.min(1, (cam.D + 70 - p[3]) / 140));
      if (k === 4) { bin(bins.w, p[0], p[1], 0.8 + near, 0.07 + 0.22 * near); continue; }
      if (k === 5) { bin(bins.r, p[0], p[1], 0.8 + 0.6 * near, 0.05 + 0.12 * near); continue; }
      if (k >= 10) { if (lit[k - 10] > 0) bin(bins.d, p[0], p[1], 1.5 + 1.1 * near, 0.55 + 0.45 * lit[k - 10]); continue; }   // damage shows only once found
      var ex = x - g[0], ey = y - g[1], ez = z - g[2], d2 = ex * ex + ey * ey + ez * ez;
      if (d2 < r2s) { seen[i] = t; bin(bins.h, p[0], p[1], 1.3 + 1.1 * near, 0.7 + 0.3 * (1 - d2 / r2s)); continue; }
      var age = t - seen[i];
      if (age >= 0 && age < TRAIL) { var tr = 1 - age / TRAIL; bin(bins.h, p[0], p[1], 1.0 + 0.9 * near, 0.08 + 0.42 * tr * tr); continue; }
      if (onDeck) { var st = strain(x); if (st > 0.06) { bin(bins.g, p[0], p[1], 1.0 + 0.9 * near, 0.15 + 0.65 * st); continue; } }
      bin(bins.s, p[0], p[1], (k === 2 ? 0.75 : k === 6 ? 1.1 : 0.95) + 0.85 * near, (k === 2 ? 0.22 : k === 6 ? sB + 0.12 : sB) + sA * near);
    }
    flush(bins.w, 'faint'); flush(bins.r, dk ? 'muted' : 'faint'); flush(bins.s, dk ? 'muted' : 'faint');
    flush(bins.g, 'teal-bright'); flush(bins.h, 'teal'); flush(bins.d, 'teal-bright');

    // aviation lights on the pylon tops
    [-PY, PY].forEach(function (px, j) {
      var p = project(px, TOP + 0.6, 0); if (!p) return;
      var on = 0.55 + 0.45 * Math.sin(t * 0.004 + j * 2);
      var gr = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 10);
      gr.addColorStop(0, rgba('teal-bright', 0.85 * on)); gr.addColorStop(1, rgba('teal-bright', 0));
      ctx.fillStyle = gr; ctx.fillRect(p[0] - 10, p[1] - 10, 20, 20);
    });

    // strain-gauge sensors along the near girder: pulse as the load passes
    SENSORS.forEach(function (sx) {
      var p = project(sx, camber(sx) + deflect(sx) - 1.2, -HW - 0.1); if (!p) return;
      var s = Math.max(2.2, p[2] * 0.34);
      ctx.fillStyle = rgba('teal', 0.9); ctx.fillRect(p[0] - s, p[1] - s, 2 * s, 2 * s);
      var age = t - (pulses[sx] || -1e9);
      if (age < 1400) { ctx.strokeStyle = rgba('teal', 0.7 * (1 - age / 1400)); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(p[0], p[1], s + age / 40, 0, 7); ctx.stroke(); }
    });

    // the truck (live load), riding the deflected deck
    if (truckX > -L - 6 && truckX < L + 6) {
      drawTruck();
      var lp = project(truckX, camber(truckX) + deflect(truckX) + 4.6, -2.4);
      if (lp && Math.abs(truckX) < L - 8 && !cam.mob) {          // label only where there's room
        ctx.font = '500 10px ' + MONO; ctx.textAlign = 'center'; ctx.fillStyle = rgba('teal', 0.9);
        ctx.fillText('live load · strain', lp[0], lp[1]);
        ctx.strokeStyle = rgba('teal', 0.6); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lp[0], lp[1] + 4); ctx.lineTo(lp[0], lp[1] + 14); ctx.stroke();
        ctx.textAlign = 'left';
      }
    }

    // camera view: lens -> footprint on the element being inspected
    var lens = drawDrone(t, dpos, heading, true), lp2 = project(lens[0], lens[1], lens[2]);
    var fp = footprint(lens, g, 2.4);
    if (lp2 && fp.every(Boolean)) {
      var fa = behind ? 0.45 : 1;
      ctx.fillStyle = rgba('teal', 0.07 * fa);
      ctx.beginPath(); ctx.moveTo(lp2[0], lp2[1]); fp.forEach(function (q) { ctx.lineTo(q[0], q[1]); }); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('teal', 0.38 * fa); ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); fp.forEach(function (q) { ctx.moveTo(lp2[0], lp2[1]); ctx.lineTo(q[0], q[1]); }); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = rgba('teal', 0.75 * fa); ctx.lineWidth = 1.2;
      ctx.beginPath(); fp.forEach(function (q, j) { j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.stroke();
    }
    if (!behind) drawDrone(t, dpos, heading);

    // what the drone is inspecting right now
    var dp = project(dpos[0], dpos[1], dpos[2]);
    if (dp && !cam.mob && dp[0] > -20 && dp[0] < W + 20) {
      var ha = Math.min(1, (t - hudT) / 400) * (behind ? 0.6 : 0.9);
      ctx.font = '500 10px ' + MONO; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      var lead = 'inspecting · ', tw = ctx.measureText(lead + hudLabel).width;
      var lx = dp[0] < W / 2 ? dp[0] - 30 - tw : dp[0] + 30;           // outer side of the drone
      lx = Math.max(8, Math.min(W - tw - 8, lx));
      var ly = dp[1] - Math.max(24, dp[2] * 3.4);                     // above the drone, clear of damage tags
      ctx.fillStyle = rgba('muted', ha); ctx.fillText(lead, lx, ly);
      ctx.fillStyle = rgba('teal', ha); ctx.fillText(hudLabel, lx + ctx.measureText(lead).width, ly);
    }

    // detection boxes with labels
    ctx.font = '500 10.5px ' + MONO; ctx.textBaseline = 'alphabetic';
    dets.forEach(function (q) {
      var age = t - q.t0, d = DEFECTS[q.j], p = project(d.x, d.y + (q.j === 1 ? deflect(d.x) : 0), d.z); if (!p) return;
      var a = age < 260 ? age / 260 : (age > 3000 ? 1 - (age - 3000) / 1200 : 1);
      var s = Math.max(14, p[2] * 2.6) * (age < 260 ? 1.6 - 0.6 * age / 260 : 1);
      box2(p[0] - s, p[1] - s * 0.7, s * 2, s * 1.4, a, d.label);
    });
  }

  function setCam(o, yaw, pitch) {
    cam.D = o.D; cam.f = o.f; cam.cx = o.cx; cam.cy0 = o.cy0; cam.mob = SH.mob;
    cam.c = Math.cos(yaw); cam.s = Math.sin(yaw); cam.cp = Math.cos(pitch); cam.sp = Math.sin(pitch);
  }

  /* ---------- run loop ---------- */
  var raf = null, visible = true, t0 = null, START = CUM[2] - 600;   // the flight starts at the deck girder
  function frame(t) {
    raf = null;
    sm.x += (mouse.x - sm.x) * 0.05; sm.y += (mouse.y - sm.y) * 0.05;
    if (prevT) { ema = ema * 0.95 + Math.min(100, t - prevT) * 0.05; if (ema > 24 && STRIDE === 1) STRIDE = 2; }   // slow machine: lighten the cloud
    prevT = t;
    if (t0 === null) t0 = t;
    ctx.clearRect(0, 0, W, H);
    drawInspection(t - t0 + START);
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function start() { if (!reduce && !raf) raf = requestAnimationFrame(frame); }
  function still() {                                          // reduced motion: the drone on the stay cable, with a short trail
    dets = []; found = {}; pulses = {}; lastTruck = -999; seen.fill(-1e9); brSnap = true; hudLabel = '';
    var t = CUM[7] - (CUM[7] - CUM[6]) * 0.35;
    for (var k = 0; k < 40; k++) { ctx.clearRect(0, 0, W, H); drawInspection(t - 4000 + k * 100); }
    ctx.clearRect(0, 0, W, H); drawInspection(t);
  }

  readColors(); layout();
  if (reduce) still(); else start();
  if ('ResizeObserver' in window) new ResizeObserver(function () { layout(); if (reduce) still(); }).observe(mast);
  else window.addEventListener('resize', function () { layout(); if (reduce) still(); });
  new MutationObserver(function () { readColors(); if (reduce) still(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) start(); }).observe(mast);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
})();
