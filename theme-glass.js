// «Витраж»: stained glass. The hero is a gothic window whose medallions light up as the steps are completed.
(() => {
  const FRAME = 'img/glass-frame.png';
  // Step id → the medallion it lights. The class is the figure in the middle.
  const MEDALLIONS = { background: 'tower', abilities: 'dice', general: 'mirror', race: 'mask', mechanics: 'pack', proficiencies: 'keys' };

  let view = null;
  let furthest = 0;
  let litBefore = new Set();

  function picture(className, src) {
    const image = createElement('img', className);
    image.src = src;
    image.alt = '';
    image.width = 768;
    image.height = 1152;
    image.decoding = 'async';
    return image;
  }

  function buildWindow() {
    const root = createElement('figure', 'hero-window');
    const stage = createElement('div', 'hero-window__stage');
    stage.setAttribute('role', 'img');
    stage.appendChild(picture('hero-window__off', FRAME));
    const medallions = new Map();
    for (const [step, name] of Object.entries(MEDALLIONS)) {
      const piece = picture(`hero-window__piece hero-window__piece--${name}`, FRAME);
      stage.appendChild(piece);
      medallions.set(step, piece);
    }
    const full = picture('hero-window__full', FRAME);
    stage.appendChild(full);
    const figure = picture('hero-window__figure', 'img/glass-unknown.png');
    figure.width = 360;
    figure.height = 480;
    stage.appendChild(figure);
    const labels = new Map();
    for (const [step, name] of Object.entries(MEDALLIONS)) {
      const label = createElement('span', `hero-window__label hero-window__label--${name}`);
      label.setAttribute('aria-hidden', 'true');
      stage.appendChild(label);
      labels.set(step, label);
    }
    root.appendChild(stage);
    const caption = createElement('figcaption', 'hero-window__caption');
    root.appendChild(caption);
    return { root, stage, medallions, full, figure, labels, caption };
  }

  // state: {steps, reached, complete, classId, classImage, caption}. Without steps the hero is finished and the window is lit.
  function renderHeroWindow(container, state) {
    view = view || buildWindow();
    const complete = state.complete || !state.steps;
    if (!complete) {
      if (!state.classId && !state.reached) { furthest = 0; litBefore = new Set(); }
      furthest = Math.max(furthest, state.reached || 0);
    }
    const lit = new Set(state.classId ? ['class'] : []);
    for (const step of Object.keys(MEDALLIONS)) {
      const known = state.steps?.find(item => item.page.id === step);
      if (complete || (known && known.valid && known.index < furthest)) lit.add(step);
    }
    for (const [step, piece] of view.medallions) {
      toggleClass(piece, 'is-lit', lit.has(step));
      toggleClass(piece, 'is-new', lit.has(step) && !litBefore.has(step));
      const label = view.labels.get(step);
      const known = state.steps?.find(item => item.page.id === step);
      if (known) label.textContent = known.label;
      toggleClass(label, 'is-lit', lit.has(step));
      label.hidden = complete;
    }
    const whole = complete && lit.has('class');
    toggleClass(view.full, 'is-lit', whole);
    toggleClass(view.full, 'is-new', whole && !litBefore.has('whole'));
    const source = state.classImage ? Themes.image('class', state.classId, state.classImage) : 'img/glass-unknown.png';
    if (view.figure.getAttribute('src') !== source) {
      view.figure.setAttribute('src', source);
      // The arch is far narrower than the picture: the whole picture is shown across it, and the rest of the light is
      // glazed with its backdrop (the top left corner, which holds no figure), separated by lead lines.
      view.figure.style.backgroundImage = `var(--figure-leads), linear-gradient(var(--figure-shade), var(--figure-shade)), url("${source}")`;
    }
    toggleClass(view.figure, 'is-lit', lit.has('class'));
    toggleClass(view.figure, 'is-new', lit.has('class') && !litBefore.has('class'));
    view.caption.textContent = state.caption || 'Класс ещё не выбран';
    const count = lit.size - (lit.has('class') ? 1 : 0);
    view.stage.setAttribute('aria-label', `Витраж героя: горит ${count} из ${view.medallions.size} медальонов. ${view.caption.textContent}`);
    litBefore = whole ? new Set([...lit, 'whole']) : lit;
    container.appendChild(view.root);
    return view.root;
  }

  function renderEmblem(container, kind) {
    const emblem = picture('theme-emblem', kind === 'import' ? 'img/glass-party.png' : 'img/glass-unknown.png');
    emblem.width = 360;
    emblem.height = 480;
    emblem.loading = 'lazy';
    container.appendChild(emblem);
    return emblem;
  }

  Themes.register({
    id: 'glass',
    title: 'Витраж',
    stylesheet: 'theme-glass.css',
    themeColor: '#050506',
    // Pictures exist for every class and race of both editions; the file name repeats the config one.
    image: (kind, id, fallback) => ((kind === 'class' || kind === 'race') && fallback ? fallback.replace(/^img\/(?!glass-)/, 'img/glass-') : fallback),
    renderHeroWindow,
    renderEmblem
  });
})();
