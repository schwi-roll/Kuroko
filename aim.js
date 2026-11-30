// "Try a shot": aim from KUROKO's tank in a maze from one of the recorded rounds and see the ricochet.
// Simplified physics: the bullet (radius 0.25) reflects off the walls' flat sides; the real engine also
// handles corners exactly. Bullet speed 18 units/s, shown for its first 3 seconds of flight.
(function () {
  const root = document.getElementById('aim');
  if (!root) return;
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const out = root.querySelector('[data-bounces]');
  const R = 0.25, SPEED = 18, SHOW_S = 3, MUZZLE = 2.5;
  let maze = null, boxes = [], tank = null, aim = -0.6, scale = 10, flight = null;

  function fit() {
    const [x0, y0, x1, y1] = maze.bounds;
    const w = canvas.parentElement.clientWidth, ratio = window.devicePixelRatio || 1;
    scale = w / (x1 - x0 + 2);
    canvas.style.width = w + 'px';
    canvas.style.height = scale * (y1 - y0 + 2) + 'px';
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(scale * (y1 - y0 + 2) * ratio);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * scale * (1 - x0), ratio * scale * (1 - y0));
  }

  // slab test against every wall box grown by the bullet radius: nearest hit and the side it hit
  function cast(x, y, dx, dy, maxS) {
    let best = { s: maxS, nx: 0, ny: 0, hit: false };
    for (const b of boxes) {
      const ax = b[0] - R, ay = b[1] - R, bx = b[2] + R, by = b[3] + R;
      let tmin = -Infinity, tmax = Infinity, nx = 0, ny = 0;
      if (dx !== 0) {
        const t1 = (ax - x) / dx, t2 = (bx - x) / dx, lo = Math.min(t1, t2), hi = Math.max(t1, t2);
        if (lo > tmin) { tmin = lo; nx = dx > 0 ? -1 : 1; ny = 0; }
        tmax = Math.min(tmax, hi);
      } else if (x < ax || x > bx) continue;
      if (dy !== 0) {
        const t1 = (ay - y) / dy, t2 = (by - y) / dy, lo = Math.min(t1, t2), hi = Math.max(t1, t2);
        if (lo > tmin) { tmin = lo; nx = 0; ny = dy > 0 ? -1 : 1; }
        tmax = Math.min(tmax, hi);
      } else if (y < ay || y > by) continue;
      if (tmin <= tmax && tmin > 1e-6 && tmin < best.s) best = { s: tmin, nx, ny, hit: true };
    }
    return best;
  }

  function path(angle) {
    let x = tank[0] + Math.sin(angle) * MUZZLE, y = tank[1] - Math.cos(angle) * MUZZLE;
    let dx = Math.sin(angle), dy = -Math.cos(angle), left = SPEED * SHOW_S;
    const pts = [x, y];
    let bounces = 0;
    while (left > 0 && bounces < 40) {
      const h = cast(x, y, dx, dy, left);
      x += dx * h.s; y += dy * h.s; left -= h.s;
      pts.push(x, y);
      if (!h.hit) break;
      if (h.nx) dx = -dx; else dy = -dy;
      bounces++;
    }
    return { pts, bounces };
  }

  function draw(now) {
    const [x0, y0, x1, y1] = maze.bounds;
    ctx.fillStyle = '#f4f2ec';
    ctx.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    ctx.fillStyle = '#23221f';
    for (const w of maze.walls) { ctx.beginPath(); ctx.moveTo(w[0], w[1]); for (let k = 2; k < w.length; k += 2) ctx.lineTo(w[k], w[k + 1]); ctx.closePath(); ctx.fill(); }

    const p = path(aim);
    out.textContent = p.bounces;
    // the path, fading with time of flight; a tick every second
    let s = 0;
    const total = SPEED * SHOW_S;
    ctx.lineWidth = 0.22;
    ctx.lineCap = 'round';
    for (let k = 0; k + 3 < p.pts.length; k += 2) {
      const ax = p.pts[k], ay = p.pts[k + 1], bx = p.pts[k + 2], by = p.pts[k + 3], len = Math.hypot(bx - ax, by - ay);
      ctx.strokeStyle = 'rgba(184,50,42,' + (0.85 - 0.6 * (s / total)).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      for (let sec = 1; sec < SHOW_S; sec++) {
        const at = sec * SPEED;
        if (at > s && at <= s + len) {
          const f = (at - s) / len;
          ctx.fillStyle = '#b8322a';
          ctx.beginPath(); ctx.arc(ax + (bx - ax) * f, ay + (by - ay) * f, 0.45, 0, Math.PI * 2); ctx.fill();
          ctx.font = '1.6px "JetBrains Mono", monospace';
          ctx.fillText(sec + ' s', ax + (bx - ax) * f + 0.8, ay + (by - ay) * f - 0.6);
        }
      }
      s += len;
    }

    // a fired bullet travelling the path
    if (flight) {
      const d = ((now - flight.t0) / 1000) * SPEED;
      if (d > total) flight = null;
      else {
        let acc = 0;
        for (let k = 0; k + 3 < flight.pts.length; k += 2) {
          const ax = flight.pts[k], ay = flight.pts[k + 1], bx = flight.pts[k + 2], by = flight.pts[k + 3], len = Math.hypot(bx - ax, by - ay);
          if (acc + len >= d) { const f = (d - acc) / len; ctx.fillStyle = '#141412'; ctx.beginPath(); ctx.arc(ax + (bx - ax) * f, ay + (by - ay) * f, 0.5, 0, Math.PI * 2); ctx.fill(); break; }
          acc += len;
        }
      }
    }

    ctx.save();
    ctx.translate(tank[0], tank[1]);
    ctx.rotate(aim);
    ctx.fillStyle = '#2f4fd6';
    ctx.fillRect(-1.5, -2, 3, 4);
    ctx.beginPath(); ctx.arc(0, 0.15, 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-0.28, -2.6, 0.56, 2.4);
    ctx.restore();
    requestAnimationFrame(draw);
  }

  function toWorld(ev) {
    const r = canvas.getBoundingClientRect();
    return [(ev.clientX - r.left) / scale + maze.bounds[0] - 1, (ev.clientY - r.top) / scale + maze.bounds[1] - 1];
  }
  canvas.addEventListener('pointermove', (ev) => { if (!maze) return; const [x, y] = toWorld(ev); aim = Math.atan2(x - tank[0], -(y - tank[1])); });
  canvas.addEventListener('pointerdown', (ev) => { if (!maze) return; const [x, y] = toWorld(ev); aim = Math.atan2(x - tank[0], -(y - tank[1])); flight = { t0: performance.now(), pts: path(aim).pts }; });
  window.addEventListener('resize', () => maze && fit());

  fetch(root.dataset.maze).then((r) => r.json()).then((data) => {
    maze = data;
    boxes = maze.walls.map((w) => { const xs = w.filter((_, i) => i % 2 === 0), ys = w.filter((_, i) => i % 2 === 1); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
    const me = maze.frames[0][1].find((k) => k[0] === 0);
    tank = [me[1], me[2]];
    fit();
    requestAnimationFrame(draw);
  });
})();
