/* Rakeh Saleem, homepage masthead background: four living scenes
   Self-contained: add this file to assets/ and one line to index.html, right
   after main.js:   <script src="assets/scenes.js"></script>
   It creates its own canvas and scene switcher inside <section class="mast">,
   adds its own CSS, and hides the old line-art bridge. Nothing else changes.
   To remove it, delete that one line.

   The scenes rotate with a cross-fade (the switcher under the button lets a
   visitor jump between them):
     1 inspection   a point-cloud bridge; a modelled drone flies a real
                    inspection route, its gimbal tracking each element, and
                    damage, live load and strain are detected along the way
     2 agents       MASON on a floor plan (with a 360° orbit after the redesign): an agent scans it into a point
                    cloud, a critic marks load-bearing walls, the designer
                    removes a partition (red) and adds an island or
                    peninsula (copper), code prices it, OR-Tools schedules
                    it, a human approves
     3 forecasting  a weekly demand series scrolls past "today" with a
                    50/80/95% probability fan; each new actual is scored
                    against its forecast (copper inside, red anomaly outside),
                    with a running backtest of coverage and MAPE
     4 models       knowledge distillation you can watch: the same crack photo
                    goes to a gaze-trained ViT teacher and a small RGB-only
                    student; the student's attention converges on the
                    teacher's, it gives the same answer, and it flies

   Start on a specific scene with a link like  ?focus=agents
   (inspection | agents | forecasting | models; also accepts mason, fde,
   forecast, ml, research, distillation, bridge, cv).

   Colors come from the site's CSS variables, so light/dark just works.
   Pauses when scrolled away or the tab is hidden; reduced-motion users get a
   still frame of each scene (no auto-rotation); slower machines automatically
   get a lighter point cloud. */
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
      '.mast.has-scan{padding-bottom:300px}' +
      '.mast.has-scan #heroScan{position:absolute;inset:0;width:100%;height:100%;z-index:-2;pointer-events:none;' +
        '-webkit-mask-image:linear-gradient(to bottom,#000 82%,transparent);mask-image:linear-gradient(to bottom,#000 82%,transparent)}' +
      '.mast.has-scan::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;' +
        'background:radial-gradient(ellipse 36% 44% at 50% 40%,color-mix(in srgb,var(--paper) 90%,transparent) 0%,color-mix(in srgb,var(--paper) 60%,transparent) 55%,transparent 100%)}' +
      '.hero-shell .hero-bg-inner img,.hero-shell #fallbackArt{display:none}' +
      '.mast.has-scan .scene-nav{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;gap:3px;z-index:2;padding:3px;border-radius:999px;' +
        'background:color-mix(in srgb,var(--card) 72%,transparent);border:1px solid var(--line);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}' +
      '.mast.has-scan .scene-nav button{position:relative;font:500 11px "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.03em;color:var(--muted);' +
        'background:transparent;border:0;border-radius:999px;padding:5px 11px;cursor:pointer;overflow:hidden;transition:color .2s,background .2s}' +
      '.mast.has-scan .scene-nav button:hover{color:var(--ink)}' +
      '.mast.has-scan .scene-nav button.on{color:var(--teal);background:color-mix(in srgb,var(--tint) 85%,transparent)}' +
      '.mast.has-scan .scene-nav .bar{position:absolute;left:11px;right:11px;bottom:2px;height:1.5px;background:var(--teal);opacity:.75;transform:scaleX(0);transform-origin:left}' +
      '@media (max-width:760px){.mast.has-scan .scene-nav button{font-size:10px;padding:4px 7px}.mast.has-scan .scene-nav .bar{left:7px;right:7px}}' +
      '@media (max-width:760px){.mast.has-scan{padding-bottom:236px}' +
        '.mast.has-scan::after{background:linear-gradient(to bottom,color-mix(in srgb,var(--paper) 85%,transparent) 0%,color-mix(in srgb,var(--paper) 70%,transparent) 60%,transparent 74%)}}';
    document.head.appendChild(css);
  }
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONO = '"IBM Plex Mono", ui-monospace, monospace', SANS = 'Inter, system-ui, sans-serif';
  var DENSE = window.innerWidth >= 760 ? 1 : 0.6;           // phones: ~40% fewer points

  /* ---------- colors from the site's CSS variables ---------- */
  var rgb = {};
  function hex(h) { h = (h || '#000').trim().replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function readColors() {
    var s = getComputedStyle(root);
    ['paper', 'card', 'tint', 'ink', 'faint', 'muted', 'line', 'teal', 'teal-bright'].forEach(function (k) { rgb[k] = hex(s.getPropertyValue('--' + k)); });
    rgb.red = hex(isDark() ? '#FF6B80' : '#C0263F');           // "removed" / "at risk" (the site has no red of its own)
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

  var P, N, TRUCK;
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
    // the truck, in its own local frame (x along the deck)
    var tr = [];
    function boxPts(x0, x1, y0, y1, z0, z1, st) {
      for (x = x0; x <= x1; x += st) for (y = y0; y <= y1; y += st) { tr.push(x, y, z0, x, y, z1); }
      for (x = x0; x <= x1; x += st) for (z = z0; z <= z1; z += st) { tr.push(x, y1, z); }
      for (y = y0; y <= y1; y += st) for (z = z0; z <= z1; z += st) { tr.push(x0, y, z, x1, y, z); }
    }
    boxPts(-3.6, 1.4, 0.5, 2.7, -1.1, 1.1, 0.32);             // trailer
    boxPts(1.8, 3.2, 0.5, 2.1, -1.0, 1.0, 0.3);               // cab
    TRUCK = new Float32Array(tr);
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

  /* ---------- layout: measure the text column, give each scene its camera ---------- */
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
    SH.mob = mob; SH.half = half; SH.wing = W / 2 - half - 36;
    var btn = mast.querySelector('.btn');                     // the scenes that sit under the button need its bottom edge
    SH.btnB = btn ? btn.getBoundingClientRect().bottom - r.top : H - 250;
    SH.chipsB = chips ? chips.getBoundingClientRect().bottom - r.top : SH.btnB - 60;
    if (mob) { k0 = (W * 0.40) / PY; deckY = H - 84; }
    else { k0 = Math.max(W * 0.36, half + 56) / PY; deckY = H - 132; }
    SH.k0 = k0;
    BR.D = 190; BR.f = k0 * BR.D; BR.cx = W / 2; BR.cy0 = deckY + camber(0) * k0;
    AG.layout(); FC.layout(); MD.layout();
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
  var SCAN_R = 3.6, TRAIL = 8000;
  var bins = { w: [], r: [], s: [], h: [], d: [], g: [], s2: {} };
  function bin(store, x, y, r, a) { var lv = Math.max(1, Math.min(16, Math.round(a * 16))); (store[lv] || (store[lv] = [])).push(x, y, r); }
  function flush(store, key) {
    for (var lv = 1; lv <= 16; lv++) {
      var arr = store[lv]; if (!arr || !arr.length) continue;
      ctx.fillStyle = rgba(key, lv / 16);
      for (var j = 0; j < arr.length; j += 3) { var r = arr[j + 2]; ctx.fillRect(arr[j] - r / 2, arr[j + 1] - r / 2, r, r); }
      arr.length = 0;
    }
  }

  var DRONE_S = 1.95;                                         // drone size in world units (the models scene shrinks it)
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
  function drawDrone(t, pos, heading, lensOnly) {
    var dk = isDark();
    var toWorld = droneFrame(t, pos, heading).toWorld;
    if (lensOnly) return toWorld(gimbalPoint(DRONE.lensTip));
    var light = [-0.35, 0.85, 0.4], ll = Math.hypot(light[0], light[1], light[2]);
    light = [light[0] / ll, light[1] / ll, light[2] / ll];
    var faces = [];
    var parts = DRONE.faces.concat(DRONE.head.map(function (f) { return { v: f.v.map(gimbalPoint), c: f.c }; }));
    parts.forEach(function (f) {
      var w = f.v.map(toWorld), sp = [], cs = [], depth = 0, ok = true;
      for (var i = 0; i < w.length; i++) { var p = project(w[i][0], w[i][1], w[i][2]); if (!p) { ok = false; break; } sp.push(p); cs.push(camSpace(w[i][0], w[i][1], w[i][2])); depth += p[3]; }
      if (!ok) return;
      // normal in camera space; skip faces pointing away
      var a = cs[0], b = cs[1], c = cs[2];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      var vxv = -a[0], vyv = -a[1], vzv = -cam.D - a[2];      // vector to the eye
      var facing = nx * vxv + ny * vyv + nz * vzv;
      var lam = Math.max(0, nx * light[0] + ny * light[1] - nz * light[2]);
      faces.push({ sp: sp, d: depth / w.length, lam: lam, c: f.c, back: facing < 0 });
    });
    faces.sort(function (p, q) { return q.d - p.d; });
    faces.forEach(function (f) {
      if (f.back && f.sp.length > 4) return;
      var shade = 0.35 + 0.65 * f.lam, fill;
      if (f.c === 'accent') fill = mix('ink', 'teal', 0.5 + 0.5 * f.lam);
      else if (f.c === 'dark') fill = dk ? mix('ink', 'muted', 0.55 + 0.25 * shade) : mix('ink', 'muted', 0.15 + 0.35 * shade);
      else fill = dk ? mix('muted', 'ink', 0.25 + 0.6 * shade) : mix('faint', 'paper', 0.05 + 0.75 * shade);
      ctx.fillStyle = fill;
      ctx.strokeStyle = dk ? rgba('paper', 0.35) : rgba('ink', 0.35);
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(f.sp[0][0], f.sp[0][1]);
      for (var i = 1; i < f.sp.length; i++) ctx.lineTo(f.sp[i][0], f.sp[i][1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    });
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
    dets = dets.filter(function (q) { return t - q.t0 < 5200; });
    var lit = {}; dets.forEach(function (q) { lit[q.j] = 1 - Math.max(0, (t - q.t0 - 3800) / 1400); });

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
      if (k >= 10 && lit[k - 10] > 0) { bin(bins.d, p[0], p[1], 1.5 + 1.1 * near, 0.55 + 0.45 * lit[k - 10]); continue; }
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
      ctx.fillStyle = rgba(dk ? 'ink' : 'muted', dk ? 0.6 : 0.65);
      for (i = 0; i < TRUCK.length; i += 3) {
        var tx = truckX + TRUCK[i], p2 = project(tx, camber(tx) + deflect(tx) + TRUCK[i + 1], -2.4 + TRUCK[i + 2]); if (!p2) continue;
        var r2 = 0.9 + 0.7 * Math.max(0, Math.min(1, (cam.D + 70 - p2[3]) / 140)); ctx.fillRect(p2[0] - r2 / 2, p2[1] - r2 / 2, r2, r2);
      }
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
      var a = age < 260 ? age / 260 : (age > 3800 ? 1 - (age - 3800) / 1400 : 1);
      var s = Math.max(14, p[2] * 2.6) * (age < 260 ? 1.6 - 0.6 * age / 260 : 1);
      box2(p[0] - s, p[1] - s * 0.7, s * 2, s * 1.4, a, d.label);
    });
  }

  /* =====================================================================
     Shared helpers for the other three scenes
     ===================================================================== */
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(u) { u = clamp01(u); return u * u * (3 - 2 * u); }
  function win(lt, a, b, fadeIn, fadeOut) {                   // 0..1 envelope for a phase [a, b]
    if (lt < a || lt > b) return 0;
    return Math.min(clamp01((lt - a) / (fadeIn || 300)), clamp01((b - lt) / (fadeOut || 300)));
  }
  function hash(a, b) { var s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }
  function setCam(o, yaw, pitch) {
    cam.D = o.D; cam.f = o.f; cam.cx = o.cx; cam.cy0 = o.cy0; cam.mob = SH.mob;
    cam.c = Math.cos(yaw); cam.s = Math.sin(yaw); cam.cp = Math.cos(pitch); cam.sp = Math.sin(pitch);
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  // a labelled pill/card; on = 0..1 how "active" it is
  function card(x, y, w, h, title, sub, on, lt) {
    var dk = isDark();
    roundRect(x, y, w, h, Math.min(12, h / 2));
    ctx.fillStyle = on > 0.05 ? mix('card', 'tint', 0.35 + 0.65 * on, 0.92) : rgba('card', dk ? 0.7 : 0.82);
    ctx.fill();
    ctx.strokeStyle = on > 0.05 ? rgba('teal', 0.35 + 0.6 * on) : rgba('muted', 0.35); ctx.lineWidth = 1.2; ctx.stroke();
    var dot = on > 0.05 ? 0.5 + 0.5 * Math.sin(lt * 0.012) : 0;
    ctx.fillStyle = on > 0.05 ? rgba('teal', 0.4 + 0.6 * dot * on) : rgba('faint', 0.6);
    ctx.beginPath(); ctx.arc(x + 12, y + 15, 3.2, 0, 7); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '600 12px ' + SANS; ctx.fillStyle = rgba('ink', on > 0.05 ? 0.95 : 0.7); ctx.fillText(title, x + 22, y + 19);
    if (sub) { ctx.font = '500 10px ' + MONO; ctx.fillStyle = rgba(on > 0.05 ? 'teal' : 'muted', on > 0.05 ? 0.95 : 0.75); ctx.fillText(sub, x + 22, y + 33); }
  }
  function tag(x, y, text, a, align, key) {                   // small label with a filled background (copper unless keyed)
    ctx.font = '500 10.5px ' + MONO; ctx.textBaseline = 'alphabetic';
    var tw = ctx.measureText(text).width + 12, x0 = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x;
    x0 = Math.max(6, Math.min(W - 6 - tw, x0));               // never clipped by the screen edge
    ctx.fillStyle = rgba(key || 'teal', a); ctx.fillRect(x0, y - 12, tw, 16);
    ctx.fillStyle = rgba('paper', a); ctx.textAlign = 'left'; ctx.fillText(text, x0 + 6, y);
  }
  function note(x, y, text, a, align, key) {                  // plain mono text
    ctx.font = '500 10.5px ' + MONO; ctx.textBaseline = 'alphabetic'; ctx.textAlign = align || 'left';
    ctx.fillStyle = rgba(key || 'muted', a); ctx.fillText(text, x, y); ctx.textAlign = 'left';
  }
  function bez(p0, p1, p2, p3, u) {
    var v = 1 - u;
    return [v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
            v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]];
  }
  function packetStream(from, to, lt, a, b, n, key, bow) {    // dots travelling from one screen point to another
    if (lt < a || lt > b + 900) return;
    var c1 = [from[0] + (to[0] - from[0]) * 0.4, from[1] - (bow || 30)], c2 = [from[0] + (to[0] - from[0]) * 0.6, to[1] - (bow || 30)];
    ctx.strokeStyle = rgba('teal', 0.18 * win(lt, a, b + 900, 300, 600)); ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
    ctx.beginPath(); ctx.moveTo(from[0], from[1]); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], to[0], to[1]); ctx.stroke(); ctx.setLineDash([]);
    for (var i = 0; i < n; i++) {
      var st = a + (b - a) * i / n, u = (lt - st) / 900;
      if (u < 0 || u > 1) continue;
      var p = bez(from, c1, c2, to, ease(u));
      ctx.fillStyle = rgba(key || 'teal', 0.9 * Math.sin(Math.PI * u) + 0.1);
      ctx.beginPath(); ctx.arc(p[0], p[1], 2.6, 0, 7); ctx.fill();
    }
  }

  /* =====================================================================
     Scene 2 · AGENTS — MASON on a real floor plan. The vision agent scans
     the plan into a point cloud, the structural critic marks which walls
     carry load and which can go, the design agent removes a partition
     (red) and adds an island or peninsula and counters (copper), code
     prices it, the solver schedules it, a human approves.
     Plan coordinates: px 0..20 m across, py 0..12 m deep, kitchen at the
     front (near the viewer); walls are cut at 1.2 m like an architect's plan.
     ===================================================================== */
  var AG = (function () {
    var DUR = 20000, loop = -1, view = {};
    var PTS = (function () {
      var a = [], d = DENSE;
      function add(px, py, y, t) { a.push(px - 10, y, py - 6, t, Math.random()); }
      function wall(x1, y1, x2, y2, t, gaps, hgt) {
        var L = Math.hypot(x2 - x1, y2 - y1), n = Math.round(L * d / 0.12), nx = -(y2 - y1) / L, ny = (x2 - x1) / L, Hh = hgt || 1.2;
        for (var i = 0; i <= n; i++) {
          var u = i / n, al = u * L, skip = false;
          if (gaps) gaps.forEach(function (g) { if (al >= g[0] && al <= g[1]) skip = true; });
          if (skip) continue;
          var px = x1 + (x2 - x1) * u, py = y1 + (y2 - y1) * u;
          for (var h = 0; h <= Hh + 1e-6; h += 0.24 / d) { add(px + nx * 0.1, py + ny * 0.1, h, t); add(px - nx * 0.1, py - ny * 0.1, h, t); }
          add(px, py, Hh, t);
        }
      }
      function block(x0, y0, x1, y1, h, t) {                    // a cabinet run / island: top + all four sides
        var st = 0.17 / d, X, Y, Z;
        for (X = x0; X <= x1 + 1e-6; X += st) for (Y = y0; Y <= y1 + 1e-6; Y += st) add(X, Y, h, t);
        for (X = x0; X <= x1 + 1e-6; X += st) for (Z = 0; Z < h; Z += st) { add(X, y0, Z, t); add(X, y1, Z, t); }
        for (Y = y0; Y <= y1 + 1e-6; Y += st) for (Z = 0; Z < h; Z += st) { add(x0, Y, Z, t); add(x1, Y, Z, t); }
      }
      function frame(x0, y0, x1, y1, h, t) {                    // furniture: just its outline
        var s = 0.18 / d, X, Y, Z;
        for (X = x0; X <= x1; X += s) { add(X, y0, h, t); add(X, y1, h, t); }
        for (Y = y0; Y <= y1; Y += s) { add(x0, Y, h, t); add(x1, Y, h, t); }
        [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(function (c) { for (Z = 0; Z < h; Z += s) add(c[0], c[1], Z, t); });
      }
      var X, Y;
      for (X = 0.2; X < 20; X += 0.4 / d) for (Y = 0.2; Y < 12; Y += 0.4 / d) add(X, Y, 0, 0);   // floor
      // types: 8 exterior, 1 load-bearing, 2 partition kept, 3 partition removed, 4 furniture, 5 counters, 6 island (A), 7 peninsula (B)
      wall(0, 0, 20, 0, 8, null, 0.45);                       // front exterior, cut low so the kitchen shows
      wall(20, 0, 20, 12, 8, null, 0.9); wall(0, 12, 20, 12, 8, [[9, 10.6]], 0.9); wall(0, 0, 0, 12, 8, null, 0.9);
      wall(7, 0, 7, 6, 3);                                    // kitchen | living partition: removable
      wall(0, 6, 1.5, 6, 2); wall(1.5, 6, 2.5, 6, 3); wall(4, 6, 5, 6, 3); wall(5, 6, 7, 6, 2);   // doorway widened
      wall(7, 6, 7, 12, 1, [[2, 3.3]]);                       // dining | living: carries the floor above
      wall(14, 0, 14, 12, 1, [[3, 4.1], [9, 10.1]]);
      wall(14, 7, 20, 7, 2);
      frame(9, 9.4, 12.6, 10.5, 0.8, 4); frame(16, 1, 19.4, 4.6, 0.55, 4); frame(17, 10.4, 19.7, 11.7, 0.55, 4); frame(2, 8, 5, 10.4, 0.75, 4);
      block(0.25, 0.9, 0.85, 5.4, 0.9, 5); block(0.9, 0.3, 5.4, 0.9, 0.9, 5);
      block(5.6, 2.4, 8.8, 3.5, 0.9, 6);
      block(4.5, 0.9, 5.4, 4.3, 0.9, 7);
      return new Float32Array(a);
    })();
    var OPT = [
      { name: 'option A · open kitchen + island', add: '+ island', at: [-2.8, -3], cost: [['demo + haul', '$1.8k'], ['electrical', '$2.1k'], ['island + counters', '$9.4k']], total: '$13.3k', days: '9 days' },
      { name: 'option B · open kitchen + peninsula', add: '+ peninsula', at: [-5.1, -3.4], cost: [['demo + haul', '$1.8k'], ['electrical', '$1.6k'], ['peninsula + counters', '$7.9k']], total: '$11.3k', days: '8 days' }
    ];

    function layoutAgents() {
      var side = SH.wing >= 170 ? 'wing' : (!SH.mob && W >= 900 ? 'band' : 'none');
      view.side = side;
      var cw = side === 'wing' ? Math.min(210, SH.wing) : 196;
      view.cw = cw;
      if (side === 'wing') { view.lx = Math.max(18, W / 2 - SH.half - 36 - cw); view.rx = W / 2 + SH.half + 36; view.y0 = H * 0.24; view.gap = 58; }
      else { view.lx = 18; view.rx = W - 18 - cw; view.y0 = H - 312; view.gap = 52; }
      view.availW = side === 'band' ? W - 2 * (cw + 30) : side === 'wing' ? Math.min(W * 0.56, W - 2 * (cw + 60)) : W * 0.96;
      view.front = H - (side === 'none' ? 64 : 60);
      view.availH = view.front - (SH.btnB - (side === 'none' ? -10 : 26));   // the back edge may tuck behind the button
      view.plan = { D: 170, f: 170, cx: W / 2, cy0: view.front };
    }

    function draw(lt) {
      var o = OPT[((loop % 2) + 2) % 2], opt = ((loop % 2) + 2) % 2;
      // a corner view that drifts; right after the renovation the camera makes one full orbit
      var orb = clamp01((lt - 10500) / 3200), spin = 2 * Math.PI * (orb * orb * (3 - 2 * orb));
      var yaw = 0.42 + Math.sin(lt * 0.00012) * 0.06 + (sm.x - 0.5) * 0.12 + spin, pitch = 0.52 + (sm.y - 0.5) * 0.05;
      var ac = Math.abs(Math.cos(yaw)), as = Math.abs(Math.sin(yaw)), wid = 20 * ac + 12 * as, dep = 20 * as + 12 * ac;
      var kf = Math.min(view.availW / (wid + 1), view.availH / (dep * Math.sin(pitch) + 1.2 * Math.cos(pitch) + 0.5), 40);
      view.plan.f = kf * 170; view.plan.cy0 = view.front - dep / 2 * Math.sin(pitch) * kf;
      setCam(view.plan, yaw, -pitch);
      var still = 1 - win(lt, 10500, 13700, 250, 350);           // labels step aside while the camera orbits
      var lc = view.lx, rc = view.rx, cw = view.cw, y0 = view.y0, gp = view.gap;
      var anchor = view.side === 'none' ? (project(-6, 3, -2) || [W / 2, H - 120]) : [lc + cw, y0 + 2 * gp + 21];
      var sweep = -10.4 + 21 * ease((lt - 200) / 2800), crit = clamp01((lt - 3200) / 500), rmv = clamp01((lt - 6600) / 1600);
      var dissolve = clamp01((lt - 18600) / 1300);
      var B = bins.s2, KEYS = ['faint', 'muted', 'ink', 'red', 'teal'];
      KEYS.forEach(function (k) { if (B[k]) B[k].length = 0; });
      for (var i = 0; i < PTS.length; i += 5 * STRIDE) {
        var x = PTS[i], y = PTS[i + 1], z = PTS[i + 2], t = PTS[i + 3], j = PTS[i + 4];
        if (x > sweep) continue;
        var key = 'muted', a = 0.6, r = 1.3, yy = y, fly = -1;
        if (t === 0) { key = 'faint'; a = 0.7; r = 1.1; }
        else if (t === 1) { key = crit > 0 ? 'ink' : 'muted'; a = 0.5 + 0.28 * crit; r = 1.35; }
        else if (t === 8) { a = 0.42 + 0.1 * crit; r = 1.2; }
        else if (t === 2) { a = 0.62; }
        else if (t === 3) {
          if (lt < 3200) a = 0.62;
          else if (rmv <= 0) { key = 'red'; a = 0.5 + 0.45 * (0.5 + 0.5 * Math.sin(lt * 0.008)) * crit + 0.05; r = 1.45; }
          else { key = 'red'; var kk = clamp01(rmv * 1.5 - j * 0.5); yy = y + kk * 2.6 * (0.4 + j); a = Math.max(0.07, 0.9 * (1 - kk)); }
        }
        else if (t === 4) { a = 0.42; r = 1.15; }
        else {
          if ((t === 6 && opt !== 0) || (t === 7 && opt !== 1)) continue;
          var st = (t === 5 ? 7600 : 7200) + j * 1900, u = (lt - st) / 900;
          if (u <= 0) continue;
          key = 'teal'; a = 0.92; r = 1.55; if (u < 1) fly = ease(u);
        }
        var p = project(x, yy, z); if (!p) continue;
        var sx = p[0], sy = p[1];
        if (fly >= 0) { sx = anchor[0] + (p[0] - anchor[0]) * fly + (1 - fly) * (j - 0.5) * 50; sy = anchor[1] + (p[1] - anchor[1]) * fly + (1 - fly) * (hash(i, 5) - 0.5) * 50; }
        if (dissolve > 0) { sy -= dissolve * 34 * (0.3 + j); a *= 1 - dissolve; }
        var near = clamp01((cam.D + 10 - p[3]) / 20);
        bin(B[key] || (B[key] = []), sx, sy, r * (0.85 + 0.3 * near), a);
      }
      KEYS.forEach(function (k) { if (B[k]) flush(B[k], k); });
      var fade = 1 - dissolve;

      if (lt < 3200) {                                          // the scan plane
        var s0 = project(sweep, 0, -6.2), s1 = project(sweep, 0, 6.2), s2 = project(sweep, 1.8, 6.2), s3 = project(sweep, 1.8, -6.2);
        if (s0 && s1 && s2 && s3) {
          var sa = win(lt, 200, 3200, 300, 300);
          ctx.fillStyle = rgba('teal', 0.08 * sa); ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.lineTo(s2[0], s2[1]); ctx.lineTo(s3[0], s3[1]); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = rgba('teal', 0.85 * sa); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke();
        }
      }
      // room names on the floor
      var rl = 0.62 * clamp01((lt - 2600) / 600) * fade * still;
      if (rl > 0 && !SH.mob) {
        [[rmv > 0.5 ? 'open kitchen' : 'kitchen', -6.2, -3.4], [rmv > 0.5 ? '' : 'living', 0.5, -2], ['dining', -6.5, 3.8], ['bedroom', 7, -2.4], ['bath', 7, 3.6]].forEach(function (q) {
          var p = project(q[1], 0, q[2]); if (p && q[0]) note(p[0], p[1] + 4, q[0], rl, 'center', 'muted');
        });
      }
      // what the critic found, what the designer changed
      var pD = project(4, 1.7, -4.6), pA = project(-3, 1.7, -0.9), pAdd = project(o.at[0], 1.6, o.at[1]), pC = project(-7.4, 1.6, -5.6);
      var tk = win(lt, 3700, 18400, 300, 400) * fade * still;
      if (pD && tk > 0) tag(pD[0], pD[1], 'load-bearing · keep', tk, 'center', 'ink');
      var ta = win(lt, 3900, 7200, 300, 300);
      if (pA && ta > 0) tag(pA[0], pA[1], 'partition · removable', ta, 'center', 'red');
      var tr = win(lt, 7200, 11000, 0, 400);
      if (pA && tr > 0) tag(pA[0], pA[1], '− partition', tr, 'center', 'red');
      var tn = win(lt, 8600, 15800, 300, 400) * still;
      if (pAdd && tn > 0) tag(pAdd[0], pAdd[1] + 2, o.add, tn, 'center');
      if (pC && tn > 0 && !SH.mob) tag(pC[0], pC[1] + 2, '+ counters', win(lt, 9200, 15800, 300, 400) * still, 'center');
      var ok = clamp01((lt - 16400) / 400) * fade, pc = project(0, 2.4, 0.5);
      if (pc && ok > 0) tag(pc[0], pc[1], 'approved ✓ · ' + o.name.split(' · ')[0], ok, 'center');
      if (!SH.mob && view.side !== 'none') { var pl = project(10, 0, -6); if (pl) note(lc + 4, y0 + 3 * gp + 6, o.name, 0.85 * clamp01((lt - 6600) / 800) * fade, 'left', 'teal'); }

      if (view.side === 'none') {                                // phones: the plan and a caption
        var ph = lt < 3200 ? 'an agent scans the floor plan' : lt < 6600 ? 'a critic finds the load-bearing walls' : lt < 10400 ? 'redesign: red removed, copper added' : lt < 15600 ? 'code prices it, a solver schedules it' : 'a human approves';
        note(W / 2, H - 46, ph, 0.9 * clamp01(lt / 600) * fade, 'center', 'teal');
        return;
      }
      // left: the agents that read, check and draft
      var A = [['vision agent', 'reads the floor plan', 200, 3200], ['structural critic', 'finds the load paths', 3200, 6600], ['design agent', 'drafts the layout', 6400, 10400]];
      A.forEach(function (ag, k) { card(lc, y0 + k * gp, cw, 42, ag[0], ag[1], win(lt, ag[2], ag[3], 250, 400), lt); });
      var planC = project(-2, 0.6, -1) || [W / 2, H - 150];
      packetStream([lc + cw, y0 + gp + 21], pD || planC, lt, 3400, 5600, 5, 'teal', 16);
      // right: deterministic code, the solver, the human
      var R0 = y0, R1 = R0 + 92 + 14, R2 = R1 + 86 + 14;
      card(rc, R0, cw, 92, 'pricing', 'deterministic code', win(lt, 10400, 13000), lt);
      ctx.font = '500 10px ' + MONO; ctx.textBaseline = 'alphabetic';
      o.cost.concat([['total', o.total]]).forEach(function (row, k) {
        var ra = clamp01((lt - 10700 - k * 550) / 400) * win(lt, 10400, 19400, 200, 800);
        if (ra <= 0) return;
        ctx.fillStyle = rgba(k === 3 ? 'teal' : 'muted', ra); ctx.textAlign = 'left'; ctx.fillText(row[0], rc + 22, R0 + 50 + k * 12);
        ctx.fillStyle = rgba(k === 3 ? 'teal' : 'ink', ra); ctx.textAlign = 'right'; ctx.fillText(row[1], rc + cw - 14, R0 + 50 + k * 12);
      });
      ctx.textAlign = 'left';
      card(rc, R1, cw, 86, 'scheduler', 'OR-Tools CP-SAT · ' + o.days, win(lt, 12800, 15600), lt);
      [['demo', 0, 0.32], ['electrical', 0.26, 0.6], ['install', 0.55, 1]].forEach(function (g, k) {
        var ba = win(lt, 13000, 19400, 200, 800), grow = clamp01((lt - 13100 - k * 600) / 700);
        if (ba <= 0) return;
        ctx.font = '500 10px ' + MONO; ctx.fillStyle = rgba('muted', ba); ctx.fillText(g[0], rc + 22, R0 + 0 + R1 - R0 + 50 + k * 12);
        var bx0 = rc + 92, bw = cw - 92 - 14;
        ctx.fillStyle = rgba('line', ba); ctx.fillRect(bx0, R1 + 44 + k * 12, bw, 4);
        ctx.fillStyle = rgba('teal', (0.55 + 0.15 * k) * ba); ctx.fillRect(bx0 + g[1] * bw, R1 + 44 + k * 12, (g[2] - g[1]) * bw * grow, 4);
      });
      var okc = clamp01((lt - 16400) / 500);
      card(rc, R2, cw, 42, 'human approval', okc > 0 ? 'approved ✓' : 'waiting for a yes', win(lt, 15600, 18400), lt);
      if (okc > 0 && lt < 18000) {
        var gx = rc + cw - 18, gy = R2 + 21, age = lt - 16400;
        ctx.strokeStyle = rgba('teal', 0.6 * (1 - age / 1600)); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(gx, gy, 8 + age / 30, 0, 7); ctx.stroke();
      }
      packetStream(planC, [rc, R0 + 22], lt, 10400, 12200, 5, 'teal', 20);
      packetStream(planC, [rc, R1 + 22], lt, 12800, 14400, 5, 'teal', -10);
      packetStream([rc + cw / 2, R1 + 86], [rc + cw / 2, R2], lt, 15600, 16300, 3, 'teal-bright', 0);
    }
    return { dur: DUR, layout: layoutAgents, draw: draw, still: 16900, enter: function () { loop++; } };
  })();

  /* =====================================================================
     Scene 3 · FORECASTING — a weekly demand series scrolls past "today".
     The forecast is a probability fan of points (50 / 80 / 95% bands)
     around a median. Each week a new actual lands and is scored against
     the forecast made for it: inside the band it turns copper, outside
     95% it is flagged red as an anomaly. A running backtest (interval
     coverage and MAPE) sits in the corner.
     ===================================================================== */
  var FC = (function () {
    var view = {}, loop = -1, START = 4400, STEP = 850, T0 = 60, AN = T0 + 7, VMIN = 30, VMAX = 104;
    function base(t) { return 58 + 0.16 * t + 11 * Math.sin(2 * Math.PI * t / 13) + 4 * Math.sin(2 * Math.PI * t / 4.3 + 1); }
    function act(t) { var v = base(t) + (hash(t, 17 + loop) - 0.5) * 9; if (t === AN) v += 25; return v; }
    function fcast(issue, t) { var h = t - issue, r = act(issue) - base(issue); return { m: base(t) + r * Math.pow(0.6, h), s: 3.2 + 1.7 * Math.sqrt(Math.max(0, h)) }; }
    function layoutFc() {
      var m = SH.mob;
      view.X0 = m ? 14 : Math.max(24, W * 0.05); view.X1 = W - view.X0;
      view.XT = view.X0 + (view.X1 - view.X0) * (m ? 0.55 : 0.6);
      view.HIST = m ? 20 : 40; view.wk = (view.XT - view.X0) / view.HIST; view.HOR = Math.floor((view.X1 - view.XT) / view.wk);
      view.yB = H - (m ? 72 : 86); view.yT = SH.btnB + (m ? 26 : 22); view.yCap = m ? SH.btnB + 8 : SH.chipsB + 14;
    }
    function draw(lt) {
      var X0 = view.X0, XT = view.XT, X1 = view.X1, wk = view.wk, yB = view.yB, yT = view.yT, mob = SH.mob, HIST = view.HIST;
      function vy(v) { return Math.max(view.yCap, yB - (v - VMIN) / (VMAX - VMIN) * (yB - yT)); }
      var tNow = T0 + Math.max(0, lt - START) / STEP, sNow = Math.floor(tNow), fr = tNow - sNow;
      function X(t) { return XT + (t - tNow) * wk; }
      var fade = 1 - clamp01((lt - 17000) / 900), intro = ease((lt - 150) / 2300), bloom = ease((lt - 2300) / 1800);
      var B = bins.s2, KEYS = ['faint', 'muted', 'ink', 'teal', 'red', 'teal-bright'], t, k, x;
      KEYS.forEach(function (key) { if (B[key]) B[key].length = 0; });
      var revealX = X0 + (XT - X0) * intro + 1, tStart = Math.floor(tNow - HIST) - 1;
      // axis
      ctx.strokeStyle = rgba('line', 0.9 * fade); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X0, yB + 12); ctx.lineTo(Math.min(revealX, XT) + (X1 - XT) * bloom, yB + 12); ctx.stroke();
      // the probability fan: points, densest around the median
      if (bloom > 0) {
        var per = mob ? 7 : 12;
        for (var q = 1; q <= 3 * view.HOR + 3; q++) {
          var tt = sNow + q / 3, xq = X(tt); if (xq > X1 || xq < XT - 2) continue;
          var f = fcast(sNow, tt), far = 1 - 0.45 * clamp01((xq - XT) / (X1 - XT)), qi = Math.round(tt * 3);
          for (k = 0; k < per; k++) {
            var z = (hash(qi, k) + hash(k + 3, qi) + hash(qi + 5, k + 7) - 1.5) * 2.1;
            if (Math.abs(z) > 2.15) continue;
            var key = 'teal', a = Math.abs(z) < 0.674 ? 0.72 : Math.abs(z) < 1.28 ? 0.42 : 0.2;
            bin(B[key] || (B[key] = []), xq + (hash(k, qi + 9) - 0.5) * wk * 0.3, vy(f.m + f.s * z * bloom), Math.abs(z) < 0.674 ? 2.3 : 1.9, a * far * fade);
          }
        }
      }
      // history: a line through the actuals with a trail of points; scored weeks are coloured
      ctx.strokeStyle = rgba('ink', 0.5 * fade); ctx.lineWidth = 1.3; ctx.beginPath();
      var first = true, scored = 0, inside = 0, ape = 0;
      for (t = tStart; t <= sNow; t++) {
        x = X(t); if (x > revealX) break; if (x < X0 - wk) continue;
        var y = vy(act(t)); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
        if (t < sNow) for (k = 1; k < 4; k++) { var xi = x + wk * k / 4; if (xi <= revealX && xi >= X0) bin(B.muted || (B.muted = []), xi, y + (vy(act(t + 1)) - y) * k / 4, 1.4, 0.55 * fade); }
        var ck = 'ink', r = 2.7, al = 0.8;
        if (t > T0) {
          var fp = fcast(t - 1, t), zz = (act(t) - fp.m) / fp.s;
          scored++; if (Math.abs(zz) < 1.28) inside++; ape += Math.abs(act(t) - fp.m) / act(t);
          if (Math.abs(zz) > 1.96) { ck = 'red'; r = 4.4; al = 1; } else { ck = 'teal'; r = 3.2; al = 0.95; }
        }
        if (x >= X0) bin(B[ck] || (B[ck] = []), x, y, r, al * fade);
      }
      ctx.stroke();
      KEYS.forEach(function (key) { if (B[key]) flush(B[key], key); });
      // median and 80% band edges
      if (bloom > 0) {
        [[0, 2.1, 0.95], [1.28, 1, 0.5], [-1.28, 1, 0.5]].forEach(function (d) {
          ctx.strokeStyle = rgba('teal', d[2] * bloom * fade); ctx.lineWidth = d[1]; ctx.setLineDash(d[0] ? [3, 4] : []);
          ctx.beginPath();
          for (var s = 0; s <= 3 * view.HOR + 3; s++) {
            var ts = sNow + s / 3, xs = s === 0 ? X(sNow) : X(ts); if (xs > X1) break;
            var fs = s === 0 ? { m: act(sNow), s: 0 } : fcast(sNow, ts), ys = vy(fs.m + fs.s * d[0] * bloom);
            if (s === 0) ctx.moveTo(xs, ys); else ctx.lineTo(xs, ys);
          }
          ctx.stroke(); ctx.setLineDash([]);
        });
      }
      // today
      var ta = clamp01((lt - 2000) / 500) * fade;
      ctx.strokeStyle = rgba('teal', 0.6 * ta); ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(XT, yB + 12); ctx.lineTo(XT, yT - 2); ctx.stroke(); ctx.setLineDash([]);
      note(XT, yT - 8, 'today', 0.95 * ta, 'center', 'teal');
      // the newest actual lands and is scored
      if (lt > START + STEP * 0.5 && sNow > T0) {
        var xa = X(sNow), ya = vy(act(sNow)), age = fr, an = sNow === AN;
        ctx.strokeStyle = rgba(an ? 'red' : 'teal', 0.8 * (1 - age) * fade); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(xa, ya, 5 + age * 16, 0, 7); ctx.stroke();
      }
      var aw = AN <= sNow ? clamp01(1 - (tNow - AN - 3) / 0.6) * clamp01((tNow - AN) / 0.3) : 0;
      if (aw > 0) { var pa = [X(AN), vy(act(AN))]; tag(pa[0] + 10, pa[1] - 12, 'anomaly · outside 95% band', aw * fade, 'right', 'red'); }
      if (!mob) {
        var la = clamp01(lt / 900) * fade;
        note(X0, Math.min(yB - 6, vy(act(tStart + 2)) + 26), 'weekly demand · actuals', 0.85 * la, 'left', 'muted');
        var fe = fcast(sNow, sNow + view.HOR);
        note(X1, Math.max(view.yCap + 10, vy(fe.m + 1.96 * fe.s) - 10), 'forecast · 50 / 80 / 95% intervals', 0.9 * bloom * fade, 'right', 'teal');
        if (scored >= 2) note(X1, yB + 30, 'backtest · 80% coverage ' + Math.round(100 * inside / scored) + '% · MAPE ' + (100 * ape / scored).toFixed(1) + '%', 0.9 * fade, 'right', 'ink');
        note(X0, yB + 30, 'weekly · ' + (sNow - T0 > 0 ? (sNow - T0) + ' new weeks scored' : 'history'), 0.7 * la, 'left', 'muted');
      } else {
        note(W / 2, H - 46, 'time series → probabilistic forecast → scored', 0.85 * fade, 'center', 'teal');
      }
    }
    return { dur: 18000, layout: layoutFc, draw: draw, still: 11200, enter: function () { loop++; } };
  })();

  /* =====================================================================
     Scene 4 · MODELS — knowledge distillation you can watch. The same
     inspection photo goes to both models. The teacher (a ViT trained with
     expert eye-tracking) follows the inspector's gaze, attends to the crack
     and spall, and describes it in words. The small RGB-only student starts
     out looking everywhere; as distillation runs, its attention map
     converges on the teacher's, it gives the same answer, and it flies.
     ===================================================================== */
  var MD = (function () {
    var view = {}, loop = -1, DUR = 18000, G = 26, nb = [];
    var PITCH = 0.95;
    function heatAt(u, v) {
      var a = Math.exp(-Math.pow(u - crackU(v), 2) / 0.003) * Math.exp(-Math.pow(v - 0.5, 2) / 0.16);
      var b = Math.exp(-(Math.pow(u - 0.25, 2) + Math.pow(v - 0.76, 2)) / 0.008);
      return Math.min(1, a + 0.85 * b);
    }
    function crackU(v) { return 0.56 - 0.22 * (v - 0.5) + 0.025 * Math.sin(v * 23); }
    function noiseAt(u, v) { var s = 0; nb.forEach(function (b) { s += b[2] * Math.exp(-(Math.pow(u - b[0], 2) + Math.pow(v - b[1], 2)) / 0.018); }); return Math.min(1, s); }
    var FIX = [[0.63, 0.2, 260], [0.6, 0.33, 420], [0.565, 0.46, 620], [0.53, 0.6, 420], [0.5, 0.72, 340], [0.27, 0.75, 680], [0.23, 0.8, 300]];
    var TOK = ['crack', '0.3 mm', 'spalling', 'severity: high'];
    function layoutMd() {
      var m = SH.mob, sp = Math.sin(PITCH);
      var front = H - (m ? 70 : 92), top = SH.btnB + (m ? 44 : 50);
      var k = Math.min((front - top) / (10 * sp + 0.6), m ? W * 0.36 / 10 : Math.max(W * 0.15, 180) / 10);
      view.k = k; view.off = (m ? W * 0.27 : Math.max(W * 0.19, 10 * k * 0.5 + 140)) / k;
      view.c = { D: 170, f: k * 170, cx: W / 2, cy0: front - 5 * sp * k };
    }
    function enter() {
      loop++; nb = [];
      for (var i = 0; i < 5; i++) nb.push([0.15 + 0.7 * hash(i, loop + 3), 0.15 + 0.7 * hash(loop + 5, i), 0.5 + 0.5 * hash(i + 9, loop)]);
    }
    function draw(lt) {
      if (!nb.length) enter();
      setCam(view.c, Math.sin(lt * 0.0001) * 0.05 + (sm.x - 0.5) * 0.08, -(PITCH + (sm.y - 0.5) * 0.04));
      var TX = -view.off, SX = view.off, mob = SH.mob, i, j, k;
      var B = bins.s2, KEYS = ['faint', 'muted', 'ink', 'teal', 'teal-bright'];
      KEYS.forEach(function (key) { if (B[key]) B[key].length = 0; });
      function put(key, x, y, z, r, a) { var p = project(x, y, z); if (p) bin(B[key] || (B[key] = []), p[0], p[1], r, a); }
      var fade = 1 - clamp01((lt - 17000) / 900), reveal = ease((lt - 100) / 1400);
      var tHeat = ease((lt - 2400) / 1800), sOn = clamp01((lt - 4800) / 600), match = ease((lt - 5600) / 6400);
      var cell = 10 / G;
      for (i = 0; i < G; i++) for (j = 0; j < G; j++) {
        var u = (i + 0.5) / G, v = (j + 0.5) / G;
        if (v > reveal * 1.04) continue;
        var x = (u - 0.5) * 10, z = (0.5 - v) * 10;
        var onCrack = Math.abs(u - crackU(v)) < 0.022, spall = Math.pow(u - 0.25, 2) + Math.pow(v - 0.76, 2) < 0.004;
        var key = onCrack || spall ? 'ink' : 'muted', a = onCrack ? 0.85 : spall ? 0.55 : 0.22 + 0.3 * hash(i, j);
        put(key, TX + x, 0, z, 2.3, a * fade); put(key, SX + x, 0, z, 2.3, a * fade);
        var h = heatAt(u, v) * tHeat;
        if (h > 0.08) put(h > 0.6 ? 'teal-bright' : 'teal', TX + x, 0.05, z, 2.2 + 3.4 * h, (0.25 + 0.7 * h) * fade);
        var hs = (noiseAt(u, v) * (1 - match) + heatAt(u, v) * match) * sOn;
        if (hs > 0.08) put(hs > 0.6 ? 'teal-bright' : 'teal', SX + x, 0.05, z, 2.2 + 3.4 * hs, (0.25 + 0.7 * hs) * fade);
      }
      KEYS.forEach(function (key) { if (B[key]) flush(B[key], key); });
      // panel frames
      [TX, SX].forEach(function (cx) {
        var c = [[-5.2, 5.2], [5.2, 5.2], [5.2, -5.2], [-5.2, -5.2]].map(function (q) { return project(cx + q[0], 0, q[1]); });
        if (c.some(function (p) { return !p; })) return;
        ctx.strokeStyle = rgba('muted', 0.45 * reveal * fade); ctx.lineWidth = 1; ctx.beginPath();
        c.forEach(function (p, n) { if (n) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.stroke();
      });
      function P(cx, u, v) { return project(cx + (u - 0.5) * 10, 0.1, (0.5 - v) * 10); }
      // the expert's gaze: a scanpath of fixations across the teacher's copy
      var gs = 1100, acc = gs;
      ctx.lineWidth = 1.2;
      for (k = 0; k < FIX.length; k++) {
        var f = FIX[k], st = acc; acc += f[2] + 140;
        if (lt < st) break;
        var p = P(TX, f[0], f[1]), ga = win(lt, st, 9000, 150, 900) * fade; if (!p) continue;
        if (k) { var pp = P(TX, FIX[k - 1][0], FIX[k - 1][1]); if (pp) { ctx.strokeStyle = rgba('ink', 0.5 * ga); ctx.beginPath(); ctx.moveTo(pp[0], pp[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); } }
        var rr = 3 + Math.min(1, (lt - st) / f[2]) * f[2] / 70;
        ctx.strokeStyle = rgba('ink', 0.8 * ga); ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, 7); ctx.stroke();
      }
      var g0 = project(TX + 5.6, 0, 2.6);
      if (g0 && !mob) note(g0[0], g0[1], 'expert gaze', 0.85 * win(lt, 1100, 9000, 300, 900) * fade, 'left', 'ink');
      // the teacher describes what it sees
      var tb = project(TX, 0, 5.4), sb = project(SX, 0, 5.4);
      function tokens(base, t0, check) {
        if (!base) return;
        ctx.font = '500 10.5px ' + MONO;
        var list = mob ? TOK.slice(0, 2) : TOK, ws = list.map(function (s) { return ctx.measureText(s + (check ? ' ✓' : '')).width + 12; });
        var tot = ws.reduce(function (s, w) { return s + w + 4; }, -4), xx = base[0] - tot / 2;
        list.forEach(function (s, n) {
          var a = clamp01((lt - t0 - n * 380) / 300) * fade;
          if (a > 0) tag(xx, base[1] - 12, s + (check ? ' ✓' : ''), a, 'left');
          xx += ws[n] + 4;
        });
      }
      tokens(tb, 4000, false);
      tokens(sb, 12300, true);
      // distillation: the teacher's attention streams into the student
      var P0 = project(TX + 5.4, 0, 0), P3 = project(SX - 5.4, 0, 0);
      if (P0 && P3) {
        var bw = mob ? 14 : 46, C1 = [P0[0] + (P3[0] - P0[0]) * 0.3, P0[1] + bw], C2 = [P0[0] + (P3[0] - P0[0]) * 0.7, P3[1] + bw];
        var fl = win(lt, 5200, 12400, 400, 700) * fade;
        ctx.strokeStyle = rgba('teal', 0.25 * fl); ctx.lineWidth = 1; ctx.setLineDash([2, 6]);
        ctx.beginPath(); ctx.moveTo(P0[0], P0[1]); ctx.bezierCurveTo(C1[0], C1[1], C2[0], C2[1], P3[0], P3[1]); ctx.stroke(); ctx.setLineDash([]);
        for (k = 0; k < 90; k++) {
          var s0 = 5200 + k * 70, uu = (lt - s0) / 1700; if (uu < 0 || uu > 1) continue;
          var q = bez(P0, C1, C2, P3, ease(uu));
          ctx.fillStyle = rgba(k % 3 ? 'teal' : 'teal-bright', (0.85 * Math.sin(Math.PI * uu) + 0.1) * fade);
          ctx.beginPath(); ctx.arc(q[0], q[1] + Math.sin(uu * 8 + k) * 4 * (1 - uu), 2.1, 0, 7); ctx.fill();
        }
        // training readout: epoch, falling KD loss, attention match
        var mid = bez(P0, C1, C2, P3, 0.5), ep = Math.round(1 + 39 * match), ra = win(lt, 5400, 16600, 400, 600) * fade;
        if (ra > 0 && !mob) {
          var lw = 120, lx = mid[0] - lw / 2, ly = mid[1] + 16, lh = 22;
          ctx.strokeStyle = rgba('line', ra); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx, ly + lh); ctx.lineTo(lx + lw, ly + lh); ctx.stroke();
          ctx.strokeStyle = rgba('teal', 0.9 * ra); ctx.lineWidth = 1.6; ctx.beginPath();
          for (var e = 0; e <= ep; e++) { var ex = lx + lw * e / 40, ey = ly + lh * (1 - Math.exp(-e / 9)) + (hash(e, 4) - 0.5) * 3; if (e) ctx.lineTo(ex, ey); else ctx.moveTo(ex, ey); }
          ctx.stroke();
          note(mid[0], ly + lh + 14, 'epoch ' + ep + ' · KD loss', 0.85 * ra, 'center', 'muted');
          if (!mob) note(mid[0], mid[1] - 6, 'knowledge distillation', 0.9 * ra, 'center', 'teal');
        }
        var sl = project(SX, 0, -5.2);
        if (sl) {
          var mp = Math.round(100 * (0.38 + 0.56 * match));
          note(sl[0], sl[1] + 16, lt < 12000 ? (mob ? 'match ' : 'attention match ') + mp + '%' : (mob ? 'student · 11.6M' : 'student · RGB only · 11.6M'), 0.9 * sOn * fade, 'center', lt < 12000 ? 'teal' : 'ink');
          if (!mob && lt >= 12000) note(sl[0], sl[1] + 30, '7.7× smaller · same answer', 0.85 * fade, 'center', 'muted');
        }
        var tl = project(TX, 0, -5.2);
        if (tl) { note(tl[0], tl[1] + 16, mob ? 'teacher · 89.7M' : 'teacher · ViT + expert gaze', 0.9 * reveal * fade, 'center', 'ink'); if (!mob) note(tl[0], tl[1] + 30, '89.7M params · RGB + gaze', 0.8 * reveal * fade, 'center', 'muted'); }
      }
      // the student goes on board
      if (lt > 13800) {
        var fu = ease((lt - 13800) / 1800), from = [SX + 18, 6, 6], to = [SX + 8.6, 2.6, -1.5];
        var dpos = lerp3(from, to, fu); dpos[1] += Math.sin(lt * 0.002) * 0.25;
        DRONE_S = mob ? 0.5 : 0.62;
        aimGimbal(lt, dpos, Math.PI, [SX, 0, 0], lt < 13900 || reduce);
        drawDrone(lt, dpos, Math.PI);
        DRONE_S = 1.95;
        var dp = project(dpos[0], dpos[1], dpos[2]);
        if (dp && !mob) note(dp[0], dp[1] - 34, 'runs on-board ✓', 0.9 * clamp01((lt - 15200) / 500) * fade, 'center', 'teal');
      }
    }
    return { dur: DUR, layout: layoutMd, draw: draw, still: 12900, enter: enter };
  })();
  /* =====================================================================
     Rotation: four scenes, cross-faded; ?focus= picks the first one
     ===================================================================== */
  var SCENES = [
    { label: 'inspection', dur: 26000, still: -1,
      enter: function () { dets = []; found = {}; pulses = {}; lastTruck = -999; seen.fill(-1e9); brSnap = true; hudLabel = ''; },
      draw: function (lt) { drawInspection(lt + CUM[2] - 600); } },
    { label: 'agents', dur: AG.dur, still: AG.still, enter: AG.enter, draw: AG.draw },
    { label: 'forecasting', dur: FC.dur, still: FC.still, enter: FC.enter, draw: FC.draw },
    { label: 'models', dur: MD.dur, still: MD.still, enter: MD.enter, draw: MD.draw }
  ];
  var ALIAS = { inspection: 0, bridge: 0, vision: 0, cv: 0, drones: 0, agents: 1, agentic: 1, mason: 1, fde: 1, multiagent: 1,
                forecasting: 2, forecast: 2, ml: 2, data: 2, ds: 2, models: 3, research: 3, distillation: 3, scientist: 3 };
  var cur = 0;
  try { var fq = (new URLSearchParams(location.search).get('focus') || '').toLowerCase(); if (ALIAS[fq] != null) cur = ALIAS[fq]; } catch (e) {}
  var FADE = 1400, curStart = null, nxt = -1, nxtStart = 0;

  // the switcher under the button
  var nav = document.createElement('div'), bars = [];
  nav.className = 'scene-nav'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Background scene');
  SCENES.forEach(function (sc, i) {
    var b = document.createElement('button'), bar = document.createElement('span');
    b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = sc.label; bar.className = 'bar'; b.appendChild(bar); bars.push(bar);
    b.addEventListener('click', function () { jump(i); });
    nav.appendChild(b);
  });
  mast.appendChild(nav);
  function markNav(p) {
    [].forEach.call(nav.children, function (b, i) {
      var on = i === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
      bars[i].style.transform = 'scaleX(' + (on && !reduce ? p.toFixed(3) : 0) + ')';
    });
  }
  function drawScene(i, lt, alpha) { ctx.save(); ctx.globalAlpha = alpha; SCENES[i].draw(lt); ctx.restore(); }
  function jump(i) { cur = i; nxt = -1; curStart = null; if (reduce) still(); else start(); }

  /* ---------- run loop ---------- */
  var raf = null, visible = true;
  function frame(t) {
    raf = null;
    sm.x += (mouse.x - sm.x) * 0.05; sm.y += (mouse.y - sm.y) * 0.05;
    if (prevT) { ema = ema * 0.95 + Math.min(100, t - prevT) * 0.05; if (ema > 24 && STRIDE === 1) STRIDE = 2; }   // slow machine: lighten the clouds
    prevT = t;
    if (curStart === null) { curStart = t; SCENES[cur].enter(); }
    ctx.clearRect(0, 0, W, H);
    var el = t - curStart;
    if (nxt < 0 && el >= SCENES[cur].dur - FADE) { nxt = (cur + 1) % SCENES.length; nxtStart = t; SCENES[nxt].enter(); }
    if (nxt >= 0) {
      var f = clamp01((t - nxtStart) / FADE);
      drawScene(cur, el, 1 - f); drawScene(nxt, t - nxtStart, f);
      if (f >= 1) { cur = nxt; curStart = nxtStart; nxt = -1; }
    } else drawScene(cur, el, 1);
    markNav(clamp01((t - curStart) / SCENES[cur].dur));
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function start() { if (!reduce && !raf) raf = requestAnimationFrame(frame); }
  function still() {                                          // reduced motion: one calm frame of the chosen scene
    var sc = SCENES[cur]; sc.enter();
    if (cur === 0) {
      var t = CUM[7] - (CUM[7] - CUM[6]) * 0.35;              // the drone on the stay cable, with a short trail
      for (var k = 0; k < 40; k++) { ctx.clearRect(0, 0, W, H); drawInspection(t - 4000 + k * 100); }
      ctx.clearRect(0, 0, W, H); drawInspection(t);
    } else { ctx.clearRect(0, 0, W, H); sc.draw(sc.still); }
    markNav(0);
  }

  readColors(); layout();
  if (reduce) still(); else start();
  if ('ResizeObserver' in window) new ResizeObserver(function () { layout(); if (reduce) still(); }).observe(mast);
  else window.addEventListener('resize', function () { layout(); if (reduce) still(); });
  new MutationObserver(function () { readColors(); if (reduce) still(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) start(); }).observe(mast);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
})();
