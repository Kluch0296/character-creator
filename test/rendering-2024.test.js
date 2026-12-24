const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {createDOM, loadScript, flush, editionConfigs, pickEdition, lssFile, chooseLssFile} = require('./fixtures/dom.js');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), X = require('../lss-export.js'), config = require('../config-2024.json');
const {create, levelUp, state} = require('./fixtures/level-2024.js');

/* Drafts written by release 3.6.0 (its own interface code saved them to localStorage['dnd-character-draft-2024']);
   the wizard one stops at the ability scores. */
const DRAFTS_360 = {
  warlock: '{"version":3,"edition":"D&D 5e 2024","pageId":"result","character":{"level":1,"class":"warlock","race":"elf","background":"soldier","name":"Проверка","abilityMethod":"standard","race_sub":"drow","creation_invocation":"pact-of-the-blade","abilities":{"charisma":15,"constitution":14,"dexterity":13,"strength":12,"intelligence":10,"wisdom":8},"abilityBonusPlan":"three_ones","abilityBonusChoices":{"slot_0":"strength","slot_1":"dexterity","slot_2":"constitution"},"creation_pact_weapon":"club","creation_racial_spell_ability":"intelligence","creation_equipment":"a","creation_background_equipment":"a","creation_cantrips":["blade-ward","chill-touch"],"creation_prepared":["armor-of-agathys","arms-of-hadar"],"creation_worn_armor":"none","proficiencyChoices":{"race:elf:0:0":"insight","background:soldier:0:0":"dice","class:warlock:0:0":"arcana","class:warlock:0:1":"deception","creation:language:0":"common_sign","creation:language:1":"draconic"}}}',
  cleric: '{"version":3,"edition":"D&D 5e 2024","pageId":"result","character":{"level":1,"class":"cleric","race":"human","background":"acolyte","name":"Мира","abilityMethod":"standard","abilities":{"wisdom":15,"constitution":14,"strength":13,"dexterity":12,"intelligence":10,"charisma":8},"abilityBonusPlan":"three_ones","abilityBonusChoices":{"slot_0":"intelligence","slot_1":"wisdom","slot_2":"charisma"},"creation_order":"protector","creation_size":"medium","creation_human_feat":"alert","creation_background_magic_ability":"intelligence","creation_equipment":"a","creation_background_equipment":"a","creation_cantrips":["guidance","light","mending"],"creation_prepared":["bane","bless","command","create-or-destroy-water"],"creation_background_magic_cantrips":["resistance","sacred-flame"],"creation_background_magic_spell":"bane","creation_worn_armor":"none","creation_shield_equipped":"yes","proficiencyChoices":{"class:cleric:0:0":"history","class:cleric:0:1":"medicine","creation:language:0":"common_sign","creation:language:1":"draconic","race:human:0:0":"athletics"}}}',
  fighter: '{"version":3,"edition":"D&D 5e 2024","pageId":"result","character":{"level":1,"class":"fighter","race":"dwarf","background":"soldier","name":"Проверка","abilityMethod":"standard","abilities":{"strength":15,"constitution":14,"dexterity":13,"intelligence":12,"wisdom":10,"charisma":8},"abilityBonusPlan":"three_ones","abilityBonusChoices":{"slot_0":"strength","slot_1":"dexterity","slot_2":"constitution"},"creation_style":"archery","creation_weapon_mastery":["club","dagger","greatclub"],"creation_equipment":"a","creation_background_equipment":"a","creation_worn_armor":"none","proficiencyChoices":{"background:soldier:0:0":"dice","class:fighter:0:0":"acrobatics","class:fighter:0:1":"animal_handling","creation:language:0":"common_sign","creation:language:1":"draconic"}}}',
  wizard: '{"version":3,"edition":"D&D 5e 2024","pageId":"abilities","character":{"level":1,"class":"wizard","race":"gnome","background":"sage","name":"Проверка","abilityMethod":"standard","race_sub":"forest-gnome","abilities":{"intelligence":15,"constitution":14,"dexterity":13,"strength":12,"wisdom":10,"charisma":8},"abilityBonusPlan":"three_ones","abilityBonusChoices":{"slot_0":"constitution","slot_1":"intelligence","slot_2":"wisdom"},"creation_racial_spell_ability":"intelligence","creation_background_magic_ability":"intelligence","creation_equipment":"a","creation_background_equipment":"a","creation_cantrips":["acid-splash","blade-ward","chill-touch"],"creation_spellbook":["alarm","burning-hands","charm-person","chromatic-orb","color-spray","comprehend-languages"],"creation_prepared":["alarm","burning-hands","charm-person","chromatic-orb"],"creation_background_magic_cantrips":["dancing-lights","elementalism"],"creation_background_magic_spell":"alarm","proficiencyChoices":{"class:wizard:0:0":"insight","class:wizard:0:1":"investigation","creation:language:0":"common_sign","creation:language:1":"draconic"}}}'
};

