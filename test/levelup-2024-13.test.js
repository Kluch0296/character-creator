'use strict';
// PHB 2024 character level 13: the features and numbers of the thirteenth level of every class and subclass, and the proficiency bonus of +5.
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

const THIRD = {cast: [3, 9, {1: 4, 2: 3, 3: 2}]};
const SUBCLASSES = Object.fromEntries(Object.entries(CLASSES).map(([cls, x]) => [cls, Object.keys(x.subclasses)]));
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1}, H = {1: 4, 2: 3, 3: 3, 4: 1};
// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 13.
const CLASS = {
  barbarian: {hp: 135, pools: {'Ярость': 5}},
  bard: {hp: 107, cast: [4, 17, T]},
  cleric: {hp: 107, cast: [5, 17, T], pools: {'Проведение божественности': 3}},
  druid: {hp: 107, cast: [4, 17, T], pools: {'Дикий облик': 3}},
  fighter: {hp: 121, pools: {'Второе дыхание': 4, 'Неукротимый': 2}},
  monk: {hp: 107, pools: {'Очки сосредоточенности': 13}},
  paladin: {hp: 121, cast: [0, 11, H], pools: {'Возложение рук (хиты)': 65, 'Проведение божественности (паладин)': 3}},
  ranger: {hp: 121, cast: [0, 11, H], pools: {'Метка охотника без ячейки': 5}},
  rogue: {hp: 107},
  sorcerer: {hp: 93, cast: [6, 17, T], pools: {'Очки чародейства': 13}},
  warlock: {hp: 107, cast: [4, 12, {level: 5, count: 3}]},
  wizard: {hp: 93, cast: [5, 17, T]}
};
const PART = {
  'battle-master': {pools: {'Кости превосходства (к10)': 5}}, 'psi-warrior': {pools: {'Кости пси-энергии (к10)': 10}}, soulknife: {pools: {'Кости пси-энергии (к10)': 10, 'Психическая завеса': 1}},
  'eldritch-knight': THIRD, 'arcane-trickster': THIRD, zealot: {pools: {'Воин богов (к12)': 6}}, draconic: {hp: 106}
};
// The features that class level 13 brings (the other subclass features of level 13 are none).
const NEW = {barbarian: ['Улучшенный жестокий удар'], fighter: ['Изучающие выпады'], monk: ['Отражение энергии'], ranger: ['Неустанный охотник']};
const NEW_SUB = {'arcane-trickster': ['Многогранный ловкач'], assassin: ['Покрытое ядом оружие'], soulknife: ['Психическая завеса'], thief: ['Использование магических предметов']};
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at12 = (cls, sub) => solo(cls, 12, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom')}});

test('2024 level 13 is the limit', () => {
  assert.equal(L.maxLevel, 13);
  const c = levelUp(solo('wizard', 12, {sub: 'evoker'}));
  assert.equal(c.level, 13);
  assert.throws(() => L.begin(c, context(c)));
});

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 13`, () => {
  for (const sub of list) {
    const want = {...CLASS[cls], ...PART[sub], pools: {...CLASS[cls].pools, ...PART[sub]?.pools}}, before = at12(cls, sub), where = `${cls}/${sub}`;
    const offer = groups(before, draft(before));
    assert.equal(offer.some(g => g.id === 'asi_mode'), false, `${where}: no improvement at 13`);
    for (const g of offer) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 13, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 5, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    for (const [name, max] of Object.entries(want.pools)) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    const had = names(state(before)), gained = [...(NEW[cls] || []), ...(NEW_SUB[sub] || [])];
    for (const name of gained) assert.ok(names(s).includes(name) && !had.includes(name), `${where}: ${name}`);
    const own = names(s).filter(name => name !== 'Увеличение характеристик');
    assert.equal(new Set(own).size, own.length, `${where}: no feature twice`);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${where} slots`);
      assert.equal(x.saveDC, 8 + 5 + s.stats.modifiers[x.ability], `${where} save DC`);
      assert.equal(x.attackBonus, 5 + s.stats.modifiers[x.ability], `${where} spell attack`);
    }
  }
});

test('2024 level 13: the Oath and Ranger spells of the fourth circle', () => {
  const spells = c => state(c).extras.spells.map(x => x.id);
  for (const [cls, sub, ids] of [['paladin', 'devotion', ['freedom-of-movement', 'guardian-of-faith']], ['paladin', 'glory', ['compulsion', 'freedom-of-movement']],
    ['paladin', 'ancients', ['ice-storm', 'stoneskin']], ['paladin', 'vengeance', ['banishment', 'dimension-door']],
    ['ranger', 'fey-wanderer', ['dimension-door']], ['ranger', 'gloom-stalker', ['greater-invisibility']]]) {
    const before = at12(cls, sub), after = levelUp(before);
    for (const id of ids) {
      assert.equal(S.SPELLS[id].level, 4, id);
      assert.equal(spells(before).includes(id), false, `${sub}: ${id} before 13`);
      assert.ok(spells(after).includes(id), `${sub}: ${id}`);
    }
  }
});

test('2024 level 13: texts that change with the level', () => {
  const up = (cls, sub) => state(levelUp(at12(cls, sub)));
  assert.match(feature(up('barbarian', 'berserker'), 'Непреклонная ярость'), /равны 26/);
  const monk = up('monk', 'open-hand');
  assert.match(feature(monk, 'Отражение атак'), /с уроном любого типа/);
  assert.doesNotMatch(feature(monk, 'Отражение атак'), /колющим/);
  assert.match(feature(state(at12('monk', 'open-hand')), 'Отражение атак'), /колющим/);
  assert.match(feature(monk, 'Медленное падение'), /на 65/);
  assert.match(feature(up('fighter', 'champion'), 'Неукротимый'), /\+13 .*Два использования/);
  assert.match(feature(state(at12('fighter', 'champion')), 'Неукротимый'), /Повторно/);
  assert.match(feature(up('cleric', 'life'), 'Божественная искра'), /3к8/);
  assert.match(feature(state(at12('cleric', 'life')), 'Божественная искра'), /2к8/);
  assert.match(feature(up('warlock', 'celestial'), 'Лечащий свет'), /14к6/);
  assert.match(feature(up('rogue', 'thief'), 'Коварная атака'), /7к6/);
  const attack = up('barbarian', 'berserker').extras.attacks.filter(a => a.ability === 'strength').flatMap(a => a.notes);
  assert.ok(attack.some(n => n.includes('расшатывание')));
});
