// Guidance on a step, empty picker results and the room left for the fourth and fifth levels.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {createDOM, loadScript, flush, editionConfigs, pickEdition, buttonNamed} = require('./fixtures/dom.js');
const two = require('./fixtures/level-2024.js');

async function boot(edition = '2014') {
  const dom = createDOM(), context = loadScript(dom, editionConfigs);
  await flush();
  if (vm.runInContext('activeEdition().id', context) !== edition) await pickEdition(dom, edition);
  const run = code => vm.runInContext(code, context);
  const hero = async value => { context.saved = JSON.stringify(value); run('character = JSON.parse(saved); currentPageIndex = config.pages.length; renderPage()'); };
  return {dom, context, run, hero};
}

test('every missing item of a step is a button that leads to its field, and so is the action bar message', async () => {
  const {dom, run} = await boot();
  run("character = {level: 1, class: 'wizard', race: 'human', human_feature: 'human_stats', background: 'sage'}; currentPageIndex = config.pages.findIndex(page => page.id === 'mechanics'); renderPage()");
  const errors = JSON.parse(run('JSON.stringify(validateCurrentPage())'));
  assert.ok(errors.length > 1);
  dom.root.querySelector('.wizard-next').click();
  const jumps = dom.root.querySelectorAll('.validation-summary__jump');
  assert.deepEqual(jumps.map(node => node.textContent), errors.slice(0, 6).map(error => error.message));
  jumps[1].click();
  const field = dom.document.getElementById(`field-${errors[1].id}`);
  assert.ok(field.querySelectorAll('input, button, select').includes(dom.document.activeElement));
  dom.document.activeElement = null;
  dom.root.querySelector('.wizard-status__jump').click();
  assert.ok(dom.document.getElementById(`field-${errors[0].id}`).querySelectorAll('input, button, select').includes(dom.document.activeElement));
});

test('a picker search without matches says so and can be reset', async () => {
  const {dom, run} = await boot();
  run("character = {level: 1, class: 'wizard', race: 'human', human_feature: 'human_stats', background: 'sage'}; currentPageIndex = config.pages.findIndex(page => page.id === 'mechanics'); renderPage()");
  const group = dom.document.getElementById('field-creation_cantrips');
  const empty = group.querySelector('.picker-empty'), input = group.querySelector('input'), cards = group.querySelectorAll('.spell-card');
  assert.equal(empty.hidden, true);
  input.value = 'такого заклинания нет';
  input.dispatchEvent({type: 'input'});
  assert.equal(empty.hidden, false);
  assert.ok(cards.every(card => card.hidden));
  buttonNamed(empty, 'Сбросить фильтр').click();
  assert.equal(input.value, '');
  assert.equal(empty.hidden, true);
  assert.ok(cards.every(card => !card.hidden));
});

test('the level limit comes from the active engine and falls back to 3', async () => {
  const {dom, run, hero} = await boot('2024');
  let c = two.levelUp(two.create());
  c = two.levelUp(c);
  await hero(c);
  // assert.ok, not assert.equal(node, null): printing a fake DOM node in a failure message takes over a minute.
  assert.ok(buttonNamed(dom.root, 'Повысить до 4-го уровня'));
  run('activeLevelUp().maxLevel = 3; renderPage()');
  assert.ok(!buttonNamed(dom.root, 'Повысить до 4-го уровня'));
  assert.ok(dom.root.textContent.includes('до 3-го уровня включительно'));
  run('delete activeLevelUp().maxLevel; renderPage()');
  assert.ok(!buttonNamed(dom.root, 'Повысить до 4-го уровня'));
  assert.ok(dom.root.textContent.includes('до 3-го уровня включительно'));
});

test('the result of a 2014 hero names level feats, and a shrunken group keeps no surplus pick', async () => {
  const {dom, run, hero} = await boot();
  const one = require('./fixtures/characters.js');
  let c = one.create('fighter', null, {creation_style: 'superior-technique'});
  c = one.advance(c);
  c = one.advance(c, 'battle-master');
  await hero(c);
  buttonNamed(dom.root, 'Повысить до 4-го уровня').click();
  buttonNamed(dom.root, 'Далее →').click();
  buttonNamed(dom.root, 'Далее →').click();
  const pick = key => dom.root.querySelectorAll('button').find(node => node.getAttribute('data-focus-key') === key).click();
  pick('asi_mode:plus1x2');
  pick('asi_ability:strength');
  pick('asi_ability:dexterity');
  pick('asi_mode:plus2');
  assert.equal(run('character.pendingAdvancement.choices.asi_ability'), 'strength');
  const next = one.advance(c, null, {asi_mode: 'feat', feat: 'tough', versatility: 'maneuver', versatility_remove: c.creation_superior_maneuver});
  await hero(next);
  const rows = dom.root.querySelectorAll('.summary-item').map(node => node.textContent);
  assert.ok(rows.some(text => text.startsWith('Черты за уровни') && text.includes(run("activeCreation().FEATS.tough.label"))));
  const swapped = run('getCurrentChoiceValues().creation_superior_maneuver[0]');
  assert.notEqual(swapped, c.creation_superior_maneuver);
  assert.ok(rows.some(text => text.startsWith('Превосходная техника') && !text.includes(run(`activeLevelUp().label('${c.creation_superior_maneuver}')`))));
});

