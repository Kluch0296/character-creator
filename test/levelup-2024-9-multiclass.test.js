'use strict';
// PHB 2024 character level 9: multiclass to nine and journals saved before the ninth level.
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

const THIRD = {cast: [2, 6, {1: 4, 2: 2}]};
const SUBCLASSES = {
  barbarian: [['berserker'], ['wild-heart'], ['world-tree'], ['zealot']],
  bard: [['dance'], ['glamour'], ['lore'], ['valor']],
  cleric: [['life'], ['light'], ['trickery'], ['war']],
  druid: [['land'], ['moon'], ['sea'], ['stars']],
  fighter: [['battle-master'], ['champion'], ['eldritch-knight', THIRD], ['psi-warrior']],
  monk: [['mercy'], ['shadow'], ['elements'], ['open-hand']],
  paladin: [['devotion'], ['glory', {speed: 40}], ['ancients'], ['vengeance']],
  ranger: [['beast-master'], ['fey-wanderer'], ['gloom-stalker'], ['hunter']],
  rogue: [['arcane-trickster', THIRD], ['assassin'], ['soulknife'], ['thief']],
  sorcerer: [['aberrant'], ['clockwork'], ['draconic', {hp: 66}], ['wild-magic']],
  warlock: [['archfey'], ['celestial'], ['fiend'], ['great-old-one']],
  wizard: [['abjurer'], ['diviner'], ['evoker'], ['illusionist']]
};

const T9 = {1: 4, 2: 3, 3: 3, 4: 3, 5: 1}, H9 = {1: 4, 2: 3, 3: 2};
// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 9.
const CLASS = {
  barbarian: {hp: 95, speed: 40, pools: {'Ярость': 4}, fresh: ['Жестокий удар']},
  bard: {hp: 75, cast: [3, 14, T9], fresh: []},
  cleric: {hp: 75, cast: [4, 14, T9], pools: {'Проведение божественности': 3}, fresh: []},
  druid: {hp: 75, cast: [3, 14, T9], pools: {'Дикий облик': 3}, fresh: []},
  fighter: {hp: 85, pools: {'Второе дыхание': 3, 'Всплеск действий': 1, 'Неукротимый': 1}, fresh: ['Неукротимый', 'Тактическое решение']},
  monk: {hp: 75, speed: 45, pools: {'Очки сосредоточенности': 9}, fresh: ['Движение акробата']},
  paladin: {hp: 85, cast: [0, 9, H9], pools: {'Возложение рук (хиты)': 45, 'Проведение божественности (паладин)': 2}, fresh: ['Порицание врагов']},
  ranger: {hp: 85, speed: 40, cast: [0, 9, H9], pools: {'Метка охотника без ячейки': 4}, fresh: ['Экспертность']},
  rogue: {hp: 75, fresh: []},
  sorcerer: {hp: 65, cast: [5, 14, T9], pools: {'Очки чародейства': 9}, fresh: []},
  warlock: {hp: 75, cast: [3, 10, {level: 5, count: 2}], pools: {'Связь с покровителем без ячейки': 1}, fresh: ['Связь с покровителем']},
  wizard: {hp: 65, cast: [4, 14, T9], fresh: []}
};
const PART = {
  'arcane-trickster': {fresh: ['Магическая засада']}, assassin: {fresh: ['Мастер проникновения']}, soulknife: {fresh: ['Клинки души']}, thief: {fresh: ['Совершенная скрытность']},
  draconic: {hp: 74}, 'eldritch-knight': {cast: [2, 6, {1: 4, 2: 2}]}
};
// Always prepared from class level 9; the circle 3 spells are the Paladin's and Ranger's.
const ALWAYS9 = {life: 'greater-restoration mass-cure-wounds', light: 'flame-strike scrying', trickery: 'dominate-person modify-memory', war: 'hold-monster steel-wind-strike',
  moon: 'mass-cure-wounds', sea: 'conjure-elemental hold-monster', devotion: 'beacon-of-hope dispel-magic', glory: 'haste protection-from-energy', ancients: 'plant-growth protection-from-energy', vengeance: 'haste protection-from-energy',
  'fey-wanderer': 'summon-fey', 'gloom-stalker': 'fear', aberrant: 'telepathic-bond telekinesis', clockwork: 'greater-restoration wall-of-force', draconic: 'legend-lore summon-dragon',
  archfey: 'dominate-person seeming contact-other-plane', celestial: 'greater-restoration summon-celestial contact-other-plane', fiend: 'geas insect-plague contact-other-plane', 'great-old-one': 'modify-memory telekinesis contact-other-plane'};
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at8 = (cls, sub) => solo(cls, 8, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls])}});

const multi = [
  // [path, shared slots, pact]
  ['cleric wizard cleric wizard cleric wizard cleric wizard cleric', T9, null],
  ['paladin sorcerer paladin sorcerer paladin sorcerer paladin sorcerer sorcerer', {1: 4, 2: 3, 3: 3, 4: 1}, null],
  ['warlock warlock warlock warlock warlock warlock warlock warlock warlock', null, {level: 5, count: 2}],
  ['fighter fighter fighter fighter fighter wizard wizard wizard wizard', null, null],
  ['ranger bard ranger bard ranger bard ranger bard ranger', null, null]
];
test('2024 multiclass at character level 9: circles follow the class level, the bonus the character level', () => {
  for (const [path, slots, pact] of multi) {
    const c = build(words(path)), s = state(c);
    sound(c, path);
    assert.equal(c.level, 9, path);
    assert.equal(s.stats.proficiencyBonus, 4, path);
    if (slots) assert.deepEqual(clone(s.extras.spellcasting?.slotTiers), slots, path);
    if (pact) assert.deepEqual(clone(s.extras.spellcasting?.pactSlots), pact, path);
    for (const x of s.extras.spellcastingByClass || []) {
      const half = x.classId === 'paladin' || x.classId === 'ranger' ? (x.level >= 9 ? 3 : x.level >= 5 ? 2 : 1) : Math.min(5, Math.ceil(x.level / 2));
      assert.ok([...x.prepared, ...x.spellbook].filter(id => !x.alwaysPrepared.includes(id)).every(id => S.SPELLS[id].level <= half), `${path} ${x.classId}`);
    }
  }
});

// The journals and their sheets were written by the code of the level-8 branch, before level 9.
test('2024 journals of levels saved before level 9 are read unchanged and go up', () => {
  const saved = require('./fixtures/ledger-2024-level8.json');
  for (const [name, {character, hp, features, spells}] of Object.entries(saved)) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    const up = levelUp(character);
    assert.equal(up.level, 9, name);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, 7)), character.advancement.entries, name);
  }
});

test('2024 a level-8 draft of the 9th level is answered and committed', () => {
  const c = require('./fixtures/ledger-2024-level8.json')['bard lore 8'].character, p = L.begin(c, context(c));
  assert.equal(p.to, 9);
  assert.ok(L.getChoices(c, p, context(c)).some(g => g.id === 'bard_expertise'));
});
