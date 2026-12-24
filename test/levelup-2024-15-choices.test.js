'use strict';
// PHB 2024 character level 15: the eighth circle, Mystic Arcanum, new invocation and manoeuvres, multiclass and the old journals.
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

const path = (...parts) => parts.reduce((list, x, i) => i % 2 ? list : [...list, ...Array(parts[i + 1]).fill(x)], []);
const circle = (list, id) => list.filter(x => S.SPELLS[x]?.level === id);
const EIGHTH = Object.fromEntries(Object.entries(S.LISTS).map(([cls, rows]) => [cls, rows[8] || []]));

test('2024 circle 8: the spells of the Player\'s Handbook, their class lists and cards', () => {
  assert.equal(Object.values(S.SPELLS).filter(s => s.level === 8).length, 18);
  assert.deepEqual(Object.fromEntries(Object.entries(EIGHTH).map(([cls, ids]) => [cls, ids.length])), {bard: 6, cleric: 5, druid: 8, paladin: 0, ranger: 0, sorcerer: 6, warlock: 5, wizard: 13});
  for (const ids of Object.values(EIGHTH)) for (const id of ids) assert.equal(S.SPELLS[id].level, 8, id);
});

test('2024 level 15: the eighth circle opens to full casters only', () => {
  for (const [cls, sub, group] of [['bard', 'lore', 'learn'], ['cleric', 'life', 'prepared'], ['druid', 'land', 'prepared'], ['sorcerer', 'draconic', 'learn'], ['wizard', 'evoker', 'book_add']]) {
    const before = solo(cls, 14, {sub}), ids = offered(before, group), c = levelUp(before);
    assert.ok(circle(ids, 8).length, cls);
    assert.equal(ids.filter(id => S.SPELLS[id].level > 8).length, 0, cls);
    sound(c, cls);
    assert.equal(casting(state(c), cls).slotTiers[8], 1, cls);
  }
  for (const [cls, sub, max] of [['paladin', 'devotion', 4], ['ranger', 'hunter', 4], ['warlock', 'fiend', 5], ['fighter', 'eldritch-knight', 3], ['rogue', 'arcane-trickster', 3]]) {
    const s = state(levelUp(solo(cls, 14, {sub})));
    assert.ok(s.extras.spells.filter(x => x.level !== 0 && x.source !== 'Таинственный арканум').every(x => S.SPELLS[x.id].level <= max), cls);
  }
});

test('2024 level 15: Magical Secrets and the school savant reach circle 8', () => {
  const bard = solo('bard', 14, {sub: 'lore'}), ids = offered(bard, 'learn');
  assert.ok(ids.includes('earthquake') && ids.includes('maze'));
  const savant = offered(solo('wizard', 14, {sub: 'evoker'}), 'savant_spells');
  assert.ok(savant.includes('sunburst') && savant.every(id => S.SPELLS[id].school === 'evo'));
});

test('2024 level 15: the circle 8 Mystic Arcanum, its replacement and all three arcana on the sheet', () => {
  const before = solo('warlock', 14, {sub: 'fiend'});
  const offer = offered(before, 'arcanum');
  assert.deepEqual([...offer].sort(), [...EIGHTH.warlock].sort());
  const c = levelUp(before, 'warlock', {picks: {arcanum: 'glibness'}}), s = state(c);
  sound(c, 'arcanum 8');
  const held = L.inspect(c, context(c)).state.classStates.warlock.picks.arcanum;
  assert.equal(held.length, 3);
  assert.deepEqual(held.map(id => S.SPELLS[id].level).sort(), [6, 7, 8]);
  for (const id of held) assert.ok(pools(s)[`Таинственный арканум: «${S.SPELLS[id].label}»`] === 1, id);
  assert.equal(s.extras.spells.filter(x => x.source === 'Таинственный арканум').length, 3);
  assert.equal(casting(s, 'warlock').pactSlots.level, 5);
  const [old6] = held.filter(id => S.SPELLS[id].level === 6);
  const swap = offered(before, 'arcanum_add', {arcanum: 'glibness', arcanum_remove: old6});
  assert.ok(swap.length && swap.every(id => S.SPELLS[id].level === 6));
});

test('2024 level 15: new invocation, Witch Sight and two Battle Master manoeuvres', () => {
  const lock = solo('warlock', 14, {sub: 'fiend'});
  assert.ok(offered(lock, 'invocations').includes('witch-sight'));
  assert.ok(!offered(solo('warlock', 11, {sub: 'fiend'}), 'invocations').includes('witch-sight'));
  const c = levelUp(lock, 'warlock', {picks: {invocations: 'witch-sight'}});
  assert.ok(names(state(c)).includes('Воззвание: Ведьмачий взор'));
  const master = solo('fighter', 14, {sub: 'battle-master'}), g = groups(master, draft(master)).find(x => x.id === 'maneuvers');
  assert.equal(g.count, 2);
  const held = L.inspect(master, context(master)).state.classStates.fighter.picks.maneuvers;
  assert.ok(g.options.every(o => !held.includes(o.value)));
});

test('2024 level 15: multiclass slots follow the character level, features the class level', () => {
  const mixed = build(path('wizard', 8, 'cleric', 7), {subs: {wizard: 'evoker', cleric: 'life'}}), s = state(mixed);
  sound(mixed, 'wizard 8 / cleric 7');
  assert.equal(mixed.level, 15);
  assert.equal(s.extras.spellcasting.slotTiers[8], 1);
  for (const x of s.extras.spellcastingByClass) assert.ok(s.extras.spells.filter(sp => sp.classId === x.classId && sp.level > 0).every(sp => sp.level <= 4), x.classId);
  const rogue = build(path('fighter', 1, 'rogue', 14), {subs: {rogue: 'thief'}});
  sound(rogue, 'fighter 1 / rogue 14');
  assert.ok(!names(state(rogue)).includes('Скользкий ум'));
  assert.equal(state(rogue).proficiencies.savingThrows.length, 2);
  const slip = build(path('fighter', 0, 'rogue', 15), {subs: {rogue: 'thief'}});
  assert.equal(state(slip).proficiencies.savingThrows.length, 4);
  const wise = solo('rogue', 14, {sub: 'thief', picks: {'rogue 10': feat('resilient', {feat_ability: 'wisdom'})}});
  const top = levelUp(wise);
  sound(top, 'Resilient then Slippery Mind');
  assert.deepEqual([...state(top).proficiencies.savingThrows].sort(), ['charisma', 'dexterity', 'intelligence', 'wisdom']);
});

test('2024 journals saved before level 15 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level10', 'ledger-2024-level12', 'ledger-2024-level14']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    if (file !== 'ledger-2024-level14') continue;
    const up = levelUp(character);
    assert.equal(up.level, 15, name);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
