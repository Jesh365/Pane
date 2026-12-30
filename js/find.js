// Pane — finding people: by friend code, profile link or custom name, or by the name they use. js/pane.js draws it.
// Codes and links are looked up straight away. A name is only sent to Steam when you ask for it.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneFind?.stop();
  const steam = window.opener ?? window;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const BASE = 76561197960265728n, MOST = 0xffffffffn;
  const SITE = 'https://steamcommunity.com/';

  // What was typed: a friend code, a Steam ID of any kind, a profile link, an invite link, or just a name
  function read(typed) {
    const text = typed.trim();
    const account = (big) => (big > 0n && big <= MOST ? { id: Number(big) } : null);
    const link = text.match(/^(?:https?:\/\/)?(?:www\.)?(?:steamcommunity\.com\/(profiles|id|user)\/|s\.team\/(p)\/)([^/?#\s]+)/i);
    if (link) {
      const kind = (link[1] ?? link[2]).toLowerCase(), what = attempt(() => decodeURIComponent(link[3]), '');
      if (kind === 'id') return what && what.length <= 64 ? { address: what } : { text };
      if (kind === 'profiles') return read(what).id ? read(what) : { text };
      const hex = [...what.toLowerCase().replace(/-/g, '')].map((letter) => 'bcdfghjkmnpqrtvw'.indexOf(letter)); // Steam's short links write the number in these letters
      return hex.length && hex.length <= 8 && !hex.includes(-1) ? account(BigInt(`0x${hex.map((n) => n.toString(16)).join('')}`)) ?? { text } : { text };
    }
    if (/^\d{17}$/.test(text)) return account(BigInt(text) - BASE) ?? { text };
    const three = text.match(/^\[?U:1:(\d{1,10})\]?$/i), two = text.match(/^STEAM_[01]:([01]):(\d{1,10})$/i);
    if (three) return account(BigInt(three[1])) ?? { text };
    if (two) return account(BigInt(two[2]) * 2n + BigInt(two[1])) ?? { text };
    if (/^\d[\d -]{3,12}\d$/.test(text)) return { ...(account(BigInt(text.replace(/\D/g, ''))) ?? {}), text }; // it could be somebody's name as well
    return { text };
  }

  // who they are, from Steam
  async function details(ids) {
    if (!ids.length) return [];
    const answer = await steam.fetch(`${SITE}actions/ajaxresolveusers?steamids=${ids.map((id) => BASE + BigInt(id)).join(',')}`, { credentials: 'include' });
    if (!answer.ok) throw new Error(`people: ${answer.status}`);
    const found = new Map((await answer.json()).map((one) => [Number(one.accountid), one]));
    return ids.map((id) => found.get(id)).filter((one) => one?.persona_name).map((one) => ({
      id: Number(one.accountid), name: String(one.persona_name), real: one.real_name || '', address: one.profile_url || '', shared: Number(one.friends_in_common) || 0,
      face: /^[0-9a-f]{40}$/.test(one.avatar_url) && !/^0+$/.test(one.avatar_url) ? `https://avatars.steamstatic.com/${one.avatar_url}_medium.jpg` : '',
    }));
  }

  // Steam's own search page, out of sight. It closes a minute after the last search
  let page = null, opening = null, idle = 0, asked = 0;
  const waiting = new Map();
  function shut() {
    clearTimeout(idle);
    if (page) { attempt(() => page.SetVisible(false)); attempt(() => window.SteamClient.BrowserView.Destroy(page)); attempt(() => steam.SteamClient.BrowserView.Destroy(page)); }
    page = opening = null;
  }
  function open() {
    clearTimeout(idle); idle = setTimeout(shut, 60000);
    opening ??= new Promise((done, failed) => {
      const { BrowserView } = steam.SteamClient;
      page = BrowserView.Create({ parentPopupBrowserID: window.SteamClient.Browser.GetBrowserID(), strUserAgentIdentifier: 'Valve Steam Client', strInitialURL: `${SITE}search/users/`, strName: 'Pane people', bOnlyAllowTrustedPopups: true });
      attempt(() => page.SetVisible(false));
      const late = setTimeout(() => { failed(new Error('the search page took too long')); shut(); }, 15000);
      page.on('message', (name, data) => {
        if (name !== 'Pane.Found') return;
        const message = attempt(() => JSON.parse(data));
        if (message?.ready) { clearTimeout(late); done(page); return; }
        waiting.get(message?.ask)?.(message);
      });
    });
    opening.catch(() => {});
    return opening;
  }
  async function search({ text = '', address = '' }) {
    const ask = ++asked, there = await open();
    const answer = await new Promise((done) => {
      waiting.set(ask, done);
      setTimeout(() => done({ failed: true }), 12000);
      there.PostMessage('Pane.Find', JSON.stringify({ ask, text, address }));
    });
    waiting.delete(ask);
    if (answer.failed) throw new Error('search');
    const found = new Map(), words = (text) => String(text ?? '').slice(0, 80);
    for (const one of answer.people ?? []) {
      if (!Number.isInteger(one?.id) || one.id <= 0 || one.id > 0xffffffff || found.has(one.id)) continue;
      const face = attempt(() => { const url = new URL(one.face); return url.protocol === 'https:' && /(^|\.)steamstatic\.com$/.test(url.hostname) ? url.href : ''; }, '');
      found.set(one.id, { id: one.id, name: words(one.name), real: words(one.real), address: words(one.address), shared: 0, face });
    }
    return [...found.values()].slice(0, 20);
  }

  window.addEventListener('pagehide', shut);
  window.__paneFind = { read, details, search, link: (text) => `${SITE}search/users/#text=${encodeURIComponent(text)}`, profile: (id) => `${SITE}profiles/${BASE + BigInt(id)}`, steamID: (id) => String(BASE + BigInt(id)), stop() { window.removeEventListener('pagehide', shut); shut(); } };
})();