test('ability cards of a level-up show the current score and the score after the increase', async () => {
  const {dom, run, hero} = await boot('2024');
  await hero(two.create());
  const note = (id, value, mode) => run(`advancementAbilityNote({id: '${id}'}, {choices: ${mode ? `{asi_mode: '${mode}'}` : '{}'}}, '${value}')`);
  const strength = run('getDerivedCharacter().abilities.strength');
  assert.equal(note('asi_ability', 'strength', 'plus2'), `Сейчас ${strength} → станет ${Math.min(20, strength + 2)}`);
  assert.equal(note('asi_ability', 'strength', 'plus1x2'), `Сейчас ${strength} → станет ${strength + 1}`);
  assert.equal(note('asi_ability', 'strength'), `Сейчас ${strength}`);
  assert.equal(note('feat_ability', 'strength'), `Сейчас ${strength} → станет ${strength + 1}`);
  assert.equal(note('metamagic', 'strength'), '');
  run("globalThis.box = document.createElement('div'); advancementField(box, {id: 'asi_ability', label: 'Характеристика', count: 1, options: [{value: 'strength', label: 'Сила'}]}, {choices: {asi_mode: 'plus2'}}, getAdvancementContext())");
  assert.ok(dom && run('box.textContent').includes(`Сейчас ${strength} → станет`));
});

test('a new hero from the result screen asks first, and going back to editing scrolls up', async () => {
  const {dom, run, hero} = await boot('2024');
  await hero(two.create());
  const scrolls = [];
  dom.window.scrollTo = options => scrolls.push(options.top);
  dom.window.confirm = () => false;
  buttonNamed(dom.root, 'Создать нового героя').click();
  assert.equal(run('character.class'), 'fighter');
  buttonNamed(dom.root, '← Вернуться к редактированию').click();
  assert.deepEqual(scrolls, [0]);
});

test('a damaged draft is reported once instead of silently starting over', async () => {
  const dom = createDOM();
  dom.window.localStorage.setItem('dnd-character-draft-v2', '{not json');
  const context = loadScript(dom, editionConfigs);
  await flush();
  assert.match(dom.root.querySelector('.draft-damaged').textContent, /черновик повреждён/);
  vm.runInContext('renderPage()', context);
  assert.equal(dom.root.querySelector('.draft-damaged'), null);
});

test('blocked browser storage is not reported as a damaged draft', async () => {
  const dom = createDOM();
  dom.window.localStorage.getItem = () => { throw new Error('SecurityError'); };
  loadScript(dom, editionConfigs);
  await flush();
  assert.equal(dom.root.querySelector('.draft-damaged'), null);
  assert.ok(dom.root.textContent.includes('Выберите класс'));
});

test('arrow keys move between ability methods, and point buy keeps focus at a limit', async () => {
  const {dom, run} = await boot();
  run("character = {level: 1, class: 'fighter'}; currentPageIndex = config.pages.findIndex(page => page.id === 'abilities'); renderPage()");
  const method = value => dom.root.querySelector(`[data-focus-key="method-${value}"]`);
  method('standard').dispatchEvent({type: 'keydown', key: 'ArrowRight', preventDefault() {}});
  assert.equal(run('character.abilityMethod'), 'point_buy');
  assert.equal(dom.document.activeElement, method('point_buy'));
  for (let value = 8; value < 15; value++) dom.root.querySelector('[data-focus-key="plus-strength"]').click();
  assert.equal(dom.document.activeElement.getAttribute('data-focus-key'), 'minus-strength');
});

test('on a phone a later step opens at its heading instead of the sheet above it', async () => {
  const {dom, run} = await boot();
  run("character = {level: 1, class: 'fighter'}; currentPageIndex = 0; renderPage()");
  const scrolls = [];
  dom.window.matchMedia = query => ({matches: query === '(max-width: 640px)'});
  dom.window.scrollTo = options => scrolls.push(options.top);
  const create = dom.document.createElement.bind(dom.document);
  dom.document.createElement = tag => Object.assign(create(tag), {getBoundingClientRect: () => ({top: 500})});
  dom.root.querySelector('.wizard-next').click();
  assert.deepEqual(scrolls, [488]);
});
