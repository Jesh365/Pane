// Pane — a little of what you're hearing comes out of the music button (js/tabs.js): rain, warm light, headlights or stars.
// One small canvas under the button. It only draws while music plays and Steam's window is showing.
(() => {
  let dice = Math.random; // each effect has dice of its own, so two windows can throw the same (see below)
  const TAU = Math.PI * 2, rand = (a, b) => a + dice() * (b - a), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // each gets the canvas, the button's box in it (b), and is asked to draw every frame: t and dt in seconds, loud from 0 to 1
  const SCENES = {
    // drops gather on the button's edge, let go, and break further down
    'rainy-window'({ g, b, w }) {
      const drops = [], bits = [], lines = [];
      let next = 0;
      return (t, dt, loud) => {
        if (t > next) { next = t + rand(.12, .42) / (.6 + loud); if (drops.length < 11) drops.push({ x: rand(b.x + 7, b.x + b.w - 7), y: b.y + b.h - 1, r: rand(1.3, 2.6), size: 0, wait: rand(.45, 1.3), v: 0, end: rand(48, 118) }); }
        if (lines.length < 9 && dice() < dt * 7) lines.push({ x: rand(b.x + 2, b.x + b.w - 2), y: b.y + b.h + rand(0, 6), v: rand(190, 280), len: rand(6, 13), end: rand(60, 120) });
        g.lineCap = 'round';
        for (let i = lines.length - 1; i >= 0; i--) {
          const l = lines[i];
          l.y += l.v * dt;
          const gone = (l.y - b.y - b.h) / l.end;
          if (gone >= 1) { lines.splice(i, 1); continue; }
          g.strokeStyle = `rgba(186, 212, 255, ${.26 * (1 - gone)})`; g.lineWidth = .8;
          g.beginPath(); g.moveTo(l.x, l.y - l.len); g.lineTo(l.x, l.y); g.stroke();
        }
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          if (d.size < 1) d.size = Math.min(1, d.size + dt / d.wait); else { d.v += 460 * dt; d.y += d.v * dt; }
          const fallen = (d.y - b.y - b.h) / d.end;
          if (fallen >= 1) {
            for (let k = 0; k < 4; k++) bits.push({ x: d.x, y: d.y, vx: rand(-34, 34), vy: rand(-46, -14), life: 1 });
            drops.splice(i, 1); continue;
          }
          const r = d.r * d.size, tall = 1 + Math.min(1.5, d.v / 150), hang = d.v ? 0 : r * .6;
          const fill = g.createLinearGradient(0, d.y - r * tall, 0, d.y + r * 1.4);
          fill.addColorStop(0, `rgba(160, 196, 255, ${.35 * (1 - fallen * .6)})`); fill.addColorStop(1, `rgba(232, 242, 255, ${.95 * (1 - fallen * .6)})`);
          g.fillStyle = fill;
          g.beginPath(); g.moveTo(d.x, d.y + hang - r * 1.7 * tall); // a drop: pointed above, round below
          g.bezierCurveTo(d.x + r * .5, d.y + hang - r * .7, d.x + r, d.y + hang - r * .3, d.x + r, d.y + hang + r * .2);
          g.arc(d.x, d.y + hang + r * .2, r, 0, Math.PI);
          g.bezierCurveTo(d.x - r, d.y + hang - r * .3, d.x - r * .5, d.y + hang - r * .7, d.x, d.y + hang - r * 1.7 * tall);
          g.fill();
        }
        for (let i = bits.length - 1; i >= 0; i--) {
          const p = bits[i];
          p.life -= dt * 3; p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.life <= 0) { bits.splice(i, 1); continue; }
          g.fillStyle = `rgba(214, 230, 255, ${.6 * p.life})`; g.beginPath(); g.arc(p.x, p.y, .9, 0, TAU); g.fill();
        }
        void w;
      };
    },
    // a candle behind the button, sparks floating off it, and now and then a note
    'save-room'({ g, b }) {
      const sparks = [], notes = [];
      let flicker = .6, nextNote = .8, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      return (t, dt, loud) => {
        flicker += (clamp(.5 + loud * .5 + Math.sin(t * 7.3) * .06 + Math.sin(t * 12.7) * .05 + rand(-.05, .05)) - flicker) * Math.min(1, dt * 9);
        const glow = g.createRadialGradient(cx, cy + 6, 4, cx, cy + 6, 74);
        glow.addColorStop(0, `rgba(255, 190, 110, ${.34 * flicker})`); glow.addColorStop(.45, `rgba(255, 150, 80, ${.12 * flicker})`); glow.addColorStop(1, 'rgba(255, 130, 60, 0)');
        g.fillStyle = glow; g.fillRect(cx - 80, cy - 74, 160, 160);
        if (sparks.length < 24 && dice() < dt * (7 + loud * 9)) sparks.push({ x: rand(b.x + 4, b.x + b.w - 4), y: b.y + b.h - 2, vx: rand(-9, 9), vy: rand(9, 26), r: rand(.6, 1.6), life: 1, slow: rand(.28, .5), s: rand(0, 9) });
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          p.life -= dt * p.slow; p.x += (p.vx + Math.sin(t * 2.2 + p.s) * 9) * dt; p.y += p.vy * dt;
          if (p.life <= 0) { sparks.splice(i, 1); continue; }
          const a = Math.sin(clamp(p.life) * Math.PI) * (.7 + .3 * Math.sin(t * 9 + p.s));
          g.fillStyle = `rgba(255, 176, 96, ${a * .22})`; g.beginPath(); g.arc(p.x, p.y, p.r * 3.2, 0, TAU); g.fill();
          g.fillStyle = `rgba(255, 226, 178, ${a * .95})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill();
        }
        if (t > nextNote) { nextNote = t + rand(1.7, 3.5); notes.push({ x: rand(b.x + 6, b.x + b.w - 10), y: b.y + b.h + 4, life: 1, s: rand(0, 9), two: dice() < .35, side: dice() < .5 ? -1 : 1 }); }
        for (let i = notes.length - 1; i >= 0; i--) {
          const n = notes[i];
          n.life -= dt * .34; n.y += 21 * dt; n.x += (n.side * 7 + Math.sin(t * 2 + n.s) * 10) * dt;
          if (n.life <= 0) { notes.splice(i, 1); continue; }
          const a = Math.sin(clamp(n.life) * Math.PI) * .8;
          g.save(); g.translate(n.x, n.y); g.rotate(Math.sin(t * 1.7 + n.s) * .22); g.strokeStyle = g.fillStyle = `rgba(255, 219, 168, ${a})`; g.lineWidth = 1.2; g.lineCap = 'round';
          const head = (x) => { g.beginPath(); g.ellipse(x, 8, 2.4, 1.8, -.4, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x + 2.2, 7.4); g.lineTo(x + 2.2, 0); g.stroke(); };
          head(0);
          if (n.two) { head(6.5); g.lineWidth = 2; g.beginPath(); g.moveTo(2.2, 0); g.lineTo(8.7, 0); g.stroke(); } else { g.beginPath(); g.moveTo(2.2, 0); g.quadraticCurveTo(3, 3, 5.6, 4); g.stroke(); }
          g.restore();
        }
      };
    },
    // the button pulses with the beat, and cars pass below it: white lights one way, red the other
    'night-drive'({ g, b }) {
      const cars = [], rings = [], BEAT = 60 / 82 * 2;
      let beat = 0, nextCar = 0; const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      return (t, dt, loud) => {
        if (t > beat) { beat = t + BEAT; rings.push({ age: 0, power: .5 + loud * .5 }); }
        for (let i = rings.length - 1; i >= 0; i--) {
          const r = rings[i];
          r.age += dt / 1.5;
          if (r.age >= 1) { rings.splice(i, 1); continue; }
          const grow = (1 - (1 - r.age) ** 2.4) * 25, a = (1 - r.age) ** 1.8 * .5 * r.power;
          g.lineWidth = 1.4; g.strokeStyle = `hsla(${258 + r.age * 70}, 95%, 74%, ${a})`;
          g.beginPath(); g.roundRect(b.x - grow, b.y - grow, b.w + grow * 2, b.h + grow * 2, b.h / 2 + grow); g.stroke();
        }
        if (t > nextCar && cars.length < 8) { nextCar = t + rand(.22, .75) / (.65 + loud * .7); const way = dice() < .5 ? -1 : 1; cars.push({ way, d: 0, y: b.y + b.h + (way > 0 ? rand(5, 15) : rand(17, 30)), v: rand(75, 135), len: rand(24, 52), far: rand(80, 125) }); }
        for (let i = cars.length - 1; i >= 0; i--) {
          const c = cars[i];
          c.d += c.v * dt;
          if (c.d > c.far + c.len) { cars.splice(i, 1); continue; }
          const headX = cx + c.way * (Math.min(c.d, c.far) - 12), tailX = cx + c.way * (Math.max(0, c.d - c.len) - 12);
          const a = clamp(c.d / 22) * clamp((c.far + c.len - c.d) / c.len), hue = c.way > 0 ? '214, 232, 255' : '255, 84, 104';
          const y = c.y + Math.abs(headX - cx) * .05, line = g.createLinearGradient(tailX, 0, headX, 0);
          line.addColorStop(0, `rgba(${hue}, 0)`); line.addColorStop(1, `rgba(${hue}, ${.85 * a})`);
          g.strokeStyle = line; g.lineWidth = 1.7; g.lineCap = 'round'; g.beginPath(); g.moveTo(tailX, c.y + Math.abs(tailX - cx) * .05); g.lineTo(headX, y); g.stroke();
          if (c.d < c.far) { g.fillStyle = `rgba(${hue}, ${.2 * a})`; g.beginPath(); g.arc(headX, y, 4.5, 0, TAU); g.fill(); g.fillStyle = `rgba(255, 255, 255, ${.8 * a})`; g.beginPath(); g.arc(headX, y, 1.1, 0, TAU); g.fill(); }
        }
        void cy;
      };
    },
    // stars come out around it, three small moons go round, and one falls every so often
    'deep-space'({ g, b }) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const stars = Array.from({ length: 34 }, () => { const a = rand(.04, Math.PI - .04), d = rand(24, 112); return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * .92, r: rand(.4, 1.25), s: rand(0, 9), v: rand(.5, 1.5), far: d / 112, hue: dice() < .25 ? '196, 178, 255' : '222, 232, 255' }; });
      const moons = [0, 1, 2].map((i) => ({ a: i * 2.1, v: .55 - i * .13, rx: b.w / 2 + 8 + i * 8, ry: b.h / 2 + 4 + i * 5, r: 1.9 - i * .3, hue: ['190, 170, 255', '150, 205, 255', '255, 206, 170'][i] }));
      let fall = null, next = 2.5;
      return (t, dt, loud) => {
        const mist = g.createRadialGradient(cx, cy, 6, cx, cy, 92);
        mist.addColorStop(0, `rgba(122, 104, 224, ${.2 + loud * .12})`); mist.addColorStop(1, 'rgba(70, 60, 170, 0)');
        g.fillStyle = mist; g.fillRect(cx - 95, cy - 92, 190, 190);
        for (const s of stars) {
          const a = clamp(t * .9 - s.far) * (.35 + .65 * (.5 + .5 * Math.sin(t * s.v * 2 + s.s)) ** 2) * (1 - s.far * .55);
          g.fillStyle = `rgba(${s.hue}, ${a * .95})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill();
          if (s.r > 1.05) { g.strokeStyle = `rgba(${s.hue}, ${a * .35})`; g.lineWidth = .6; g.beginPath(); g.moveTo(s.x - 3.5, s.y); g.lineTo(s.x + 3.5, s.y); g.moveTo(s.x, s.y - 3.5); g.lineTo(s.x, s.y + 3.5); g.stroke(); }
        }
        for (const m of moons) {
          m.a += m.v * dt;
          for (let k = 9; k >= 0; k--) { const a = m.a - k * .09; g.fillStyle = `rgba(${m.hue}, ${k ? .2 * (1 - k / 10) : .95})`; g.beginPath(); g.arc(cx + Math.cos(a) * m.rx, cy + Math.sin(a) * m.ry, m.r * (k ? .8 - k * .05 : 1), 0, TAU); g.fill(); }
        }
        if (!fall && t > next) fall = { x: rand(b.x, b.x + b.w), y: b.y + b.h, vx: rand(-95, -45) * (dice() < .5 ? 1 : -1), vy: rand(85, 120), life: 1 };
        if (fall) {
          fall.life -= dt * 1.15; fall.x += fall.vx * dt; fall.y += fall.vy * dt;
          if (fall.life <= 0) { fall = null; next = t + rand(3, 7); } else {
            const tail = g.createLinearGradient(fall.x, fall.y, fall.x - fall.vx * .26, fall.y - fall.vy * .26);
            tail.addColorStop(0, `rgba(255, 255, 255, ${.95 * fall.life})`); tail.addColorStop(1, 'rgba(170, 180, 255, 0)');
            g.strokeStyle = tail; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(fall.x, fall.y); g.lineTo(fall.x - fall.vx * .26, fall.y - fall.vy * .26); g.stroke();
          }
        }
      };
    },
  };

  // the same four along the whole bar. w and h are the bar's, and everything fades out below it
  const BAR = {
    'rainy-window'({ g, w, h, bar }) {
      const lines = [], bits = [];
      return (t, dt, loud) => {
        const most = Math.round(w / 22);
        while (lines.length < most) lines.push({ x: rand(0, w + 30), y: rand(-h, 0), v: rand(150, 330), len: rand(7, 18), end: rand(bar * .55, h * .92), a: rand(.28, .75) });
        g.lineCap = 'round';
        for (let i = lines.length - 1; i >= 0; i--) {
          const l = lines[i];
          l.y += l.v * dt * (.8 + loud * .5); l.x -= l.v * dt * .07;
          if (l.y > l.end) { if (l.v > 220) for (let k = 0; k < 3; k++) bits.push({ x: l.x, y: l.end, vx: rand(-26, 26), vy: rand(-38, -10), life: 1 }); lines.splice(i, 1); continue; }
          if (l.y < 0) continue;
          g.strokeStyle = `rgba(196, 218, 255, ${l.a * (1 - .5 * l.y / h)})`; g.lineWidth = l.v > 250 ? 1.6 : 1.1;
          g.beginPath(); g.moveTo(l.x + l.len * .07, l.y - l.len); g.lineTo(l.x, l.y); g.stroke();
        }
        g.fillStyle = 'rgba(214, 230, 255, .5)';
        for (let i = bits.length - 1; i >= 0; i--) { const p = bits[i]; p.life -= dt * 3.4; p.vy += 240 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life <= 0) { bits.splice(i, 1); continue; } g.globalAlpha = p.life; g.fillRect(p.x, p.y, 1.4, 1.4); }
        g.globalAlpha = 1;
      };
    },
    'save-room'({ g, w, h, bar, b }) {
      const sparks = [], cx = b.x + b.w / 2;
      let flicker = .6;
      return (t, dt, loud) => {
        flicker += (clamp(.5 + loud * .5 + Math.sin(t * 6.3) * .06) - flicker) * Math.min(1, dt * 8);
        for (const [x, far, a] of [[cx, 420, .2], [w * .5, w * .34, .1], [w * .08, 380, .13]]) {
          const glow = g.createRadialGradient(0, 0, 0, 0, 0, far);
          glow.addColorStop(0, `rgba(255, 170, 90, ${a * flicker})`); glow.addColorStop(1, 'rgba(255, 130, 60, 0)');
          g.save(); g.translate(x, 0); g.scale(1, h / far); g.fillStyle = glow; g.fillRect(-far, 0, far * 2, far); g.restore();
        }
        if (sparks.length < w / 34 && dice() < dt * 60) sparks.push({ x: rand(0, w), y: rand(bar * .5, h), vx: rand(-14, 14), vy: rand(-20, -6), r: rand(.6, 1.7), life: 1, slow: rand(.16, .34), s: rand(0, 9) });
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          p.life -= dt * p.slow; p.x += (p.vx + Math.sin(t * 1.6 + p.s) * 10) * dt; p.y += p.vy * dt;
          if (p.life <= 0 || p.y < 0) { sparks.splice(i, 1); continue; }
          const a = Math.sin(clamp(p.life) * Math.PI) * (.6 + .3 * Math.sin(t * 7 + p.s)) * (.6 + loud * .6);
          g.fillStyle = `rgba(255, 176, 96, ${a * .2})`; g.beginPath(); g.arc(p.x, p.y, p.r * 3.4, 0, TAU); g.fill();
          g.fillStyle = `rgba(255, 226, 178, ${a})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill();
        }
      };
    },
    'night-drive'({ g, w, bar }) {
      const cars = [], BEAT = 60 / 82 * 2;
      let beat = 0, pulse = 0, next = 0;
      return (t, dt, loud) => {
        if (t > beat) { beat = t + BEAT; pulse = 1; }
        pulse = Math.max(0, pulse - dt / 1.3);
        const line = g.createLinearGradient(0, 0, w, 0), hue = 250 + Math.sin(t * .2) * 50;
        line.addColorStop(0, `hsla(${hue}, 90%, 70%, 0)`); line.addColorStop(.5, `hsla(${hue + 40}, 95%, 74%, ${.12 + pulse * .4 * (.5 + loud)})`); line.addColorStop(1, `hsla(${hue}, 90%, 70%, 0)`);
        g.fillStyle = line; g.fillRect(0, bar - 1, w, 1.4);
        if (t > next && cars.length < 22) { next = t + rand(.1, .42) / (.6 + loud * .7); const way = dice() < .5 ? -1 : 1; cars.push({ way, d: -60, y: bar + (way > 0 ? rand(3, 10) : rand(-12, -5)), v: rand(260, 620), len: rand(70, 210) }); }
        g.lineCap = 'round';
        for (let i = cars.length - 1; i >= 0; i--) {
          const c = cars[i];
          c.d += c.v * dt;
          if (c.d - c.len > w) { cars.splice(i, 1); continue; }
          const at = (d) => (c.way > 0 ? d : w - d), head = at(c.d), tail = at(c.d - c.len), tint = c.way > 0 ? '214, 232, 255' : '255, 84, 104';
          const beam = g.createLinearGradient(tail, 0, head, 0);
          beam.addColorStop(0, `rgba(${tint}, 0)`); beam.addColorStop(1, `rgba(${tint}, .7)`);
          g.strokeStyle = beam; g.lineWidth = 1.7; g.beginPath(); g.moveTo(tail, c.y); g.lineTo(head, c.y); g.stroke();
          g.fillStyle = `rgba(${tint}, .18)`; g.beginPath(); g.arc(head, c.y, 5, 0, TAU); g.fill(); g.fillStyle = 'rgba(255, 255, 255, .85)'; g.beginPath(); g.arc(head, c.y, 1.2, 0, TAU); g.fill();
        }
      };
    },
    'deep-space'({ g, w, h, b }) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const stars = Array.from({ length: Math.round(w / 13) }, () => ({ x: rand(0, w), y: rand(2, h) ** 1.02, r: rand(.4, 1.3), s: rand(0, 9), v: rand(.4, 1.4), hue: dice() < .25 ? '196, 178, 255' : '222, 232, 255' }));
      const falls = []; let next = 1.5;
      return (t, dt, loud) => {
        for (const [x, far, hue, a] of [[cx, 520, '122, 104, 224', .2], [w * .3 + Math.sin(t * .05) * 90, 700, '70, 90, 200', .13], [w * .62, 560, '140, 70, 180', .1]]) {
          const mist = g.createRadialGradient(0, 0, 0, 0, 0, far);
          mist.addColorStop(0, `rgba(${hue}, ${a * (.8 + loud * .5)})`); mist.addColorStop(1, `rgba(${hue}, 0)`);
          g.save(); g.translate(x, 0); g.scale(1, h / far); g.fillStyle = mist; g.fillRect(-far, 0, far * 2, far); g.restore();
        }
        for (const s of stars) {
          s.x -= dt * s.r * 3; if (s.x < 0) s.x += w;
          const a = clamp(t) * (.3 + .7 * (.5 + .5 * Math.sin(t * s.v * 2 + s.s)) ** 2) * (1 - s.y / h * .75);
          g.fillStyle = `rgba(${s.hue}, ${a})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill();
        }
        for (let i = 0; i < 3; i++) { const a = t * (.55 - i * .13) + i * 2.1; g.fillStyle = ['rgba(190, 170, 255, .95)', 'rgba(150, 205, 255, .95)', 'rgba(255, 206, 170, .95)'][i]; g.beginPath(); g.arc(cx + Math.cos(a) * (b.w / 2 + 8 + i * 8), cy + Math.sin(a) * (b.h / 2 + 4 + i * 5), 1.9 - i * .3, 0, TAU); g.fill(); }
        if (t > next) { next = t + rand(1.4, 4.5); falls.push({ x: rand(w * .1, w), y: rand(0, h * .25), vx: rand(-520, -280), vy: rand(50, 95), life: 1 }); }
        for (let i = falls.length - 1; i >= 0; i--) {
          const f = falls[i];
          f.life -= dt * 1.1; f.x += f.vx * dt; f.y += f.vy * dt;
          if (f.life <= 0) { falls.splice(i, 1); continue; }
          const tail = g.createLinearGradient(f.x, f.y, f.x - f.vx * .26, f.y - f.vy * .26);
          tail.addColorStop(0, `rgba(255, 255, 255, ${.95 * f.life})`); tail.addColorStop(1, 'rgba(170, 180, 255, 0)');
          g.strokeStyle = tail; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x - f.vx * .26, f.y - f.vy * .26); g.stroke();
        }
      };
    },
  };

  const WIDTH = 270, DOWN = 140, TICK = 1000 / 60, LONG = 2400;
  // One effect on one canvas. It goes in steps of a sixtieth of a second, counted from when it began, and with dice that always fall the same.
  // So the window and a store page over it can each draw their own part of it, and the two fit together (see mirror)
  function player(canvas, doc, { id, across, w, h, bar, b, ratio, seed, sound }) {
    const make = (across ? BAR : SCENES)[id];
    if (!make) return null;
    const g = canvas.getContext('2d');
    let state = seed >>> 0, tick = 0, loud = .4;
    const mine = () => { state = (state + 0x6D2B79F5) >>> 0; let x = Math.imul(state ^ (state >>> 15), 1 | state); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const alike = (fn) => { const before = dice; dice = mine; try { return fn(); } finally { dice = before; } };
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    const draw = alike(() => make({ g, w, h, bar, b }));
    return {
      get tick() { return tick; },
      skip(to) { tick = to; },
      to(goal) {
        if (goal <= tick) return;
        alike(() => {
          while (tick < goal) {
            tick++;
            const t = tick / 60, want = sound ? clamp(sound()) : .5 + .24 * Math.sin(t * .83) + .16 * Math.sin(t * 2.31 + 1);
            loud += (want - loud) * Math.min(1, 5 / 60);
            g.setTransform(ratio, 0, 0, ratio, 0, 0);
            g.clearRect(0, 0, w + 1, h + 1);
            g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
            draw(t, 1 / 60, loud);
          }
        });
      },
    };
  }

  const browser = () => { try { return window.MainWindowBrowserManager.m_browser; } catch { return null; } };
  const overPage = () => { try { return /^\/(browser|store)\b/.test(window.MainWindowBrowserManager.m_history.location.pathname); } catch { return false; } };
  const tellPage = (message) => { try { browser().PostMessage('Pane.Air', JSON.stringify(message)); } catch { /* there's no page */ } };
  let playing = null; // the one that's on

  // starts one under the button, and gives back how to stop it. It fades rather than vanishing
  function start(button, id, level, across = false) {
    const doc = button.ownerDocument, view = doc.defaultView;
    if (!(across ? BAR : SCENES)[id]) return () => {};
    const canvas = doc.createElement('canvas');
    canvas.className = `pane-music-air${across ? ' across' : ''}`;
    canvas.setAttribute('aria-hidden', 'true');
    let box = null, play = null, plan = null, frame = 0, began = 0, shared = false, measured = 0, leaving = 0, dip = 0;
    function begin(share) { // from the start again. Shared with a page, it can't follow the sound: both have to come to the same
      const at = button.getBoundingClientRect(), dpr = view.devicePixelRatio || 1, wide = across ? view.innerWidth : WIDTH;
      const left = across ? 0 : at.left + at.width / 2 - WIDTH / 2, top = across ? 0 : Math.max(0, at.top - 28), bar = 52, h = across ? bar + 46 : at.bottom - top + DOWN;
      box = { left: at.left, top: at.top, wide, ratio: dpr };
      began = Date.now(); shared = share;
      plan = { id, across, w: wide, h, bar, b: { x: at.left - left, y: at.top - top, w: at.width, h: at.height }, ratio: across ? Math.min(1, dpr) : dpr, seed: began % 4294967296 }; // along the bar it's all soft light: no need for every pixel
      Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${wide}px`, height: `${h}px` });
      play = player(canvas, doc, { ...plan, sound: share ? null : level });
      if (share) tellPage({ ...plan, began, left, top, dpr });
    }
    const moved = () => { const at = button.getBoundingClientRect(); return !box || box.wide !== (across ? view.innerWidth : WIDTH) || Math.abs(at.left - box.left) > .5 || Math.abs(at.top - box.top) > .5 || box.ratio !== view.devicePixelRatio; };
    function again() { // out, and in again with the page
      if (dip || leaving) return;
      canvas.classList.remove('on');
      dip = setTimeout(() => { dip = 0; if (leaving) return; begin(overPage()); canvas.classList.add('on'); }, 260);
    }
    function step(now) {
      if (leaving > 1) return;
      frame = view.requestAnimationFrame(step);
      if (now - measured > 700) { measured = now; if (!button.isConnected) { stop(); return; } if (moved()) again(); }
      if (doc.hidden || !play) return;
      const goal = Math.floor((Date.now() - began) / TICK);
      if (goal - play.tick > (shared ? LONG : 6)) { if (shared) { again(); return; } play.skip(goal - 1); } // nobody was looking for a while
      play.to(goal);
    }
    function stop() {
      if (leaving) return;
      leaving = 1;
      clearTimeout(dip);
      if (playing === me) playing = null;
      tellPage({ off: true });
      canvas.classList.remove('on');
      setTimeout(() => { leaving = 2; try { view.cancelAnimationFrame(frame); } catch { /* the window has gone */ } canvas.remove(); }, 900);
    }
    const me = {
      greet(has) { // a page has just opened, or asks again
        if (leaving || dip || !overPage()) return;
        if (shared && has === began) return;
        if (shared && Date.now() - began < 15000) { const { left, top } = canvas.style; tellPage({ ...plan, began, left: parseFloat(left), top: parseFloat(top), dpr: view.devicePixelRatio || 1 }); return; }
        again();
      },
    };
    playing = me;
    const behind = across && doc.querySelector('.sVA9AvgOey4-'); // along the bar it's behind the menus and buttons
    (behind || doc.body).append(canvas);
    begin(overPage());
    measured = view.performance.now();
    frame = view.requestAnimationFrame(step);
    setTimeout(() => canvas.classList.add('on'), 30);
    return stop;
  }

  // ---------- In a web page (js/pages.js) ----------
  // Steam draws those over its window, so they'd cover most of it. The page draws the same thing in the same place, and only its own part shows
  let here = null;
  function mirror(message) {
    const old = here;
    const fade = () => { if (!old) return; cancelAnimationFrame(old.frame); old.canvas.classList.remove('on'); setTimeout(() => old.canvas.remove(), 500); };
    if (message.off) { here = null; fade(); return; }
    if (old && old.began === message.began) return;
    const { id, began, left, top, w, h, b, dpr } = message, numbers = [began, left, top, w, h, dpr, message.ratio, message.seed, message.bar, b?.x, b?.y, b?.w, b?.h];
    if (!numbers.every(Number.isFinite) || w > 9000 || h > 700 || Date.now() - began > 60000) return;
    const own = (name) => parseFloat(document.documentElement.style.getPropertyValue(name)) || 0, size = dpr / devicePixelRatio;
    const canvas = document.createElement('canvas');
    canvas.className = `pane-music-air${message.across ? ' across' : ''}`;
    canvas.setAttribute('aria-hidden', 'true');
    const play = player(canvas, document, { ...message, id: String(id), sound: null });
    if (!play) return;
    const place = () => Object.assign(canvas.style, { left: `${left * size - own('--pane-x')}px`, top: `${top * size - own('--pane-y')}px`, width: `${w * size}px`, height: `${h * size}px` });
    place();
    document.documentElement.append(canvas);
    fade();
    const me = here = { began, canvas, frame: 0 };
    let looks = 0;
    const step = () => {
      if (here !== me) return;
      me.frame = requestAnimationFrame(step);
      if (looks++ % 30 === 0) place(); // the window may say where the page is a moment later
      const goal = Math.floor((Date.now() - began) / TICK);
      if (goal - play.tick <= LONG) play.to(goal);
    };
    step();
    setTimeout(() => canvas.classList.add('on'), 30);
  }

  window.__paneEffects = { start, mirror, greet: (has) => playing?.greet(has), get began() { return here?.began ?? 0; }, scenes: Object.keys(SCENES) };
})();
