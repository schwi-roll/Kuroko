// Replay player for rounds recorded in my exact copy of the game's physics.
// Each replay: walls (polygons), frames [t ms, tanks [[who, x, y, rot]], bullets [[x, y, own]], prediction?].
// who 0 = KUROKO, 1 = opponent. A prediction is what KUROKO's safety check saw at that moment:
// every bullet's future path (first number 1 = its own bullet) and its own planned path.
(function () {
  document.querySelectorAll('.replay[data-list]').forEach((root, which) => player(root, which));

  function player(root, which) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const ui = {
    tabs: root.querySelector('.tabs'),
    play: root.querySelector('[data-play]'),
    speeds: root.querySelectorAll('[data-speed]'),
    scrub: root.querySelector('input[type=range]'),
    predict: root.querySelector('input[type=checkbox]'),
    caption: root.querySelector('.caption'),
    clock: root.querySelector('[data-clock]'),
    near: root.querySelector('[data-near]'),
    state: root.querySelector('[data-state]'),
    danger: root.querySelector('canvas.danger'),
  };
  const dctx = ui.danger.getContext('2d');

  const C = {
    floor: '#f4f2ec', grid: '#e6e3da', wall: '#23221f', me: '#2f4fd6', them: '#55534d',
    bullet: '#141412', turret: '#8a2a22', danger: '#b8322a', warm: '#d08a5a', calm: '#bdb8ab', own: '#2f4fd6', threat: 'rgba(184,50,42,', mine: 'rgba(47,79,214,', path: '#2f4fd6',
  };
  const CALM = new Set(['ok', 'clear', 'robust']);
  const STATUS = { clear: 'no bullets nearby', ok: 'current move is safe', override: 'safety check took over', early: 'safety check took over', deep: 'searching an escape', memory: 'replaying last escape', hopeless: 'no safe move found', rescue: 'emergency escape', robust: 'current move is safe', aborted: 'out of thinking time' };

  const pressed = root.querySelector('[data-speed][aria-pressed="true"]');
  let list = [], rep = null, t = 0, playing = true, speed = pressed ? Number(pressed.dataset.speed) : 1, last = 0, scale = 10, pad = 1;

  function fit() {
    if (!rep) return;
    const [x0, y0, x1, y1] = rep.bounds;
    const w = root.querySelector('.stage').clientWidth;
    const ratio = window.devicePixelRatio || 1;
    scale = w / (x1 - x0 + pad * 2);
    const h = scale * (y1 - y0 + pad * 2);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * scale * (pad - x0), ratio * scale * (pad - y0));
  }

  function frameAt(time) {
    const f = rep.frames;
    let lo = 0, hi = f.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (f[m][0] <= time) lo = m; else hi = m - 1; }
    return lo;
  }
  function predictionAt(i) {
    for (let j = i; j >= 0 && j > i - 8; j--) if (rep.frames[j][3]) return rep.frames[j][3];
    return null;
  }

  function line(pts, from) {
    ctx.beginPath();
    ctx.moveTo(pts[from], pts[from + 1]);
    for (let k = from + 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
    ctx.stroke();
  }

  function tank(x, y, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);              // the game's heading is (sin r, -cos r): forward is up when r = 0
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-1.5, -2, 3, 4, 0.35) : ctx.rect(-1.5, -2, 3, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-1.5, -2, 0.55, 4);
    ctx.fillRect(0.95, -2, 0.55, 4);
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.arc(0, 0.15, 0.95, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillRect(-0.28, -2.6, 0.56, 2.4);
    ctx.restore();
  }

  function draw() {
    const [x0, y0, x1, y1] = rep.bounds;
    ctx.fillStyle = C.floor;
    ctx.fillRect(x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2);
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 0.08;
    for (let gx = Math.ceil(x0 / 10) * 10; gx <= x1; gx += 10) { ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke(); }
    for (let gy = Math.ceil(y0 / 10) * 10; gy <= y1; gy += 10) { ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke(); }

    const i = frameAt(t);
    const [ft, tanks, bullets] = rep.frames[i];
    const me = tanks.find((k) => k[0] === 0);

    if (ui.predict.checked) {
      const p = predictionAt(i);
      if (p) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const b of p.b) {
          ctx.strokeStyle = (b[0] ? C.mine : C.threat) + (b[0] ? '0.45)' : '0.7)');
          ctx.lineWidth = 0.16;
          if (b.length > 3) line(b, 1);
        }
        if (p.path && p.path.length > 2) {
          ctx.strokeStyle = C.path;
          ctx.lineWidth = 0.32;
          ctx.setLineDash([0.6, 0.45]);
          line(p.path, 0);
          ctx.setLineDash([]);
        }
        ui.state.textContent = STATUS[p.s] || p.s || '';
        ui.state.dataset.alert = p.s && !CALM.has(p.s) ? '1' : '';
      }
    } else {
      ui.state.textContent = '';
    }

    ctx.fillStyle = C.wall;
    for (const w of rep.walls) {
      ctx.beginPath();
      ctx.moveTo(w[0], w[1]);
      for (let k = 2; k < w.length; k += 2) ctx.lineTo(w[k], w[k + 1]);
      ctx.closePath();
      ctx.fill();
    }

    // storm lab: the fixed turrets the designed storm came from (not tanks; they never move or fire again)
    if (rep.turrets) for (const [tx, ty] of rep.turrets) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.fillStyle = C.turret;
      ctx.beginPath(); ctx.moveTo(0, -1.6); ctx.lineTo(1.6, 0); ctx.lineTo(0, 1.6); ctx.lineTo(-1.6, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.floor;
      ctx.beginPath(); ctx.arc(0, 0, 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (const k of tanks) tank(k[1], k[2], k[3], k[0] === 0 ? C.me : C.them);
    for (const b of bullets) {
      ctx.fillStyle = b[2] ? C.own : C.bullet;
      ctx.beginPath(); ctx.arc(b[0], b[1], 0.38, 0, Math.PI * 2); ctx.fill();
    }

    let near = 0;
    if (me) for (const b of bullets) if (Math.hypot(b[0] - me[1], b[1] - me[2]) < 8) near++;
    ui.near.textContent = near;
    ui.clock.textContent = (ft / 1000).toFixed(2) + ' s';
    ui.scrub.value = Math.round((t / rep.frames[rep.frames.length - 1][0]) * 1000);
  }

  // the danger strip: bullets within 8 units of KUROKO over the whole round, with the playhead; click or drag to seek
  function nearCounts() {
    return rep.frames.map(([, tanks, bullets]) => {
      const me = tanks.find((k) => k[0] === 0);
      if (!me) return 0;
      let n = 0;
      for (const b of bullets) if (Math.hypot(b[0] - me[1], b[1] - me[2]) < 8) n++;
      return n;
    });
  }
  function drawDanger() {
    const ratio = window.devicePixelRatio || 1, w = ui.danger.clientWidth, h = ui.danger.clientHeight;
    if (ui.danger.width !== Math.round(w * ratio)) { ui.danger.width = Math.round(w * ratio); ui.danger.height = Math.round(h * ratio); }
    dctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    dctx.clearRect(0, 0, w, h);
    const end = rep.frames[rep.frames.length - 1][0], max = Math.max(4, ...rep.near);
    for (let i = 0; i < rep.frames.length; i++) {
      const n = rep.near[i];
      if (!n) continue;
      const x = (rep.frames[i][0] / end) * w, bh = (n / max) * (h - 4);
      dctx.fillStyle = n >= 6 ? C.danger : n >= 4 ? C.warm : C.calm;
      dctx.fillRect(x, h - bh, Math.max(1, w / rep.frames.length), bh);
    }
    const px = (t / end) * w;
    dctx.fillStyle = C.wall;
    dctx.fillRect(px - 1, 0, 2, h);
  }
  function seekFrom(ev) {
    const r = ui.danger.getBoundingClientRect();
    t = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * rep.frames[rep.frames.length - 1][0];
  }
  let dragging = false;
  ui.danger.addEventListener('pointerdown', (ev) => { if (!rep) return; dragging = true; ui.danger.setPointerCapture(ev.pointerId); seekFrom(ev); });
  ui.danger.addEventListener('pointermove', (ev) => { if (dragging) seekFrom(ev); });
  ui.danger.addEventListener('pointerup', () => { dragging = false; });

  function tick(now) {
    if (rep) {
      const dt = last ? Math.min(now - last, 100) : 0;
      if (playing) {
        t += dt * speed;
        const end = rep.frames[rep.frames.length - 1][0];
        if (t > end) t = 0;
      }
      draw();
      drawDanger();
    }
    last = now;
    requestAnimationFrame(tick);
  }

  // ?r=<replay>&t=<ms> opens a replay paused at that moment (for sharing one moment)
  const query = new URLSearchParams(location.search);
  const mine = Number(query.get('p') || 0) === which;              // ?p=<player>&r=<replay>&t=<ms>
  let pending = mine && query.has('t') ? Number(query.get('t')) : null;

  function load(n) {
    fetch(list[n].file).then((r) => r.json()).then((data) => {
      rep = data;
      rep.near = nearCounts();
      t = rep.startAt || 0;
      if (pending !== null) { t = pending; pending = null; playing = false; ui.play.textContent = 'Play'; }
      ui.caption.textContent = list[n].caption;
      [...ui.tabs.children].forEach((b, k) => b.setAttribute('aria-pressed', k === n ? 'true' : 'false'));
      fit();
    });
  }

  ui.play.addEventListener('click', () => { playing = !playing; ui.play.textContent = playing ? 'Pause' : 'Play'; });
  ui.speeds.forEach((b) => b.addEventListener('click', () => {
    speed = Number(b.dataset.speed);
    ui.speeds.forEach((o) => o.setAttribute('aria-pressed', o === b ? 'true' : 'false'));
  }));
  ui.scrub.addEventListener('input', () => { if (rep) t = (ui.scrub.value / 1000) * rep.frames[rep.frames.length - 1][0]; });
  window.addEventListener('resize', fit);

  fetch(root.dataset.list).then((r) => r.json()).then((items) => {
    list = items;
    items.forEach((it, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = it.title;
      b.addEventListener('click', () => load(n));
      ui.tabs.appendChild(b);
    });
    load(mine ? Math.min(items.length - 1, Number(query.get('r')) || 0) : 0);
    requestAnimationFrame(tick);
  });
  }
})();