const DRAFT_KEY = 'dnd-character-draft-2024';
const list = value => value === undefined || value === null || value === '' ? [] : [value].flat();
const evaluate = (context, code) => vm.runInContext(code, context);
const json = (context, code) => JSON.parse(evaluate(context, `JSON.stringify(${code})`));
// Screen text without the edition switch, which names both editions on purpose.
const screenText = node => String(node.className || '').split(' ').includes('edition-switch') ? '' : (node._textContent || '') + node.children.map(screenText).join(' ');
const WRONG_2024 = /undefined|NaN|\[object|5e14|[Рр]ас[ыуа](?![А-Яа-яё])|[Пп]одрас|опциональное правило|2014/;
const clean = (dom, where) => assert.doesNotMatch(screenText(dom.root), WRONG_2024, where);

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
// «Далее» through the remaining wizard pages; every page has to accept the hero.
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
async function createHero(app, overrides) {
  app.context.hero = create(overrides);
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
  assert.ok(dom.root.querySelector('.validation-summary') === null, dom.root.querySelector('.validation-summary')?.textContent);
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
const exported = context => {
  const out = json(context, 'getExportData()');
  return {out, data: JSON.parse(out[0].data)};
};
function assert2024Export(context, level) {
  const {out, data} = exported(context), text = JSON.stringify(out);
  assert.equal(out[0].edition, '2024');
  assert.equal(data.info.level.value, level);
  assert.doesNotMatch(text, /undefined|NaN/);
  for (const id of Object.values(X.SPELL_IDS)) assert.ok(!text.includes(id), `2014 card ${id}`);
  return data;
}

const PATHS = [
  {hero: {class: 'fighter'}, subclass: 'champion'},
  {hero: {class: 'warlock', race: 'elf', race_sub: 'drow', creation_invocation: 'pact-of-the-blade'}, subclass: 'fiend'},
  {hero: {class: 'wizard', race: 'gnome', background: 'sage'}, subclass: 'evoker'}
];
for (const {hero, subclass} of PATHS) test(`2024 screens: ${hero.class} is created and reaches level 20 (${subclass}) by clicking`, async () => {
  const app = await boot(), {dom, context} = app;
  await createHero(app, hero);
  levelByClicking(app);
  assert.ok(button(dom, 'Повысить до 3-го уровня'));
  levelByClicking(app, {picks: {subclass}});
  assert.equal(json(context, 'getCreationExtras().subclass.id'), subclass);
  assert2024Export(context, 3);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  levelByClicking(app);
  assert.equal(evaluate(context, 'character.level'), 20);
  assert.equal(json(context, 'getCreationExtras().subclass.id'), subclass);
  assert.ok(!button(dom, 'Повысить до 21-го уровня'));
  assert.ok(screenText(dom.root).includes('Герой достиг 20-го уровня — это предел персонажа, повышать дальше некуда.'));
  assert2024Export(context, 20);
  const reloaded = await boot(dom, null);
  assert.equal(evaluate(reloaded.context, 'activeEdition().id + character.level + getCreationExtras().subclass.id'), `202420${subclass}`);
});

test('2024 screens: a second class is taken from the class step and the third level returns to it or the first', async () => {
  const app = await boot(), {dom, context} = app;
  await createHero(app, {class: 'fighter', abilities: {strength: 15, wisdom: 14, dexterity: 13, constitution: 12, intelligence: 10, charisma: 8}, background: 'soldier'});
  click(dom, 'Повысить до 2-го уровня');
  assert.ok(screenText(dom.root).includes('обычное правило Книги игрока 2024'));
  const locked = dom.root.querySelector('[data-focus-key="advancement-class:bard"]');
  assert.equal(locked.disabled, true, 'Charisma 8 does not qualify');
  clickKey(dom, 'advancement-class:cleric');
  assert.equal(pending(context).classId, 'cleric');
  clean(dom, 'class step');
  finishLevel(app);
  assert.deepEqual(json(context, 'getCreationExtras().classes.map(k => [k.id, k.level])'), [['fighter', 1], ['cleric', 1]]);
  levelByClicking(app, {cls: 'cleric', picks: {}});
  assert.deepEqual(json(context, 'getCreationExtras().classes.map(k => [k.id, k.level])'), [['fighter', 1], ['cleric', 2]]);
  const data = assert2024Export(context, 3);
  assert.equal(data.info.charClass.value, 'Воин 1 / Жрец 2');
});

test('2024 screens: the result lists the weapon mastery of every class', async () => {
  const rows = dom => dom.root.querySelectorAll('.summary-item').map(node => screenText(node)).filter(text => text.startsWith('Оружейное мастерство'));
  const labels = ids => ids.map(id => C.WEAPONS[id].label).join(', ');
  const both = await boot();
  await createHero(both, {class: 'fighter', abilities: {strength: 15, dexterity: 14, constitution: 13, wisdom: 12, intelligence: 10, charisma: 8}, background: 'soldier'});
  const first = json(both.context, 'character.creation_weapon_mastery');
  assert.deepEqual(rows(both.dom), [`Оружейное мастерство ${labels(first)}`]);
  levelByClicking(both, {cls: 'rogue', picks: {'rogue:creation_weapon_mastery': ['handaxe', 'javelin']}});
  assert.deepEqual(rows(both.dom), [`Оружейное мастерство ${labels([...first, 'handaxe', 'javelin'])}`]);
  // The first class has no mastery of its own, so creation has no such choice.
  const second = await boot();
  await createHero(second, {class: 'wizard', abilities: {intelligence: 15, strength: 14, constitution: 13, dexterity: 12, wisdom: 10, charisma: 8}, background: 'sage'});
  assert.deepEqual(rows(second.dom), []);
  levelByClicking(second, {cls: 'fighter'});
  assert.deepEqual(rows(second.dom), [`Оружейное мастерство ${labels(json(second.context, "character.advancement.entries[0].choices['fighter:creation_weapon_mastery']"))}`]);
});

test('2024 screens: prefilled lists, «Не заменять», going back, reload in the middle and cancel', async () => {
  let app = await boot(), {dom, context} = app;
  await createHero(app, {class: 'bard', race: 'human', background: 'entertainer'});
  const committed = json(context, 'character');

  click(dom, 'Повысить до 2-го уровня');
  click(dom, 'Отменить повышение');
  assert.deepEqual(json(context, 'character'), committed);
  assert.ok(onResult(context));

  click(dom, 'Повысить до 2-го уровня');
  click(dom, 'Далее →');
  clickKey(dom, 'advancement-hp:roll');
  const input = dom.root.querySelector('#advancement-hp-roll');
  input.value = '7';
  input.dispatchEvent({type: 'input'});
  click(dom, 'Далее →');
  fillStep(app);
  click(dom, 'Далее →');
  // The swap groups rest on «Не заменять»; picking a removal opens the replacement, and going back to none closes it.
  const swap = groupsNow(context).find(group => /_remove$/.test(group.id) && dom.root.querySelector(`#field-${group.id}`));
  assert.ok(swap, 'a bard may swap on level-up');
  const add = swap.id.replace('_remove', '_add');
  assert.equal(pending(context).choices[swap.id], 'none');
  assert.equal(dom.root.querySelector(`[data-focus-key="${swap.id}:none"]`).getAttribute('aria-pressed'), 'true');
  assert.ok(dom.root.querySelector(`#field-${add}`) === null);
  clickKey(dom, `${swap.id}:${swap.options.find(option => option.value !== 'none').value}`);
  assert.ok(dom.root.querySelector(`#field-${add}`), 'the replacement is offered');
  clickKey(dom, `${swap.id}:none`);
  assert.ok(dom.root.querySelector(`#field-${add}`) === null);
  assert.equal(pending(context).choices[add], undefined);
  fillStep(app);

  click(dom, '← Назад');
  click(dom, '← Назад');
  assert.ok(screenText(dom.root).includes('шаг 2 из 5'));
  assert.equal(dom.root.querySelector('#advancement-hp-roll').value, 7);
  const draft = pending(context);
  app = await boot(dom, null); ({context} = app);
  assert.deepEqual(pending(context), draft, 'the pending level survives a reload');
  assert.ok(screenText(dom.root).includes('шаг 2 из 5'));
  finishLevel(app, {from: 1});
  assert.equal(json(context, 'character.advancement.entries[0].hp.value'), 7);
  assert2024Export(context, 2);
});

test('2024 screens: a prefilled prepared list can be changed and put back', async () => {
  const app = await boot(), {dom, context} = app;
  await createHero(app, {class: 'cleric', race: 'human', background: 'acolyte'});
  click(dom, 'Повысить до 2-го уровня');
  click(dom, 'Далее →'); click(dom, 'Далее →');
  fillStep(app);
  click(dom, 'Далее →');
  const prepared = groupsNow(context).find(group => group.id === 'prepared'), before = list(pending(context).choices.prepared);
  assert.equal(before.length, list(prepared.default).length);
  assert.ok(screenText(dom.root).includes('Отмечено то, что у героя есть сейчас'));
  assert.ok(button(dom, 'Вернуть прежний выбор') === null);
  clickKey(dom, `clear:prepared:${before[0]}`);
  assert.equal(list(pending(context).choices.prepared).length, before.length - 1);
  click(dom, 'Вернуть прежний выбор');
  assert.deepEqual(list(pending(context).choices.prepared), list(prepared.default));
  clickKey(dom, `clear:prepared:${before[0]}`);
  fillStep(app);
  finishLevel(app, {from: 3});
  assert2024Export(context, 2);
});

/* ---------- LSS through the interface ---------- */

const PAGE = id => config.pages.find(page => page.id === id);
// A sheet of our own export, made outside the interface.
function sheetText(hero, coins) {
  const {extras, stats} = state(hero), race = PAGE('race').options.find(o => o.value === hero.race), names = extras.classes.map(k => k.label);
  const labels = {class: names.length > 1 ? extras.classes.map(k => `${k.label} ${k.level}`).join(' / ') : names[0], race: race.label, subrace: race.suboptions?.find(o => o.value === hero.race_sub)?.label,
    background: PAGE('background').options.find(o => o.value === hero.background).label};
  const out = X.buildLssExport(hero, labels, stats, {...extras, labels: R.LABELS, edition: '2024'}), data = JSON.parse(out[0].data);
  data.coins = {gp: {value: coins}};
  data.hiddenName = 'Выдуманный Лист_000000000';
  out[0].data = JSON.stringify(data);
  return JSON.stringify(out);
}
// What the player completes after the import: only unanswered or invalid creation choices.
const COMPLETE_DRAFT = `(() => {
  const list = v => v === undefined || v === null || v === '' ? [] : [v].flat();
  for (let pass = 0; pass < 6; pass++) for (const g of activeCreation().getChoices(character, getCreationContext())) {
    const offered = g.options.map(o => o.value), have = list(character[g.id]).filter(v => offered.includes(v));
    if (have.length === g.count) continue;
    const next = [...have, ...offered.filter(v => !have.includes(v))].slice(0, g.count);
    character[g.id] = g.count === 1 ? next[0] : next;
  }
  for (let pass = 0; pass < 3; pass++) for (const slot of getResolvedProficiencies().slots) if (!character.proficiencyChoices[slot.id]) {
    const held = getResolvedProficiencies(), taken = slot.expertise ? held.expertise : [...held.skills, ...held.tools, ...held.languages];
    character.proficiencyChoices[slot.id] = slot.options.find(v => !taken.includes(v));
  }
})()`;
async function importSheet(app, text) {
  const {dom, context} = app;
  evaluate(context, 'currentPageIndex = 0; renderPage()');
  assert.ok(button(dom, 'Загрузить из LSS'));
  await chooseLssFile(dom, lssFile('sheet.json', text));
  assert.ok(dom.root.querySelector('.lss-import-review'), screenText(dom.root).slice(0, 500));
  clean(dom, 'import review');
  click(dom, 'Начать проверку');
  await flush();
  clean(dom, 'wizard after import');
  evaluate(context, COMPLETE_DRAFT);
  evaluate(context, 'currentPageIndex = config.pages.length; renderPage()');
  clean(dom, 'result after import');
}

test('2024 LSS in the interface: a level-1 sheet is imported, levelled and exported over itself', async () => {
  const app = await boot(), {dom, context} = app;
  await importSheet(app, sheetText(create({class: 'fighter'}), 41));
  assert.equal(evaluate(context, 'character.class + character.level'), 'fighter1');
  levelByClicking(app);
  const data = assert2024Export(context, 2);
  assert.equal(data.coins.gp.value, 41);
  assert.equal(data.hiddenName, 'Выдуманный Лист_000000000');
  assert.ok(dom.window.localStorage.getItem(`${DRAFT_KEY}:lss-original`));
  assert.equal(dom.window.localStorage.getItem('dnd-character-draft-v2:lss-original'), null);
});

test('2024 LSS in the interface: a level-2 sheet is restored by clicking, then reaches level 3', async () => {
  const app = await boot(), {dom, context} = app;
  await importSheet(app, sheetText(levelUp(create({class: 'warlock', race: 'elf', race_sub: 'drow', creation_invocation: 'pact-of-the-blade'})), 8));
  assert.equal(evaluate(context, 'character.lssImport.sourceLevel'), 2);
  assert.ok(button(dom, 'Скачать JSON для Long Story Short').disabled, 'nothing is exported before level 2 is restored');
  click(dom, 'Восстановить 2-й уровень из листа');
  await flush();
  assert.ok(screenText(dom.root).includes('Восстановление уровня из листа LSS: проверьте выборы.'));
  finishLevel(app);
  assert.equal(assert2024Export(context, 2).coins.gp.value, 8);
  levelByClicking(app, {picks: {subclass: 'fiend'}});
  const data = assert2024Export(context, 3);
  assert.equal(data.coins.gp.value, 8);
  assert.equal(data.info.charSubclass.value, evaluate(context, 'getCreationExtras().subclass.label'));
});

test('2024 LSS in the interface: switching editions keeps both heroes and both original sheets apart', async () => {
  const app = await boot(), {dom, context} = app;
  const store = key => dom.window.localStorage.getItem(key);
  await importSheet(app, sheetText(create({class: 'fighter'}), 55));
  const copy2024 = store(`${DRAFT_KEY}:lss-original`), hero2024 = json(context, 'character.class');
  await pickEdition(dom, '2014');
  assert.equal(evaluate(context, 'character.lssImport'), undefined);
  const native = fs.readFileSync(path.join(__dirname, 'fixtures/lss-native-barbarian-1.json'), 'utf8');
  evaluate(context, 'currentPageIndex = 0; renderPage()');
  await chooseLssFile(dom, lssFile('native.json', native));
  click(dom, 'Начать проверку');
  await flush();
  const copy2014 = store('dnd-character-draft-v2:lss-original'), hero2014 = json(context, 'character.class');
  assert.ok(copy2014 && copy2024 && copy2014 !== copy2024);
  assert.equal(store(`${DRAFT_KEY}:lss-original`), copy2024);

  evaluate(context, 'currentPageIndex = 0; renderPage()');
  await pickEdition(dom, '2024');
  assert.equal(json(context, 'character.class'), hero2024);
  assert.equal(assert2024Export(context, 1).coins.gp.value, 55);
  assert.equal(store('dnd-character-draft-v2:lss-original'), copy2014);
  await pickEdition(dom, '2014');
  assert.equal(json(context, 'character.class'), hero2014);
  assert.ok(evaluate(context, 'lssOriginalMatches()'));
  evaluate(context, 'restartWizard()');
  assert.equal(store('dnd-character-draft-v2:lss-original'), null);
  assert.equal(store(`${DRAFT_KEY}:lss-original`), copy2024);
  await pickEdition(dom, '2024');
  assert.equal(assert2024Export(context, 1).coins.gp.value, 55);
});

/* ---------- Saved by the previous release, and 2014 ---------- */

test('2024 drafts of release 3.6.0 open with the same hero and level up', async () => {
  for (const [name, saved] of Object.entries(DRAFTS_360)) {
    const dom = createDOM();
    dom.window.localStorage.setItem('dnd-character-edition', '2024');
    dom.window.localStorage.setItem(DRAFT_KEY, saved);
    const app = await boot(dom, null), {context} = app;
    assert.equal(evaluate(context, 'activeEdition().id'), '2024', name);
    const stored = JSON.parse(saved);
    assert.deepEqual(json(context, 'character'), stored.character, name);
    if (stored.pageId !== 'result') {
      assert.equal(evaluate(context, 'config.pages[currentPageIndex].id'), stored.pageId, name);
      evaluate(context, COMPLETE_DRAFT);
    }
    walkToResult(app);
    levelByClicking(app);
    levelByClicking(app);
    assert2024Export(context, 3);
  }
});

test('2014 screens keep their own wording', async () => {
  const app = await boot(createDOM(), '2014'), {dom, context} = app;
  assert.equal(evaluate(context, 'activeEdition().id'), '2014');
  evaluate(context, 'currentPageIndex = 1; renderPage()');
  assert.match(screenText(dom.root), /Выберите расу|Расы|расы/);
  assert.doesNotMatch(screenText(dom.root), /Книги игрока 2024|[Нн]аследие вида|Выберите вид/);
  const H = require('./fixtures/characters.js');
  context.hero = H.create('fighter', null, {abilities: {strength: 15, dexterity: 14, constitution: 13, intelligence: 13, wisdom: 12, charisma: 8}, abilityMethod: 'standard'});
  evaluate(context, 'character = JSON.parse(JSON.stringify(hero)); currentPageIndex = config.pages.length; renderPage()');
  click(dom, 'Повысить до 2-го уровня');
  assert.ok(screenText(dom.root).includes('опциональное правило'));
  assert.doesNotMatch(screenText(dom.root), /обычное правило|next\.dnd|undefined|NaN/);
  assert.ok(dom.root.querySelectorAll('a').some(link => String(link.href).includes('5e14.dnd.su')));
  assert.ok(!dom.root.querySelectorAll('a').some(link => String(link.href).includes('next.dnd.su')));
});

test('2024 LSS in the interface: the final screen names the spells without a card and what happens to the sheet\'s own cards', async () => {
  const app = await boot(), {dom, context} = app, note = 'В каталоге карточек LSS нет: ';
  const line = () => dom.root.querySelector('.result-source').querySelectorAll('p').map(p => p.textContent);
  await importSheet(app, sheetText(create({class: 'paladin', race: 'dwarf', background: 'soldier', creation_prepared: ['compelled-duel', 'wrathful-smite']}), 5));
  const texts = line();
  assert.ok(texts.some(t => t.startsWith(`${note}Вызов на дуэль, Гневная кара.`)), texts.join('\n'));
  assert.ok(texts.some(t => t.includes('в текстовом режиме')), texts.join('\n'));
  assert.ok(texts.some(t => t.startsWith('Мастер подставляет карточки')), texts.join('\n'));
  assert.equal(json(context, 'getExportData()')[0].spells.mode, 'text');
  // One card is enough: the hint about the text mode goes away, the list of missing cards stays.
  levelByClicking(app);
  assert.ok(line().some(t => t.startsWith(note)) && !line().some(t => t.includes('в текстовом режиме')), line().join('\n'));
  const [sheet] = json(context, 'getExportData()');
  assert.equal(sheet.spells.mode, 'cards');
  assert.ok(sheet.spells.prepared.includes(X.SPELL_IDS_2024['divine-smite']));
  evaluate(context, `lssOriginal.original.spells.prepared = ['${X.SPELL_IDS.bless}']; renderPage()`);
  assert.ok(line().some(t => t.includes('(в вашем листе: 1)')), line().join('\n'));
});
