// Pane — living artwork. The game's picture drifts, has some depth when you move the mouse, its skies and smoke flow,
// its lights glow, and embers, dust, snow or rain float past in its own colours. It's all drawn by the graphics card from the
// picture Steam already has. It rests when Steam isn't in front, when you scroll past the artwork, and while a game runs.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneLiving?.stop();
  const steam = window.opener ?? window, root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const setting = (name, fallback) => attempt(() => steam.__paneSettings.get(name, fallback), fallback);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wanted = () => setting('Living artwork', 'yes') !== 'no' && !calm.matches && !('paneStill' in root.dataset) && !attempt(() => steam.__paneCare.light(), false);
  const number = (name, fallback) => { const n = Number(setting(name, fallback)); return Number.isFinite(n) ? n : fallback; };

  const VERTEX = `#version 300 es
  void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.); }`;
  const FRAGMENT = `#version 300 es
  precision highp float;
  uniform sampler2D art, map;
  uniform vec2 size, seen, from, mouse;
  uniform vec3 tint;
  uniform float time, life, air, unit;
  uniform int kind;
  out vec4 colour;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float cloud(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.3) * .3 + noise(p * 4.3 + 3.1) * .15; }
  // little lights in the air: one to a square, on three layers. Nearer ones are bigger, softer and quicker
  float specks(vec2 p, float layer) {
    float cell = (kind == 3 ? 74. : kind == 1 ? 104. : 120.) + layer * 62., speed = kind == 1 ? 34. : kind == 3 ? -38. : 6.;
    vec2 q = p + mouse * (10. + layer * 16.);
    q.y += time * speed * (1. + layer * .5);
    q.x += time * (kind == 3 ? -9. : kind == 1 ? -7. : 6.) * (1. + layer * .3) + sin(time * .23 + layer * 2.) * 14.;
    q /= cell;
    vec2 id = floor(q), f = fract(q);
    float a = hash(id + layer * 17.3), b = hash(id * 1.7 + layer * 5.1 + 9.2);
    if (a > .62) return 0.;
    vec2 at = .5 + vec2(sin(time * (.3 + b * .5) + b * 40.), cos(time * (.2 + a * .4) + a * 40.)) * .2 + (vec2(b, a * 1.6) - .5) * .3;
    float r = (1.2 + b * 1.7 + layer * 1.3) * (kind == 3 ? 1.25 : 1.1) / cell, d = length(f - at);
    float twinkle = kind == 3 ? .75 : .72 + .42 * sin(time * (.8 + b * 1.6) + a * 60.);
    return (smoothstep(r, r * .25, d) + .34 * smoothstep(r * 5., 0., d) * (kind == 3 ? .25 : 1.)) * max(0., twinkle) * (1. - layer * .2);
  }
  float rain(vec2 p, float layer) {
    vec2 q = p; q.x += q.y * .09; q.y -= time * (760. + layer * 320.); q /= vec2(26. + layer * 16., 260. + layer * 110.);
    float a = hash(vec2(floor(q.x), layer * 7.)); q.y += a * 9.;
    vec2 id = floor(q), f = fract(q); if (hash(id + layer * 3.7) > .3) return 0.;
    return smoothstep(.055, 0., abs(f.x - .5)) * smoothstep(0., .5, f.y) * smoothstep(.62, .5, f.y) * (.42 - layer * .08);
  }
  void main() {
    vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size, px = p * size / unit;
    vec2 uv = from + p * seen, middle = from + seen * .5;
    uv = middle + (uv - middle) * (1. - (.062 + .014 * sin(time * .11)) * life);
    vec2 m = texture(map, uv).rg;                               // how near it is, and how much it may flow
    vec2 sway = vec2(sin(time * .19), .6 * sin(time * .145 + 1.)) * .0115 + mouse * vec2(.014, .010);
    vec2 at = uv + sway * (m.r - .38) * life;
    vec3 c = texture(art, at).rgb;
    if (m.g > .01) {                                            // skies, smoke and water: two copies slide along, one fading in as the other fades out
      vec2 way = vec2(.024, .003) + (vec2(noise(uv * 5. + 3.), noise(uv * 5. + 11.)) - .5) * .014;
      float one = fract(time * .055), two = fract(time * .055 + .5);
      vec3 flow = mix(texture(art, at - way * (one - .5) * life).rgb, texture(art, at - way * (two - .5) * life).rgb, abs(one * 2. - 1.));
      c = mix(c, flow, m.g);
    }
    float bright = max(c.r, max(c.g, c.b));
    c *= 1. + smoothstep(.55, .95, bright) * life * .42 * (noise(vec2(uv.x * 7., uv.y * 5.) + vec2(time * .32, time * .21)) - .5);
    float mist = cloud(vec2(px.x / 620. - time * .024, px.y / 300. + time * .008)) * cloud(vec2(px.x / 900. + time * .016, px.y / 420.) + 5.);
    c += tint * smoothstep(.16, .55, mist) * (.35 + .65 * p.y) * .24 * min(1., air);
    float light = 0.;
    if (kind == 4) light = rain(px, 0.) + rain(px, 1.);
    else if (kind > 0) light = specks(px, 0.) + specks(px, 1.) + specks(px, 2.);
    vec3 glow = kind == 3 ? vec3(.92, .95, 1.) : kind == 4 ? vec3(.72, .78, .88) : mix(tint, vec3(1.), kind == 1 ? .1 : .4);
    c += glow * light * air * (kind == 1 ? 1.15 : .85);
    colour = vec4(c, 1.);
  }`;

  // ---------- What's near, and what may flow ----------
  // Guessed from the picture: where there's detail there's usually someone or something in front, and the bottom is nearer than the top
  function blur(data, w, h, r) {
    const out = new Float32Array(data.length), pass = (from, to, n, step, count, jump) => {
      for (let l = 0; l < count; l++) for (let i = 0; i < n; i++) { let sum = 0; for (let k = -r; k <= r; k++) sum += from[l * jump + Math.min(n - 1, Math.max(0, i + k)) * step]; to[l * jump + i * step] = sum / (2 * r + 1); }
    };
    pass(data, out, w, 1, h, w); const again = new Float32Array(data.length); pass(out, again, h, w, w, 1); return again;
  }
  async function survey(image) {
    const w = 128, h = Math.max(16, Math.round(w * image.naturalHeight / image.naturalWidth)), small = await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
    const pen = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    pen.drawImage(small, 0, 0); small.close?.();
    const { data } = pen.getImageData(0, 0, w, h), grey = new Float32Array(w * h), edge = new Float32Array(w * h);
    let light = 0;
    for (let i = 0; i < grey.length; i++) { grey[i] = (data[i * 4] * .3 + data[i * 4 + 1] * .59 + data[i * 4 + 2] * .11) / 255; light += grey[i]; }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; edge[i] = Math.abs(grey[i + 1] - grey[i - 1]) + Math.abs(grey[i + w] - grey[i - w]); }
    const soft = blur(blur(edge, w, h, 3), w, h, 3), most = [...soft].sort((a, b) => a - b)[Math.floor(soft.length * .95)] || 1;
    const near = new Float32Array(w * h), flow = new Float32Array(w * h), step = (a, b, n) => { n = Math.min(1, Math.max(0, (n - a) / (b - a))); return n * n * (3 - 2 * n); };
    for (let i = 0; i < soft.length; i++) { const detail = Math.min(1, soft[i] / most); near[i] = .62 * detail + .38 * Math.floor(i / w) / h; flow[i] = 1 - step(.16, .42, detail); }
    const a = blur(near, w, h, 4), b = blur(flow, w, h, 2), map = new Uint8Array(w * h * 4);
    for (let i = 0; i < a.length; i++) { map[i * 4] = a[i] * 255; map[i * 4 + 1] = b[i] * 255; map[i * 4 + 3] = 255; }
    return { map, w, h, light: light / grey.length };
  }

  // ---------- Drawing ----------

  const NAMES = ['art', 'map', 'size', 'seen', 'from', 'mouse', 'tint', 'time', 'life', 'air', 'unit', 'kind'];
  let fine = 1, broken = false; // turned down if this PC can't keep up
  function makePainter(doc = document) {
    const canvas = doc.createElement('canvas'), view = doc.defaultView;
    canvas.className = 'pane-alive';
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', desynchronized: false });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const shader = gl.createShader(type); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader); }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('[Pane] living artwork', gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s))); return null; }
    gl.useProgram(program);
    const at = Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(program, name)]));
    gl.uniform1i(at.art, 0); gl.uniform1i(at.map, 1);
    const texture = (slot, mips) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE); return t; };
    texture(0, true); texture(1, false);
    const painter = {
      canvas, scene: null, box: [0, 0], image: [1, 1],
      // the picture goes over a slice at a time, one for each frame, so nothing else has to wait for it
      async load(image, seen, still) {
        const { naturalWidth: iw, naturalHeight: ih } = image, most = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), slices = iw > most ? 1 : Math.ceil(ih / 128);
        const w = Math.min(iw, most), h = Math.round(ih * w / iw);
        gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, seen.w, seen.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, seen.map);
        gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (let i = 0; i < slices; i++) {
          const top = i * 128, part = slices === 1 ? await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }) : await createImageBitmap(image, 0, top, iw, Math.min(128, ih - top));
          await new Promise((done) => { const id = requestAnimationFrame(done); setTimeout(() => { cancelAnimationFrame(id); done(); }, 60); });
          if (!still()) { part.close?.(); return false; }
          gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, slices === 1 ? 0 : top, gl.RGBA, gl.UNSIGNED_BYTE, part);
          part.close?.();
        }
        gl.generateMipmap(gl.TEXTURE_2D);
        painter.image = [w, h];
        return true;
      },
      draw(state) {
        const [w, h] = painter.box; if (!w || !h) return;
        const dpr = view.devicePixelRatio * fine, width = Math.round(w * dpr), height = Math.round(h * dpr);
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
        const [iw, ih] = painter.image, scale = Math.max(w / iw, h / ih), seen = [w / (iw * scale), h / (ih * scale)]; // the same crop as the picture under it
        gl.uniform2f(at.size, width, height); gl.uniform2f(at.seen, ...seen); gl.uniform2f(at.from, (1 - seen[0]) * .5, (1 - seen[1]) * .25);
        gl.uniform2f(at.mouse, state.mouse[0] * state.follow, state.mouse[1] * state.follow); gl.uniform3f(at.tint, ...state.tint);
        gl.uniform1f(at.time, state.time); gl.uniform1f(at.life, state.life); gl.uniform1f(at.air, state.air * state.shown); gl.uniform1f(at.unit, dpr); gl.uniform1i(at.kind, state.kind);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      stop() { sized.disconnect(); canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    };
    const sized = new view.ResizeObserver(([entry]) => { painter.box = [entry.contentRect.width, entry.contentRect.height]; if (painter.scene === scene) wake(); });
    sized.observe(canvas);
    canvas.addEventListener('webglcontextlost', () => { painters = painters.filter((one) => one !== painter); canvas.remove(); });
    return painter;
  }
  let painters = [];
  function painterFor(next) { // two, so one game can fade out while the next fades in
    if (painters.length < 2) { const made = attempt(() => makePainter()); if (made) painters.push(made); else broken = !painters.length; return made; }
    const free = painters.find((one) => !one.canvas.isConnected) ?? painters.find((one) => one.scene !== scene) ?? painters[0];
    free.canvas.remove(); return free;
  }

  // ---------- The clock ----------

  const state = { time: 40, life: 0, shown: 0, pace: 0, mouse: [0, 0], aim: [0, 0], follow: 1, tint: [1, 1, 1], air: 1, kind: 2 };
  let scene = null, painter = null, video = null, running = 0, last = 0, drawnAt = 0, scrolled = 0, slow = 0, count = 0;
  const playing = () => attempt(() => steam.SteamUIStore.RunningApps.some((app) => app.app_type & 1), attempt(() => steam.SteamUIStore.RunningApps.length > 0, false));
  const onShow = () => /^(home|game)$/.test(root.dataset.paneView) && Number(scene?.lastElementChild?.style.opacity || 1) > .04;
  let busy = false; // a game is running
  const awake = () => wanted() && !document.hidden && document.hasFocus() && !busy && onShow();
  function frame(now) {
    running = 0;
    if (!painter?.canvas.isConnected) return;
    const go = awake(), gap = Math.min(100, now - last); last = now;
    if (go || state.pace > .004) running = requestAnimationFrame(frame); // it slows to a stop rather than freezing
    if (now - drawnAt < 11 || now - scrolled < 120) return;              // about 60 to 72 a second is plenty for something this slow
    const past = Math.min(100, now - drawnAt); drawnAt = now;
    if (count++ > 40 && go) { slow = slow * .97 + (gap > 24 ? 1 : 0) * .03; if (slow > .6) { slow = 0; count = 0; if (fine > .5) fine -= .25; else { broken = true; undress(); return; } } }
    state.pace += ((go ? 1 : 0) - state.pace) * Math.min(1, past / 420);
    const amount = number('Artwork movement', 100) / 100;
    state.life += (amount - state.life) * Math.min(1, past / 900);
    state.shown += (1 - state.shown) * Math.min(1, past / 900);
    state.time += past / 1000 * state.pace;
    for (const i of [0, 1]) state.mouse[i] += (state.aim[i] - state.mouse[i]) * Math.min(1, past / 380);
    painter.draw(state);
  }
  function wake() { busy = playing(); if (video) { if (awake()) video.play().catch(() => {}); else video.pause(); } if (!running && painter?.canvas.isConnected) { last = drawnAt = performance.now() - 16; count = 0; running = requestAnimationFrame(frame); } }

  const pixel = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  function read(colour) { pixel.fillStyle = '#e8e6f0'; pixel.fillStyle = colour || '#e8e6f0'; pixel.fillRect(0, 0, 1, 1); return [...pixel.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n / 255); }
  function pickAir(tint, light) {
    const chosen = setting('In the air', 'Suits the game');
    const kinds = { Embers: 1, Dust: 2, Snow: 3, Rain: 4, Nothing: 0 };
    if (chosen in kinds) return kinds[chosen];
    const [r, g, b] = tint; // warm, dark artwork gets embers. Anything else gets dust in the light
    return r > .9 && b < .72 && r - b > .25 && light < .42 ? 1 : 2;
  }

  // ---------- Artwork that already moves ----------

  // fan-made artwork is often an animated picture. It plays by itself, so leave it be
  const moves = new Map();
  function alreadyMoves(url) {
    if (!/customimages|\/grid\//.test(url)) return Promise.resolve(false);
    if (!moves.has(url)) moves.set(url, (async () => {
      const reader = (await fetch(url)).body.getReader(); let text = '';
      while (text.length < 65536) { const { value, done } = await reader.read(); if (done) break; text += String.fromCharCode(...value.subarray(0, 4096)); if (value.length > 4096) break; }
      attempt(() => reader.cancel());
      return /^\x89PNG[^]*acTL/.test(text) || /^RIFF[^]{4}WEBP[^]*ANIM/.test(text) || text.startsWith('GIF8');
    })().catch(() => false));
    return moves.get(url);
  }
  // animated profile backgrounds from the Points Shop, if you own the one for this game
  let owned = null;
  function backgrounds() {
    owned ??= Promise.resolve(attempt(() => steam.userProfileStore.GetProfileItemsOwned([3]))).then((all) => {
      const found = new Map();
      for (const item of all?.profile_backgrounds ?? []) if (item.movie_webm && !found.has(item.appid)) found.set(item.appid, /^https:/.test(item.movie_webm) ? item.movie_webm : `https://cdn.fastly.steamstatic.com/steamcommunity/public/images/${item.movie_webm}`);
      return found;
    }).catch(() => new Map());
    return owned;
  }

  // ---------- Putting it on ----------

  function undress() { cancelAnimationFrame(running); running = 0; for (const one of painters) { one.canvas.remove(); one.scene = null; } painter = null; video?.remove(); video = null; }
  let job = 0;
  async function dress(next, found, appid) {
    const mine = ++job; scene = next; painter = null;
    if (video) { const old = video; video = null; setTimeout(() => { old.pause(); old.removeAttribute('src'); old.remove(); }, 700); }
    if (!found?.image || !wanted()) return;
    const wide = next.querySelector('i');
    const current = () => mine === job && next.isConnected && wanted();
    await new Promise((done) => setTimeout(done, 750)); // let the page change finish first
    if (!current()) return;
    if (await alreadyMoves(found.url)) return;
    if (setting('Your Steam backgrounds', 'yes') !== 'no' && appid) {
      const movie = (await backgrounds()).get(appid);
      if (!current()) return;
      if (movie) {
        const film = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, src: movie, className: 'pane-film' });
        film.addEventListener('playing', () => film.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, fill: 'forwards', easing: 'ease' }), { once: true });
        film.addEventListener('error', () => { film.remove(); if (video === film) video = null; });
        video = film; wide.append(film); wake(); return;
      }
    }
    if (broken) return;
    let ground;
    try { ground = await survey(found.readable ?? found.image); } catch {
      if (found.readable) return;
      const again = new Image(); again.crossOrigin = 'anonymous'; again.src = found.url; // a copy that may be read
      try { await again.decode(); } catch { return; }
      found.readable = again; if (current()) dress(next, found, appid); return;
    }
    if (!current()) return;
    const one = painterFor(next); if (!one) return;
    one.scene = next;
    if (!await one.load(found.readable ?? found.image, ground, () => current() && one.scene === next).catch(() => false)) return;
    state.life = state.shown = 0; state.tint = read(found.mixed?.accent); state.kind = pickAir(state.tint, ground.light); state.light = ground.light;
    settle();
    const { width, height } = wide.getBoundingClientRect(); one.box = [wide.offsetWidth || width, wide.offsetHeight || height];
    one.draw(state); // exactly the still picture, so nothing jumps when it takes over
    wide.append(one.canvas); painter = one; wake();
  }
  // the same, small, for the settings window (js/preview.js). It has a clock of its own and stops when it's taken away
  function demo(box, found) {
    const doc = box.ownerDocument, view = doc.defaultView, mine = { time: 40, life: 0, shown: 0, mouse: [0, 0], aim: [0, 0], follow: 1, tint: read(found.mixed?.accent), air: 1, kind: 2, light: .3 };
    let one = null, over = false, last = 0;
    const aim = (event) => { mine.aim = [event.clientX / view.innerWidth * 2 - 1, event.clientY / view.innerHeight * 2 - 1]; };
    const draw = (now) => {
      if (over || !box.isConnected) { stop(); return; }
      view.requestAnimationFrame(draw);
      const past = Math.min(100, now - last); if (past < 14) return; last = now;
      const on = wanted();
      mine.life += ((on ? number('Artwork movement', 100) / 100 : 0) - mine.life) * Math.min(1, past / 380); mine.shown += ((on ? 1 : 0) - mine.shown) * Math.min(1, past / 380);
      if (on) mine.time += past / 1000;
      mine.follow = setting('Follow the mouse', 'yes') === 'no' ? 0 : 1; mine.air = number('How much in the air', 100) / 100; mine.kind = pickAir(mine.tint, mine.light);
      for (const i of [0, 1]) mine.mouse[i] += (mine.aim[i] - mine.mouse[i]) * Math.min(1, past / 380);
      one.draw(mine);
    };
    function stop() { if (over && !one) return; over = true; doc.removeEventListener('pointermove', aim); one?.stop(); one = null; }
    (async () => {
      const ground = await survey(found.image); if (over) return;
      one = makePainter(doc); if (!one) return;
      one.scene = box; mine.light = ground.light;
      if (!await one.load(found.image, ground, () => !over)) return;
      one.box = [box.offsetWidth, box.offsetHeight]; one.draw(mine);
      box.append(one.canvas); doc.addEventListener('pointermove', aim, { passive: true }); view.requestAnimationFrame(draw);
    })().catch(() => stop());
    return { stop, state: mine };
  }
  function settle() { state.follow = setting('Follow the mouse', 'yes') === 'no' ? 0 : 1; state.air = number('How much in the air', 100) / 100; state.kind = pickAir(state.tint, state.light ?? .3); }
  function changed(event) {
    const names = event.detail?.changed ?? [];
    if (names.some((name) => ['Living artwork', 'Animations', 'Your Steam backgrounds', 'Performance'].includes(name))) { undress(); fine = 1; broken = false; const now = window.__pane?.now?.(); if (now) dress(now.scene, now.found, now.appid); return; }
    settle(); wake();
  }

  const moved = (event) => { if (event.pointerType === 'touch') return; state.aim = [event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1]; if (!running && painter && document.hasFocus()) wake(); };
  const scrolling = () => { scrolled = performance.now(); if (!running && painter) setTimeout(wake, 160); };
  const look = () => { if (document.hidden) return; const was = busy; busy = playing(); if (video || (painter && !running && awake()) || was !== busy) wake(); };
  const timer = setInterval(look, 1000);
  const on = [[window, 'focus', wake], [window, 'blur', wake], [document, 'visibilitychange', wake], [document, 'pointermove', moved], [document, 'scroll', scrolling]];
  for (const [where, name, fn] of on) where.addEventListener(name, fn, { passive: true, capture: name === 'scroll' });
  attempt(() => steam.addEventListener('pane-settings', changed));

  window.__paneLiving = {
    dress, demo, state, get on() { return !!painter?.canvas.isConnected; }, get film() { return video?.src ?? ''; }, get fine() { return fine; }, get running() { return !!running; },
    stop() {
      job++; clearInterval(timer); undress(); for (const one of painters) one.stop(); painters = [];
      for (const [where, name, fn] of on) where.removeEventListener(name, fn, { capture: name === 'scroll' });
      attempt(() => steam.removeEventListener('pane-settings', changed));
    },
  };
  const now = window.__pane?.now?.();
  if (now) dress(now.scene, now.found, now.appid);
})();
