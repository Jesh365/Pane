// Pane — turns Steam's own style sheets into glass.
// Give it one of Steam's style sheets and it gives back the same sheet in Pane's colours: slate blues become see-through white,
// blue accents become white, greens become mint, small square corners become round, SHOUTED labels become plain ones, and everything is in Steam's own typeface.
// Nothing else in the sheet changes, so every layout, hover and animation still works, on pages nobody has looked at too.
(() => {
  const INK = [246, 246, 251], DARK = '#17161f';
  const round = (n) => Math.round(n * 1000) / 1000;
  const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${round(Math.max(0, Math.min(1, a)))})`;
  const NAMED = { black: [0, 0, 0, 1], white: [255, 255, 255, 1], gray: [128, 128, 128, 1], grey: [128, 128, 128, 1], silver: [192, 192, 192, 1], lightgray: [211, 211, 211, 1], lightgrey: [211, 211, 211, 1], darkgray: [169, 169, 169, 1], darkgrey: [169, 169, 169, 1], dodgerblue: [30, 144, 255, 1], greenyellow: [173, 255, 47, 1] };
  const COLOUR = /#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)|\b(?:black|white|gr[ae]y|silver|lightgr[ae]y|darkgr[ae]y|dodgerblue|greenyellow)\b/gi;

  function read(text) { // to [r, g, b, a], or nothing if it isn't a plain colour
    const t = text.toLowerCase();
    if (NAMED[t]) return NAMED[t];
    if (t[0] === '#') {
      let h = t.slice(1);
      if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1);
    }
    const parts = t.slice(t.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3 || parts.some((p) => !/^-?[\d.]+(%|deg)?$/.test(p))) return null;
    const num = (p, full) => (p.endsWith('%') ? parseFloat(p) / 100 * full : parseFloat(p));
    const a = parts[3] === undefined ? 1 : num(parts[3], 1);
    if (t.startsWith('rgb')) return [num(parts[0], 255), num(parts[1], 255), num(parts[2], 255), a];
    const h = parseFloat(parts[0]) / 360, s = num(parts[1], 1), l = num(parts[2], 1);
    const f = (n) => { const k = (n + h * 12) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4), a];
  }
  function describe([r, g, b, a]) {
    const R = r / 255, G = g / 255, B = b / 255, max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min, l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    const h = d === 0 ? 0 : 60 * (max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4);
    const grey = s < .13 || d < .06;
    const kind = grey ? 'slate'
      : h >= 185 && h <= 238 ? (s >= .5 && l >= .34 && l <= .82 ? 'accent' : 'slate')
      : h >= 160 && h < 185 ? (s > .55 && l > .3 ? 'other' : 'slate')
      : h > 238 && h <= 255 && s < .4 ? 'slate'
      : h >= 66 && h < 160 ? 'green' : 'other';
    return { h, s, l, a, kind };
  }

  // ---------- What each colour becomes ----------

  const veil = (l) => Math.max(.045, Math.min(.21, .048 + (l - .08) * .46)); // how strong a white veil stands in for a slate of this lightness
  function surface(c, ctx) {
    const { l, a, kind } = describe(c);
    if (a === 0) return null;
    if (kind === 'accent') return ctx.thin ? rgba(INK, a) : ctx.light ? null : rgba([255, 255, 255], .26 * a);
    if (kind === 'green' && ctx.main) return l > .46 ? 'rgb(255, 255, 255)' : rgba(INK, 1);
    if (kind === 'green') return ctx.thin ? rgba([111, 227, 165], a) : rgba([111, 227, 165], (l > .4 ? .26 : .2) * a);
    if (kind === 'other') return null;
    if (l > .7) return a > .5 ? rgba(INK, a) : null; // light already
    if (l < .03) return a < 1 ? null : rgba([10, 9, 20], .36);
    if (ctx.fade) return rgba([16, 15, 26], a * .5); // a fade over a picture has to stay dark
    if (ctx.solid && a > .6) return 'var(--pane-solid, #1b1a21)';
    return rgba([255, 255, 255], veil(l) * Math.min(1, a * 1.15));
  }
  function words(c, ctx) {
    const { l, a, kind } = describe(c);
    if (a === 0) return null;
    if (ctx.main) return DARK;
    if (ctx.light) return l < .5 ? DARK : null; // dark words on something light
    if (kind === 'accent') return l > .7 ? rgba(INK, a) : rgba([226, 229, 247], a);
    if (kind === 'green') return rgba([168, 243, 202], a);
    if (kind === 'other') return null;
    if (l >= .8) return rgba(INK, a);
    if (l >= .6) return rgba([214, 215, 228], a);
    if (l < .3 && ctx.over === 'glass') return rgba(INK, a); // what was behind them is glass now
    if (l < .3 && (ctx.state || ctx.over)) return DARK;
    if (l < .03) return ctx.icon ? null : DARK;
    if (l < .12) return DARK; // Steam's darkest blue is for words on something light
    return rgba(INK, (l >= .42 ? .68 : .55) * a);
  }
  function line(c) {
    const { l, a, kind } = describe(c);
    if (a === 0 || kind === 'other') return null;
    if (kind === 'accent') return rgba([255, 255, 255], .42 * a);
    if (kind === 'green') return rgba([111, 227, 165], .5 * a);
    if (l > .7 && a < .5) return null;
    return rgba([255, 255, 255], (l < .05 ? .06 : l > .7 ? .3 : .1) * a);
  }
  function glow(c) {
    const { a, kind, l } = describe(c);
    if (kind === 'accent') return rgba([255, 255, 255], .16 * a);
    return kind === 'slate' && l < .4 ? rgba([8, 7, 18], .7 * a) : null;
  }

  // Steam's newer pages take their colours from numbered scales, 1 (darkest) to 12 (words): --color-blue-8, --color-slate-3...
  const STEPS = [0, .04, .06, .1, .14, .18, .22];
  const SCALES = [
    [/^(blue|indigo|iris|sky|cyan)$/, { 7: 'rgba(255, 255, 255, .22)', 8: 'rgba(255, 255, 255, .26)', 9: 'rgb(246, 246, 251)', 10: 'rgba(255, 255, 255, .36)', 11: 'rgb(226, 229, 247)', 12: 'rgb(246, 246, 251)' }, '255, 255, 255'],
    [/^(greyneutral|mauve|slate|sage|olive|sand)$/, { 7: 'rgba(255, 255, 255, .16)', 8: 'rgba(255, 255, 255, .2)', 9: 'rgba(255, 255, 255, .3)', 10: 'rgba(255, 255, 255, .38)', 11: 'rgb(214, 215, 228)', 12: 'rgb(246, 246, 251)' }, '255, 255, 255'],
    [/^storegreen$/, { 7: 'rgb(246, 246, 251)', 8: 'rgb(246, 246, 251)', 9: 'rgb(246, 246, 251)', 10: 'rgb(255, 255, 255)', 11: 'rgb(168, 243, 202)', 12: 'rgb(246, 246, 251)' }, '111, 227, 165'], // the buying buttons
    [/^(green|grass|jade|teal|mint)$/, { 7: 'rgba(111, 227, 165, .28)', 8: 'rgba(111, 227, 165, .32)', 9: 'rgb(111, 227, 165)', 10: 'rgba(111, 227, 165, .42)', 11: 'rgb(168, 243, 202)', 12: 'rgb(246, 246, 251)' }, '111, 227, 165'],
  ];
  function step(name) {
    const [, hue, n] = name.match(/^--color-([a-z]+)-(\d+)$/) ?? [];
    const scale = hue && SCALES.find(([which]) => which.test(hue));
    return scale ? scale[1][n] ?? `rgba(${scale[2]}, ${STEPS[n] * (scale[2][0] === '1' ? 1.4 : 1)})` : '';
  }

  const paint = (value, how, ctx) => value.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)|var\([^()]*\)|#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)|\b(?:black|white|gr[ae]y|silver|lightgr[ae]y|darkgr[ae]y|dodgerblue|greenyellow)\b(?!-)/gi, (part) => {
    if (/^(url|var)\(/i.test(part)) return part;
    const c = read(part);
    return (c && how(c, ctx)) ?? part;
  });

  // Steam names some of its colours once and uses the names everywhere. A name says nothing about what it's for, so look the colour up where it's used.
  const names = new Map();
  function learn(css) {
    learnCorners(css);
    for (const [, prelude, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const everywhere = /(:root|\bhtml|\bbody|\*)[^\s>+~,]*\s*(,|$)/.test(prelude);
      for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) {
        const v = value.trim();
        if (!read(v) && names.has(name)) names.set(name, '');
        if (read(v)) names.set(name, !everywhere || (names.has(name) && names.get(name) !== v) ? '' : v); // it changes from place to place: leave the name alone
      }
    }
    learnMains(css);
  }
  // which things already have corners of their own
  const cornered = new Set();
  const classes = (selector) => selector.split(/[\s>+~]+/).pop().match(/\.[\w-]+/g) ?? [];
  function learnCorners(css) {
    for (const [, prelude, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (!/radius\s*:/.test(body)) continue;
      for (const part of prelude.split(',')) for (const name of classes(part.trim())) cornered.add(name);
    }
  }
  const mains = new Set();
  const plain = (selector) => selector.trim().replace(/:(hover|focus|active|focus-visible|enabled)\b|:not\([^()]*\)/g, '');
  function learnMains(css) {
    for (const [, prelude, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (/::?(before|after)|status|avatar|voice|mic\b|highlight|bar\b/i.test(prelude) || !/(^|[;\s])(color|padding|cursor)\s*:|var\(--[\w-]*green/.test(body)) continue;
      const back = body.match(/background(-color|-image)?\s*:\s*([^;]+)/)?.[2];
      const colours = back && !/radial|url\(/.test(back) ? [...spell(back).matchAll(COLOUR)].map(([text]) => read(text)).filter(Boolean) : [];
      if (!colours.length || !colours.every((c) => { const d = describe(c); return d.kind === 'green' && d.a > .9 && d.s > .5; }) || describe(colours[0]).l < .36) continue;
      if (!/gradient/.test(back) && !/cursor\s*:\s*pointer/.test(body)) continue;
      for (const part of prelude.replace(/\/\*[\s\S]*?\*\//g, '').split(',')) mains.add(plain(part));
    }
  }
  const spell = (value) => value.replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (all, name) => names.get(name) || all);

  function corners(value, ctx) {
    const [, name, size] = value.match(/^var\(--(control-radius|radius-(\w+))\)$/) ?? [];
    if (name) return name === 'control-radius' ? 'max(var(--control-radius), 18px)' : /^(xs|sm|1|2)$/.test(size) ? `max(${value}, 10px)` : /^(md|3)$/.test(size) ? `max(${value}, 12px)` : value;
    if (!/^[\d.]+px(\s+[\d.]+px)*$|^(0|[\d.]+px)(\s+(0|[\d.]+px)){0,3}$/.test(value)) return value;
    return value.replace(/[\d.]+px/g, (text) => {
      const n = parseFloat(text);
      if (!n || n > 10) return text;
      if (ctx.small) return `${Math.max(n, 6)}px`;
      return ctx.button ? '18px' : n < 3 ? '8px' : n < 4 ? '10px' : n < 7 ? '12px' : '14px';
    });
  }

  // ---------- Reading the sheet ----------

  // Steam's older pages paint their boxes with small blue pictures. Those become glass; icons, logos and badges stay.
  const PAPER = /(bg|background|gradient|corners|repeat|shadow|rule|panel|searchbox|header_search|alertbox|body_top|highlight|selected|border|_blue\.(jpg|gif))/i;
  const ICON = /icon|ico[_-]|arrow|logo|level|check|expand|close|sprite|platform|badge|emoticon|avatar|carousel|quote|inbox|throbber|play|sale|star|flag|award|holder|grip|cursor/i;
  const GLASS = /search|alertbox|btn|button|corners|repeat|cap|spotlight|panel|block|box|cart|wishlist|selected|highlight/i;
  function paper(value) {
    let glass = false;
    const next = value.replace(/url\(\s*["']?(https?:\/\/[^"')]*steam[^"')]*)["']?\s*\)/g, (all, link) => {
      const file = link.split(/[?#]/)[0];
      const name = file.slice(file.lastIndexOf('/') + 1);
      if (!/\/(public|images)\//.test(file) || ICON.test(name) || !PAPER.test(name)) return all;
      glass ||= GLASS.test(name);
      return 'none';
    });
    return [next, glass];
  }

  const px = (decls, name) => { const v = decls.find((d) => d.name === name)?.value; return v && /^[\d.]+px$/.test(v) ? parseFloat(v) : null; };

  function block(prelude, items, raw) {
    if (raw) return items.map((item) => (typeof item === 'string' ? item : item.text)).join('');
    const decls = items.filter((item) => typeof item !== 'string');
    const last = prelude.split(',').pop();
    const back = decls.filter((d) => /^background(-color)?$/.test(d.name)).map((d) => read(spell(d.value).match(COLOUR)?.[0] ?? '')).find(Boolean);
    const w = px(decls, 'width'), h = px(decls, 'height');
    const seen = back && describe(back);
    const ctx = {
      state: /:hover|:focus|:active|gpfocus|\.active\b|\.selected\b/i.test(prelude),
      button: /btn|button/i.test(last),
      page: /^(html|body)?(html|body)([.:#[][^\s>+~]*)?$/.test(last.trim()),
      solid: /(menu|popup|dropdown|tooltip|flyout|modal|hover_|_hover|autocomplete|suggest)/i.test(last) && !/overlay|btn|button|item/i.test(last),
      light: !!seen && seen.a > .6 && seen.l > .7 && seen.kind !== 'accent',
      over: !seen || seen.a < .3 ? '' : seen.kind === 'other' ? 'colour' : 'glass',
      thin: (h !== null && h <= 8) || (w !== null && w <= 6),
      small: w !== null && h !== null && w <= 26 && h <= 26,
    };
    // Steam's tips are pale with dark words: make them match the menus
    const tip = seen?.l > .55 && decls.some((d) => d.name === 'max-width' && d.value === '300px') && decls.some((d) => d.name === 'padding' && d.value === '5px 8px');
    if (tip) return items.map((item) => (typeof item === 'string' || !/^(background(-color|-image)?|color|text-shadow|border-radius|box-shadow|padding)$/.test(item.name) ? (item.text ?? item) : '')).join('')
      + 'background: var(--pane-solid, #1b1a1f); color: rgba(246, 246, 251, 1); border-radius: 11px; padding: 6px 11px; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .13), 0 6px 20px rgba(0, 0, 0, .35);';
    // a bright green box with something in it is the button that matters: buy, play, add to cart
    ctx.main = seen?.kind === 'green' && seen.l > .36 && seen.s > .5 && !ctx.thin && !ctx.small && !(h !== null && h < 24) && prelude.split(',').some((part) => mains.has(plain(part)));
    const round = seen && cornersFor(prelude, decls, ctx, seen);
    const done = items.map((item) => {
      if (typeof item === 'string') return item;
      const { name, value } = item;
      let next = value;
      if (name === 'scrollbar-color') return item.lead + item.end; // it would switch off every other scroll bar style
      if (/^background(-color|-image)?$/.test(name)) {
        if (ctx.page) next = name === 'background-image' ? 'none' : 'transparent';
        else {
          const spelled = spell(value);
          const fade = /gradient\(/i.test(spelled) && [...spelled.matchAll(COLOUR)].some(([t]) => (read(t)?.[3] ?? 1) < .06) || /gradient\([^;]*transparent/i.test(spelled);
          next = paint(spelled, surface, { ...ctx, fade });
          const [bare, glass] = paper(next);
          if (bare !== next) next = bare + (glass && name === 'background' && !/rgba?\(|#|var\(/.test(bare) ? ' rgba(255, 255, 255, .1)' : '');
          if (glass && name === 'background-image') return `${item.lead}background-image: none${item.important}; background-color: rgba(255, 255, 255, .1)${item.end}`;
        }
      } else if (/^(color|caret-color|-webkit-text-fill-color|text-decoration(-color)?)$/.test(name)) next = paint(spell(value.replace(/(--color-[a-z]+)-(7|8|10)(?=\s*[,)])/g, '$1-11')), words, ctx);
      else if (/^(fill|stroke|stop-color)$/.test(name)) next = paint(spell(value), words, { ...ctx, icon: true });
      else if (/^(border|outline)(?!.*(radius|width|style|spacing|collapse|image))/.test(name)) next = paint(spell(value), line, ctx);
      else if (/^(box-shadow|text-shadow)$/.test(name)) next = paint(spell(value), glow, ctx);
      else if (step(name)) next = step(name);
      else if (/^--/.test(name)) { // a colour with a name: what it's for is in the name, if it can't be looked up where it's used
        const c = read(value), kind = c && describe(c).kind;
        if (!names.get(name)) {
          const green = /green/.test(name), solid = c?.[3] > .5;
          if (/border|outline/.test(name)) next = paint(value, line, ctx);
          else if (/background|bg/.test(name) && !/track/.test(name)) next = green && /gradient|^#/.test(value) ? 'rgb(246, 246, 251)' : paint(value, surface, ctx);
          else if (solid && kind === 'accent') next = rgba(INK, c[3]);
          else if (green && /label-color|text/.test(name)) next = DARK;
          else if (solid && kind === 'green') next = rgba([111, 227, 165], c[3]);
          else if (/(color|text|icon|fill|stroke)$/.test(name) && !/track/.test(name)) next = paint(value, words, ctx);
        }
      }
      else if (/radius$/.test(name)) next = corners(value, ctx);
      else if (name === 'text-transform' && value === 'uppercase') next = 'none';
      else if (name === 'font-family' && /^["']?(arial|helvetica|verdana|tahoma)\b/i.test(value)) next = `"Motiva Sans", ${value}`;
      else if (name === 'letter-spacing' && /^\.?[\d.]+(px|em|rem)$/.test(value)) next = 'normal';
      return next === value ? item.text : `${item.lead}${name}: ${next}${item.important}${item.end}`;
    }).join('');
    const more = (round ? ` border-radius: ${round};` : '') + (ctx.main ? ` color: ${DARK}; text-shadow: none; & :is(span, div, svg, path) { color: inherit; }` : '');
    return more ? `${done.replace(/([^;\s])(\s*)$/, '$1;$2')}${more}` : done;
  }

  // Steam leaves most of its boxes square. A box with a colour behind it gets round corners, unless it reaches from edge to edge.
  function cornersFor(prelude, decls, ctx, seen) {
    if (ctx.page || ctx.thin || seen.a < .08 || seen.kind === 'other' || (seen.kind === 'slate' && seen.l < .03)) return '';
    const value = (name) => decls.find((d) => d.name === name)?.value;
    if (decls.some((d) => /radius/.test(d.name)) || /gradient\([^;]*(transparent|#0000\b)/.test(value('background') ?? '')) return '';
    const parts = prelude.split(',');
    if (parts.some((part) => /::?(before|after)/.test(part) || !classes(part.trim()).length || classes(part.trim()).some((name) => cornered.has(name)))) return '';
    if (/100vw/.test(value('width') ?? '') || /^(fixed|absolute|sticky)$/.test(value('position') ?? '') || value('inset') !== undefined) return '';
    if (/overlay|backdrop|header|footer|background|_bg\b|bar\b|page|body|content_ctn/i.test(parts[0].split(/[\s>+~]+/).pop())) return '';
    if (ctx.small) return '6px';
    if (ctx.button) return '18px';
    if (ctx.state) return '10px';
    const padding = Math.max(0, ...(value('padding') ?? '').match(/[\d.]+(?=px)/g)?.map(Number) ?? [0]);
    const height = parseFloat(/^[\d.]+px$/.test(value('height') ?? '') ? value('height') : 'NaN');
    return padding >= 10 ? '14px' : padding >= 4 || height <= 80 ? '10px' : '';
  }

  function convert(css, base) {
    if (base) css = css.replace(/url\(\s*(["']?)(?!data:|blob:|https?:|\/\/|#|["'])([^"')]+)\1\s*\)/gi, (all, quote, link) => { try { return `url("${new URL(link, base).href}")`; } catch { return all; } });
    learn(css);
    css = css.replace(/rgb\(\s*from\s+(var\([^()]*\))\s+r\s+g\s+b\s*\/\s*[\d.]+%\s*\)/g, 'rgb(from $1 r g b / calc(alpha * 1.4))');
    let i = 0;
    const n = css.length;
    // reads up to the next ; { or } that isn't inside a comment, some brackets or a piece of text
    function piece() {
      const from = i;
      let depth = 0;
      while (i < n) {
        const c = css[i];
        if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
        if (c === '"' || c === "'") { i++; while (i < n && css[i] !== c) i += css[i] === '\\' ? 2 : 1; i++; continue; }
        if (c === '\\') { i += 2; continue; }
        if (c === '(') depth++;
        else if (c === ')') depth--;
        else if (depth <= 0 && (c === ';' || c === '{' || c === '}')) return css.slice(from, i);
        i++;
      }
      return css.slice(from, n);
    }
    function decl(text, end) {
      const m = text.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)([\w-]+)\s*:\s*([\s\S]*?)(\s*!\s*important)?(\s*)$/);
      if (!m) return text + end;
      return { text: text + end, lead: m[1], name: m[2].toLowerCase(), value: m[3], important: m[4] ?? '', end: m[5] + end };
    }
    function inside(prelude, raw) {
      const items = [];
      while (i < n) {
        const text = piece();
        const c = css[i++];
        if (c === ';') items.push(decl(text, ';'));
        else if (c === '{') {
          const bare = text.replace(/\/\*[\s\S]*?\*\//g, '').trim();
          items.push(`${text}{${inside(bare.startsWith('@') ? prelude : bare, raw || /prefers-contrast|^@font-face|forced-colors/.test(bare))}}`);
        } else { // } or the end
          items.push(text.trim() ? decl(text, '') : text);
          break;
        }
      }
      return block(prelude, items, raw);
    }
    let out = '';
    while (i < n) out += inside('', false);
    return out;
  }

  // ---------- Corners a sheet can't give ----------
  // Steam leaves many boxes and pictures square. Anything with a colour or a picture of its own gets round corners here,
  // except strips that fill a box from side to side and whatever reaches across the whole window. Rows that touch are rounded as one.

  const PICTURE = /^(IMG|VIDEO|IFRAME)$/;
  // a list of choices that opens over the page: see-through, it can't be read
  function list(node, width, { backgroundColor, backdropFilter }) {
    const alpha = Number(backgroundColor.match(/^rgba\(.*, ([\d.]+)\)$/)?.[1] ?? 1), rows = [...node.children];
    return alpha > .03 && alpha < .7 && backdropFilter === 'none' && rows.length > 1 && rows.every((row) => row.offsetWidth > width * .8 && row.offsetHeight > 17 && row.offsetHeight < 60 && !PICTURE.test(row.tagName));
  }

  const looked = new WeakMap(), boxes = new WeakSet();
  const clear = (colour) => /^rgba\(.*, 0(\.0[0-3]\d*)?\)$/.test(colour);
  function soften(doc, skip = 'svg, [data-pane="menu"]', within = doc.body) {
    const KINDS = 'div, section, form, table, a, li, img, video, iframe, textarea, pre, blockquote';
    const view = doc.defaultView, found = new Map();
    for (const node of [...(within !== doc.body && within.matches(KINDS) ? [within] : []), ...within.querySelectorAll(KINDS)]) {
      if (looked.get(node) === node.className) continue;
      const width = node.offsetWidth, height = node.offsetHeight;
      if (!width || !height) continue; // hidden for now
      looked.set(node, node.className);
      if (width < 34 || height < 22 || width > (view.innerWidth - 2 * (view.__paneOver ?? 0)) * .93 || node.dataset.pane || node.closest(skip)) continue;
      const style = view.getComputedStyle(node);
      if (/absolute|fixed/.test(style.position) && list(node, width, style)) node.dataset.paneList = '';
      if (style.borderTopLeftRadius !== '0px' || style.borderBottomRightRadius !== '0px') { boxes.add(node); continue; }
      if (style.position === 'fixed' || (!PICTURE.test(node.tagName) && clear(style.backgroundColor) && style.backgroundImage === 'none')) continue;
      found.set(node, node.getBoundingClientRect());
    }
    const same = (a, b) => Math.abs(a.left - b.left) < 3 && Math.abs(a.right - b.right) < 3;
    const changes = [];
    for (const [node, at] of found) { // all the measuring first, then all the changes
      let up = node.parentElement;
      for (let i = 0; i < 5 && up && !boxes.has(up); i++) up = up.parentElement;
      if (up && boxes.has(up) && same(up.getBoundingClientRect(), at)) { changes.push(() => { node.dataset.paneStrip = ''; }); continue; }
      boxes.add(node);
      const above = found.get(node.previousElementSibling), below = found.get(node.nextElementSibling);
      const small = Math.min(at.width, at.height), radius = small < 44 ? '10px' : small < 90 ? '12px' : '16px';
      const top = above && same(above, at) && at.top - above.bottom < 3 ? '0' : radius;
      const bottom = below && same(below, at) && below.top - at.bottom < 3 ? '0' : radius;
      changes.push(() => { node.style.borderRadius = `${top} ${top} ${bottom} ${bottom}`; });
    }
    for (const change of changes) change();
    for (const [node] of found) { // a strip at the very edge of a box follows the box's corners
      if (!boxes.has(node) || !node.querySelector('[data-pane-strip]')) continue;
      if (view.getComputedStyle(node).overflow === 'visible' && node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1) node.style.overflow = 'clip';
    }
  }

  globalThis.__paneGlass = { convert, learn, names, soften };
})();
