// Theme registry. Screens ask the active theme for pictures and signature elements and never name a theme.
// A theme: {id, title, stylesheet, themeColor, image(kind, id, fallback), renderHeroWindow?(container, state), renderEmblem?(container, kind)}.
const Themes = (() => {
  const themes = new Map();
  let activeId = null;

  function apply() {
    const theme = themes.get(activeId);
    if (!theme || typeof document === 'undefined') return;
    document.documentElement?.setAttribute('data-theme', theme.id);
    document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content', theme.themeColor);
    const link = document.querySelector?.('#theme-stylesheet');
    if (!link) return;
    const [file, query] = String(link.getAttribute('href') || '').split('?');
    if (file !== theme.stylesheet) link.setAttribute('href', query ? `${theme.stylesheet}?${query}` : theme.stylesheet);
  }

  function register(theme) {
    for (const key of ['id', 'title', 'stylesheet', 'themeColor']) {
      if (!theme || typeof theme[key] !== 'string' || !theme[key]) throw new Error(`Theme needs a ${key}`);
    }
    if (typeof theme.image !== 'function') throw new Error('Theme needs image()');
    if (themes.has(theme.id)) throw new Error(`Theme ${theme.id} is already registered`);
    themes.set(theme.id, theme);
    // The first registered theme is the default.
    if (!activeId) { activeId = theme.id; apply(); }
    return theme;
  }

  function use(id) {
    if (!themes.has(id)) return false;
    activeId = id;
    apply();
    return true;
  }

  const current = () => themes.get(activeId) || null;
  // `fallback` is the picture named in the edition config; a theme without its own picture keeps it.
  const image = (kind, id, fallback) => current()?.image(kind, id, fallback) || fallback;
  const render = (slot, ...args) => (typeof current()?.[slot] === 'function' ? current()[slot](...args) : null);

  return { register, use, current, list: () => [...themes.values()], image, render };
})();
