'use strict';
// Old faults mended with character level 20: the doubled Extra Attack and what a sheet without the creator mark reads.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {levelUp, state, context, create} = require('./fixtures/level-2024.js');

const deps = {edition: '2024', config, rules: R, creation: C, levelup: L, spellIds: X.SPELL_IDS_2024, spellData: S.SPELLS};
const page = id => config.pages.find(p => p.id === id);
const abilities = {strength: 15, dexterity: 13, constitution: 14, intelligence: 13, wisdom: 13, charisma: 13};
const rep = (cls, n) => Array(n).fill(cls);
const ENTRY = {cleric: {creation_order: 'thaumaturge'}, druid: {creation_order: 'magician'}, warlock: {creation_invocation: 'armor-of-shadows'}};

// Levels in the order given; `at` = {character level: level up options}.
function build(start, order, at = {}, extra = {}) {
  let c = create({class: start, abilities, ...ENTRY[start], ...extra});
  for (const cls of order) c = levelUp(c, cls, at[c.level + 1] || {});
  return c;
}
// The hero read back from a sheet whose creator mark is gone.
function reread(c) {
  const {extras, stats} = state(c), race = page('race').options.find(o => o.value === c.race), classes = extras.classes;
  const labels = {class: classes.length > 1 ? classes.map(k => `${k.label} ${k.level}`).join(' / ') : classes[0].label, race: race.label,
    subrace: race.suboptions?.find(o => o.value === c.race_sub)?.label, background: page('background').options.find(o => o.value === c.background).label};
  const [wrapper] = X.buildLssExport(c, labels, stats, {...extras, labels: R.LABELS, edition: '2024'}), data = JSON.parse(wrapper.data);
  delete data.creatorSnapshot;
  const file = I.readLssFile(JSON.stringify([{...wrapper, data: JSON.stringify(data)}]), {edition: '2024'});
  return I.recognize(file.entries[0], deps).character;
}
// Follows the restore plan; a group the sheet cannot answer is answered as the hero had it.
function restored(c) {
  let next = reread(c);
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...plan} = I.buildRestorePlan(next, ctx, deps);
    const done = (next.advancement?.entries || []).filter(e => e.classId === plan.classId).length;
    const original = c.advancement.entries.filter(e => e.classId === plan.classId)[done].choices;
    const own = Object.fromEntries(Object.entries(original).filter(([id]) => !/^(?:asi_|feat)/.test(id)));
    const read = Object.fromEntries(Object.entries(plan.choices).filter(([id]) => /^(?:asi_|feat)/.test(id)));
    next = L.commit(next, {...plan, choices: {...own, ...read}}, ctx);
  }
  return next;
}
const view = c => { const s = state(c); return {abilities: s.stats.abilities, hp: s.stats.hp, ac: s.stats.ac, speed: s.stats.speed, features: s.extras.features.map(f => f.name).sort()}; };

test('without the mark an Epic Boon is found at the level it was taken, not at the last level of its class', () => {
  const boon = feat => ({picks: {asi_mode: 'feat', feat}});
  const cases = {
    'fighter 19 / cleric 1, boon before the last level': ['fighter', [...rep('fighter', 18), 'cleric'], {19: boon('boon-speed')}],
    'fighter 16 / wizard 4, two boons': ['fighter', [...rep('fighter', 14), ...rep('wizard', 3), 'fighter', 'wizard'], {19: boon('boon-speed'), 20: boon('boon-fortitude')}],
    'wizard 16 / fighter 4, two boons': ['wizard', [...rep('fighter', 3), ...rep('wizard', 14), 'fighter', 'wizard'], {19: boon('boon-speed'), 20: boon('boon-fortitude')}],
    'rogue 9 / fighter 11, boon at rogue 8': ['rogue', [...rep('rogue', 6), ...rep('fighter', 11), 'rogue', 'rogue'], {19: boon('boon-speed')}]
  };
  for (const [name, [start, order, at]] of Object.entries(cases)) {
    const hero = build(start, order, at);
    assert.deepEqual(view(restored(hero)), view(hero), name);
  }
});

const EXTRA = /дополнительн\S+ атак/i;
const extraLines = c => state(c).extras.features.filter(f => EXTRA.test(f.name));

