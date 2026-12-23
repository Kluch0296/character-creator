// The wizard's own controls for choosing one value.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createDOM, loadScript, flush, editionConfigs} = require('./fixtures/dom.js');

async function boot(hero, page) {
  const dom = createDOM();
  // Opening a list measures the screen; the minimal DOM has no layout.
  const create = dom.document.createElement;
  dom.document.createElement = tag => Object.assign(create(tag), {
    getBoundingClientRect: () => ({top: 0, bottom: 40}), offsetHeight: 0, offsetTop: 0, clientHeight: 0, scrollTop: 0
  });
  dom.window.innerHeight = 800;
  const context = loadScript(dom, editionConfigs);
  await flush();
  const run = code => vm.runInContext(code, context);
  context.hero = JSON.stringify(hero);
  run(`character = JSON.parse(hero); currentPageIndex = config.pages.findIndex(page => page.id === '${page}'); renderPage()`);
  const press = (node, key) => {
    let prevented = false;
    node.dispatchEvent({type: 'keydown', key, preventDefault() { prevented = true; }, stopPropagation() {}});
    return prevented;
  };
  return {dom, run, press, id: value => dom.document.getElementById(value), read: code => JSON.parse(run(`JSON.stringify(${code})`))};
}

const halfElf = {level: 1, class: 'fighter', race: 'half-elf', background: 'sage', abilityMethod: 'manual', abilities: {strength: 12}};

test('no screen uses a system drop-down', () => {
  for (const file of ['script.js', 'wizard-ui.js', 'wizard-steps.js', 'levelup-ui.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), /createElement\('select'|<select/, file);
  }
});

test('ability bonuses: a click sets, a taken ability swaps the two slots, a second click clears', async () => {
  const {dom, id, read} = await boot(halfElf, 'abilities');
  const chip = (slot, value) => dom.root.querySelectorAll('.bonus-choice')[slot].querySelector(`[data-value="${value}"]`);
  assert.equal(chip(0, 'charisma'), null, 'the fixed bonus is not offered');
  chip(0, 'strength').click();
  assert.equal(chip(0, 'strength').getAttribute('aria-pressed'), 'true');
  assert.equal(dom.document.activeElement, id('bonus-slot_0'));
  chip(1, 'wisdom').click();
  chip(1, 'strength').click();
  assert.deepEqual(read('character.abilityBonusChoices'), {slot_0: 'wisdom', slot_1: 'strength'});
  chip(1, 'strength').click();
  assert.deepEqual(read('character.abilityBonusChoices'), {slot_0: 'wisdom'});
  chip(1, 'wisdom').click();
  assert.deepEqual(read('character.abilityBonusChoices'), {slot_1: 'wisdom'});
});

test('rolled abilities: the grid is driven by arrows and typing, and the value can be removed', async () => {
  const {dom, press, id, read} = await boot(halfElf, 'abilities');
  const button = id('ability-dexterity');
  press(button, 'Enter');
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  press(button, 'ArrowDown');
  press(button, 'ArrowRight');
  press(button, 'Enter');
  assert.equal(read('character.abilities').dexterity, 8);
  assert.equal(dom.document.activeElement, id('ability-dexterity'), 'focus returns to the rebuilt control');
  press(id('ability-wisdom'), '1');
  press(id('ability-wisdom'), '5');
  press(id('ability-wisdom'), 'Enter');
  assert.equal(read('character.abilities').wisdom, 15);
  id('ability-strength').click();
  id('ability-strength-list').querySelector('.picker__option--clear').click();
  assert.equal('strength' in read('character.abilities'), false);
});

test('a long list skips what is already taken, closes by Escape and leaves Tab alone', async () => {
  const {dom, press, id, read} = await boot(halfElf, 'proficiencies');
  const field = 'field-race:half-elf:0:0', button = id(field), list = id(`${field}-list`);
  button.click();
  const arcana = list.querySelector('[data-value="arcana"]');
  assert.equal(arcana.getAttribute('aria-disabled'), 'true');
  arcana.click();
  assert.equal(list.hidden, false, 'a taken skill cannot be picked');
  for (let step = 0; step < 4; step++) press(button, 'ArrowDown');
  assert.equal(list.querySelector('.is-active').getAttribute('data-value'), 'investigation');
  assert.equal(press(button, 'Escape'), true);
  assert.equal(list.hidden, true);
  assert.equal(press(button, 'Escape'), false, 'a closed list leaves Escape to the page');
  button.click();
  assert.equal(press(button, 'Tab'), false);
  assert.equal(list.hidden, true);
  button.click();
  list.querySelector('[data-value="investigation"]').click();
  assert.equal(read('character.proficiencyChoices')['race:half-elf:0:0'], 'investigation');
  assert.equal(dom.document.activeElement, id(field));
});
