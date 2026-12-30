// Pane — Steam keeps one hidden page behind all of its windows. The first window to open asks that page to run:
//   js/settings.js      passes on the theme's settings, so a change shows straight away
//   js/mend.js         repairs Pane after a Steam update that renames its parts
//   js/care.js         evening colours, slower PCs, and what to do when Steam changes
//   js/colour.js       the colour themes, and the soft backdrop made from a game's artwork
//   js/preview.js      the small Steam beside the settings, which shows what each one does
//   js/config.js       the window where you change settings and arrange a game's page
//   js/music.js         the start-up and closing sounds, and ambient music
//   js/effects.js       what comes out of the music button
//   js/opening.js       how Steam opens and closes
//   js/takeoff.js       Steam makes way for a game as it starts
//   js/achievements.js  the achievement pop-up
//   js/tabs.js          Settings and Millennium as tabs, and windows of their own
//   js/goodbye.js       the goodbye when Steam closes
//   js/glass.js, js/everywhere.js  the same look in every other window
// After that this does nothing.
(() => {
  let steam = window;
  try { while (steam.opener && steam.opener !== steam && steam.opener.document) steam = steam.opener; } catch { /* that's as far as it goes */ }
  if (!steam.g_PopupManager || steam.__paneStarted) return;
  steam.__paneStarted = true;
  const plain = document.querySelector('link[href*="options/windows-plain.css"]'); // "Steam's own" is chosen for its other windows
  const files = ['settings.js', 'parts.js', 'mend.js', 'care.js', 'colour.js', 'music.js', 'effects.js', 'opening.js', 'takeoff.js', 'achievements.js', 'search.js', 'preview.js', 'config.js', 'tabs.js', 'goodbye.js', ...(plain ? [] : ['glass.js', 'everywhere.js'])];
  const add = (fill) => { const script = steam.document.createElement('script'); script.async = false; fill(script); steam.document.head.append(script); }; // in this order
  if (window.localStorage?.getItem('pane-mend')) { // Steam's parts have new names, and js/mend.js found them
    import(new URL('mended.js', import.meta.url).href).then(async (mended) => {
      const texts = await Promise.all(files.map((file) => mended.script(new URL(file, import.meta.url).href).catch(() => '')));
      for (const text of texts) add((script) => { script.textContent = text; });
    });
    return;
  }
  for (const file of files) add((script) => { script.src = new URL(file, import.meta.url).href; });
})();
