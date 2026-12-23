'use strict';
// The whole circle in the real interface: a hero is made and levelled by clicking to level 5, the JSON goes back through «Загрузить из LSS»,
// every level is restored by clicking and the second export has to describe the same hero.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {createDOM, loadScript, flush, editionConfigs, pickEdition, lssFile, chooseLssFile} = require('./fixtures/dom.js');
const F14 = require('./fixtures/characters.js'), F24 = require('./fixtures/level-2024.js');
const config14 = require('../config.json');

const list = value => value === undefined || value === null || value === '' ? [] : [value].flat();
const evaluate = (context, code) => vm.runInContext(code, context);
const json = (context, code) => JSON.parse(evaluate(context, `JSON.stringify(${code})`));
// Screen text without the edition switch, which names both editions on purpose.
const screenText = node => String(node.className || '').split(' ').includes('edition-switch') ? '' : (node._textContent || '') + node.children.map(screenText).join(' ');
const clean = (dom, where) => assert.doesNotMatch(screenText(dom.root), /undefined|NaN|\[object/, where);

const button = (dom, text) => dom.root.querySelectorAll('button').find(node => node.textContent === text) || null;
function click(dom, text) {
  const node = button(dom, text);
  assert.ok(node, `no button «${text}»`);
  assert.ok(!node.disabled, `«${text}» is disabled`);
  node.click();
}
function clickKey(dom, key) {
  const node = dom.root.querySelector(`[data-focus-key="${key}"]`);
  assert.ok(node, `no control ${key}`);
  assert.ok(!node.disabled, `${key} is disabled`);
  node.click();
}
async function boot(dom = createDOM(), edition = '2024') {
  const context = loadScript(dom, editionConfigs);
  await flush();
  if (edition && evaluate(context, 'activeEdition().id') !== edition) await pickEdition(dom, edition);
  return {dom, context};
}
const onResult = context => evaluate(context, 'currentPageIndex === config.pages.length');
function walkToResult({dom, context}) {
  for (let guard = 0; guard < 12 && !onResult(context); guard++) {
    clean(dom, `wizard page ${evaluate(context, 'currentPageIndex')}`);
    const next = dom.root.querySelectorAll('button').find(node => (node.getAttribute('aria-label') || '').startsWith('Далее') || node.textContent === 'Создать карточку →');
    assert.ok(next, 'no next button');
    next.click();
    assert.equal(dom.root.querySelector('.validation-summary')?.textContent || '', '');
  }
  assert.ok(onResult(context));
  clean(dom, 'result');
}
async function createHero(app, hero) {
  app.context.hero = hero;
  evaluate(app.context, 'character = JSON.parse(JSON.stringify(hero)); currentPageIndex = 0; renderPage()');
  walkToResult(app);
}
const pending = context => json(context, 'character.pendingAdvancement');
const groupsNow = context => json(context, 'activeLevelUp().getChoices(character, character.pendingAdvancement, getAdvancementContext())');
// Clicks cards until every group drawn on the current step has its count; wanted = {groupId: value or values}.
function fillStep({dom, context}, wanted = {}) {
  for (let guard = 0; guard < 80; guard++) {
    const choices = pending(context).choices;
    const shown = groupsNow(context).filter(group => dom.root.querySelector(`#field-${group.id}`));
    const open = shown.find(group => list(choices[group.id]).length < group.count || !list(wanted[group.id]).every(value => list(choices[group.id]).includes(value)));
    if (!open) return shown;
    const chosen = list(choices[open.id]), want = list(wanted[open.id]).find(value => !chosen.includes(value));
    if (want !== undefined && chosen.length >= open.count && open.count > 1) { clickKey(dom, `clear:${open.id}:${chosen.find(value => !list(wanted[open.id]).includes(value))}`); continue; }
    const used = Object.values(choices).flatMap(list);
    const value = want ?? open.options.map(option => option.value).find(item => item !== 'none' && !used.includes(item))
      ?? open.options.map(option => option.value).find(item => item !== 'none' && !chosen.includes(item));
    clickKey(dom, `${open.id}:${value}`);
  }
  throw new Error('the step does not fill');
}
// From the step on screen to «Применить повышение»: steps are class, hit points, features, spells, review.
function finishLevel(app, {picks = {}, from = 0} = {}) {
  const {dom, context} = app, to = pending(context).to;
  for (let step = from; step < 4; step++) {
    assert.ok(screenText(dom.root).includes(`шаг ${step + 1} из 5`), `step ${step + 1}`);
    if (step >= 2) fillStep(app, picks);
    clean(dom, `level ${to}, step ${step + 1}`);
    click(dom, 'Далее →');
  }
  clean(dom, `level ${to}, review`);
  assert.equal(dom.root.querySelector('.validation-summary'), null, dom.root.querySelector('.validation-summary')?.textContent);
  click(dom, 'Применить повышение');
  assert.equal(evaluate(context, 'character.level'), to);
  assert.equal(evaluate(context, 'character.pendingAdvancement'), undefined);
  assert.deepEqual(json(context, 'activeLevelUp().inspect(character, getAdvancementContext()).errors'), []);
  clean(dom, `result at level ${to}`);
}
function levelByClicking(app, {cls, picks} = {}) {
  const level = evaluate(app.context, 'character.level || 1');
  click(app.dom, `Повысить до ${level + 1}-го уровня`);
  if (cls) clickKey(app.dom, `advancement-class:${cls}`);
  finishLevel(app, {picks});
}
const STANDARD = {strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8};
const scores = order => Object.fromEntries(order.split(' ').map((id, i) => [id, [15, 14, 13, 12, 10, 8][i]]));
const HEROES = [
  // [edition, name, creation hero, class of each level from the 2nd, picks by class level]
  ['2024', 'wizard', () => F24.create({class: 'wizard', race: 'gnome', background: 'sage'}), ['wizard', 'wizard', 'wizard', 'wizard'], {3: {subclass: 'evoker'}, 4: {asi_mode: 'feat', feat: 'fey-touched'}}],
  ['2024', 'paladin and sorcerer', () => F24.create({class: 'paladin', abilities: scores('strength charisma constitution wisdom dexterity intelligence')}), ['paladin', 'sorcerer', 'paladin', 'paladin'], {4: {asi_mode: 'plus2', asi_ability: 'constitution'}}],
  ['2014', 'wizard', () => F14.create('wizard', null, {abilities: scores('intelligence constitution dexterity wisdom strength charisma'), abilityMethod: 'standard'}), ['wizard', 'wizard', 'wizard', 'wizard'], {4: {asi_mode: 'plus2', asi_ability: 'constitution'}}],
  ['2014', 'fighter and rogue', () => F14.create('fighter', null, {abilities: STANDARD, abilityMethod: 'standard'}), ['fighter', 'rogue', 'fighter', 'fighter'], {4: {asi_mode: 'plus1x2', asi_ability: ['strength', 'constitution']}}]
];
const data = text => JSON.parse(JSON.parse(text)[0].data);
const download = context => evaluate(context, 'JSON.stringify(getExportData())');
// What the two sheets must agree on: all the mechanics and every line of the text.
const view = text => {
  const d = data(text), lines = key => d.text[key].value.data.content.map(p => p.content?.[0]?.text || '').filter(Boolean).sort();
  const {spells} = JSON.parse(text)[0];
  return {info: d.info, stats: d.stats, saves: d.saves, skills: d.skills, proficiency: d.proficiency, vitality: d.vitality, slots: d.spells, pact: d.spellsPact,
    weapons: d.weaponsList.map(({id, ...row}) => row), prof: lines('prof'), traits: lines('traits'), attacks: lines('attacks'), equipment: lines('equipment'),
    cards: Object.fromEntries(['prepared', 'book', 'slotless'].map(key => [key, [...spells[key]].sort()]))};
};

function levelTo5(app, path, picks) {
  const counts = {[evaluate(app.context, 'character.class')]: 1};
  for (const cls of path) {
    counts[cls] = (counts[cls] || 0) + 1;
    levelByClicking(app, {...(path.some(id => id !== path[0]) || cls !== evaluate(app.context, 'character.class') ? {cls} : {}), picks: picks[counts[cls]] || {}});
  }
}
async function importText(app, text) {
  evaluate(app.context, 'currentPageIndex = 0; renderPage()');
  await chooseLssFile(app.dom, lssFile('sheet.json', text));
  click(app.dom, 'Начать проверку');
  await flush();
}
function restoreAll(app) {
  for (let level = 2; level <= 5; level++) {
    click(app.dom, `Восстановить ${level}-й уровень из листа`);
    finishLevel(app);
  }
}

for (const [edition, name, hero, path, picks] of HEROES) test(`${edition} LSS circle: a level-5 ${name} comes back the same`, async () => {
  const first = await boot(createDOM(), edition);
  await createHero(first, hero());
  levelTo5(first, path, picks);
  const text = download(first.context), ledger = json(first.context, 'character.advancement');
  assert.equal(data(text).info.level.value, 5);
  assert.equal(data(text).proficiency, 3);

  const second = await boot(createDOM(), edition);
  await importText(second, text);
  assert.ok(onResult(second.context), 'the sheet answers every creation step');
  restoreAll(second);
  assert.deepEqual(json(second.context, 'character.advancement.entries.map(e => [e.classId, e.hp.value, e.choices])'), ledger.entries.map(e => [e.classId, e.hp.value, e.choices]));
  assert.deepEqual(view(download(second.context)), view(text));
});

test('2014 LSS circle: a level-1 fighter does not ask for the style and the equipment again', async () => {
  const first = await boot(createDOM(), '2014');
  await createHero(first, F14.create('fighter', null, {abilities: STANDARD, abilityMethod: 'standard'}));
  const text = download(first.context);
  const second = await boot(createDOM(), '2014');
  await importText(second, text);
  assert.ok(onResult(second.context));
  assert.deepEqual(view(download(second.context)), view(text));
});

// A sheet that lost the mark is read by its text: levels, increases and spells come from the lines, hit points from the total.
for (const [edition, name, hero, path, picks] of HEROES) test(`${edition} LSS text only: a level-5 ${name} is restored from the lines of the sheet`, async () => {
  const first = await boot(createDOM(), edition);
  await createHero(first, hero());
  levelTo5(first, path, picks);
  const out = JSON.parse(download(first.context)), bare = data(JSON.stringify(out));
  delete bare.creatorSnapshot;
  out[0].data = JSON.stringify(bare);
  const second = await boot(createDOM(), edition);
  await importText(second, JSON.stringify(out));
  const report = json(second.context, 'character.lssImport.report');
  assert.ok(!report.some(row => row.field === 'snapshot'));
  assert.ok(report.some(row => row.field === 'level_hp'));
  if (edition === '2014') {
    // 2014 sheets do not name the starting kit: the player chooses the rest of the creation again, as at level 1.
    assert.ok(!onResult(second.context));
    second.context.original = json(first.context, 'character');
    evaluate(second.context, "for (const [key, value] of Object.entries(original)) if (!['advancement', 'level', 'lssImport'].includes(key)) character[key] = JSON.parse(JSON.stringify(value)); renderPage()");
    walkToResult(second);
  }
  restoreAll(second);
  const before = view(JSON.stringify(out)), after = view(download(second.context));
  // Languages keep their set but not their order.
  for (const sheet of [before, after]) sheet.prof = sheet.prof.map(line => line.replace(/^(Языки: )(.*)$/, (all, head, names) => head + names.split(', ').sort().join(', ')));
  assert.deepEqual(after, before);
});
