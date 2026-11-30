// Presentation mode: real footage, then recorded rounds with "bullet time" -- the replay slows down by itself as a storm
// hits and speeds back up after. Replays are the same recordings as on the main page (exact game physics, the bot's
// own predictions). Space pauses, arrow keys change scene, f toggles full screen.
(function () {
  const $ = (s) => document.querySelector(s);
  const video = $('.stage video'), canvas = $('.stage canvas'), ctx = canvas.getContext('2d');
  const intro = $('#intro'), outro = $('#outro'), title = $('.title'), sub = $('.sub'), meter = $('.meter'), bar = $('.bar i');
  const C = { floor: '#f4f2ec', grid: '#e6e3da', wall: '#23221f', me: '#2f4fd6', them: '#55534d', bullet: '#141412', own: '#2f4fd6', turret: '#8a2a22', red: '#b8322a' };

  const SCENES = [
    { video: 'media/storm.mp4', title: 'Real game, round 6 against Laika, the game’s own AI', sub: 'KUROKO is the blue tank. Recorded from my screen, not edited.' },
    { video: 'media/storm-slow.mp4', title: 'The same 2.4 seconds at ¼ speed', sub: 'It reads every ricochet and steps into the one gap.' },
    { replay: 'replays/laika-942.json', from: 300, to: 3600, slow: [{ at: 2077, half: 700, to: 0.18 }],
      title: 'Inside its head', sub: 'Red: where enemy bullets will be over the next 0.6 s. Blue: its own. Dashed: the escape it has planned.' },
    { replay: 'replays/mirror-1135.json', from: 2400, to: 5800, slow: [{ at: 4161, half: 700, to: 0.2 }],
      title: 'Against an identical copy of itself', sub: 'Both sides see every bullet coming, so the fights get long.' },
    { replay: 'replays/lab-516.json', from: 0, to: 2600, slow: [{ at: 813, half: 600, to: 0.15 }],
      title: 'Storm lab: 75 bullets from 3 turrets', sub: 'A designed test, played once in the exact physics. 72 bullets come within 8 units at once.' },
    { replay: 'replays/ring-274.json', from: 0, to: 1800, slow: [{ at: 420, half: 450, to: 0.1 }],
      title: 'Surrounded: 12 bullets from 10 turrets', sub: 'Every bullet arrives within the same 0.3 s. The widest way out is 87°.' },
    { replay: 'replays/lab-325.json', from: 0, to: 2600, slow: [{ at: 600, half: 700, to: 0.2 }, { at: 1805, half: 500, to: 0.2 }],
      title: 'Storm lab: 42 bullets fanned into walls', sub: 'Fewer gaps to slip through. It survived 1 of the 60 designs this size.' },
    { replay: 'replays/lab-194.json', from: 900, to: 2600, slow: [{ at: 1670, half: 450, to: 0.08 }], mark: { at: 1670, text: '0.038 units' },
      title: 'Closest pass: 0.038 units', sub: 'About 1% of the tank’s width, measured on every physics step.' },
    { outro: true, title: '', sub: '' },
  ];

  let scene = -1, rep = null, t = 0, last = 0, paused = false, started = false, scale = 10;
  const cache = new Map();
  const load = (file) => cache.get(file) || cache.set(file, fetch(file).then((r) => r.json())).get(file);

  function show(i) {
    scene = Math.max(0, Math.min(SCENES.length - 1, i));
    const s = SCENES[scene];
    title.textContent = s.title; sub.textContent = s.sub; meter.textContent = '';
    intro.style.display = 'none';
    outro.style.display = s.outro ? 'block' : 'none';
    video.style.display = s.video ? 'block' : 'none';
    canvas.style.display = s.replay ? 'block' : 'none';
    video.pause();
    rep = null;
    if (s.video) { video.src = s.video; video.currentTime = 0; if (!paused) video.play().catch(() => {}); }
    if (s.replay) load(s.replay).then((data) => { if (SCENES[scene] !== s) return; rep = data; t = s.from; fit(); });
    if (scene + 1 < SCENES.length && SCENES[scene + 1].replay) load(SCENES[scene + 1].replay);
    bar.style.width = ((scene / (SCENES.length - 1)) * 100).toFixed(1) + '%';
  }
  video.addEventListener('ended', () => show(scene + 1));

  function fit() {
    if (!rep) return;
    const [x0, y0, x1, y1] = rep.bounds, st = $('.stage');
    const W = st.clientWidth - 2, H = st.clientHeight - 2, ratio = window.devicePixelRatio || 1;
    scale = Math.min(W / (x1 - x0 + 2), H / (y1 - y0 + 2));
    const w = scale * (x1 - x0 + 2), h = scale * (y1 - y0 + 2);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * scale * (1 - x0), ratio * scale * (1 - y0));
  }
  window.addEventListener('resize', fit);

  // bullet time: full speed away from a storm, down to `to` at its centre
  function speedAt(s, tg) {
    let v = 1;
    for (const w of s.slow || []) { const d = Math.abs(tg - w.at) / w.half; if (d < 1) v = Math.min(v, w.to + (1 - w.to) * d * d); }
    return v;
  }
  function frameAt(time) { const f = rep.frames; let lo = 0, hi = f.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (f[m][0] <= time) lo = m; else hi = m - 1; } return lo; }
  function line(pts, from) { ctx.beginPath(); ctx.moveTo(pts[from], pts[from + 1]); for (let k = from + 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]); ctx.stroke(); }

  function drawReplay(s) {
    const [x0, y0, x1, y1] = rep.bounds;
    ctx.fillStyle = C.floor; ctx.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 0.08;
    for (let gx = Math.ceil(x0 / 10) * 10; gx <= x1; gx += 10) { ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke(); }
    for (let gy = Math.ceil(y0 / 10) * 10; gy <= y1; gy += 10) { ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke(); }
    const i = frameAt(t), [, tanks, bullets] = rep.frames[i];
    let p = null; for (let j = i; j >= 0 && j > i - 8; j--) if (rep.frames[j][3]) { p = rep.frames[j][3]; break; }
    if (p) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const b of p.b) { ctx.strokeStyle = b[0] ? 'rgba(47,79,214,0.45)' : 'rgba(184,50,42,0.7)'; ctx.lineWidth = 0.16; if (b.length > 3) line(b, 1); }
      if (p.path && p.path.length > 2) { ctx.strokeStyle = C.me; ctx.lineWidth = 0.32; ctx.setLineDash([0.6, 0.45]); line(p.path, 0); ctx.setLineDash([]); }
    }
    ctx.fillStyle = C.wall;
    for (const w of rep.walls) { ctx.beginPath(); ctx.moveTo(w[0], w[1]); for (let k = 2; k < w.length; k += 2) ctx.lineTo(w[k], w[k + 1]); ctx.closePath(); ctx.fill(); }
    if (rep.turrets) for (const [tx, ty] of rep.turrets) { ctx.fillStyle = C.turret; ctx.beginPath(); ctx.moveTo(tx, ty - 1.6); ctx.lineTo(tx + 1.6, ty); ctx.lineTo(tx, ty + 1.6); ctx.lineTo(tx - 1.6, ty); ctx.closePath(); ctx.fill(); ctx.fillStyle = C.floor; ctx.beginPath(); ctx.arc(tx, ty, 0.55, 0, Math.PI * 2); ctx.fill(); }
    let me = null;
    for (const k of tanks) {
      if (k[0] === 0) me = k;
      ctx.save(); ctx.translate(k[1], k[2]); ctx.rotate(k[3]);
      const col = k[0] === 0 ? C.me : C.them;
      ctx.fillStyle = col; ctx.fillRect(-1.5, -2, 3, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-1.5, -2, 0.55, 4); ctx.fillRect(0.95, -2, 0.55, 4);
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.12;
      ctx.beginPath(); ctx.arc(0, 0.15, 0.95, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillRect(-0.28, -2.6, 0.56, 2.4); ctx.restore();
    }
    for (const b of bullets) { ctx.fillStyle = b[2] ? C.own : C.bullet; ctx.beginPath(); ctx.arc(b[0], b[1], 0.38, 0, Math.PI * 2); ctx.fill(); }
    if (s.mark && me && Math.abs(t - s.mark.at) < 260) {
      ctx.strokeStyle = C.red; ctx.lineWidth = 0.18; ctx.beginPath(); ctx.arc(me[1], me[2], 3.6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = C.red; ctx.font = '600 1.7px "JetBrains Mono", monospace'; ctx.fillText(s.mark.text, me[1] + 4.2, me[2] - 3.2);
    }
    let near = 0; if (me) for (const b of bullets) if (Math.hypot(b[0] - me[1], b[1] - me[2]) < 8) near++;
    const sp = speedAt(s, t);
    meter.innerHTML = 'bullets within 8 units <b>' + near + '</b><br>' + (t / 1000).toFixed(2) + ' s' + (sp < 0.95 ? ' · <span class="slow">' + sp.toFixed(2) + '× speed</span>' : ' · 1×');
  }

  function tick(now) {
    const dt = last ? Math.min(now - last, 100) : 0; last = now;
    const s = SCENES[scene];
    if (started && s && s.replay && rep) {
      if (!paused) t += dt * speedAt(s, t);
      if (t >= s.to) { show(scene + 1); } else drawReplay(s);
    }
    requestAnimationFrame(tick);
  }

  function togglePause() { paused = !paused; if (SCENES[scene] && SCENES[scene].video) { if (paused) video.pause(); else video.play().catch(() => {}); } }
  $('.start').addEventListener('click', () => { started = true; show(0); });
  document.addEventListener('keydown', (e) => {
    if (!started) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); started = true; show(0); } return; }
    if (e.key === ' ') { e.preventDefault(); togglePause(); }
    else if (e.key === 'ArrowRight') show(scene + 1);
    else if (e.key === 'ArrowLeft') show(scene - 1);
    else if (e.key === 'f' && document.documentElement.requestFullscreen) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  });
  $('.stage').addEventListener('click', () => { if (started) togglePause(); });

  intro.style.display = 'block'; video.style.display = 'none'; canvas.style.display = 'none';
  title.textContent = ''; sub.textContent = '';
  const q = new URLSearchParams(location.search);
  if (q.has('scene')) { started = true; paused = q.has('pause'); show(Number(q.get('scene'))); if (q.has('t')) setTimeout(() => { t = Number(q.get('t')); }, 900); }
  requestAnimationFrame(tick);
})();
