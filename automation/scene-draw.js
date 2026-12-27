/* Scenes: pictures we draw ourselves, for what no photograph shows.
 *
 * The owner, 2026-12-22, of Reels that came back to the same two photographs:
 * "try to get more pictures", "or be creative". A story told whole runs to
 * forty-five seconds; the news has three or four photographs of it. So what
 * the voice says is drawn while it says it: the years of a life, a journey
 * over a map, 325 people as 325 figures, a record beside the one it broke.
 *
 * Loaded by automation/motion-frame.html. drawScene(g, w, h, scene, t, kit)
 * draws one, t seconds after its cut, on a canvas the size of the picture.
 * What a scene may say is held to the story (automation/lib/scenes.mjs).
 */
(() => {
  const SAND = '#E9E1D0', DEEP = '#D6CAB1', INK = '#16130F', RUST = '#B94D29', SOFT = 'rgba(22,19,15,0.62)', GREEN = '#3E6B4F';
  const TONE = { rust: RUST, ink: INK, green: GREEN, soft: '#A79B84' };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const out = x => 1 - Math.pow(1 - clamp(x), 3);
  const pop = x => { x = clamp(x); const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const SERIF = "'Newsreader'", SANS = "'Inter'", CLOSER = 0.045, LEAST_MAP = 30;
  /* The middle of a country's land: of its box, Spain's was in the Atlantic, half way to the Canaries (2026-12-23).
     The middle of the points that are on land, and then the point on land nearest to it. */
  function landMiddle(g, r) {
    const on = [], n = 28, b = r.box; g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = b.x + (i + 0.5) * b.width / n, y = b.y + (j + 0.5) * b.height / n; if (g.isPointInPath(r.path, x, y)) on.push([x, y]); }
    g.restore(); if (!on.length) return [b.x + b.width / 2, b.y + b.height / 2];
    const mx = on.reduce((a, p) => a + p[0], 0) / on.length, my = on.reduce((a, p) => a + p[1], 0) / on.length;
    return on.reduce((a, p) => ((p[0] - mx) ** 2 + (p[1] - my) ** 2 < (a[0] - mx) ** 2 + (a[1] - my) ** 2 ? p : a));
  }
  /* The pieces a country's outline is made of, each with its box and its size. South Africa's box held two specks of rock far down
     in the ocean, and America's all of Alaska: the country stood in a corner of its own map (27 December 2026). Pure. */
  function landPieces(d) {
    const out = [], tok = String(d).match(/[a-df-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || []; let i = 0, c = 'm', x = 0, y = 0, x0 = 0, y0 = 0, pts = [];
    const shut = () => { if (pts.length > 2) { let a = 0; pts.forEach(([px, py], k) => { const [qx, qy] = pts[(k + 1) % pts.length]; a += px * qy - qx * py; }); const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]); out.push({ x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys), area: Math.abs(a) / 2 }); } pts = []; };
    while (i < tok.length) {
      if (/[a-z]/i.test(tok[i][0])) { c = tok[i++]; if (/z/i.test(c)) { shut(); x = x0; y = y0; continue; } }
      const n = () => Number(tok[i++]), by = c === c.toLowerCase(), k = c.toLowerCase();
      if (k === 'h') x = n() + (by ? x : 0); else if (k === 'v') y = n() + (by ? y : 0);
      else { if (k === 'c') i += 4; else if (k === 's' || k === 'q') i += 2; const nx = n(), ny = n(); x = nx + (by ? x : 0); y = ny + (by ? y : 0); }
      if (k === 'm') { shut(); x0 = x; y0 = y; c = by ? 'l' : 'L'; }
      if (!Number.isFinite(x) || !Number.isFinite(y)) return []; pts.push([x, y]);
    }
    shut(); return out;
  }
  /* What of it the map is framed on: the piece the place is on; with no place named, every piece two fifths as large as the largest. */
  function landFrame(d, at = null) {
    const all = landPieces(d); if (!all.length) return null;
    const most = Math.max(...all.map(q => q.area)), away = q => Math.hypot(Math.max(q.x1 - at[0], 0, at[0] - q.x2), Math.max(q.y1 - at[1], 0, at[1] - q.y2));
    const on = at ? [all.reduce((a, q) => (away(q) < away(a) - 0.01 || (Math.abs(away(q) - away(a)) <= 0.01 && q.area > a.area) ? q : a))] : all.filter(q => q.area >= 0.4 * most);
    const x1 = Math.min(...on.map(q => q.x1)), y1 = Math.min(...on.map(q => q.y1)), x2 = Math.max(...on.map(q => q.x2)), y2 = Math.max(...on.map(q => q.y2));
    return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
  }
  function text(g, s, x, y, { size, weight = 800, family = SANS, colour = INK, align = 'left', most = 0 }) {
    g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'alphabetic';
    let k = size; g.font = `${weight} ${k}px ${family}`;
    while (most && k > 20 && g.measureText(s).width > most) { k -= 2; g.font = `${weight} ${k}px ${family}`; }
    g.fillText(s, x, y); g.textAlign = 'left';
    return k;
  }
  /* A figure is what it is from the moment it shows. It counted up to it until 2026-12-23, and on the way "42 days" was
     "1 days" and "4 for 31" was "2 for 31": a wrong number, on the screen, for anyone who looked then. */
  /* When each thing in a drawing comes in: as the voice says it (lib/scenes.mjs, sceneBeats), or one after another. */
  const beat = (s, i, usual) => s.beats?.[i] ?? usual;
  function icon(g, d, x, y, size, colour, wide = 2) {
    if (!d) return;
    g.save(); g.translate(x, y); g.scale(size / 24, size / 24); g.strokeStyle = colour; g.lineWidth = wide; g.lineCap = g.lineJoin = 'round';
    for (const p of [].concat(d)) g.stroke(new Path2D(p)); g.restore();
  }
  function ground(g, w, h, t, photo = null, whole = false) {
    g.fillStyle = SAND; g.fillRect(0, 0, w, h);
    // On the story's own photograph, soft and pale, so that what is drawn belongs to it (2026-12-24).
    if (photo) { g.save(); g.globalAlpha = whole ? 1 : 0.3; g.drawImage(photo, 0, 0, w, h); g.restore(); if (whole) return; }
    // A slow drift of paper lines, so it is never a still.
    g.strokeStyle = 'rgba(22,19,15,0.055)'; g.lineWidth = 2;
    for (let y = -80 + ((t * 10) % 64); y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }
  const DRAW = {
    /* The years of it: { items: [{ y: '1963', t: 'Arrested' }, …] } */
    years(g, w, h, s, t) {
      const n = s.items.length, top = h * 0.16, step = n > 1 ? (h * 0.68) / (n - 1) : 0, x = w * 0.16, gap = Math.min(0.7, 2.2 / n);
      const on = i => beat(s, i, 0.1 + i * gap), end = top + step * (n - 1);
      // The line reaches a year as the year is said.
      let run = 0; for (let i = 1; i < n; i++) run += clamp((t - on(i - 1)) / Math.max(0.2, on(i) - on(i - 1)));
      run /= Math.max(1, n - 1);
      g.strokeStyle = DEEP; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, top); g.lineTo(x, end); g.stroke();
      g.strokeStyle = RUST; g.beginPath(); g.moveTo(x, top); g.lineTo(x, top + (end - top) * run); g.stroke();
      s.items.forEach((it, i) => {
        const k = pop((t - on(i)) / 0.35), y = top + step * i; if (k <= 0) return;
        g.fillStyle = i === n - 1 ? RUST : INK; g.beginPath(); g.arc(x, y, 22 * k, 0, 7); g.fill();
        g.globalAlpha = clamp(k); const dx = (1 - clamp(k)) * 40;
        const size = n > 4 ? 70 : 84;
        text(g, it.y, x + 64 + dx, y + (it.t ? -2 : size * 0.36), { size, family: SERIF, weight: 700, colour: i === n - 1 ? RUST : INK, most: w - x - 110 });   // smaller, never cut: "45 million+ years ago" lost its end at the edge (2026-12-27)
        if (it.t) text(g, it.t, x + 66 + dx, y + 48, { size: 42, weight: 700, colour: INK, most: w - x - 110 });
        g.globalAlpha = 1;
      });
    },
    /* One figure, as large as it will go: { big: '6 years', small: 'in prison', icon: 'landmark' } */
    number(g, w, h, s, t, kit) {
      const k = pop(t / 0.4);
      if (s.icon) { g.globalAlpha = clamp(k); icon(g, kit.icons?.[s.icon], w / 2 - 75, h * 0.13 + (1 - clamp(k)) * 30, 150, RUST, 1.7); g.globalAlpha = 1; }
      g.save(); g.translate(w / 2, h * (s.icon ? 0.6 : 0.52)); g.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
      text(g, String(s.big), 0, 0, { size: 260, family: SERIF, weight: 700, colour: INK, align: 'center', most: w - 120 }); g.restore();
      const k2 = out((t - 0.35) / 0.4);
      g.globalAlpha = k2; text(g, s.small, w / 2, h * (s.icon ? 0.6 : 0.52) + (/[gjpqy,]/.test(s.big) ? 124 : 100) + (1 - k2) * 24, { size: 54, weight: 700, colour: SOFT, align: 'center', most: w - 120 }); g.globalAlpha = 1;
      g.fillStyle = RUST; const bw = (w - 260) * out((t - 0.2) / 0.7); g.fillRect((w - bw) / 2, h * 0.86, bw, 10);
    },
    /* Every one of them a figure: { total: 325, parts: [{ n: 63, label: 'died', tone: 'rust' }, …] } */
    people(g, w, h, s, t) {
      const total = s.total || s.parts.reduce((a, p) => a + p.n, 0), few = total <= 12;
      const areaW = w - 120, areaH = h * (few ? 0.42 : 0.6);
      // (Each as wide as it is drawn, 190 at most: three voters stood one above another and off the bottom of the page, 2026-12-27.)
      let cols = 1; for (let c = 1; c <= total; c++) { const u = Math.min(areaW / c, 190); if (Math.ceil(total / c) * u * 1.55 <= areaH) { cols = c; break; } }
      const u = Math.min(areaW / cols, 190), rows = Math.ceil(total / cols), x0 = (w - cols * u) / 2, y0 = (few ? h * 0.2 : 54);
      const each = 0.75, on = j => beat(s, j, 0.6 + j * each), shown = out(t / 0.6) * total, of = i => { let a = 0; for (const [j, p] of s.parts.entries()) { if (i < a + p.n) return j; a += p.n; } return -1; };
      for (let i = 0; i < total; i++) {
        if (i > shown) break;
        const j = of(i), first = s.parts.slice(0, Math.max(0, j)).reduce((a, p) => a + p.n, 0);
        const lit = j >= 0 && t > on(j) + ((i - first) / s.parts[j].n) * each * 0.7;
        const cx = x0 + (i % cols + 0.5) * u, cy = y0 + Math.floor(i / cols) * u * 1.55, r = u * 0.2;
        g.fillStyle = lit ? TONE[s.parts[j].tone] || INK : '#C9BDA4';
        g.beginPath(); g.arc(cx, cy + r, r, 0, 7); g.fill();
        g.beginPath(); g.roundRect(cx - u * 0.3, cy + r * 2.25, u * 0.6, u * 0.78, [u * 0.28, u * 0.28, u * 0.08, u * 0.08]); g.fill();
      }
      const cell = (w - 80) / s.parts.length, y = y0 + rows * u * 1.55 + (few ? 120 : 92);
      s.parts.forEach((p, j) => {
        const k = out((t - on(j)) / 0.35); if (k <= 0) return;
        g.globalAlpha = k; const cx = 40 + cell * (j + 0.5);
        text(g, String(p.n), cx, y + (1 - k) * 20, { size: 110, family: SERIF, weight: 700, colour: TONE[p.tone] || INK, align: 'center' });
        text(g, p.label, cx, y + 52 + (1 - k) * 20, { size: 38, weight: 700, colour: INK, align: 'center', most: cell - 24 }); g.globalAlpha = 1;
      });
    },
    /* One beside another: { unit: 'balls', items: [{ n: 39, label: 'Old record' }, { n: 32, label: 'Now' }] } */
    bars(g, w, h, s, t) {
      const most = Math.max(...s.items.map(i => i.n)), n = s.items.length, step = (h * 0.78) / n, room = w - 160;
      s.items.forEach((it, i) => {
        const y = h * 0.12 + step * i, k = out((t - beat(s, i, 0.1 + i * 0.55)) / 0.7), last = i === n - 1; if (k <= 0) return;
        text(g, it.label, 80, y + 44, { size: 48, weight: 800, colour: INK, most: room });
        const bh = Math.min(150, step - 110); g.fillStyle = DEEP; g.beginPath(); g.roundRect(80, y + 70, room, bh, 14); g.fill();
        const bw = Math.max(40, room * (it.n / most) * k); g.fillStyle = last ? RUST : INK; g.beginPath(); g.roundRect(80, y + 70, bw, bh, 14); g.fill();
        const v = `${s.unit === '₹' ? '₹' : ''}${it.n >= 1000 ? it.n.toLocaleString('en-US') : it.n}${s.unit && s.unit !== '₹' ? ' ' + s.unit : ''}`;   // "400,000", not "400000"; and "₹799", the sign before the money
        g.font = `800 ${Math.round(bh * 0.5)}px ${SANS}`;
        // …and never off the edge: "50 square metres" beside a third of a bar touched it (2026-12-24).
        { let z = Math.round(bh * 0.5); while (z > 26 && g.measureText(v).width > Math.max(bw - 56, room - bw - 34)) { z -= 2; g.font = `800 ${z}px ${SANS}`; } }
        // A short bar has no room for its figure: beside it, not cut off by it (mistletoe's "3", 2026-12-23).
        const fits = bw > g.measureText(v).width + 56; g.fillStyle = fits ? SAND : INK; g.textAlign = fits ? 'right' : 'left'; g.fillText(v, 80 + bw + (fits ? -28 : 22), y + 70 + bh * 0.68); g.textAlign = 'left';
      });
    },
    /* What it opens, who was there: { title: 'An OBC certificate opens', items: [{ icon: 'graduation-cap', label: 'College places' }, …] } */
    list(g, w, h, s, t, kit) {
      const n = s.items.length, step = Math.min(230, (h * 0.86) / n), top = (h - step * n) / 2, on = i => beat(s, i, 0.2 + i * 0.6);
      /* The line being said is the one that stands out, the others a step back; and a second after the last of them they all stand
         out again, to be read together. Four lines of the same weight, and the eye did not know where the voice was (2026-12-26). */
      const together = clamp((t - on(n - 1) - 1) / 0.35), lit = i => Math.max(together, 1 - clamp((t - (i < n - 1 ? on(i + 1) : Infinity)) / 0.25));
      s.items.forEach((it, i) => {
        const k = pop((t - on(i)) / 0.35), y = top + step * i; if (k <= 0) return;
        const dx = (1 - clamp(k)) * 60, up = lit(i), seen = clamp(k);
        g.globalAlpha = seen;
        // White, and lifted, on a drawn Reel's cream: the cards' edges were lost in it.
        g.save(); if (kit.plate) { g.shadowColor = `rgba(22,19,15,${0.08 + 0.14 * up})`; g.shadowBlur = 26; g.shadowOffsetY = 8; } g.fillStyle = kit.plate ? '#FFFFFF' : '#F4F1EA'; g.beginPath(); g.roundRect(70 + dx, y + 14, w - 140, step - 28, 18); g.fill(); g.restore();
        g.fillStyle = RUST; g.globalAlpha = seen * (0.45 + 0.55 * up); g.beginPath(); g.roundRect(70 + dx, y + 14, 14 + 8 * up, step - 28, 7); g.fill();
        g.globalAlpha = seen * (0.5 + 0.5 * up);
        // Things to do one after another are numbered: { steps: true }.
        if (s.steps) { g.fillStyle = RUST; g.beginPath(); g.arc(168 + dx, y + step / 2, Math.min(48, step * 0.3), 0, 7); g.fill(); text(g, String(i + 1), 168 + dx, y + step / 2 + 20, { size: 56, weight: 800, align: 'center', colour: '#FFFFFF' }); }
        else if (it.icon) icon(g, kit.icons?.[it.icon], 120 + dx, y + step / 2 - 48, 96, RUST, 1.8);
        const x = s.steps ? 246 : it.icon ? 256 : 120;
        text(g, it.label, x + dx, y + step / 2 + 20, { size: 58, weight: 800, most: w - 124 - x }); g.globalAlpha = 1;
      });
    },
    /* Where: { map: 'india', marks: [{ id: 'mp', label: 'Settled here' }, …], journey: true } */
    map(g, w, h, s, t, kit) {
      const m = kit.maps?.[s.map]; if (!m) return;
      const boxes = s.marks.map(k => (k.frame ||= landFrame(m.regions[k.id].d, k.xy) || kit.box(s.map, k.id))), x1 = Math.min(...boxes.map(b => b.x)), y1 = Math.min(...boxes.map(b => b.y)), x2 = Math.max(...boxes.map(b => b.x + b.width)), y2 = Math.max(...boxes.map(b => b.y + b.height));
      // Wide enough to know where in the world it is, for an island too.
      const mw = Math.max(x2 - x1, (y2 - y1) * w / h, LEAST_MAP) * 1.5, one = s.marks.length === 1 ? s.marks[0].xy : null;
      /* First the country, and then in to the place itself: it was one still map, with a small dot in it, for as long as it was on. */
      const view = u => { const q = clamp((u - 0.7) / 1.7), near = one ? q * q * (3 - 2 * q) : 0, mx = (x1 + x2) / 2, my = (y1 + y2) / 2; return { z: (w / mw) * (0.94 + 0.06 * out(u / 2.5)) * (1 + 0.45 * near), cx: mx + (one ? (one[0] - mx) * 0.6 * near : 0), cy: my + (one ? (one[1] - my) * 0.6 * near : 0) }; };
      const { z, cx, cy } = view(t);
      // Kept to its own place: the countries were painted over the title above them.
      g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = '#C8D5D3'; g.fillRect(0, 0, w, h);
      g.translate(w / 2, h / 2); g.scale(z, z); g.translate(-cx, -cy);
      g.lineWidth = 1.6 / z; g.strokeStyle = '#B7AA8E'; g.fillStyle = SAND;
      for (const r of Object.values(m.regions)) { const p = r.path || (r.path = new Path2D(r.d)); g.fill(p); g.stroke(p); }
      s.marks.forEach((k, i) => { const a = out((t - beat(s, i, 0.4 + i) + 0.15) / 0.5); if (a > 0) { g.globalAlpha = a; g.fillStyle = s.journey && i < s.marks.length - 1 ? '#DDA58E' : RUST; g.fill(m.regions[k.id].path); g.strokeStyle = SAND; g.stroke(m.regions[k.id].path); g.globalAlpha = 1; } });   // one colour, the start of a journey paler: they were black beside red (the owner: "we certainly dont need this colour black and red")
      g.restore();
      const at = p => [w / 2 + (p[0] - cx) * z, h / 2 + (p[1] - cy) * z], pts = boxes.map((b, i) => at(s.marks[i].xy || (r => (r.mid ||= landMiddle(g, { path: r.path, box: b })))(m.regions[s.marks[i].id])));   // xy: a town, where it is (lib/scenes.mjs, pinned)
      if (s.journey && pts.length > 1) {
        const k = out((t - Math.max(0.5, beat(s, 1, 1.4) - 0.7)) / 1), [a, b] = [pts[0], pts[1]], c = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 130];
        g.strokeStyle = RUST; g.lineWidth = 9; g.lineCap = 'round'; g.setLineDash([4, 22]); g.beginPath(); g.moveTo(...a);
        for (let q = 0; q <= k; q += 0.02) g.lineTo((1 - q) ** 2 * a[0] + 2 * (1 - q) * q * c[0] + q * q * b[0], (1 - q) ** 2 * a[1] + 2 * (1 - q) * q * c[1] + q * q * b[1]); g.stroke(); g.setLineDash([]);
      }
      s.marks.forEach((k, i) => {
        const a = pop((t - beat(s, i, 0.4 + i)) / 0.35); if (a <= 0) return;
        const size = 50, tall = 90; g.font = `800 ${size}px ${SANS}`; const bw = Math.min(g.measureText(k.label).width, w - 120) + 48, [px, py] = pts[i];
        /* Beside the land and not on it: the name stood over the very country it named. Where it covers least of it, once the map is still. */
        const v = view(9), spots = [[-bw / 2, -tall - 44], [-bw / 2, 44], [44, -tall / 2], [-bw - 44, -tall / 2]], put = ([dx, dy], x, y) => [clamp(x + dx, 24, w - bw - 24), clamp(y + dy, 24, h - tall - 24)];
        const spot = s.marks.length > 1 ? spots[i % 2] : (k.spot ||= spots.map((q, n) => { const [fx, fy] = [w / 2 + ((one || [v.cx])[0] - v.cx) * v.z, h / 2 + ((one || [0, v.cy])[1] - v.cy) * v.z], [ax, ay] = one ? put(q, fx, fy) : put(q, px, py); let on = 0; g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
          for (let u = 0; u < 12; u++) for (let e = 0; e < 4; e++) if (g.isPointInPath(m.regions[k.id].path, v.cx + (ax + bw * (u + 0.5) / 12 - w / 2) / v.z, v.cy + (ay + tall * (e + 0.5) / 4 - h / 2) / v.z)) on++; g.restore();
          const over = one && fx > ax - 24 && fx < ax + bw + 24 && fy > ay - 24 && fy < ay + tall + 24; return { q, cost: on + n * 0.5 + (over ? 99 : 0) }; }).sort((a, b) => a.cost - b.cost)[0].q);
        const [bx, by] = put(spot, px, py);
        g.fillStyle = 'rgba(22,19,15,0.92)'; g.globalAlpha = clamp(a); g.beginPath(); g.roundRect(bx, by, bw, tall, 14); g.fill();
        text(g, k.label, bx + 24, by + 62, { size, colour: '#F4F1EA', most: w - 120 });
        g.fillStyle = '#F7C948'; g.beginPath(); g.arc(px, py, 20 * clamp(a, 0, 1.1), 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(22,19,15,0.92)'; g.stroke(); g.globalAlpha = 1;
      });
    },
  };
  window.drawScene = (g, w, h, s, t, kit = {}) => { g.save(); ground(g, w, h, t, kit.photo, !!kit.plate);
    // It moves closer while it is read, as a photograph does: a drawing stood still.
    const z = 1 + CLOSER * clamp(t / 5); g.translate(w / 2, h / 2); g.scale(z, z); g.translate(-w / 2, -h / 2);
    if (s.title) { text(g, s.title, w / 2, 104, { size: 68, weight: 700, family: SERIF, align: 'center', most: w - 120 }); g.translate(0, 124); h -= 124; } DRAW[s.kind]?.(g, w, h, s, t, kit); g.restore(); };
  /* The picture a drawn Reel opens on (2026-12-24). Eight stories of one day were told in words alone because no honest
     photograph of them was to be had: an exam's dates, what a bank must pay back, sirens off ministers' cars. This is ours,
     as a poster is: the thing it is about as large as the page holds, printed in two colours a little out of register, over
     its state or its country where it has one, and what goes with it round the edges. No words are in it: the hook goes over
     it. { icons: ['shield', 'indian-rupee', 'smartphone'], tone: 'teal', map: 'india', id: 'br' } */
  const PLATE = { teal: ['#12514F', '#1C6B67', '#F2B84B'], indigo: ['#2C3470', '#3E4893', '#F2A65A'], plum: ['#5A2B52', '#77406D', '#F4C45C'], clay: ['#9A4A2A', '#B8613B', '#F6D27A'], forest: ['#2B5B3C', '#3C764F', '#F3C35A'], ochre: ['#A8701B', '#C48A2E', '#FBE3A6'] };
  window.PLATE_TONES = Object.keys(PLATE);
  const rays = (g, w, h, x, y, turn, colour, a) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = colour; g.globalAlpha = a; const r = Math.hypot(w, h); for (let i = 0; i < 14; i++) { g.rotate(2 * Math.PI / 14); g.beginPath(); g.moveTo(0, 0); g.lineTo(r, -r * 0.112); g.lineTo(r, r * 0.112); g.closePath(); g.fill(); } g.restore(); };
  /* What the rest of a drawn Reel stands on, in the poster's own colours: 'deep' behind the captions, and three light ones
     for its drawings to be read on, a different one each time. The poster itself, blurred, had its shield showing through
     behind every figure. */
  window.plateGround = (g, w, h, tone, kind) => {
    const [deep, mid, bright] = PLATE[tone] || PLATE.teal;
    if (kind === 'deep') { g.fillStyle = deep; g.fillRect(0, 0, w, h); rays(g, w, h, w / 2, h * 0.36, 0.2, mid, 0.5); return; }
    const [base, ray, a] = [['#F4F1EA', bright, 0.3], [bright, '#F4F1EA', 0.26], ['#F4F1EA', mid, 0.2]][kind % 3];
    g.fillStyle = base; g.fillRect(0, 0, w, h); rays(g, w, h, w * [0.5, 0.12, 0.88][kind % 3], h * [1.1, 0.04, 0.1][kind % 3], 0.1 + kind * 0.7, ray, a);
  };
  window.drawPlate = (g, w, h, s, kit = {}) => {
    const [deep, mid, bright] = PLATE[s.tone] || PLATE.teal, CREAM = '#F4F1EA', cx = w / 2, cy = h * 0.44, big = w * 0.5;
    let seed = [...String((s.icons || []).join() + s.tone)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    g.save(); g.fillStyle = deep; g.fillRect(0, 0, w, h);
    // Rays from behind it, as wide as they are far apart.
    rays(g, w, h, cx, cy, rnd(), mid, 0.55);
    const region = s.map && s.id && kit.maps?.[s.map]?.regions?.[s.id];
    if (region) {
      const b = kit.box(s.map, s.id), z = Math.min(w * 0.88 / b.width, h * 0.7 / b.height), p = new Path2D(region.d);
      g.save(); g.translate(cx, cy); g.scale(z, z); g.translate(-(b.x + b.width / 2), -(b.y + b.height / 2)); g.fillStyle = bright; g.globalAlpha = 0.95; g.fill(p); g.restore();
    } else { g.fillStyle = bright; g.beginPath(); g.arc(cx, cy, w * 0.36, 0, 7); g.fill(); }
    // What goes with it, round the edges, turned a little.
    const [first, ...rest] = s.icons || [], spots = [[0.12, 0.2], [0.88, 0.21], [0.1, 0.6], [0.9, 0.59]];
    rest.length && spots.forEach(([x, y], i) => { const a = (rnd() - 0.5) * 0.5, z = w * (0.15 + 0.03 * rnd()); g.save(); g.translate(x * w, y * h); g.rotate(a); const it = kit.icons?.[rest[i % rest.length]]; icon(g, it, -z / 2, -z / 2, z, deep, 4.2); icon(g, it, -z / 2, -z / 2, z, CREAM, 1.8); g.restore(); });
    // The thing itself: its colour a little out of register behind its line.
    const put = (dx, dy, colour, wide) => icon(g, kit.icons?.[first], cx - big / 2 + dx, cy - big / 2 + dy, big, colour, wide);
    put(w * 0.018, w * 0.018, deep, 3.4); put(0, 0, CREAM, 2.9); put(0, 0, '#16130F', 1.25);
    // The grain of paper, so that it is print and not a screen.
    const n = document.createElement('canvas'); n.width = n.height = 220; const q = n.getContext('2d'), d = q.createImageData(220, 220);
    for (let i = 0; i < d.data.length; i += 4) { const v = rnd() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22; } q.putImageData(d, 0, 0);
    g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
  };
  window.SCENE_KINDS = Object.keys(DRAW);
})();
