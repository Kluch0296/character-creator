'use strict';
// PHB 2024 character level 11: the new choices, circle 6, cantrip dice, multiclass to eleven and journals saved before it.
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


test('2024 level 11: Mystic Arcanum is one 6th circle Warlock spell outside the prepared ones', () => {
  const before = solo('warlock', 10, {sub: 'fiend'});
  assert.deepEqual(offered(before, 'arcanum').sort(), (S.LISTS.warlock[6] || []).slice().sort());
  assert.ok(offered(before, 'learn').every(id => S.SPELLS[id].level <= 5));
  const c = levelUp(before, 'warlock', {picks: {arcanum: 'eyebite'}}), s = state(c), x = casting(s, 'warlock');
  sound(c, 'arcanum');
  assert.ok(!x.prepared.includes('eyebite'));
  const spell = s.extras.spells.filter(y => y.id === 'eyebite');
  assert.equal(spell.length, 1);
  assert.equal(spell[0].limitExempt, true);
  assert.equal(spell[0].slotless, true);
  assert.equal(pools(s)['Таинственный арканум: «Дурной глаз»'], 1);
  assert.match(feature(s, 'Таинственный арканум'), /Дурной глаз/);
  // A multiclass Warlock gets it by the Warlock level only.
  const mixed = build(words('warlock warlock warlock warlock warlock warlock warlock warlock warlock wizard'), {subs: {warlock: 'fiend'}});
  assert.equal(offered(mixed, 'arcanum'), undefined);
});

test('2024 level 11: circle 6 of the full casters, the Wizard savant and Magical Secrets', () => {
  const bard = offered(solo('bard', 10, {sub: 'lore'}), 'learn');
  for (const id of ['mass-suggestion', 'heal', 'disintegrate']) assert.ok(bard.includes(id), id);
  const wizard = solo('wizard', 10, {sub: 'evoker'});
  assert.ok(offered(wizard, 'book_add').includes('disintegrate'));
  assert.ok(offered(wizard, 'savant_spells').includes('chain-lightning'));
  assert.ok(offered(wizard, 'savant_spells').every(id => S.SPELLS[id].school === 'evo'));
  assert.ok(offered(solo('cleric', 10, {sub: 'life'}), 'prepared').includes('heal'));
  assert.equal(Object.values(S.SPELLS).filter(x => x.level === 6).length, 34);
});

test('2024 level 11: cantrips and the Dragonborn breath take a third die at character level 11', () => {
  const c = solo('sorcerer', 10, {sub: 'draconic', picks: {}, extra: {creation_cantrips: ['fire-bolt', 'light', 'mage-hand', 'ray-of-frost']}});
  const die = x => state(x).extras.attacks.find(a => a.id === 'cantrip-fire-bolt').damage;
  assert.match(die(c), /^2d10/);
  assert.match(die(levelUp(c)), /^3d10/);
  const blast = build(words('fighter fighter fighter fighter fighter fighter fighter fighter fighter fighter'), {subs: {fighter: 'champion'}, extra: {race: 'dragonborn', creation_dragonborn_ancestry: 'red'}});
  assert.match(feature(state(blast), 'Оружие дыхания: урон'), /^2к10/);
  assert.match(feature(state(levelUp(blast)), 'Оружие дыхания: урон'), /^3к10/);
});

// Two or three classes to character level 11: slots follow the sum, circles and features the class level.
const MULTI = [
  ['wizard cleric wizard cleric wizard cleric wizard cleric wizard cleric wizard', {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1}, null],
  ['paladin sorcerer paladin sorcerer paladin sorcerer paladin sorcerer paladin sorcerer sorcerer', {1: 4, 2: 3, 3: 3, 4: 3, 5: 1}, null],
  ['fighter fighter fighter fighter fighter wizard wizard wizard wizard wizard wizard', null, null],
  ['barbarian monk warlock barbarian monk warlock barbarian monk warlock barbarian monk', null, {level: 2, count: 2}]
];
test('2024 multiclass at character level 11', () => {
  for (const [path, slots, pact] of MULTI) {
    const c = build(words(path)), s = state(c);
    sound(c, path);
    assert.equal(c.level, 11, path);
    assert.equal(s.stats.proficiencyBonus, 4, path);
    if (slots) assert.deepEqual(clone(s.extras.spellcasting?.slotTiers), slots, path);
    if (pact) assert.deepEqual(clone(s.extras.spellcasting?.pactSlots), pact, path);
    for (const x of s.extras.spellcastingByClass || []) {
      const half = x.classId === 'paladin' ? (x.level >= 5 ? 2 : 1) : Math.min(5, Math.ceil(x.level / 2));
      assert.ok([...x.prepared, ...x.spellbook].filter(id => !x.alwaysPrepared.includes(id)).every(id => S.SPELLS[id].level <= half), `${path} ${x.classId}`);
    }
  }
});

test('2024 journals saved before level 11 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level9', 'ledger-2024-level10']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    let up = character;
    while (up.level < 11) up = levelUp(up);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
