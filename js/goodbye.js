// Pane — when you close or restart Steam, the goodbye plays (js/opening.js) first. Steam then closes as usual.
// It waits five seconds at the very most, and not at all if the window is hidden.
(() => {
  window.__paneGoodbye?.stop?.();
  const user = window.SteamClient?.User;
  if (!user?.StartShutdown) return;
  const original = { StartShutdown: user.StartShutdown, StartRestart: user.StartRestart };
  let leaving = false;
  function wrap(name) {
    const real = original[name];
    if (typeof real !== 'function') return;
    user[name] = (...args) => {
      const go = () => { leaving = false; return real.apply(user, args); };
      if (leaving) return undefined; // it's on its way
      if (!window.__paneOpening?.canLeave()) return go();
      leaving = true;
      try { window.__paneTabs.closeAll(); } catch { /* no other windows */ }
      let done = false;
      const once = () => { if (!done) { done = true; go(); } };
      setTimeout(once, 5000);
      Promise.resolve().then(() => window.__paneOpening.leave(name === 'StartRestart')).then(once, once);
      return undefined;
    };
  }
  wrap('StartShutdown');
  wrap('StartRestart');
  window.__paneGoodbye = { stop() { Object.assign(user, original); } };
})();