test('Extra Attack of two classes is one line: the most attacks, with the cantrip of the College of Valor', () => {
  const classes = ['barbarian', 'fighter', 'monk', 'paladin', 'ranger'];
  const heroes = Object.fromEntries(classes.map(cls => [cls, build(cls, rep(cls, 4))]));
  const five = (c, cls) => { for (let n = 0; n < 5; n++) c = levelUp(c, cls); return c; };
  for (const first of classes) for (const second of classes) {
    if (first >= second) continue;
    const hero = five(heroes[first], second);
    assert.deepEqual(extraLines(hero).map(f => f.name), ['Дополнительная атака'], `${first} + ${second}`);
  }
  const valor = (c, levels, third = 3) => { for (let n = 1; n <= levels; n++) c = levelUp(c, 'bard', n === third ? {subclass: 'valor'} : {}); return c; };
  for (const [name, hero] of [['bard second', valor(heroes.barbarian, 6)], ['bard first', five(valor(create({class: 'bard', abilities}), 5, 2), 'ranger')]]) {
    assert.equal(extraLines(hero).length, 1, name);
    assert.match(extraLines(hero)[0].description, /дважды.*заговором/i, name);
  }
  const eleven = valor(build('fighter', rep('fighter', 10)), 6);
  assert.deepEqual(extraLines(eleven).map(f => f.name), ['Две дополнительные атаки']);
  assert.match(extraLines(eleven)[0].description, /трижды.*заговором/i);
});

test('without the mark armour and shield are read on a hero whose second class changes the Armour Class', () => {
  const hero = (cls, worn, held, second, more = {}) => build(cls, [cls, cls, ...rep(second, 3)], {},
    {...more, ...(worn ? {creation_worn_armor: worn} : {}), ...(held ? {creation_shield_equipped: held} : {})});
  for (const [cls, worn, held, second] of [['fighter', 'chain-mail', null, 'barbarian'], ['fighter', 'none', null, 'monk'], ['paladin', 'chain-mail', 'yes', 'monk'],
    ['cleric', 'chain-shirt', 'yes', 'barbarian'], ['rogue', 'leather', null, 'monk'], ['druid', 'leather', 'no', 'monk']]) {
    const original = hero(cls, worn, held, second), next = reread(original), name = `${cls} + ${second}: ${worn} ${held}`;
    assert.equal(next.creation_worn_armor, original.creation_worn_armor, name);
    if (held) assert.equal(next.creation_shield_equipped, held, name);
  }
  // Two answers with the same Armour Class and speed stay a question: nothing is guessed.
  assert.equal(reread(hero('cleric', 'none', 'yes', 'bard', {abilities: {...abilities, charisma: 14}})).creation_shield_equipped, undefined);
});

test('without the mark the terrain of the Land druid, the gift of the Fey Wanderer and subclass names written in full are read', () => {
  for (const [cls, subclass, picks] of [['druid', 'land', {land: 'polar'}], ['ranger', 'fey-wanderer', {fey_gift: 'horns'}], ['barbarian', 'wild-heart', {}], ['barbarian', 'world-tree', {}]]) {
    const hero = build(cls, rep(cls, 3), {3: {subclass, picks}});
    let next = reread(hero);
    const plans = [];
    while (next.level < hero.level) {
      const ctx = context(next), {lssHpInferred, step, ...plan} = I.buildRestorePlan(next, ctx, deps);
      plans.push(plan.choices);
      const original = hero.advancement.entries[plans.length - 1].choices;
      next = L.commit(next, {...plan, choices: original}, ctx);
    }
    const read = Object.assign({}, ...plans);
    assert.equal(read.subclass, subclass, subclass);
    for (const [id, value] of Object.entries(picks)) assert.equal(read[id], value, `${subclass}: ${id}`);
  }
});

test('without the mark a class kept for its boon is not restored early for the sake of an Expertise', () => {
  const boon = {19: {picks: {asi_mode: 'feat', feat: 'boon-speed'}}};
  for (const [start, second] of [['paladin', 'rogue'], ['fighter', 'rogue']]) {
    // The armour is one the sheet proves: otherwise it would stay a question.
    const worn = start === 'paladin' ? {creation_worn_armor: 'chain-mail', creation_shield_equipped: 'yes'} : {};
    const hero = build(start, [...rep(start, 6), ...rep(second, 11), start], boon, worn);
    assert.deepEqual(view(restored(hero)), view(hero), `${start} 8 / ${second} 11`);
  }
});

test('without the mark the Unarmored Defense of a third class is counted', () => {
  for (const [start, second] of [['warlock', 'ranger'], ['rogue', 'fighter']]) {
    const hero = build(start, [start, ...rep(second, 2), ...rep('monk', 2)], {}, {creation_worn_armor: 'none'});
    assert.notEqual(reread(hero).creation_worn_armor, 'leather', `${start} / ${second} / monk`);
  }
});

test('without the mark the Defense style of level 1 counts once in the armour class', () => {
  const scores = {strength: 13, dexterity: 14, constitution: 16, intelligence: 8, wisdom: 10, charisma: 12};
  const hero = worn => build('fighter', ['barbarian'], {}, {creation_style: 'defense', creation_equipment: 'b', creation_worn_armor: worn, abilities: scores});
  const studded = hero('studded-leather'), next = reread(studded);
  // Without armour the barbarian has the same armour class: the sheet proves neither, so the player is asked.
  assert.equal(state(studded).stats.ac, state(hero('none')).stats.ac);
  assert.equal(next.creation_style, 'defense');
  assert.equal(next.creation_worn_armor, undefined);
});
