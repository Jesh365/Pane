// Pane — opens friend and group chats beside the friends list, inside Steam's main window.
// It shows and sends messages through Steam's own chat code, the same code Steam's chat windows use.
// Nothing is stored and nothing goes anywhere else.
// Steam's own chat window still opens for: voice, people who aren't your friends,
// anyone Steam has warned you about, the in-game overlay, and whenever the main window is hidden.
(() => {
  if (window.localStorage?.getItem('pane-mend') && import.meta.url.startsWith('http')) { const { url } = import.meta; import(new URL('mended.js', url).href).then((mended) => mended.run(url)); return; } // js/mend.js
  window.__paneChat?.stop();

  const steam = window.opener ?? window; // Steam keeps its data in the window that opened this one
  const root = document.documentElement;
  const attempt = (fn, fallback = null) => { try { return fn() ?? fallback; } catch { return fallback; } };
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (cls, text, label, onClick) => {
    const node = el('button', cls, text);
    node.type = 'button';
    if (label) { node.title = label; node.setAttribute('aria-label', label); }
    node.addEventListener('click', onClick);
    return node;
  };

  const ui = () => steam.g_FriendsUIApp;
  const context = () => ui().GetDefaultBrowserContext();

  let current = null; // the open chat: { chat, view, tab, group }. With a group, the chat is one of its channels and Steam's tab holds them all
  const drafts = new Map(); // text you typed but didn't send, by friend

  // Steam asks a chat's "tab set" whether you can see it. That decides pop-ups and what counts as read.
  const tabset = {
    activeTab: undefined,
    GetBrowserContext: context,
    get is_popup_active() { return !!current; },
    get is_popup_visible() { return !!current && !document.hidden; },
    get is_popup_focused() { return !!current && document.hasFocus(); },
    BHasTab: (tab) => !!tab && tab === current?.tab,
    FocusTextInput: () => entry.focus({ preventScroll: true }),
    Focus() {},
  };

  // ---------- Reading Steam's message format ----------
  // Steam marks messages up like [emoticon]smile[/emoticon] and puts \ before a [ that is just text.

  const KNOWN = new Set(['url', 'youtube', 'filteredurl', 'emoticon', 'img', 'video', 'og', 'tweet', 'inviteurl', 'publishedfile',
    'tradeofferlink', 'econitem', 'steamstore', 'broadcast', 'oembed', 'spoiler', 'plusone', 'flip', 'random', 'quote', 'pre', 'code',
    'roomeffect', 'sticker', 'invite', 'gameinvite', 'lobbyinvite', 'tradeoffer', 'broadcastinvite', 'broadcastviewrequest', 'playtestinvite', 'mention']);

  function readArguments(text) {
    const found = {};
    const pattern = /([^\s=]*)=(?:"((?:\\.|[^"\\])*)"|((?:\\.|[^\s\\])*))/g;
    for (const [, name, quoted, plain] of text.matchAll(pattern)) found[name] = (quoted ?? plain ?? '').replace(/\\(.)/g, '$1');
    return found;
  }

  function parse(source) {
    const top = { tag: '', args: {}, children: [] };
    const stack = [top];
    const addText = (text) => {
      const siblings = stack.at(-1).children;
      if (typeof siblings.at(-1) === 'string') siblings[siblings.length - 1] += text;
      else siblings.push(text);
    };
    for (let i = 0; i < source.length; i++) {
      if (source[i] === '\\' && i + 1 < source.length) { addText(source[++i]); continue; }
      const match = source[i] === '[' && /^\[(\/?)([a-z]+)((?:[=\s](?:\\.|[^\[\]\\])*)?)\]/i.exec(source.slice(i, i + 6000));
      const tag = match && match[2].toLowerCase();
      if (!match || !KNOWN.has(tag)) { addText(source[i]); continue; }
      i += match[0].length - 1;
      if (!match[1]) {
        const node = { tag, args: readArguments(match[3]), children: [] };
        stack.at(-1).children.push(node);
        stack.push(node);
      } else {
        const open = stack.findLastIndex((node) => node.tag === tag);
        if (open > 0) stack.length = open; // a closing tag with no opening one is ignored
      }
    }
    return top.children;
  }

  const plain = (nodes) => nodes.map((node) => (typeof node === 'string' ? node : plain(node.children))).join('');

  // ---------- Links ----------

  const STEAM_HOSTS = new Set(['steamcommunity.com', 'store.steampowered.com', 'help.steampowered.com', 'support.steampowered.com']);
  const webAddress = (text) => {
    const url = attempt(() => new URL(text));
    return url && (url.protocol === 'https:' || url.protocol === 'http:') ? url : null;
  };
  // links that leave Steam go through Steam's own "are you sure" page, as they do in Steam's chat
  function openLink(url) {
    const address = STEAM_HOSTS.has(url.hostname) ? url.href : `https://steamcommunity.com/linkfilter/?u=${encodeURIComponent(url.href)}`;
    attempt(() => ui().OpenURLInBrowser(address, context()));
  }
  function link(address, cls, ...content) {
    const url = webAddress(address);
    if (!url) return el('span', '', address);
    const node = button(`pane-link ${cls}`, undefined, '', () => openLink(url));
    node.title = url.href;
    node.append(...(content.length ? content : [address]));
    return node;
  }

  // ---------- Turning a message into something on screen ----------

  const CDN = 'https://community.steamstatic.com/economy/';
  const picture = (src, cls, alt) => {
    const image = el('img', cls);
    image.alt = alt;
    image.addEventListener('load', stayAtBottom);
    image.addEventListener('error', () => { image.replaceWith(alt); stayAtBottom(); });
    image.src = src;
    return image;
  };
  // pictures load by themselves only from Steam's own servers; anything else stays a link
  const fromSteam = (url) => url?.protocol === 'https:' && /(^|\.)(steamstatic\.com|steamusercontent\.com|steampowered\.com|steamcommunity\.com|steamuserimages-a\.akamaihd\.net)$/.test(url.hostname);

  const INVITES = { gameinvite: 'Game invite', lobbyinvite: 'Game invite', invite: 'Chat invite', inviteurl: 'Chat invite', tradeoffer: 'Trade offer',
    broadcastinvite: 'Invite to watch', broadcastviewrequest: 'Asked to watch you play', playtestinvite: 'Playtest invite' };

  function drawNodes(nodes, message, large) {
    const filter = (text) => attempt(() => ui().ChatStore.TextFilterStore.FilterText(message.unAccountID, text), text);
    return nodes.map((node) => {
      if (typeof node === 'string') return filter(node);
      const { tag, args, children } = node;
      const inside = () => drawNodes(children, message, false);
      const text = plain(children);
      const address = args[''] ?? args.url ?? args.src ?? (webAddress(text) ? text : '');
      switch (tag) {
        case 'emoticon': return picture(`${CDN}${large ? 'emoticonlarge' : 'emoticon'}/${encodeURIComponent(text)}`, 'pane-emoticon', `:${text}:`);
        case 'sticker': return picture(`${CDN}sticker/${encodeURIComponent(args.type ?? '')}`, 'pane-sticker', 'Sticker');
        case 'img': {
          const shown = webAddress(args.thumbnail_src ?? args.src ?? text);
          const full = args.src ?? text;
          if (attempt(() => ui().SettingsStore.FriendsSettings.bDisableEmbedInlining) || !fromSteam(shown)) return link(full, '');
          const image = picture(shown.href, 'pane-picture', args.title || 'Picture');
          if (args.width > 0 && args.height > 0) image.style.aspectRatio = `${Number(args.width)} / ${Number(args.height)}`;
          // a picture opens in a window of its own. Anything else that's sent (files, links) goes where it always did
          const open = () => attempt(() => steam.__paneTabs.showPicture(full, args.title || 'Picture', image.naturalWidth || Number(args.width), image.naturalHeight || Number(args.height)));
          if (!fromSteam(webAddress(full)) || !attempt(() => steam.__paneTabs.showPicture)) return link(full, 'pane-picture-link', image);
          const wrap = button('pane-picture-link', undefined, 'Open the picture', open);
          wrap.append(image);
          return wrap;
        }
        case 'og': case 'oembed': {
          const card = link(address, 'pane-card');
          if (args.title && card.tagName === 'BUTTON') card.replaceChildren(el('b', '', filter(args.title)), el('span', '', webAddress(address).hostname));
          return card;
        }
        case 'url': return link(address, '', ...(text ? inside() : []));
        case 'youtube': case 'video': case 'tweet': case 'publishedfile': case 'tradeofferlink': case 'steamstore': case 'econitem':
          return address ? link(address, '') : inChatWindow('Something Pane can’t show');
        case 'spoiler': {
          const cover = button('pane-spoiler', undefined, '', () => cover.classList.add('shown'));
          cover.append(...inside());
          return cover;
        }
        case 'quote': case 'pre': case 'code': {
          const box = el(tag === 'quote' ? 'blockquote' : tag);
          box.append(...inside());
          return box;
        }
        case 'mention': return el('span', `pane-mention${/^(online|all|here)$/.test(args['']) || Number(args['']) === attempt(() => current.chat.self.accountid) ? ' me' : ''}`, filter(text));
        case 'plusone': return '+1';
        case 'flip': return `Flipped a coin: ${args.result ?? text}`;
        case 'random': return `Rolled ${args.result ?? text} (${args.min ?? 1} to ${args.max ?? 100})`;
        case 'roomeffect': return `Sent a ${args.type ?? 'chat'} effect`;
        case 'broadcast': return inChatWindow('Broadcast');
        default:
          if (INVITES[tag]) return inChatWindow(INVITES[tag]);
          return el('span', '', filter(text));
      }
    }).flat();
  }
  const inChatWindow = (label) => {
    const node = button('pane-card', undefined, '', popOut);
    node.append(el('b', '', label), el('span', '', 'Open in Steam’s chat window'));
    return node;
  };

  const LARGE = new Set(['emoticon', 'sticker', 'og', 'oembed', 'gameinvite', 'lobbyinvite', 'invite', 'inviteurl', 'tradeoffer', 'broadcastinvite', 'broadcastviewrequest', 'playtestinvite']);
  const PROBLEMS = { 2: 'Not sent. You need to be friends to message them.', 4: 'Not sent. You’re sending messages too quickly.' };

  // ---------- Groups: who's talking, and what happened ----------

  const player = (id) => { const one = attempt(() => ui().FriendStore.GetPlayer(id)); if (one && one.is_ready === false) attempt(() => one.LoadIfNecessary()); return one; };
  const called = (id) => attempt(() => player(id).display_name) || 'Someone';
  const PERSON = 'M12 12.200a4.300 4.300 0 100-8.600 4.300 4.300 0 000 8.600zM3.800 20.400c0-4 3.700-6.400 8.200-6.400s8.200 2.400 8.200 6.400z';
  const PEOPLE = 'M8.700 11.700a3.700 3.700 0 100-7.400 3.700 3.700 0 000 7.400zM1.700 19.500c0-3.500 3.100-5.700 7-5.700s7 2.200 7 5.700zM16.300 11.400a3.100 3.100 0 100-6.200c-.5 0-1 .1-1.400.3a5.600 5.600 0 010 5.600c.4.200.9.300 1.400.300zM17.500 19.500h4.900c0-3-2.500-5-5.700-5-.5 0-1 .1-1.400.2 1.400 1.200 2.200 2.900 2.200 4.800z';
  function drawn(d) { // stands in for a missing picture
    const blank = el('span', 'pane-blank'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); path.setAttribute('d', d); svg.append(path); blank.append(svg);
    return blank;
  }
  function avatar(id) {
    const src = attempt(() => player(id).persona.avatar_url_medium, '');
    if (!src) return drawn(PERSON);
    const image = el('img'); image.alt = ''; image.onerror = () => image.replaceWith(drawn(PERSON)); image.src = src;
    return image;
  }
  function drawSender(id) {
    const from = el('span', 'pane-from', called(id)), picture = el('span', 'pane-sender');
    picture.append(avatar(id));
    return [picture, from];
  }
  function doubtful(id) {
    if (attempt(() => player(id).is_blocked)) return el('i', '', 'Message from someone you’ve blocked');
    return attempt(() => current.chat.BIsSenderSuspicious(id)) ? inChatWindow('Steam isn’t sure about this sender') : null; // Steam's window explains, and asks you
  }
  function news(message) { // someone joined, left, changed the name
    const by = called(message.unAccountID), about = called(message.unServerMsgParamAccountID), what = message.strServerMsgParam ?? '';
    const people = (did) => (what === '1' ? `Someone ${did}` : `${what} people ${did}`);
    switch (message.eServerMsgType) {
      case 1: return `${by} renamed the chat to ${what}`;
      case 2: return `${about} joined`;
      case 3: return `${about} left`;
      case 4: return `${by} removed ${about}`;
      case 5: return `${by} invited ${about}`;
      case 9: return what ? `${by} changed the tagline to ${what}` : `${by} removed the tagline`;
      case 10: return `${by} changed the picture`;
      case 11: return message.strServerMsgAppCustomLocalized || '';
      case 12: return people('joined');
      case 13: return people('left');
      case 14: return people(what === '1' ? 'was invited' : 'were invited');
      default: return '';
    }
  }

  function drawMessage(message, mine) {
    const row = el('div', `pane-message${mine ? ' mine' : ''}`);
    const time = new Date(message.rtTimestamp * 1000);
    row.title = time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    const nodes = parse(message.strMessage ?? '');
    const real = nodes.filter((node) => typeof node !== 'string' || node.trim());
    const bare = real.length > 0 && real.length <= 6 && real.every((node) => LARGE.has(node.tag) || (node.tag === 'img' && fromSteam(webAddress(node.args.thumbnail_src ?? node.args.src))));
    const key = message.UniqueKey();
    const bubble = el('div', bare ? 'pane-bare' : 'pane-bubble');
    const doubt = !mine && current.group && doubtful(message.unAccountID);
    if (message.eDeleteState === 2) bubble.append(el('i', '', 'Message deleted'));
    else if (doubt) bubble.append(doubt);
    else bubble.append(...drawNodes(bare ? real : nodes, message, bare));
    if (!mine && current.group) row.append(...drawSender(message.unAccountID));
    row.append(bubble);
    const reactions = (message.reactions ?? []).filter((r) => r.cReactors > 0);
    if (reactions.length) {
      const strip = el('div', 'pane-reactions');
      for (const r of reactions) {
        const chip = button(r.bUserReacted ? 'on' : '', undefined, `${r.strReaction.replace(/^:|:$/g, '')}${r.bUserReacted ? ', click to take yours back' : ', click to add yours'}`, () => react(key, r.eReactionType, r.strReaction));
        chip.append(picture(`${CDN}${r.eReactionType === 2 ? 'sticker' : 'emoticon'}/${encodeURIComponent(r.strReaction)}`, 'pane-emoticon', r.strReaction));
        if (r.cReactors > 1) chip.append(String(r.cReactors));
        strip.append(chip);
      }
      row.append(strip);
    }
    if (message.eDeleteState !== 2 && !message.eErrorSending && !doubt) {
      const add = button('pane-react', undefined, 'React', () => togglePicker(key, add));
      row.append(add);
    }
    if (message.eErrorSending) {
      const problem = el('div', 'pane-problem', PROBLEMS[message.eErrorSending] ?? 'Not sent.');
      problem.append(' ', button('', 'Try again', '', () => { attempt(() => current.chat.RetryFailedMessage(message)); update(); }));
      row.append(problem);
    }
    return row;
  }

  // ---------- The panel ----------

  const panel = el('section', 'pane-chat');
  const face = el('span', 'pane-face');
  const faceImage = el('img');
  faceImage.alt = '';
  face.append(faceImage);
  const who = el('span', 'pane-who');
  const name = el('span');
  const status = el('span');
  who.append(name, status);
  const voice = button('pane-icon pane-voice', undefined, 'Start a voice chat. It opens in its own window', () => attempt(() => (current.group && !current.chat.GetVoiceAllowed() ? popOut() : current.chat.ToggleVoiceChat()))); // a group's voice channels are in Steam's window
  const crowd = button('pane-icon pane-crowd', undefined, 'Who’s in this chat', () => { members.hidden = !members.hidden; crowd.setAttribute('aria-expanded', String(!members.hidden)); membersShown = ''; drawMembers(); });
  crowd.hidden = true;
  const out = button('pane-icon pane-out', undefined, 'Open in its own window', popOut);
  const shut = button('pane-icon pane-shut', undefined, 'Close chat', () => close());
  const head = el('header');
  head.append(face, who, crowd, voice, out, shut);
  const channels = el('nav', 'pane-channels');
  channels.setAttribute('aria-label', 'Channels'); channels.hidden = true;
  const members = el('div', 'pane-members'); members.hidden = true;

  const list = el('div', 'pane-messages');
  list.setAttribute('role', 'log');
  const notice = el('div', 'pane-notice');
  const scroller = el('div', 'pane-scroll');
  scroller.tabIndex = 0;
  scroller.append(notice, list);
  const typing = el('div', 'pane-typing');
  typing.setAttribute('aria-live', 'polite');
  const entry = el('textarea');
  entry.rows = 1;
  const smile = button('pane-icon pane-smile', undefined, 'Emoticons and stickers', () => togglePicker('', smile));
  const attach = button('pane-icon pane-attach', undefined, 'Send a picture or video', () => chooser.click());
  const chooser = el('input');
  chooser.type = 'file'; chooser.hidden = true; chooser.tabIndex = -1;
  chooser.accept = '.jpg,.jpeg,.png,.gif,.webp,.avif,.webm,.mpg,.mpeg,.mp4,.ogv'; // what Steam takes
  const compose = el('div', 'pane-compose');
  compose.append(entry, attach, smile, chooser);
  const upload = el('div', 'pane-upload');
  upload.hidden = true;
  const suggest = el('div', 'pane-suggest');
  suggest.hidden = true;
  const picker = el('div', 'pane-picker');
  picker.hidden = true;
  panel.append(head, channels, members, scroller, typing, upload, suggest, compose, picker);

  // ---------- Emoticons, stickers and reactions ----------

  const shelf = () => ui().ChatStore.EmoticonStore; // the ones you own
  const emoticonImage = (title, large) => picture(`${CDN}${large ? 'emoticonlarge' : 'emoticon'}/${encodeURIComponent(`:${title}:`)}`, 'pane-emoticon', `:${title}:`);
  const stickerImage = (title) => picture(`${CDN}sticker/${encodeURIComponent(title)}`, 'pane-sticker', title);

  function react(key, kind, what) {
    const message = attempt(() => Array.from(current.chat.chat_messages).find((m) => m.UniqueKey() === key));
    if (!message) return;
    const mine = (message.reactions ?? []).some((r) => r.strReaction === what && r.bUserReacted);
    attempt(() => current.chat.UpdateMessageReaction(message, kind, what, !mine).then(update, update)); // the same call Steam's own window makes
    update();
  }
  function insert(text) {
    const from = entry.selectionStart ?? entry.value.length, to = entry.selectionEnd ?? from;
    entry.focus({ preventScroll: true });
    entry.setRangeText(text, from, to, 'end');
    entry.dispatchEvent(new Event('input'));
  }

  let target = null, opener = null, kind = 'emoticons', shown = ''; // target: '' for what you're writing, or the message you're reacting to
  const find = el('input');
  find.type = 'text'; find.placeholder = 'Search'; find.setAttribute('aria-label', 'Search');
  const kinds = el('div', 'pane-kinds');
  const tabs = ['emoticons', 'stickers'].map((id) => button('', id === 'emoticons' ? 'Emoticons' : 'Stickers', '', () => { kind = id; shown = ''; drawPicker(); }));
  kinds.append(...tabs);
  const grid = el('div', 'pane-grid');
  picker.append(kinds, find, grid);
  find.addEventListener('input', () => { shown = ''; drawPicker(); });
  find.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); grid.querySelector('button')?.click(); } });

  function drawPicker() {
    if (picker.hidden) return;
    const stickers = kind === 'stickers';
    const all = Array.from(attempt(() => (stickers ? shelf().GetStickerList() : shelf().emoticon_list), [])); // asking for the list also makes Steam fetch it
    const recent = Array.from(attempt(() => (stickers ? shelf().recent_stickers : shelf().recent_emoticons), []));
    const ready = attempt(() => shelf().is_initialized);
    const looking = find.value.trim().toLowerCase().replace(/:/g, '');
    const now = JSON.stringify([kind, looking, all.length, recent.map((x) => x.name), ready]);
    if (now === shown) return;
    shown = now;
    tabs.forEach((tab, i) => { tab.classList.toggle('on', (i === 1) === stickers); tab.setAttribute('aria-pressed', String((i === 1) === stickers)); });
    const matches = (list) => list.filter(({ name: title }) => title.toLowerCase().includes(looking));
    const section = (title, list) => {
      if (!list.length) return [];
      const box = el('div', stickers ? 'pane-stickers' : 'pane-emoticons');
      for (const { name: item } of list.slice(0, 1000)) {
        const one = button('', undefined, stickers ? item : `:${item}:`, () => pick(item));
        const image = stickers ? stickerImage(item) : emoticonImage(item, true);
        image.loading = 'lazy';
        one.append(image);
        box.append(one);
      }
      return [el('h3', '', title), box];
    };
    const found = matches(all);
    const parts = looking ? section(found.length === 1 ? '1 match' : `${found.length} matches`, found) : [...section('Recent', recent.slice(0, stickers ? 8 : 16)), ...section('All', all)];
    grid.replaceChildren(...parts);
    if (!parts.length) grid.append(el('p', '', !ready ? 'Loading' : looking ? 'Nothing matches that.' : `You don’t have any ${kind} yet. They come from the Points Shop and trading cards.`));
  }
  function pick(item) {
    const stickers = kind === 'stickers';
    if (target) { react(target, stickers ? 2 : 1, stickers ? item : `:${item}:`); closePicker(); return; }
    if (!stickers) { insert(`:${item}:`); return; } // stays open, for more than one
    closePicker();
    atBottom = true;
    attempt(() => current.view.SendChatMessage(`/sticker ${item}`).then(() => shelf().TrackStickerUsage(item, Date.now() / 1000)));
    update();
    entry.focus({ preventScroll: true });
  }
  function togglePicker(forMessage, from) {
    if (!picker.hidden && target === forMessage) { closePicker(); return; }
    target = forMessage; opener = from; shown = '';
    picker.hidden = false;
    find.value = '';
    picker.style.bottom = `${panel.clientHeight - compose.offsetTop + 8}px`;
    picker.dataset.for = forMessage ? 'reaction' : 'message';
    list.querySelector('.reacting')?.classList.remove('reacting');
    if (forMessage) from.parentElement.classList.add('reacting');
    drawPicker();
    find.focus({ preventScroll: true });
  }
  function closePicker() {
    if (picker.hidden) return;
    picker.hidden = true; target = null;
    list.querySelector('.reacting')?.classList.remove('reacting');
    grid.replaceChildren();
  }
  const outside = (event) => { if (!picker.hidden && !picker.contains(event.target) && !opener?.contains(event.target)) closePicker(); };
  document.addEventListener('pointerdown', outside, true);

  // typing :ha offers the emoticons that match, as Steam's own window does
  let offers = [], offered = 0;
  function offer() {
    const before = entry.value.slice(0, entry.selectionStart ?? 0);
    const word = /(?:^|[\s:]):([a-z0-9_-]{2,})$/i.exec(before)?.[1];
    offers = word ? attempt(() => shelf().SearchEmoticons(word, 6, false), []) : [];
    const person = current?.group && /(?:^|\s)@([^\s@]*)$/.exec(before)?.[1].toLowerCase();
    if (typeof person === 'string') {
      const me = attempt(() => current.chat.self.accountid), all = everyone(), same = (name) => all.filter((one) => one.display_name === name).length > 1;
      const known = (one) => attempt(() => one.persona.m_strPlayerName) || one.display_name; // Steam matches the name they chose, not your nickname for them
      offers = all.filter((one) => one.accountid !== me && [one.display_name, known(one)].some((name) => name?.toLowerCase().includes(person))).slice(0, 6)
        .map((one) => ({ name: one.display_name, person: one.accountid, write: `@${known(one)}${same(one.display_name) ? `#${one.accountid.toString(36)}` : ''} ` }));
    }
    offered = 0;
    drawOffers();
  }
  function drawOffers() {
    suggest.hidden = !offers.length;
    suggest.replaceChildren(...offers.map((offer, i) => {
      const { name: item, person } = offer;
      const one = button(i === offered ? 'on' : '', undefined, '', () => take(offer));
      one.append(person ? avatar(person) : emoticonImage(item, false), el('span', '', item));
      return one;
    }));
  }
  function take({ name: item, write }) {
    const at = entry.selectionStart, start = entry.value.lastIndexOf(write ? '@' : ':', at - 1);
    entry.setSelectionRange(start, at);
    insert(write ?? `:${item}: `);
    offers = []; drawOffers();
  }

  // ---------- Pictures and videos ----------
  // Steam's chat does the sending. This shows what you picked, and how far along it is.

  let uploadShown = '', secret = false;
  const files = () => attempt(() => current.view.file_upload_manager.file_upload_props);
  const waiting = () => files()?.eUploadState === 1;
  function choose(file) {
    if (!file || !current || files()?.eUploadState === 2) return;
    secret = false;
    attempt(() => current.view.SetFileToUpload(file));
    entry.focus({ preventScroll: true });
    drawUpload();
  }
  async function sendFile() {
    const { view } = current;
    atBottom = true;
    try { await view.UploadFile(secret); } catch { /* Steam keeps the reason, and it's shown below */ }
    if (current?.view === view) update();
  }
  function drawUpload() {
    const props = files(), state = props?.eUploadState ?? 0;
    const now = JSON.stringify([state, props?.dataURL, state === 2 && Math.round(props.uploadProgress), props?.strErrorDescription, secret]);
    if (now === uploadShown) return;
    uploadShown = now;
    const busy = state === 2 || state === 7, failed = state >= 3 && state <= 5;
    upload.hidden = !(state === 1 || busy || failed);
    attach.disabled = busy;
    if (upload.hidden) { upload.replaceChildren(); return; }
    const clear = () => { attempt(() => current.view.file_upload_manager.Reset()); drawUpload(); entry.focus({ preventScroll: true }); };
    const title = props.displayFileName ?? props.file?.name ?? 'File';
    const words = el('div', 'pane-upload-words');
    words.append(el('b', '', failed ? 'Not sent' : title));
    if (state === 1) {
      const hide = button(secret ? 'on' : '', 'Hide as spoiler', '', () => { secret = !secret; drawUpload(); });
      hide.setAttribute('aria-pressed', String(secret));
      const go = button('pane-send', 'Send', '', () => send());
      const row = el('div'); row.append(go, hide); words.append(row);
    } else if (busy) {
      const bar = el('div', 'pane-bar'); bar.append(el('i')); bar.firstChild.style.width = `${props.uploadProgress || 0}%`; words.append(bar);
    } else {
      words.append(el('span', '', props.strErrorDescription || 'Something went wrong.'));
      if (state === 3 && props.file) words.append(button('', 'Try again', '', sendFile));
    }
    const parts = [words];
    if (props.dataURL && !failed) {
      const film = /^video\//.test(props.file?.type ?? '');
      const look = el(film ? 'video' : 'img'); look.src = props.dataURL; if (film) look.muted = true; else look.alt = '';
      parts.unshift(look);
    }
    if (!busy) parts.push(button('pane-icon pane-shut', undefined, 'Remove', clear));
    upload.replaceChildren(...parts);
    stayAtBottom();
  }
  chooser.addEventListener('change', () => { choose(chooser.files[0]); chooser.value = ''; });
  panel.addEventListener('dragover', (event) => { if (event.dataTransfer?.types.includes('Files')) { event.preventDefault(); event.stopPropagation(); panel.classList.add('dropping'); } });
  panel.addEventListener('dragleave', (event) => { if (!panel.contains(event.relatedTarget)) panel.classList.remove('dropping'); });
  panel.addEventListener('drop', (event) => {
    panel.classList.remove('dropping');
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault(); event.stopPropagation();
    choose(event.dataTransfer.files[0]);
  });

  let atBottom = true, loadingOlder = false, loadFailed = false, seen = '', oldest = null, rows = new Map();

  const toBottom = () => { scroller.scrollTop = scroller.scrollHeight; };
  function stayAtBottom() { if (atBottom) toBottom(); }

  function dayAndTime(seconds) {
    const date = new Date(seconds * 1000);
    const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
    if (days <= 0) return time;
    if (days === 1) return `Yesterday ${time}`;
    const options = { day: 'numeric', month: 'long' };
    if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
    return `${date.toLocaleDateString(undefined, options)}, ${time}`;
  }

  function drawMessages() {
    const { chat } = current;
    const messages = attempt(() => Array.from(chat.chat_messages), []);
    const me = attempt(() => chat.self.accountid);
    const people = new Map(), sender = (id) => { if (!people.has(id)) people.set(id, `${called(id)}\u0002${attempt(() => player(id).persona.avatar_url_medium, '')}\u0002${!!attempt(() => player(id).is_blocked)}${!!attempt(() => chat.BIsSenderSuspicious(id))}`); return people.get(id); };
    const signature = messages.map((m) => [m.UniqueKey(), m.strMessage, ...(current.group ? [m.BIsServerMessage?.() ? news(m) : m.unAccountID === me ? '' : sender(m.unAccountID)] : []), m.eErrorSending, m.eDeleteState, ...(m.reactions ?? []).map((r) => `${r.strReaction}${r.cReactors}${r.bUserReacted}`)].join('\u0001'));
    const all = JSON.stringify([signature, new Date().toDateString()]);
    if (all === seen) return;
    seen = all;

    const kept = new Map();
    const parts = [], fresh = [];
    const talking = rows.size > 0;
    let before = null;
    messages.forEach((message, i) => {
      const gap = before ? message.rtTimestamp - before.rtTimestamp : Infinity;
      if (gap > 1200) parts.push(el('time', '', dayAndTime(message.rtTimestamp)));
      const key = `${message.UniqueKey()}|${message.unAccountID}`;
      if (current.group && message.BIsServerMessage?.()) { // a line of its own, and whoever speaks next is named again
        const text = news(message);
        if (text) { parts.push(el('div', 'pane-news', text)); before = { rtTimestamp: message.rtTimestamp, unAccountID: -1 }; }
        return;
      }
      let row = rows.get(key);
      if (!row) fresh.push(key);
      if (!row || row.signature !== signature[i]) row = { signature: signature[i], node: drawMessage(message, message.unAccountID === me) };
      row.node.classList.toggle('follows', gap <= 300 && before?.unAccountID === message.unAccountID);
      kept.set(key, row);
      parts.push(row.node);
      before = message;
    });
    rows = kept;

    const first = messages.length ? messages[0].UniqueKey() : null;
    const addedAbove = oldest !== null && first !== oldest && !atBottom;
    const fromBottom = scroller.scrollHeight - scroller.scrollTop;
    list.replaceChildren(...parts);
    if (addedAbove) scroller.scrollTop = scroller.scrollHeight - fromBottom; // older messages arrived: stay on the same line
    oldest = first;
    stayAtBottom();
    // a new message pops up from where it was typed
    if (talking && !addedAbove && fresh.length <= 3 && !('paneStill' in root.dataset) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const key of fresh) {
        const node = kept.get(key).node, mine = node.classList.contains('mine');
        node.style.transformOrigin = mine ? '100% 100%' : '0 100%';
        node.animate([{ opacity: 0, scale: .82, translate: '0 14px' }, { opacity: 1, scale: 1, translate: '0 0' }], { duration: 340, easing: 'cubic-bezier(.25, 1.3, .4, 1)' });
      }
    }
  }

  function drawNotice() {
    const { chat } = current;
    const any = attempt(() => chat.chat_messages.length, 0) > 0;
    let text = '', retry = false;
    if (loadFailed) { text = 'Couldn’t load your messages.'; retry = true; }
    else if (!attempt(() => chat.m_bChatLogsLoaded, true)) text = 'You’re offline. Messages will load when Steam reconnects.';
    else if (!any && !attempt(() => chat.m_bReceivedChatLogs, true)) text = 'Loading messages';
    else if (!any) text = current.group ? 'No messages yet.' : `No messages with ${name.textContent} yet.`;
    if (notice.dataset.text === text) return;
    notice.dataset.text = text;
    notice.replaceChildren(text);
    if (retry) notice.append(' ', button('', 'Try again', '', () => load(true)));
  }

  const everyone = () => attempt(() => Array.from(current.group.memberList.member_list_unsorted).filter(Boolean), []);
  let headShown = '', channelsShown = '', membersShown = '';
  function drawGroupHead() {
    const { chat, group } = current;
    const label = attempt(() => group.name, '') || 'Group chat', total = attempt(() => group.memberCountTotal, 0), online = attempt(() => group.memberCountOnline, 0);
    const line = total ? `${total} ${total === 1 ? 'member' : 'members'}${attempt(() => group.readyToRender) && !attempt(() => group.BIsMemberListVirtualized()) ? `, ${online} online` : ''}` : 'Group chat';
    const src = attempt(() => group.avatar_url_medium, '').replace(/^.*\/_\w+\.jpg$/, ''); // no picture of its own
    const silent = attempt(() => group.readyToRender) && attempt(() => group.BCanChat()) === false;
    const now = JSON.stringify([label, src, silent]);
    if (now !== headShown) {
      headShown = now;
      name.textContent = label;
      panel.setAttribute('aria-label', `Group chat: ${label}`);
      entry.placeholder = silent ? 'You can’t write in this chat' : 'Message';
      entry.setAttribute('aria-label', `Message ${label}`);
      entry.disabled = silent;
      attach.hidden = smile.hidden = silent;
      face.replaceChildren(src ? faceImage : drawn(PEOPLE));
      if (src) faceImage.src = src;
    }
    if (status.textContent !== line) status.textContent = line;
    panel.dataset.state = 'group';
    crowd.hidden = false;
    voice.hidden = !attempt(() => chat.GetVoiceAllowed() || group.hasVoiceRoom);
    typing.textContent = '';
    drawChannels();
    drawMembers();
  }
  function drawChannels() {
    const { chat, group, tab } = current;
    const rooms = attempt(() => Array.from(group.textRoomList), []);
    const now = JSON.stringify(rooms.map((room) => [room.GetRoomID(), room.name, room === chat, room !== chat && !!attempt(() => room.has_unread_messages)]));
    if (now === channelsShown) return;
    channelsShown = now;
    channels.hidden = rooms.length < 2;
    channels.replaceChildren(...rooms.map((room) => {
      const one = button(`${room === chat ? 'on' : ''}${room !== chat && attempt(() => room.has_unread_messages) ? ' new' : ''}`, room.name, '', () => { attempt(() => tab.SelectChat(room.GetRoomID())); follow(); });
      if (room === chat) one.setAttribute('aria-current', 'true');
      return one;
    }));
    channels.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function drawMembers() {
    if (members.hidden || !current?.group) return;
    const RANK = { playing: 0, online: 1, away: 2, offline: 3 }, me = attempt(() => current.chat.self.accountid);
    const all = everyone().map((one) => {
      const p = one.persona, game = attempt(() => p.is_ingame) ? attempt(() => p.GetCurrentGameName(), '') : '';
      const state = !attempt(() => p.is_online) ? 'offline' : attempt(() => p.is_awayOrSnooze) ? 'away' : game ? 'playing' : 'online';
      return { id: one.accountid, name: one.display_name ?? '', friend: one.is_friend && one.accountid !== me, state, line: one.accountid === me ? 'You' : game || { offline: 'Offline', away: 'Away', online: 'Online' }[state], face: attempt(() => p.avatar_url_medium, '') };
    }).sort((a, b) => RANK[a.state] - RANK[b.state] || a.name.localeCompare(b.name)).slice(0, 200);
    const now = JSON.stringify(all);
    if (now === membersShown) return;
    membersShown = now;
    members.replaceChildren(...all.map((one) => {
      const open = () => attempt(() => ui().ShowFriendChatDialog(context(), one.id, true));
      const row = one.friend ? button('pane-member', undefined, `Message ${one.name}`, open) : el('div', 'pane-member');
      row.dataset.state = one.state;
      const mark = el('span', 'pane-face'), words = el('span', 'pane-who');
      mark.append(avatar(one.id)); words.append(el('span', '', one.name), el('span', '', one.line));
      row.append(mark, words);
      return row;
    }));
    if (!all.length) members.append(el('p', '', attempt(() => current.group.BIsMemberListVirtualized()) ? 'This group is too big to list here. Open it in its own window to see everyone.' : 'Loading'));
  }

  function drawHead() {
    if (current.group) { drawGroupHead(); return; }
    const friend = current.chat.chat_partner;
    const p = friend.persona;
    const label = attempt(() => friend.display_name, '');
    const game = p.is_ingame ? attempt(() => p.GetCurrentGameName(), '') : '';
    const state = !p.is_online ? 'offline' : attempt(() => p.is_awayOrSnooze) ? 'away' : game ? 'playing' : 'online';
    const line = game ? `Playing ${game}` : { offline: 'Offline', away: 'Away', online: 'Online', playing: 'In a game' }[state];
    const src = attempt(() => p.avatar_url_medium, '');
    if (name.textContent !== label) {
      name.textContent = label;
      panel.setAttribute('aria-label', `Chat with ${label}`);
      entry.placeholder = 'Message';
      entry.setAttribute('aria-label', `Message ${label}`);
    }
    if (status.textContent !== line) status.textContent = line;
    if (panel.dataset.state !== state) panel.dataset.state = state;
    if (faceImage.src !== src) faceImage.src = src;
    voice.hidden = !attempt(() => current.chat.BIsVoiceAllowed());
    const writing = attempt(() => current.chat.is_friend_typing) ? `${label} is typing` : '';
    if (typing.textContent !== writing) typing.textContent = writing;
  }

  async function load(again) {
    const { chat } = current;
    loadFailed = false;
    try { await (again ? chat.InternalLoadChatLogs(false) : chat.LoadChatLogs()); }
    catch { if (current?.chat === chat) loadFailed = true; }
    if (current?.chat === chat) update();
  }

  async function loadOlder() {
    const { chat } = current;
    if (loadingOlder || !attempt(() => chat.IsMoreHistoryAvailable())) return;
    loadingOlder = true;
    try { await chat.LoadMoreHistory(); } catch { /* scrolling up again tries again */ }
    loadingOlder = false;
    if (current?.chat === chat) update();
  }

  const friendsOff = () => attempt(() => ui().ParentalStore.BIsFriendsBlocked()) || attempt(() => ui().SettingsStore.IsSteamInTournamentMode());
  const groupNeedsWindow = (group) => !attempt(() => group.BIsCurrentUserAMember()) || !attempt(() => group.BIsValid()) || attempt(() => ui().ChatStore.VoiceChat.GetActiveChatRoomGroupID()) === group.GetGroupID();
  const needsSteamWindow = (chat) => !attempt(() => chat.chat_partner.is_friend) || attempt(() => chat.is_blocked_friend)
    || attempt(() => chat.GetShowNonFriendWarning()) || attempt(() => chat.BIsSenderSuspicious(chat.accountid_partner))
    || attempt(() => chat.BVoiceActive()) || attempt(() => chat.VoiceChatStore.BPartnerHasRequestedAndIsInOneOnOneChat(chat.accountid_partner));

  function update() {
    if (!current || document.hidden) return;
    if (friendsOff()) { close(); return; }
    if (current.group ? groupNeedsWindow(current.group) || attempt(() => current.tab.GetPopoverChatView()) : needsSteamWindow(current.chat)) { popOut(); return; }
    if (current.group) follow();
    const frame = document.querySelector('.sVA9AvgOey4-');
    if (frame && panel.parentElement !== frame) { frame.append(panel); stayAtBottom(); }
    drawHead();
    drawMessages();
    drawNotice();
    drawUpload();
    drawPicker();
    if (!loadFailed && !attempt(() => current.chat.m_bChatLogsLoaded, true) && attempt(() => ui().CMInterface.logged_on)) load(false);
  }

  function sizeEntry() {
    entry.style.height = 'auto';
    entry.style.height = `${Math.min(entry.scrollHeight, 132)}px`;
    stayAtBottom();
  }

  // ---------- Opening and closing ----------

  function open(chat, group = null) { // for a group, the channel is whichever one Steam picks
    if (current && (group ? current.group === group : current.chat === chat)) { entry.focus({ preventScroll: true }); return current.tab; }
    const store = ui().UIStore;
    const id = (group ?? chat).unique_id;
    // if Steam already has this chat in a window, move it here, with anything half-typed
    const inWindow = attempt(() => store.GetTabSetByUniqueID(store.GetPerContextChatData(context()), id));
    const tab = ui().CreateNewTabFromUniqueID(tabset, id, false, true);
    if (!tab) return null;
    if (group && !attempt(() => tab.GetActiveChatView())) { attempt(() => tab.OnTabClosed()); return null; }
    close(false);
    if (inWindow) {
      const old = attempt(() => inWindow.tab.GetChatView()) ?? inWindow.tab;
      const typed = attempt(() => old.text_entry, '');
      if (group) attempt(() => tab.SelectChat(old.chat.GetRoomID())); // the channel you were in
      if (typed) drafts.set(attempt(() => old.chat.unique_id) ?? id, typed);
      attempt(() => store.CloseTabByID(id, context()));
    }
    const view = group ? tab.GetActiveChatView() : tab;
    current = { chat: view.chat, view, tab, group };
    tabset.activeTab = tab;
    headShown = channelsShown = membersShown = '';
    face.replaceChildren(faceImage); entry.disabled = false; attach.hidden = smile.hidden = false;
    crowd.hidden = channels.hidden = members.hidden = true; crowd.setAttribute('aria-expanded', 'false');
    name.textContent = '';
    root.dataset.paneChat = group ? `g${group.GetGroupID()}` : id;
    show();
    return tab;
  }
  function show() { // a chat, or another channel of it
    const { chat, view, tab } = current;
    closePicker(); offers = []; drawOffers(); uploadShown = ''; secret = false;
    atBottom = true; loadFailed = false; loadingOlder = false; seen = ''; oldest = null; rows = new Map();
    delete notice.dataset.text;
    list.replaceChildren();
    entry.value = drafts.get(chat.unique_id) ?? '';
    view.text_entry = entry.value;
    attempt(() => tab.OnTabActivate()); // marks it read
    window.__pane?.drawFriends?.();
    load(false);
    update();
    sizeEntry();
    toBottom();
    entry.focus({ preventScroll: true });
  }
  function keepDraft() {
    if (entry.value.trim()) drafts.set(current.chat.unique_id, entry.value);
    else drafts.delete(current.chat.unique_id);
  }
  // Steam changed the channel, or you did
  function follow() {
    const view = attempt(() => current.tab.GetSelectedChatView());
    if (!view || view === current.view) return;
    keepDraft();
    Object.assign(current, { view, chat: view.chat });
    show();
  }

  function close(removePanel = true) {
    if (!current) return;
    closePicker();
    const { tab } = current;
    keepDraft();
    current = null;
    tabset.activeTab = undefined;
    attempt(() => tab.OnTabDeactivate());
    attempt(() => tab.OnTabClosed());
    if (removePanel) {
      panel.remove();
      delete root.dataset.paneChat;
      window.__pane?.drawFriends?.();
    }
  }

  function popOut() {
    if (!current) return;
    const { chat, group } = current;
    const typed = entry.value;
    entry.value = '';
    close();
    const tab = attempt(() => (group ? originalGroup.call(hooked, context(), group, true) : original.call(hooked, context(), chat, true)));
    if (group) attempt(() => tab.SelectChat(chat.GetRoomID()));
    if (typed) attempt(() => (group ? tab.GetChatView() : tab).AddPendingText(typed));
  }

  // ---------- Stepping in when Steam is about to open a chat ----------

  let hooked = null, original = null, originalGroup = null, aside = false;

  function dockable(where, chat, group) {
    if (aside || document.hidden || !document.querySelector('.sVA9AvgOey4-')) return false;
    if (!(group ? /^cg\d+$/ : /^f\d+$/).test(chat?.unique_id ?? '')) return false; // friends and groups, not broadcasts. A group's channels come here as their group
    if (getComputedStyle(root).getPropertyValue('--pane-chat-mode').trim() === 'window') return false; // the theme's Chats setting
    const main = context();
    if (where.m_nBrowserID !== main.m_nBrowserID || where.m_unPID !== main.m_unPID || where.m_eUIMode === 4) return false; // in-game overlay, Big Picture
    return !friendsOff() && !(group ? groupNeedsWindow(chat) : needsSteamWindow(chat));
  }

  function takeOver(where, chat, activate) {
    if (!dockable(where, chat)) return null;
    if (activate) {
      const view = open(chat);
      if (view && !document.hasFocus()) attempt(() => SteamClient.Window.BringToFront());
      return view && { view };
    }
    // A message arrived. Steam would open a window behind whatever you're doing.
    if (current?.chat === chat) return { view: current.view };
    const store = ui().UIStore;
    const openInWindow = attempt(() => store.GetTabSetByUniqueID(store.GetPerContextChatData(where), chat.unique_id));
    const gameRunning = attempt(() => store.GetAllBrowserContexts().length, 1) > 1; // let the in-game overlay have it
    if (openInWindow || gameRunning) return null;
    return { view: undefined }; // the friends list shows it as unread, and Steam still shows its pop-up
  }

  function takeGroup(where, group, activate) {
    if (!dockable(where, group, true)) return null;
    if (!activate) return current?.group === group ? current.tab : null;
    const tab = open(null, group);
    if (tab && !document.hasFocus()) attempt(() => SteamClient.Window.BringToFront());
    return tab;
  }

  function hook() {
    const store = attempt(() => ui().UIStore);
    if (!store || hooked === store) return;
    const steamsOwn = Object.getPrototypeOf(store).ShowAndOrActivateChat;
    if (typeof steamsOwn !== 'function') return;
    original = steamsOwn;
    hooked = store;
    store.ShowAndOrActivateChat = function (where, chat, activate) {
      const taken = attempt(() => takeOver(where, chat, activate));
      return taken ? taken.view : steamsOwn.call(this, where, chat, activate);
    };
    const steamsGroup = Object.getPrototypeOf(store).ShowAndOrActivateChatRoomGroup;
    if (typeof steamsGroup === 'function') {
      originalGroup = steamsGroup;
      store.ShowAndOrActivateChatRoomGroup = function (where, group, activate) {
        return attempt(() => takeGroup(where, group, activate)) ?? steamsGroup.call(this, where, group, activate);
      };
    }
    // a friend's chat that turns into a group does it in Steam's window
    const swap = Object.getPrototypeOf(store).ReplaceFriendChatWithGroup;
    if (typeof swap === 'function') store.ReplaceFriendChatWithGroup = function (...rest) { aside = true; try { return swap.apply(this, rest); } finally { aside = false; } };
    // Steam flashes a chat's window in the taskbar for new messages. With no window to flash, flash this one.
    const flash = Object.getPrototypeOf(store).FlashChatWindow;
    if (typeof flash !== 'function') return;
    store.FlashChatWindow = function (chat, on) {
      flash.call(this, chat, on);
      attempt(() => { if ((/^f\d+$/.test(chat.unique_id) || chat === current?.chat) && !this.GetAppContainerForChat(chat) && !(on && document.hasFocus())) SteamClient.Window.SetWindowFlashing(on); });
    };
  }

  // ---------- Your side of it ----------

  scroller.addEventListener('scroll', () => {
    atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 32;
    if (current) attempt(() => { if (current.view.is_scrolled_to_bottom !== atBottom) current.view.is_scrolled_to_bottom = atBottom; });
    if (current && scroller.scrollTop < 120) loadOlder();
  }, { passive: true });

  entry.addEventListener('input', () => {
    sizeEntry();
    if (!current) return;
    current.view.text_entry = entry.value;
    if (entry.value) attempt(() => current.chat.OnTyping());
    offer();
  });
  function send() {
    if (!current) return;
    if (waiting()) sendFile();
    if (!entry.value.trim()) return;
    const text = entry.value;
    entry.value = '';
    current.view.text_entry = '';
    atBottom = true;
    attempt(() => { current.view.is_scrolled_to_bottom = true; });
    attempt(() => current.view.SendChatMessage(text));
    offers = []; drawOffers(); closePicker();
    sizeEntry();
    update();
  }
  entry.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (offers.length) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) { event.preventDefault(); offered = (offered + step + offers.length) % offers.length; drawOffers(); return; }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) { event.preventDefault(); take(offers[offered]); return; }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); offers = []; drawOffers(); return; }
    }
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    send();
  });
  entry.addEventListener('paste', (event) => {
    const file = [...event.clipboardData?.files ?? []].find((item) => /^(image|video)\//.test(item.type));
    if (!file) return;
    event.preventDefault();
    choose(file);
  });
  panel.addEventListener('keydown', (event) => {
    event.stopPropagation(); // typing here shouldn't trigger Steam's shortcuts
    if (event.key !== 'Escape') return;
    if (picker.hidden) close();
    else { closePicker(); entry.focus({ preventScroll: true }); }
  });

  const onFocus = () => { if (current) attempt(() => current.tab.OnTabFocus()); };
  window.addEventListener('focus', onFocus);

  const safely = (fn) => () => { try { fn(); } catch (error) { console.warn('[Pane]', error); } };
  const timers = [setInterval(safely(hook), 1000), setInterval(safely(update), 250)];
  const resized = new ResizeObserver(stayAtBottom);
  resized.observe(scroller);
  safely(hook)();

  function stop() {
    timers.forEach(clearInterval);
    document.removeEventListener('pointerdown', outside, true);
    resized.disconnect();
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('pagehide', stop);
    close();
    if (hooked) attempt(() => { for (const one of ['ShowAndOrActivateChat', 'ShowAndOrActivateChatRoomGroup', 'ReplaceFriendChatWithGroup', 'FlashChatWindow']) delete hooked[one]; });
    hooked = null;
  }
  window.addEventListener('pagehide', stop); // hand chats back to Steam if this window goes away
  window.__paneChat = { stop };
})();
