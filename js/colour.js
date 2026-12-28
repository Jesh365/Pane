// Pane — colours. Turns a game's artwork into the soft backdrop behind the glass, once, on a tiny copy, so nothing has to be
// blurred while you use Steam. The colour themes in the settings are mixed in here too, so every window and page gets them.
(() => {
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const settings = () => window.__paneSettings;

  // dye: what the backdrop leans towards. accent: buttons and bars
  const THEMES = {
    'From your games': null,
    Graphite: { dye: [38, 39, 43], accent: '#e6e7ec' },
    Midnight: { dye: [24, 33, 66], accent: '#9db8ff' },
    Ocean: { dye: [12, 48, 62], accent: '#7fd6ec' },
    Forest: { dye: [18, 48, 36], accent: '#8fe0b0' },
    Plum: { dye: [52, 28, 68], accent: '#d5a8ff' },
    Rose: { dye: [66, 27, 44], accent: '#ffa6c1' },
    Ember: { dye: [70, 32, 18], accent: '#ffb285' },
    Gold: { dye: [58, 44, 16], accent: '#f2cf7a' },
    'Your own colour': 'own',
  };
  const hex = (text) => { const m = /^#?([0-9a-f]{6})/i.exec(String(text).trim()); if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)); const n = String(text).match(/[\d.]+/g); return n?.length >= 3 ? n.slice(0, 3).map(Number) : [90, 110, 220]; };
  const light = ([r, g, b]) => r * .213 + g * .715 + b * .072;
  function theme() {
    const chosen = THEMES[settings()?.get('Colour theme', 'From your games')];
    const strength = (settings()?.number('Colour strength', 70) ?? 70) / 100, bright = (settings()?.number('Backdrop brightness', 100) ?? 100) / 100;
    if (!chosen) return { dye: null, accent: '', strength: 0, bright };
    if (chosen !== 'own') return { ...chosen, strength, bright };
    const own = hex(settings().colour('--pane-colour-0-theme', '#5a6edc')), scale = 36 / Math.max(12, light(own));
    const lift = Math.max(0, 1 - light(own) / 175); // light enough for dark words on a button
    return { dye: own.map((n) => Math.min(96, n * scale)), accent: `rgb(${own.map((n) => Math.round(n + (255 - n) * lift * .7)).join(', ')})`, strength, bright };
  }
  const key = () => JSON.stringify(theme());

  const pen = (width, height) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
  // the colour that stands out most in the artwork, made light enough for buttons. Grey artwork has none, so buttons stay white
  function strongest(data) {
    const hues = Array.from({ length: 24 }, () => ({ weight: 0, x: 0, y: 0, rich: 0 }));
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, high = Math.max(r, g, b), low = Math.min(r, g, b), span = high - low;
      if (span < .05) continue;
      const hue = ((high === r ? (g - b) / span + 6 : high === g ? (b - r) / span + 2 : (r - g) / span + 4) % 6) * 60;
      const weight = span * (span / high), bin = hues[Math.floor(hue / 15) % 24];
      bin.weight += weight; bin.x += Math.cos(hue * Math.PI / 180) * weight; bin.y += Math.sin(hue * Math.PI / 180) * weight; bin.rich += span / high * weight;
    }
    const best = hues.reduce((a, b) => (b.weight > a.weight ? b : a));
    if (best.weight < data.length / 4 * .002) return '';
    const hue = (Math.atan2(best.y, best.x) * 180 / Math.PI + 360) % 360;
    return `hsl(${Math.round(hue)}, ${Math.round(Math.min(92, 55 + best.rich / best.weight * 40))}%, 74%)`;
  }

  // every picture is only read once: what it looks like tiny and blurred is kept, and the colours are mixed in from there
  const read = new Map(), mixed = new Map();
  const keep = (map, name, value, most) => { map.set(name, value); if (map.size > most) map.delete(map.keys().next().value); return value; };
  function look(url) {
    if (read.has(url)) return read.get(url);
    const job = (async () => {
      const image = new Image();
      image.decoding = 'async';
      if (!url.startsWith(location.origin)) image.crossOrigin = 'anonymous';
      image.src = url;
      await image.decode();
      const small = pen(24, 8);
      small.drawImage(image, 0, 0, 24, 8);
      const { data } = small.getImageData(0, 0, 24, 8), sum = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += data[i + c];
      const width = 192, height = Math.max(1, Math.round(width * image.naturalHeight / image.naturalWidth)), thumb = pen(width, height);
      thumb.imageSmoothingQuality = 'high';
      thumb.filter = 'blur(3.6px) saturate(1.45)';
      thumb.drawImage(image, -8, -8, width + 16, height + 16); // past the edges first, so they don't fade out
      thumb.drawImage(image, 0, 0, width, height);
      return { sum, accent: strongest(data), pixels: thumb.getImageData(0, 0, width, height) };
    })();
    job.catch(() => read.delete(url));
    return keep(read, url, job, 24);
  }
  async function mix(url) {
    const now = theme(), name = `${JSON.stringify(now)} ${url}`;
    if (mixed.has(name)) return mixed.get(name);
    const { sum, accent, pixels } = await look(url), { width, height, data } = pixels;
    const { dye, strength, bright } = now;
    const out = new ImageData(width, height), dots = out.data, dyeLight = dye ? light(dye) : 1;
    for (let i = 0; i < data.length; i += 4) {
      // bright art is turned down so words stay readable, and what that takes out of its colours is put back
      const r = 10.2 + data[i] * .2, g = 10.2 + data[i + 1] * .2, b = 10.2 + data[i + 2] * .2, grey = r * .213 + g * .715 + b * .072;
      for (let c = 0; c < 3; c++) {
        let n = grey + ((c === 0 ? r : c === 1 ? g : b) - grey) * 1.7;
        if (dye) n += (dye[c] * (.55 + .45 * grey / 32) * Math.min(1.5, 34 / dyeLight) - n) * strength;
        dots[i + c] = n * bright;
      }
      dots[i + 3] = 255;
    }
    const draw = pen(width, height);
    draw.putImageData(out, 0, 0);
    // menus can't see through to the window behind them, so they get its colour: the artwork's own, very dark
    const most = Math.max(...sum, 1), top = dye ? Math.max(...dye) : 1;
    const solid = sum.map((n, c) => { const own = 20 + n / most * 12; return Math.round(dye ? own + (12 + dye[c] / top * 27 - own) * strength : own); });
    return keep(mixed, name, { solid: `rgb(${solid.join(', ')})`, tiny: draw.canvas.toDataURL('image/png'), ratio: height / width, accent }, 40);
  }
  // with no picture behind the glass, a colour theme still has a backdrop
  function plain() {
    const { dye, strength, bright } = theme();
    const own = [20, 20, 27].map((n, c) => Math.round((dye ? n + (dye[c] * .8 - n) * strength : n) * bright));
    return { solid: `rgb(${own.map((n) => Math.min(60, n + 6)).join(', ')})`, base: `rgb(${own.join(', ')})` };
  }
  window.__paneColour = { THEMES, theme, key, mix, plain };
  attempt(() => window.__paneSettings.tellAll());
})();
