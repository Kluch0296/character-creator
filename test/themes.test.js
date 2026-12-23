const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {createDOM, loadScript, flush, readConfig} = require('./fixtures/dom');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const second = {id: 'plain', title: 'Простая', stylesheet: 'theme-plain.css', themeColor: '#ffffff', image: (kind, id) => (kind === 'class' ? `img/plain-${id}.png` : null)};

async function start() {
  const dom = createDOM(), context = loadScript(dom, readConfig());
  await flush();
  return {dom, context, run: code => vm.runInContext(code, context)};
}

test('themes: the stained glass theme is the default and the only one offered', async () => {
  const {dom, run} = await start();
  assert.deepEqual(JSON.parse(run('JSON.stringify(Themes.list().map(theme => theme.id))')), ['glass']);
  assert.equal(run('Themes.current().title'), 'Витраж');
  assert.equal(run("Themes.image('class', 'wizard', 'img/wizard.png')"), 'img/glass-wizard.png');
  assert.equal(run("Themes.image('background', 'sage', undefined)"), undefined);
  assert.ok(dom.root.querySelector('.hero-window'), 'the hero window stands beside the first step');
  assert.ok(dom.root.querySelectorAll('.choice-card__image').every(image => image.src.startsWith('img/glass-')));
});

test('themes: a second theme can be registered and the screens follow it', async () => {
  const {dom, context, run} = await start();
  context.second = second;
  run('Themes.register(second)');
  assert.equal(run('Themes.current().id'), 'glass', 'registering does not switch');
  assert.equal(run("Themes.use('nothing')"), false);
  assert.equal(run("Themes.use('plain')"), true);
  run('renderPage()');
  assert.ok(dom.root.querySelectorAll('.choice-card__image').every(image => image.src.startsWith('img/plain-')));
  assert.ok(dom.root.querySelector('.hero-window') === null, 'a theme without a signature element draws none');
  assert.equal(run("Themes.image('race', 'elf', 'img/elf.png')"), 'img/elf.png', 'the config picture is the fallback');
  assert.throws(() => run('Themes.register(second)'), /already registered/);
  assert.throws(() => run("Themes.register({id: 'broken', title: 'x', stylesheet: 'x.css', themeColor: '#000'})"), /image/);
});

test('themes: switching sets data-theme, the theme colour and the stylesheet with its release mark', async () => {
  const {context, run} = await start();
  const attributes = {}, node = initial => ({getAttribute: () => initial, setAttribute(name, value) { attributes[name] = value; }});
  context.document.documentElement = node('');
  context.document.querySelector = selector => node(selector === '#theme-stylesheet' ? 'theme-glass.css?v=1.2.3' : '');
  context.second = second;
  run("Themes.register(second); Themes.use('plain')");
  assert.deepEqual(attributes, {'data-theme': 'plain', content: '#ffffff', href: 'theme-plain.css?v=1.2.3'});
});

test('themes: the page loads the theme with the same release mark and every class and race has its glass', () => {
  const page = read('index.html');
  assert.match(page, /<html lang="ru" data-theme="glass">/);
  const marks = new Set([...page.matchAll(/(?:href|src)="[\w-]+\.(?:css|js)\?v=([\d.]+)"/g)].map(match => match[1]));
  assert.equal(marks.size, 1);
  for (const name of ['themes.js', 'theme-glass.js', 'theme-glass.css']) assert.ok(page.includes(`"${name}?v=`), name);
  assert.equal([...read('theme-glass.css').matchAll(/url\('[^'\/]+\.woff2'\)/g)].length, 10, 'fonts sit at the top level');
  const images = [];
  const walk = value => {
    if (!value || typeof value !== 'object') return;
    if (value.image) images.push(value.image);
    Object.values(value).forEach(walk);
  };
  for (const name of ['config.json', 'config-2024.json']) walk(JSON.parse(read(name)));
  for (const image of images) assert.ok(fs.existsSync(path.join(root, image.replace('img/', 'img/glass-'))), image);
  for (const [, file] of read('theme-glass.css').matchAll(/url\('([^'\/]+\.woff2)'\)/g)) assert.ok(fs.existsSync(path.join(root, file)), file);
});

test('themes: the shared stylesheet keeps its colours in variables', () => {
  const rules = read('style.css').replace(/\r/g, '').replace(/:root \{[^}]*\}/, '').replace(/@media print \{[\s\S]*?\n\}/g, '');
  assert.deepEqual(rules.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g), null);
});

test('every class has a tall picture for the hero window', () => {
  for (const file of ['config.json', 'config-2024.json']) {
    const page = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')).pages.find(item => item.id === 'class');
    const images = [...new Set(JSON.stringify(page).match(/img\/[a-z-]+\.png/g))];
    assert.ok(images.length >= 12);
    for (const image of images) assert.ok(fs.existsSync(path.join(root, image.replace('img/', 'img/glass-tall-'))), image);
  }
  assert.ok(fs.existsSync(path.join(root, 'img/glass-tall-unknown.png')));
});
