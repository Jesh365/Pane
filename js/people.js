// Pane — looks people up on Steam Community for the search box above your friends (js/find.js).
// Steam only answers a search from its own site, so this runs on Steam's search page, which js/find.js opens out of sight while you look.
// It answers with their names, pictures and account numbers. It does nothing on the page when you open it yourself.
(() => {
  if (window !== top || window.__panePeople) return;
  window.__panePeople = true;
  const view = () => window.SteamClient?.BrowserView;
  const BASE = 76561197960265728n;
  const say = (message) => { try { view().PostMessageToParent('Pane.Found', JSON.stringify(message)); } catch { /* not inside Steam */ } };

  async function byName(text) {
    const query = new URLSearchParams({ text, filter: 'users', sessionid: window.g_sessionID ?? '', steamid_user: 'false', page: '1' });
    const answer = await (await fetch(`/search/SearchCommunityAjax?${query}`, { credentials: 'same-origin' })).json();
    if (Number(answer.success) !== 1) throw new Error('search');
    const page = new DOMParser().parseFromString(answer.html ?? '', 'text/html'); // read, never put on the page
    return [...page.querySelectorAll('.search_row')].map((row) => {
      const link = row.querySelector('a.searchPersonaName'), info = row.querySelector('.searchPersonaInfo');
      const first = [...info?.childNodes ?? []].filter((node) => node !== link && !node.contains(link)).map((node) => node.textContent.trim()).find(Boolean) ?? ''; // their real name, if they show one
      return {
        id: Number(row.querySelector('[data-miniprofile]')?.dataset.miniprofile), name: link?.textContent.trim() ?? '', real: first.replace(/\s+/g, ' ').slice(0, 80),
        address: link?.getAttribute('href')?.match(/\/id\/([^/?#]+)/)?.[1] ?? '', face: row.querySelector('.avatarMedium img, [data-miniprofile] img')?.getAttribute('src') ?? '',
      };
    }).filter((one) => one.id > 0 && one.name);
  }
  async function byAddress(name) { // the name in someone's own profile address
    const page = new DOMParser().parseFromString(await (await fetch(`/id/${encodeURIComponent(name)}/?xml=1`, { credentials: 'same-origin' })).text(), 'text/xml');
    const read = (tag) => page.querySelector(`profile > ${tag}`)?.textContent.trim() ?? '', id = read('steamID64');
    return /^\d{17}$/.test(id) ? { id: Number(BigInt(id) - BASE), name: read('steamID'), real: read('realname'), address: read('customURL'), face: read('avatarMedium') } : null;
  }
  async function look({ ask, text, address }) {
    const fits = address || (/^[\w-]{2,32}$/.test(text) && text);
    const [names, exact] = await Promise.allSettled([address ? [] : byName(text), fits ? byAddress(fits) : null]);
    if (names.status === 'rejected' && !exact.value) { say({ ask, failed: true }); return; }
    say({ ask, people: [exact.value, ...(names.value ?? [])].filter(Boolean) });
  }
  const hear = (name, data) => {
    if (name !== 'Pane.Find') return;
    try { const message = JSON.parse(data); if (Number.isInteger(message.ask) && typeof message.text === 'string') look(message); } catch { /* not ours */ }
  };
  try {
    if (!view()?.RegisterForMessageFromParent) return;
    const listeners = window.g_BrowserViewMessageListeners; // Steam's pages share one list
    if (listeners) listeners.add(hear);
    else {
      const all = (window.g_BrowserViewMessageListeners = new Set([hear]));
      view().RegisterForMessageFromParent((...message) => { for (const one of all) { try { one(...message); } catch (error) { console.error(error); } } });
    }
    say({ ready: true });
  } catch { /* not inside Steam */ }
})();
