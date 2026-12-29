// Pane — the preview beside the settings (js/config.js): a small Steam that changes as you do. Each page of settings has a scene
// of its own, and pointing at a setting lights up the part it's about. It's drawn here, with a game of yours for the artwork.
(() => {
  const React = window.SP_REACT;
  if (!React) return;
  const h = React.createElement, { useState, useEffect, useLayoutEffect, useRef } = React;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const svg = (d, size = 14, more) => h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true, ...more }, h('path', { d }));
  const I = {
    back: 'M15 5l-7 7 7 7', on: 'M9 5l7 7-7 7', out: 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5', gear: 'M12 8.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100',
    mod: 'M4 7h9M17 7h3M4 17h3M11 17h9', horn: 'M4 10v4h3l9 4V6L7 10zM19 9.500v5', bell: 'M6 16v-5a6 6 0 0112 0v5l1.500 2h-15zM10.500 21h3', screen: 'M4 5h16v11H4zM9 20h6', note: 'M9 17.500V6l10-2.200v11.200M9 17.500a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM19 15a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z',
    find: 'M17 11a6 6 0 11-12 0 6 6 0 0112 0zM16 16l4 4', cloud: 'M7 18a4 4 0 01.500-8 5.500 5.500 0 0110.500 1.500A3.300 3.300 0 0117.500 18z', cup: 'M7 4h10v5a5 5 0 01-10 0zM12 14v4M8.500 20h7', clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2', people: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20c0-3.600 2.900-5.500 6.500-5.500s6.500 1.900 6.500 5.500M16 4.500a3.300 3.300 0 010 6.200M18 14.800c2 .7 3.500 2.300 3.500 5.200',
    loud: 'M4 9.500v5h3.500L12 18V6L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11', play: 'M8 5.500v13l10.500-6.500z', chat: 'M4 5h16v11H10l-4 4v-4H4z', web: 'M12 4a8 8 0 100 16 8 8 0 000-16zM4 12h16M12 4c5 5 5 11 0 16M12 4c-5 5-5 11 0 16', down: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4 20h16', plus: 'M12 5v14M5 12h14',
  };

  // ---------- Your games ----------

  const full = (url) => attempt(() => new URL(url, window.location.href).href.replace(/"/g, '%22'), '');
  const css = (url) => (url ? `url("${url}")` : 'none');
  const mainWindow = () => attempt(() => [...window.g_PopupManager.GetPopups()].find((p) => /^SP Desktop_/.test(p.m_strName)).window);
  const DRAWN = (() => { // only if there's no artwork to be had
    const g = Object.assign(document.createElement('canvas'), { width: 960, height: 310 }).getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 310);
    for (const [at, colour] of [[0, '#1c2350'], [.5, '#6a4a86'], [.8, '#e08a62'], [1, '#f2c07c']]) sky.addColorStop(at, colour);
    g.fillStyle = sky; g.fillRect(0, 0, 960, 310);
    g.fillStyle = '#ffe6b8'; g.beginPath(); g.arc(660, 190, 34, 0, 7); g.fill();
    for (const [base, colour, rough] of [[215, '#5b3f70', 34], [250, '#3a2a55', 26], [282, '#1a1530', 18]]) { g.fillStyle = colour; g.beginPath(); g.moveTo(0, 310); for (let x = 0; x <= 960; x += 24) g.lineTo(x, base - rough * (Math.sin(x * .011 + base) + .6 * Math.sin(x * .031 + base * 2))); g.lineTo(960, 310); g.fill(); }
    return g.canvas.toDataURL('image/png');
  })();
  function games() {
    const now = attempt(() => mainWindow().__pane.now()), store = window.appStore, details = window.appDetailsStore;
    const recent = attempt(() => store.allApps.filter((app) => app.app_type & 1 && app.rt_last_time_played).sort((a, b) => b.rt_last_time_played - a.rt_last_time_played).slice(0, 14), []);
    const hero = (app) => full(attempt(() => details.GetHeroImage(app).strHeroURL, ''));
    const app = attempt(() => store.GetAppOverviewByAppID(now.appid)) ?? recent.find(hero) ?? null;
    const art = full(now?.found?.url ?? (app && hero(app)) ?? '') || DRAWN;
    const covers = recent.map((one) => ({ name: one.display_name, url: full(attempt(() => store.GetCustomVerticalCapsuleURLs(one)[0]) ?? attempt(() => store.GetVerticalCapsuleURLForApp(one), '')) })).filter((one) => one.url);
    return { art, name: app?.display_name ?? 'Your game', logo: full(app && attempt(() => details.GetLogoImages(app).rgLogoImages[0], '')), covers };
  }

  // ---------- Small parts ----------

  // something a setting is about. When the setting hides it, pointing at the setting still shows where it would be
  const Scene = React.createContext({ focus: '' });
  function Part({ at, on = true, as = 'div', className = '', children, ...rest }) {
    const { focus } = React.useContext(Scene);
    if (!on && focus !== at) return null;
    return h(as, { ...rest, 'data-at': at, className: `${className}${on ? '' : ' ghost'}` }, children);
  }
  const Lines = ({ n = 2, w = [] }) => Array.from({ length: n }, (_, i) => h('u', { key: i, style: { width: `${w[i] ?? [92, 74, 84, 60][i % 4]}%` } }));
  const Cover = ({ game, i, ...rest }) => h('i', { ...rest, className: `pv-cover ${rest.className ?? ''}`, style: { '--n': i, backgroundImage: game ? css(game.url) : undefined } });

  function TopBar({ v, tab = 'Library', music, children }) {
    const names = v('Settings at the top');
    const Tab = ({ name, icon }) => h('span', { className: name === tab ? 'on' : '' }, icon ? svg(icon, 11) : name, !icon && h(Part, { as: 'em', at: 'Pop-out arrows', on: v('Pop-out arrows') === 'yes' }, svg(I.out, 7)));
    return h('div', { className: 'pv-top' }, children,
      h('div', { className: 'pv-menus' }, h('span', null, 'Steam'), h('span', null, 'View')),
      h('div', { className: 'pv-tabs' }, h('b', { 'data-at': 'Slide between pages' }, svg(I.back, 9), svg(I.on, 9)), ['Store', 'Library', 'Community'].map((name) => h(Tab, { key: name, name })),
        h(Part, { at: 'Settings at the top', on: names !== 'Off', as: 'div', className: 'pv-extra' }, names === 'Icons' ? [h(Tab, { key: 1, icon: I.gear }), h(Tab, { key: 2, icon: I.mod })] : [h(Tab, { key: 1, name: 'Settings' }), h(Tab, { key: 2, name: 'Millennium' })])),
      h('div', { className: 'pv-right' }, music,
        v('Friends list') === 'Hidden' && h('span', { className: 'pv-round', 'data-at': 'Friends list' }, svg(I.people, 10)),
        [['Announcements button', I.horn], ['Notifications button', I.bell], ['Big Picture button', I.screen]].map(([at, icon]) => h(Part, { key: at, at, as: 'span', className: 'pv-round', on: v(at) === 'yes' }, svg(icon, 10))),
        h('div', { className: `pv-window ${{ Circles: 'round', 'Coloured circles': 'colour', 'Windows 11': 'flat' }[v('Window buttons')] ?? 'round'}`, 'data-at': 'Window buttons' }, h('i'), h('i'), h('i'))));
  }
  function GameList({ v, covers, at = 0, thin }) {
    return h('div', { className: 'pv-list pv-glass' }, h('div', { className: `pv-find${v('Search boxes fold away') === 'yes' ? ' shut' : ''}`, 'data-at': 'Search boxes fold away' }, svg(I.find, 9), h('span', null, 'Search')),
      h('div', { className: 'pv-names', 'data-at': 'Games open out' }, h('s', { style: { transform: `translateY(${at * 100}%)` } }), Array.from({ length: thin ?? 11 }, (_, i) => h('p', { key: i }, h('i', { 'data-at': i < 3 ? 'Game icons' : i < 5 ? 'Ring round installed games' : undefined, style: { outline: v('Ring round installed games') !== 'no' && i % 3 !== 2 ? '1px solid #8fe3ad' : 'none', outlineOffset: 0, backgroundImage: css(covers[i % Math.max(1, covers.length)]?.url), borderRadius: (({ Circles: 1, 'Installed are circles': i % 3 !== 2, 'Installed are squares': i % 3 === 2 })[v('Game icons')] ? '50%' : 'calc(3px * var(--pv-round))'), opacity: i % 3 === 2 ? .7 : 1 } }), h('span', null, covers[i]?.name ?? 'Another game')))));
  }
  const WHO = [['Robin', 'Playing', 'In a game', '#7a6bd0'], ['Sam', 'Online', '', '#4f9a8c'], ['Mika', 'Online', 'Away', '#b0744a'], ['Jules', 'Online', '', '#a85a7c'], ['Noor', 'Online', '', '#5a7fb8']];
  function Friends({ v, short }) {
    const kind = v('Friends list'), slim = kind === 'Avatars only', width = slim ? 34 : Number(v('Friends list width')) * .5;
    const person = ([name, , line, colour], i, off) => h('p', { key: name, className: off ? 'off' : '' }, h('i', { 'data-at': 'Profile pictures', style: { background: colour, borderRadius: v('Profile pictures') === 'Rounded squares' ? 'calc(6px * var(--pv-round))' : '50%' } }, name[0]), h('span', null, name, off ? h(Part, { as: 'small', at: 'Last online', on: v('Last online') === 'yes' }, line) : line && h('small', null, line)));
    return h(Part, { at: 'Friends list', on: kind !== 'Hidden', className: `pv-friends pv-glass${slim ? ' slim' : ''}`, style: { width } }, h('b', { 'data-at': 'Friends list width' }, 'Friends'), h('h6', null, 'Playing'), person(WHO[0], 0), h('h6', null, 'Online'), WHO.slice(1, short ? 3 : 5).map((one, i) => person(one, i)),
      !short && h(Part, { at: 'Group chats', on: v('Group chats') === 'yes' }, h('h6', null, 'Group chats'), h('p', null, h('i', { className: 'group', 'data-at': 'Group chat pictures', style: { borderRadius: v('Group chat pictures') === 'Circles' ? '50%' : 'calc(6px * var(--pv-round))' } }, svg(I.people, 9)), h('span', null, 'Friday squad'))),
      !short && h(Part, { at: 'Offline friends', on: v('Offline friends') === 'yes' }, h('h6', null, 'Offline'), person(['Kit', '', '3 days ago', '#666a78'], 0, true), person(['Ash', '', '1 week ago', '#5d6270'], 1, true)));
  }
  const Bottom = ({ v }) => h(Part, { at: 'Bottom bar', on: v('Bottom bar') === 'yes', className: 'pv-bottom' }, h('span', null, svg(I.plus, 8), 'Add a Game'), h('span', null, svg(I.down, 8), 'Manage Downloads'));

  // the artwork, moving as it does in your library (js/living.js draws it)
  function Living({ look, v }) {
    const box = useRef(null);
    useEffect(() => {
      let demo = null, gone = false;
      const image = new Image(); image.src = look.art;
      image.decode().then(() => { if (!gone) demo = attempt(() => mainWindow().__paneLiving.demo(box.current, { url: look.art, image, mixed: { accent: look.accent } })); }).catch(() => {});
      return () => { gone = true; demo?.stop(); };
    }, [look.art, look.accent]);
    return h('div', { ref: box, className: 'pv-art', style: { backgroundImage: css(look.art) }, 'data-at': 'Living artwork' }, ['Artwork movement', 'Follow the mouse', 'In the air', 'How much in the air', 'Your Steam backgrounds', 'Animations'].map((at) => h('i', { key: at, 'data-at': at })));
  }

  // ---------- The scenes ----------

  const LINKS = [['Store page', 'Store Page'], ['DLC link', 'DLC'], ['Community hub', 'Community Hub'], ['Points shop', 'Points Shop'], ['Discussions', 'Discussions'], ['Guides', 'Guides'], ['Workshop link', 'Workshop'], ['Market', 'Market'], ['Support', 'Support'], ['Nexus Mods', 'Nexus Mods'], ['PCGamingWiki', 'PCGamingWiki']];
  const STATS = [['Cloud status', 'Cloud', 'Up to date', I.cloud], ['Last played', 'Last played', 'Today', null], ['Play time', 'Play time', '26 hours', I.clock], ['Achievement progress', 'Achievements', null, I.cup], ['Size on disk', 'Size on disk', '72.9 GB', null], ['Players online', 'Players', '58,002', I.people]];
  function PartCard({ name }) {
    const faces = /^(Friends who play)$/.test(name), tiles = /^(Achievements|Trading cards|DLC|Screenshots|Community content|Workshop)$/.test(name);
    return h('div', { className: 'pv-card pv-glass' }, h('b', null, name), tiles ? h('div', { className: `pv-tiles ${/Achievements|Trading/.test(name) ? 'small' : ''}` }, Array.from({ length: /Achievements|Trading/.test(name) ? 6 : 3 }, (_, i) => h('i', { key: i }))) : faces ? h('div', { className: 'pv-faces' }, WHO.slice(0, 4).map(([n, , , c]) => h('i', { key: n, style: { background: c } }, n[0]))) : h(Lines, { n: 2 }));
  }
  function GamePage({ v, look, layout, live, down, list = true, friends }) {
    const { focus } = React.useContext(Scene), height = Number(v('Artwork height')) * 3.05, size = Number(v('Logo size')) / 100;
    const zones = ['top', 'left', 'right'].map((zone) => layout[zone]), shown = (name) => v(name) !== 'no';
    const parts = (names) => names.map((name) => h(Part, { key: name, at: name, on: shown(name) }, h(PartCard, { name })));
    const page = useRef(null), inside = useRef(null), [y, setY] = useState(0);
    useLayoutEffect(() => { // far enough down to see the part you're pointing at
      const room = page.current, all = inside.current, part = zones.flat().includes(focus) && all.querySelector(`[data-at="${focus}"]`);
      const most = Math.max(0, all.scrollHeight - room.clientHeight + 10);
      const to = part ? Math.max(0, part.offsetTop + (part.offsetParent === all ? 0 : part.offsetParent.offsetTop) - 60) : down ? all.querySelector('.pv-below').offsetTop - 20 : 0;
      setY(Math.min(most, to));
    });
    return h(React.Fragment, null,
      h('div', { className: 'pv-hero', style: { height: height + 44, opacity: Math.max(0, 1 - y / 150) }, 'data-at': 'Artwork height' }, live ?? h('div', { className: 'pv-art', style: { backgroundImage: css(look.art) } })),
      h('div', { className: 'pv-body' }, list && h(GameList, { v, covers: look.covers }),
        h('div', { ref: page, className: 'pv-page' }, h('div', { ref: inside, className: 'pv-inside', style: { transform: `translateY(${-y}px)` } },
          h('div', { className: 'pv-space', style: { height } }, h('div', { className: 'pv-logo', style: { scale: String(size / .65) }, 'data-at': 'Logo size' }, look.logo ? h('img', { src: look.logo, alt: '' }) : h('b', null, look.name)),
            h(Part, { at: 'How long to beat', on: shown('How long to beat'), className: 'pv-hltb pv-glass' }, [['26h', 'Story'], ['63h', 'Extras'], ['109h', 'All']].map(([a, b]) => h('span', { key: b }, h('b', null, a), b)))),
          h('div', { className: 'pv-play pv-glass' }, h('button', { type: 'button', tabIndex: -1, 'data-at': 'Colour from the artwork' }, 'Play'),
            h('div', { className: 'pv-stats' }, STATS.map(([at, name, value, icon]) => h(Part, { key: at, at, as: 'span', className: 'pv-stat', on: shown(at) }, icon && svg(icon, 11), h('span', null, name, value ? h('b', null, value) : h('em', { 'data-at': 'Progress bars' }, h('i'))))))),
          h('div', { className: 'pv-links', 'data-at': 'Open these in' }, LINKS.map(([at, name]) => h(Part, { key: at, at, as: 'span', on: shown(at) }, name))),
          h('div', { className: 'pv-below' }, zones[0].length > 0 && h('div', { className: 'pv-col' }, parts(zones[0])), h('div', { className: 'pv-cols', 'data-split': layout.split }, h('div', { className: 'pv-col' }, parts(zones[1])), h('div', { className: 'pv-col' }, parts(zones[2])))))), friends));
  }
  function Home({ v, look }) {
    const { focus } = React.useContext(Scene), address = focus === 'Address bar', covers = look.covers;
    const cover = (i) => h(Cover, { key: i, i, game: covers.length ? covers[i % covers.length] : null, className: i === 1 ? 'near' : '' });
    if (address) return h('div', { className: 'pv-body' }, h('div', { className: 'pv-page' }, h(Part, { at: 'Address bar', on: v('Address bar') === 'yes', className: 'pv-address' }, svg(I.web, 9), 'store.steampowered.com'), h('div', { className: 'pv-shop' }, h('i', { className: 'pv-banner', style: { backgroundImage: css(look.art) } }), h('div', { className: 'pv-row' }, [0, 1, 2, 3, 4].map(cover)))));
    const last = v('Last played game on Home') === 'yes';
    return h(React.Fragment, null, (last || focus === 'Last played game on Home') && h('div', { className: 'pv-hero', style: { height: 190 } }, h('div', { className: 'pv-art', style: { backgroundImage: css(look.art) } })),
      h('div', { className: 'pv-body' }, h(GameList, { v, covers }), h('div', { className: 'pv-page' },
        h(Part, { at: 'Last played game on Home', on: last, className: 'pv-last' }, h('b', null, look.name), h('div', null, h('button', { type: 'button', tabIndex: -1 }, 'Play'), 'Last played today')),
        h(Part, { at: "What's New", on: v("What's New") === 'yes', className: 'pv-news' }, h('h5', null, "What's New"), h('div', { className: 'pv-row' }, [0, 1, 2].map((i) => h('i', { key: i })))),
        h('h5', null, 'Recent Games'), h('div', { className: `pv-row${v('Covers') === 'Always bright' ? ' bright' : ''}`, 'data-at': 'Covers' }, [0, 1, 2, 3, 4].map(cover)), h('h5', null, 'All Games'), h('div', { className: `pv-row${v('Covers') === 'Always bright' ? ' bright' : ''}` }, [5, 6, 7, 8, 9].map(cover)))));
  }

  // moves on by itself: which step it's at, for as long as it's on show
  function useSteps(times, key, still) {
    const [at, set] = useState({ step: 0, round: 0 }), box = useRef(null);
    useEffect(() => { set({ step: 0, round: 0 }); }, [key]);
    useEffect(() => { if (still) return undefined; const timer = setTimeout(() => set((now) => (now.step + 1 < times.length ? { ...now, step: now.step + 1 } : { step: 0, round: now.round + 1 })), times[at.step] ?? 1000); return () => clearTimeout(timer); }, [at, key, still]);
    return { ...at, box };
  }
  function Greeting({ look, v, bye, first }) {
    const on = v(bye ? 'Goodbye' : 'Welcome') === 'yes', steps = bye ? ['open', 'words', 'logo', 'gone'] : [...(first ? ['box'] : []), 'logo', 'words', 'open'];
    const { step } = useSteps(steps.map((s) => ({ box: 1300, logo: 1100, words: 1700, open: 2000, gone: 900 })[s]), `${bye} ${on} ${first}`);
    const now = steps[step] ?? steps[0];
    if (!on) return h('div', { className: 'pv-greet none' }, h('p', null, bye ? 'Steam just closes' : 'Steam opens straight onto your library'));
    return h('div', { className: `pv-greet ${now}`, 'data-at': bye ? 'Goodbye' : 'Welcome' }, h('div', { className: 'pv-firstbox', 'data-at': 'Skip the first window' }), h('div', { className: 'pv-hole' }, h('i', { style: { backgroundImage: css(look.art) } })), h('div', { className: 'pv-badge' }, svg(I.play, 26)), h('p', null, bye ? 'See you soon' : 'Welcome back'));
  }
  function Starting({ look, v, layout }) { // a game starts: Steam goes down, the artwork comes up, and then it's the game
    const { step } = useSteps([1300, 1900, 1500], 'start'), art = v('Artwork as games start') !== 'no', down = v('Minimise Steam for games') !== 'no';
    return h('div', { className: `pv-start at${step}${art ? ' art' : ''}${down ? ' down' : ''}`, 'data-at': 'Show me a game starting' }, h('div', { className: 'pv-steam', 'data-at': 'Minimise Steam for games' }, h(GamePage, { v, look, layout }), h(TopBar, { v })),
      h('div', { className: 'pv-game' }, 'Your game'), h('div', { className: 'pv-curtain', 'data-at': 'Artwork as games start', style: { backgroundImage: css(look.art) } }, look.logo ? h('img', { src: look.logo, alt: '' }) : h('b', null, look.name)), h('div', { className: 'pv-taskbar', 'data-at': 'Steam comes back after' }, h('i'), h('i'), h('i', { className: 'on' })));
  }
  function Motion({ v, look, layout }) {
    const { focus } = React.useContext(Scene), moves = v('Animations') === 'yes';
    const about = /^(Welcome|Play the welcome now|Skip the first window)$/.test(focus) ? 'in' : focus === 'Goodbye' ? 'out' : focus === 'Slide between pages' ? 'slide' : focus === 'Games open out' ? 'games' : 'art';
    const { step, round } = useSteps(about === 'slide' ? [1500, 1500] : [1700, 1700], about), other = look.covers.find((one) => one.name !== look.name) ?? look.covers[0];
    if (/^(Artwork as games start|Minimise Steam for games|Steam comes back after|Show me a game starting)$/.test(focus)) return h(Starting, { look, v, layout });
    if (about === 'in' || about === 'out') return h(Greeting, { key: about, look, v, bye: about === 'out', first: focus === 'Skip the first window' && v(focus) !== 'yes' });
    const on = moves && v(about === 'slide' ? 'Slide between pages' : 'Games open out') === 'yes';
    if (about === 'slide') return h(React.Fragment, null, h(TopBar, { v }), h('div', { className: `pv-slide${on ? ' go' : ''}${step ? ' over' : ''}` }, h('div', null, h(GamePage, { v, look, layout, list: false })), h('div', { className: 'pv-two' }, h('div', { className: 'pv-shop' }, h('i', { className: 'pv-banner', style: { backgroundImage: css(other?.url || look.art) } }), h('div', { className: 'pv-row' }, [0, 1, 2, 3, 4].map((i) => h(Cover, { key: i, i, game: look.covers[i] })))))));
    if (about === 'games') {
      const second = { ...look, art: other?.url || look.art, logo: '', name: other?.name ?? 'Another game' }, now = step ? second : look;
      return h(React.Fragment, null, h('div', { className: `pv-hero pv-swap${on ? ' go' : ''}`, style: { height: 210 } }, h('div', { key: `${round}${step}`, className: 'pv-art', style: { backgroundImage: css(now.art) } })), h(TopBar, { v }), h('div', { className: 'pv-body' }, h('div', { className: on ? 'pv-gliding' : 'pv-jumping', style: { display: 'flex' } }, h(GameList, { v, covers: [{ name: look.name, url: look.art }, other ?? {}, ...look.covers.slice(2)], at: step })),
        h('div', { className: 'pv-page' }, h('div', { key: `${round}${step}`, className: `pv-arrive${on ? ' go' : ''}` }, h('div', { className: 'pv-space', style: { height: 165 } }, h('div', { className: 'pv-logo' }, now.logo ? h('img', { src: now.logo, alt: '' }) : h('b', null, now.name))), h('div', { className: 'pv-play pv-glass' }, h('button', { type: 'button', tabIndex: -1 }, 'Play'), h(Lines, { n: 1, w: [40] })), h('div', { className: 'pv-card pv-glass' }, h(Lines, { n: 3 }))))));
    }
    return h(React.Fragment, null, h(GamePage, { v, look, layout, live: h(Living, { look, v }) }), h(TopBar, { v }));
  }
  function Chatting({ v, look, layout }) {
    const { focus } = React.useContext(Scene), talk = focus === 'Chats', beside = v('Chats') === 'Beside friends';
    const chat = h('div', { className: `pv-chat pv-glass${beside ? '' : ' alone'}`, 'data-at': 'Chats' }, h('b', null, 'Robin'), h('p', null, 'Up for a game later?'), h('p', { className: 'me' }, 'Yes, 8 o\'clock'), h('p', null, 'Perfect'), h('span', null, 'Say something'));
    return h(React.Fragment, null, h(TopBar, { v }), h(GamePage, { v, look, layout, friends: h(React.Fragment, null, talk && beside && chat, h(Friends, { v })) }), talk && !beside && chat);
  }
  function Shops({ v, look }) {
    const { focus } = React.useContext(Scene), community = focus === 'Community pages', at = community ? 'Community pages' : 'Store pages', plain = v(at) !== 'Glass', boxes = v("Steam's other windows") !== 'Glass';
    const words = community ? ['Discussions', 'Screenshots', 'Artwork', 'Guides'] : ['Browse', 'Categories', 'Hardware', 'Special Sections'];
    return h(React.Fragment, null, h(TopBar, { v, tab: community ? 'Community' : 'Store' }), h('div', { className: 'pv-body' }, h('div', { className: `pv-page pv-web${plain ? ' plain' : ''}`, 'data-at': at },
      h('div', { className: 'pv-hero wide' }, h('div', { className: 'pv-art', style: { backgroundImage: css(look.art) } })), h('div', { className: 'pv-pill' }, words.map((word) => h('span', { key: word }, word))),
      h('div', { className: 'pv-shopname' }, look.logo && !plain ? h('img', { src: look.logo, alt: '' }) : h('b', null, look.name)),
      h('div', { className: 'pv-buy' }, h('button', { type: 'button', tabIndex: -1 }, community ? 'Store Page' : 'Add to Cart'), h('span', null, community ? '58,002 playing' : '\u00a329.99'), h(Lines, { n: 1, w: [30] })),
      h('div', { className: 'pv-shots' }, h('i', { style: { backgroundImage: css(look.art) } }), h('div', null, h(Lines, { n: 4 }))))),
    h('div', { className: `pv-dialog${boxes ? ' plain' : ''}`, 'data-at': "Steam's other windows" }, h('b', null, 'Settings'), h('div', null, h('aside', null, ['Account', 'Friends', 'Interface'].map((one, i) => h('span', { key: one, className: i === 2 ? 'on' : '' }, one))), h('section', null, [0, 1, 2].map((i) => h('p', { key: i }, h('u', { style: { width: `${[46, 34, 52][i]}%` } }), h('em', { className: i === 1 ? '' : 'on' })))))));
  }
  function Music({ v, look, layout }) {
    const { focus } = React.useContext(Scene), kind = v('Music effects'), has = v('Music button') === 'yes', wide = kind === 'Across the top bar', moving = v('Animations') === 'yes';
    const about = focus === 'Stop the music in games' ? 'game' : focus === 'Fade for trailers' ? 'trailer' : /sounds|volume/i.test(focus) ? 'sound' : '', { step } = useSteps([1600, 2600], about), busy = about && about !== 'sound' && step === 1;
    const quiet = busy && v(focus) === 'yes', loud = about === 'sound' ? (v('Start-up and closing sounds') === 'yes' ? Number(v('Their volume')) / 100 : 0) : !has ? 0 : quiet ? (about === 'game' ? 0 : .12) : .75;
    const rain = (n) => h('div', { className: 'pv-rain', 'aria-hidden': true }, Array.from({ length: n }, (_, i) => h('i', { key: i, style: { left: `${(i * 61 + 13) % 100}%`, animationDelay: `${-(i * 37 % 100) / 50}s`, animationDuration: `${1.1 + i % 5 * .22}s` } })));
    const effect = has && moving && loud > .2 && about !== 'sound';
    const button = h(Part, { as: 'span', at: 'Music button', on: has, className: `pv-round pv-music${has ? ' on' : ''}` }, svg(I.note, 10), effect && kind === 'Round the button' && rain(9));
    return h(React.Fragment, null, h('div', { className: 'pv-dim' }, h(GamePage, { v, look, layout })), h(TopBar, { v, music: button }, h('div', { className: 'pv-across', 'data-at': 'Music effects' }, effect && wide && rain(46))),
      h('div', { className: 'pv-stagecard pv-glass', 'data-at': focus && about ? focus : undefined }, about && about !== 'sound' ? h('div', { className: `pv-film${busy ? ' on' : ''}`, style: { backgroundImage: css(look.art) } }, h('span', null, about === 'game' ? (busy ? `Playing ${look.name}` : 'In your library') : svg(busy ? I.loud : I.play, 18))) : null,
        h('div', { className: 'pv-hear' }, h('b', null, about === 'sound' ? 'Start-up and closing sounds' : 'Ambient music'), h('div', { className: 'pv-bars', style: { '--loud': loud } }, Array.from({ length: 22 }, (_, i) => h('i', { key: i, style: { '--i': (Math.sin(i * 1.9) * .5 + .5) * .6 + .4, animationDelay: `${-i * .13}s` } }))),
          h('small', null, about === 'sound' ? (loud ? `${Math.round(loud * 100)}% volume` : 'Off') : !has ? 'Off' : about === 'game' ? (quiet ? 'Stopped while you play' : busy ? 'Keeps playing in the game' : 'Playing') : about === 'trailer' ? (quiet ? 'Turned down for the trailer' : busy ? 'Plays over the trailer' : 'Playing') : 'Playing'))));
  }

  // the real card, with the real styles (css/achievements.css)
  let cardCss = null;
  const cardStyles = () => (cardCss ??= fetch(`${window.__paneSettings.theme}css/achievements.css`).then((answer) => answer.text()).catch(() => ''));
  const TIERS = [['Achievement unlocked', '--pane-colour-3-common', '64%', 'First Steps'], ['Uncommon achievement unlocked', '--pane-colour-4-uncommon', '31%', 'Off the Beaten Path'], ['Rare achievement unlocked', '--pane-colour-5-rare', '9.4%', 'Against All Odds'], ['Ultra rare achievement unlocked', '--pane-colour-6-ultra', '1.2%', 'Untouchable']];
  const Card = React.memo(function Card({ now, tier, colour, back, art, telling, rare, slide, low }) {
    const host = useRef(null), stage = useRef(null);
    useLayoutEffect(() => {
      const shade = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' }), doc = host.current.ownerDocument, [title, , percent, name] = TIERS[tier], story = 'Finish the last chapter without being seen once.';
      const box = doc.createElement('div'); box.className = 'stage'; box.dataset.now = 'gone'; stage.current = box;
      if (slide) box.dataset.opening = 'slide'; if (low) box.dataset.edge = 'low';
      const three = telling === 'Under the name';
      box.innerHTML = `<div class="glow"></div><div class="card" data-back="${back}"><div class="back"></div><div class="veil"></div><div class="holder"><div class="face"><svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M7 4h10v2h3v2.500a4.500 4.500 0 01-4 4.470A5 5 0 0113 15.900V18h3v2H8v-2h3v-2.100a5 5 0 01-3-2.930A4.500 4.500 0 014 8.500V6h3zm0 4H6v.5c0 1 .4 1.800 1 2.300zm10 0v2.800c.6-.5 1-1.300 1-2.300V8z"/></svg></div>${rare ? `<span class="percent">${percent}</span>` : ''}</div><div class="words"><div class="part first${three ? ' three' : ''}"><small>${title}</small><b>${name}</b>${three ? `<span>${story}</span>` : ''}</div>${telling === 'After the name' ? `<div class="part second"><p>${story}</p></div>` : ''}</div><div class="rim"></div></div>`;
      box.querySelector('.back').style.backgroundImage = css(art);
      box.style.setProperty('--tier', colour);
      const keep = shade.querySelector('style') ?? shade.appendChild(doc.createElement('style'));
      cardStyles().then((text) => { if (keep.textContent !== text) keep.textContent = text; });
      shade.querySelector('.stage')?.remove(); shade.append(box);
      box.getBoundingClientRect(); box.dataset.now = now;
    }, [tier, colour, back, art, telling, rare, slide, low]);
    useLayoutEffect(() => { if (stage.current) { stage.current.getBoundingClientRect(); stage.current.dataset.now = now; } }, [now]);
    return h('div', { ref: host, className: 'pv-shadow' });
  });
  function Unlocks({ v, look, colour }) {
    const { focus } = React.useContext(Scene), ours = v('Achievement pop-up') === 'Pane', telling = v('Description'), slide = v('Opening') === 'Slide in', whole = Number(v('Time on screen'));
    const names = slide ? ['card', ...(telling === 'After the name' ? ['story'] : []), 'close', 'gone'] : ['badge', 'card', ...(telling === 'After the name' ? ['story'] : []), 'close', 'gone'];
    const stay = whole * 1000 - 1400, half = telling === 'After the name' ? .5 : 1;
    const picked = { 'Common achievement': 0, 'Uncommon achievement': 1, 'Rare achievement': 2, 'Ultra rare achievement': 3 }[focus];
    const { step, round } = useSteps(names.map((n) => ({ badge: 1000, card: stay * half, story: stay * half, close: 600, gone: 900 })[n]), `${telling} ${slide} ${whole} ${picked}`), now = names[step] ?? 'badge';
    const tier = picked ?? [2, 0, 3, 1][round % 4], tint = colour(TIERS[v('Colour by rarity') === 'yes' || picked !== undefined ? tier : 0][1]);
    const where = v('Position'), scale = Number(v('Size')) / 100 * 560 / 1920, gap = Number(v('Gap from the edge')) * 560 / 1920, edge = gap - 26 * scale, corner = where === "Steam's corner" ? 'Bottom right' : where;
    const spot = { scale: String(scale), transformOrigin: `${/left/.test(corner) ? '0' : /right/.test(corner) ? '100%' : '50%'} ${/Bottom/.test(corner) ? '100%' : '0'}`, [/Bottom/.test(corner) ? 'bottom' : 'top']: edge, ...(/left/.test(corner) ? { left: edge } : /right/.test(corner) ? { right: edge } : { left: '50%', marginLeft: -241 }) };
    const card = { now, tier, colour: tint, back: v('Background') === 'Game art' ? 'art' : 'glass', art: look.art, telling, rare: v('Show how rare it is') === 'yes', slide, low: /Bottom/.test(corner) };
    const sound = v('Sound');
    const steams = h('div', { className: 'pv-steamtoast' }, h('i', null, svg(I.cup, 13)), h('span', null, h('b', null, 'Against All Odds'), 'Achievement unlocked'));
    return h('div', { className: 'pv-unlock' }, h('div', { className: 'pv-screen', style: { backgroundImage: css(look.art) }, 'data-at': 'Gap from the edge' }, ours ? h('div', { className: 'pv-spot', style: spot }, h('i', { className: 'pv-spotbox', 'data-at': 'Position' }), h('i', { className: 'pv-spotbox', 'data-at': 'Size' }), h(Card, card)) : h('div', { className: 'pv-spot steams' }, steams)),
      h('div', { className: 'pv-close' }, ours ? h('div', { className: 'pv-big' }, h(Card, card)) : steams, h('small', { 'data-at': 'Sound' }, svg(I.loud, 11), !ours || sound === "Steam's" ? "Steam's sound" : sound === 'None' ? 'No sound' : `${sound}, ${v('Sound volume')}%`)),
      ours && h('div', { className: 'pv-time', key: `${round}${telling}${slide}${whole}`, 'data-at': 'Time on screen' }, h('i', { style: { animationDuration: `${whole}s` } }), h('span', null, `${whole} seconds on screen`)));
  }
  function Overlay({ v, look }) {
    const clock = v('Clock'), plain = v('Dock icons') === 'Plain';
    return h('div', { className: 'pv-over' }, h('div', { className: 'pv-art', style: { backgroundImage: css(look.art) } }), h('div', { className: 'pv-shade', 'data-at': 'Dim the game', style: { opacity: Number(v('Dim the game')) / 100 } }),
      h('div', { className: 'pv-overtop pv-glass' }, h('i', { style: { backgroundImage: css(look.art) } }), h('span', null, h('b', null, look.name), 'Playing for 42 minutes'), h(Part, { at: 'Clock', on: clock !== 'Off', as: 'time', className: clock === 'Small' ? 'small' : '' }, '20:41')),
      h('div', { className: 'pv-overwin pv-glass' }, h('b', null, 'Friends'), WHO.slice(0, 3).map(([name, , line, c]) => h('p', { key: name }, h('i', { style: { background: c } }, name[0]), h('span', null, name, line && h('small', null, line))))),
      h('div', { className: 'pv-overwin two pv-glass' }, h('b', null, 'Achievements'), h(Lines, { n: 3 })),
      h('div', { className: `pv-dock pv-glass${plain ? ' plain' : ''}`, style: { scale: String(Number(v('Dock size')) / 100) }, 'data-at': 'Dock size' }, [[I.people, '#5aa2f0'], [I.cup, '#f0b64a'], [I.chat, '#56c98a'], [I.web, '#9a7cf0'], [I.note, '#f07aa2'], [I.gear, '#9aa3b4']].map(([icon, c], i) => h('i', { key: i, style: { '--c': c }, 'data-at': 'Dock icons' }, svg(icon, 15)))));
  }

  const SCENES = {
    Colours: ({ v, look, layout, bar }) => h(React.Fragment, null, h(GamePage, { v, look, layout, friends: h(Friends, { v, short: true }) }), bar),
    Look: ({ v, look, bar }) => h(React.Fragment, null, h(Home, { v, look }), bar, h(Bottom, { v })),
    Motion, 'Friends and chat': Chatting, 'Store and windows': Shops, Music, Achievements: Unlocks, 'In-game overlay': Overlay,
    'Game page': ({ v, look, layout, bar }) => h(React.Fragment, null, h(GamePage, { v, look, layout, list: false }), bar),
    'Page layout': ({ v, look, layout, bar }) => h(React.Fragment, null, h(GamePage, { v, look, layout, list: false, down: true }), bar),
  };

  // ---------- The frame around them ----------

  const luma = (colour) => { const m = /^#?([0-9a-f]{6})/i.exec(colour); if (!m) return 1; const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255); return r * .213 + g * .715 + b * .072; };
  const SAME = { 'Play button': 'Colour from the artwork' }; // two settings for one thing
  // things that only show for a moment in Steam, so they only show here while you point at their setting
  function Moments({ v, look, focus }) {
    const cover = (i) => ({ backgroundImage: css(look.covers[i]?.url) }), on = (name) => v(name) !== 'no', box = (name, cls, ...inside) => h('div', { key: name, className: `pv-moment ${cls}${on(name) ? '' : ' ghost'}`, 'data-at': name }, ...inside);
    if (focus === 'Quick launcher') return box(focus, 'launch', h('b', null, svg(I.find, 12), 'red dead'), [0, 1, 2].map((i) => h('p', { key: i, className: i ? '' : 'on' }, h('i', { style: cover(i) }), h('span', null, look.covers[i]?.name ?? 'A game'))));
    if (focus === 'Hover card') return box(focus, 'peek', h('i', { style: { backgroundImage: css(look.art) } }), h('b', null, look.name), h('p', null, h('span', null, h('b', null, '26 hours'), 'played'), h('span', null, h('b', null, '64%'), 'achievements')), h('div', null, h('u', null, 'Play'), h('u', null, 'See its page')));
    if (focus === 'Collections as stacks') return box(focus, 'fan', [0, 1, 2, 3, 4].map((i) => h('i', { key: i, style: { ...cover(i), '--i': i - 2 } })), h('b', null, 'Favourites'));
    if (focus === 'Sale countdown') return box(focus, 'sale', h('i', { style: cover(1) }), h('span', null, h('b', null, look.covers[1]?.name ?? 'A game'), h('em', null, on(focus) ? 'Ends in 2 days' : '')), h('u', null, '-40%'));
    if (focus === 'Evening colours') return box(focus, 'evening', h('span', null, on(focus) ? 'At night' : 'Off'));
    if (focus === 'Performance') return h('div', { className: 'pv-moment speed', 'data-at': focus }, h('b', null, v(focus)), { Automatic: 'Turns the blur down if Steam struggles', Full: 'Blur and movement, always', Light: 'No blur, and the artwork keeps still' }[v(focus)]);
    if (focus === 'Set up Pane again') return h('div', { className: 'pv-moment setup', 'data-at': focus }, h('b', null, 'Welcome to Pane'), h('div', null, ['#5a3a72', '#33343c', '#27406e', '#1d6a86', '#27664a', '#6d3c8a'].map((c) => h('i', { key: c, style: { background: c } }))), h('u', null, 'Next'));
    return null;
  }

  function Preview({ page, value: v, colours, focus: pointed, layout }) {
    const focus = SAME[pointed] ?? pointed;
    const [game] = useState(games), [mixed, setMixed] = useState(null), [tick, again] = useState(0), [scale, setScale] = useState(0), box = useRef(null);
    const colour = (name) => colours.find((one) => one.color === name)?.hex ?? { '--pane-colour-1-play': '#f6f6fb', '--pane-colour-2-bars': '#f6f6fb', '--pane-colour-3-common': '#d2966a', '--pane-colour-4-uncommon': '#cdd5e0', '--pane-colour-5-rare': '#f3c55a', '--pane-colour-6-ultra': '#8fdcff' }[name];
    useEffect(() => { const more = () => again((n) => n + 1); window.addEventListener('pane-settings', more); window.addEventListener('pane-layout', more); return () => { window.removeEventListener('pane-settings', more); window.removeEventListener('pane-layout', more); }; }, []);
    const kind = v('Backdrop'), behind = kind === 'A picture' ? `${attempt(() => window.__paneSettings.theme, '')}images/picture.jpg` : game.art, key = attempt(() => window.__paneColour.key(), '');
    useEffect(() => { let here = true; Promise.resolve(attempt(() => window.__paneColour.mix(behind))).then((got) => { if (here) setMixed(got); }).catch(() => { if (here) setMixed(null); }); return () => { here = false; }; }, [behind, key, tick]);
    useLayoutEffect(() => { const node = box.current, look = () => setScale(node.clientWidth / 560); look(); const watch = new (node.ownerDocument.defaultView.ResizeObserver)(look); watch.observe(node); return () => watch.disconnect(); }, []);
    useLayoutEffect(() => { for (const node of box.current.querySelectorAll('[data-at]')) { const lit = !!focus && node.dataset.at === focus; if (lit !== ('lit' in node.dataset)) node.toggleAttribute('data-lit', lit); } });
    const theme = attempt(() => window.__paneColour.theme(), {}) ?? {}, plain = attempt(() => window.__paneColour.plain(), {}) ?? {}, own = (name) => String(colour(name)).toLowerCase() !== '#f6f6fb';
    const fromArt = v('Colour from the artwork') === 'yes', lent = theme.accent && theme.strength > .15 && !fromArt ? theme.accent : '';
    const paint = (name) => (own(name) ? colour(name) : fromArt && mixed?.accent ? mixed.accent : lent || colour(name));
    const play = paint('--pane-colour-1-play'), look = { ...game, art: kind === 'A picture' && page === 'Colours' ? behind : game.art, accent: mixed?.accent ?? '' }, none = kind === 'Plain';
    const vars = { '--pv-round': Number(v('Corner roundness')) / 100, '--pv-play': play, '--pv-on-play': luma(play) > .45 || !/^#/.test(play) ? '#17161f' : '#fff', '--pv-bars': paint('--pane-colour-2-bars'), '--pv-solid': (none ? plain.solid : mixed?.solid) ?? '#1b1a21', '--pv-base': plain.base ?? '#101015', '--pv-back': none ? 'none' : css(mixed?.tiny) };
    const Now = SCENES[page] ?? SCENES['Game page'];
    return h('div', { ref: box, className: 'pv', 'data-glass': v('Glass'), 'data-moves': v('Animations'), 'aria-hidden': true, inert: '', style: { height: 420 * scale } },
      h('div', { className: 'pv-scene', style: { ...vars, transform: `scale(${scale})` }, 'data-plain': none && page === 'Colours' ? '' : undefined }, h('div', { className: 'pv-back' }),
        h(Scene.Provider, { value: { focus } }, h(Now, { key: page, v, look, layout, colour, bar: h(TopBar, { v }) }), h(Moments, { v, look, focus }))));
  }
  window.__panePreview = { Preview, has: (page) => page in SCENES };
})();
