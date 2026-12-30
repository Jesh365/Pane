// Pane — after a Steam update that renamed its parts, js/mend.js works out the new names and keeps them. While it has any, the
// other files don't run as they are: they're read here, the old names are changed for the new ones, and that's what runs.
const NAME = /(?<![\w-])-?[A-Za-z_][\w-]{7,}(?![\w-])/g;
export const names = () => { try { return JSON.parse(localStorage.getItem('pane-mend'))?.names ?? {}; } catch { return {}; } };
export const translate = (text, map = names()) => text.replace(NAME, (name) => (Object.hasOwn(map, name) ? map[name] : name));
// a script no longer knows where it came from, so that's written into it, and it mustn't ask for this a second time
export async function script(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${answer.status} ${url}`);
  const here = JSON.stringify(url);
  return `${translate(await answer.text()).replaceAll("import.meta.url.startsWith('http')", 'false').replaceAll('import.meta.url', here).replaceAll('document.currentScript?.src', here)}\n//# sourceURL=${url}?mended`;
}
let line = Promise.resolve(); // in the order they came
export function run(url) {
  const ready = script(url);
  line = line.then(async () => {
    const own = URL.createObjectURL(new Blob([await ready], { type: 'text/javascript' }));
    try { await import(own); } finally { URL.revokeObjectURL(own); }
  }).catch((error) => console.warn('[Pane]', error));
  return line;
}
