'use strict';
// PHB 2024 character level 14: the choices of the level, multiclass to fourteen and journals saved before it.
// Expected numbers are written by hand from the PHB (5etools XPHB) tables, never from program output.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js'), {CLASSES, OPTIONS} = require('../classes-2024.js');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const words = s => s ? s.split(' ') : [], clone = x => JSON.parse(JSON.stringify(x));
// An orc soldier with every final ability 14 (+2), no armour and no shield, as in levelup-2024-7.test.js.
function hero(cls, extra = {}) {
  const c = create({class: cls, race: 'orc', background: 'soldier', abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14},
    ...(cls === 'cleric' ? {creation_order: 'protector'} : cls === 'druid' ? {creation_order: 'warden'} : cls === 'warlock' ? {creation_invocation: 'armor-of-shadows'} : {}), ...extra});
  return Object.assign(c, {creation_worn_armor: 'none', creation_shield_equipped: 'no'});
}
// `path` lists the class of every level. `subs` and `picks` are given per class and per class level.
function build(path, {subs = {}, picks = {}, extra} = {}) {
  let c = hero(path[0], extra);
  const count = {[path[0]]: 1};
  for (const cls of path.slice(1)) {
    const level = count[cls] = (count[cls] || 0) + 1;
    c = levelUp(c, cls, {picks: picks[`${cls} ${level}`] || {}, ...(level === 3 && subs[cls] ? {subclass: subs[cls]} : {})});
  }
  return c;
}
const solo = (cls, level, options = {}) => build(Array(level).fill(cls), {...options, subs: {[cls]: options.sub, ...options.subs}});
const asi = ids => Array.isArray(ids) ? {asi_mode: 'plus1x2', asi_ability: ids} : {asi_mode: 'plus2', asi_ability: ids};
const feat = (id, extra = {}) => ({asi_mode: 'feat', feat: id, ...extra});
// A fighter with the Ability Score Improvements of levels 4, 6 and 8.
const fighter = (four, six, eight, extra) => solo('fighter', 8, {sub: 'champion', picks: {'fighter 4': four, 'fighter 6': six, 'fighter 8': eight}, extra});
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const pools = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const names = s => s.extras.features.map(f => f.name);
const feature = (s, name) => s.extras.features.find(f => f.name === name)?.description;
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
const offered = (c, id, picks = {}) => { const p = draft(c); return groups(c, {...p, choices: {...p.choices, ...picks}}).find(g => g.id === id)?.options.map(o => o.value); };
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}

const path = (first, a, second, b) => [...Array(a).fill(first), ...Array(b).fill(second)];

test('2024 level 14: the fighter takes a feat or an improvement, and what is held is not offered again', () => {
  const picks = {'fighter 4': feat('alert'), 'fighter 6': feat('tough'), 'fighter 8': asi('strength'), 'fighter 12': asi('constitution')};
  const before = solo('fighter', 13, {sub: 'champion', picks});
  const offer = offered(before, 'feat', {asi_mode: 'feat'});
  assert.ok(offer.length > 5);
  for (const id of ['alert', 'tough']) assert.equal(offer.includes(id), false, id);
  const c = levelUp(before, 'fighter', {picks: asi(['dexterity', 'wisdom'])});
  sound(c, 'fighter 14');
  assert.equal(state(c).stats.abilities.dexterity - state(before).stats.abilities.dexterity, 1);
});

test('2024 level 14: the wizard prepares one more and writes two more spells, none above circle 7', () => {
  const before = solo('wizard', 13, {sub: 'abjurer'}), up = levelUp(before);
  const max = id => Math.max(...offered(before, id).filter(x => x !== 'none').map(x => S.SPELLS[x].level));
  assert.equal(max('book_add'), 7);
  const count = c => casting(state(c), 'wizard').prepared.length;
  assert.equal(count(up) - count(before), 1);
  const book = c => casting(state(c), 'wizard').spellbook.length;
  assert.equal(book(up) - book(before), 2);
});

test('2024 level 14: third casters prepare a tenth spell', () => {
  for (const [cls, sub] of [['fighter', 'eldritch-knight'], ['rogue', 'arcane-trickster']]) {
    const before = solo(cls, 13, {sub}), up = levelUp(before), x = casting(state(up), cls);
    assert.equal(x.preparedCount, 10, sub);
    assert.equal(x.prepared.length - casting(state(before), cls).prepared.length, 1, sub);
    assert.equal(new Set(x.prepared).size, x.prepared.length, sub);
  }
});

test('2024 level 14: multiclass slots and bonus follow the character level, features the class level', () => {
  const mixed = build(path('wizard', 7, 'cleric', 7), {subs: {wizard: 'evoker', cleric: 'life'}});
  sound(mixed, 'wizard 7 / cleric 7');
  const s = state(mixed);
  assert.equal(mixed.level, 14);
  assert.equal(s.stats.proficiencyBonus, 5);
  assert.deepEqual(clone(s.extras.spellcasting.slotTiers), {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1});
  assert.ok(!names(s).includes('Улучшенные Благословленные удары') && !names(s).includes('Перегрузка'));
  const top = levelUp(levelUp(mixed, 'wizard'), 'wizard');
  assert.equal(top.level, 16);
  const last = levelUp(levelUp(top, 'wizard'), 'wizard');
  assert.equal(last.level, 18);
  const nineteenth = levelUp(last, 'wizard');
  assert.equal(nineteenth.level, 19);
  const twentieth = levelUp(nineteenth, 'wizard');
  assert.equal(twentieth.level, 20);
  assert.throws(() => L.begin(twentieth, context(twentieth)));
  // Thirteen levels of one class and one of another: the fourteenth feature is not reached.
  const monk = build(path('monk', 13, 'rogue', 1), {subs: {monk: 'mercy'}});
  sound(monk, 'monk 13 / rogue 1');
  assert.ok(!names(state(monk)).includes('Дисциплина сохранения'));
  assert.equal(state(monk).proficiencies.savingThrows.length, 2);
  const bard = build(path('fighter', 1, 'bard', 13), {subs: {bard: 'lore'}});
  sound(bard, 'fighter 1 / bard 13');
  assert.ok(!names(state(bard)).includes('Непревзойдённый навык'));
});

test('2024 journals saved before level 14 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level9', 'ledger-2024-level12', 'ledger-2024-level13']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    let up = character;
    while (up.level < 14) up = levelUp(up);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
