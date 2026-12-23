'use strict';
// PHB 2024 character level 12: the features and numbers of the twelfth level of every class and subclass, and the Devouring Blade.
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

const THIRD = {cast: [3, 8, {1: 4, 2: 3}]};
const SUBCLASSES = Object.fromEntries(Object.entries(CLASSES).map(([cls, x]) => [cls, Object.keys(x.subclasses)]));
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1}, H = {1: 4, 2: 3, 3: 3};
// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 12.
const CLASS = {
  barbarian: {hp: 125, pools: {'Ярость': 5}},
  bard: {hp: 99, cast: [4, 16, T]},
  cleric: {hp: 99, cast: [5, 16, T], pools: {'Проведение божественности': 3}},
  druid: {hp: 99, cast: [4, 16, T], pools: {'Дикий облик': 3}},
  fighter: {hp: 112, pools: {'Второе дыхание': 4}},
  monk: {hp: 99, pools: {'Очки сосредоточенности': 12}},
  paladin: {hp: 112, cast: [0, 10, H], pools: {'Возложение рук (хиты)': 60, 'Проведение божественности (паладин)': 3}},
  ranger: {hp: 112, cast: [0, 10, H], pools: {'Метка охотника без ячейки': 4}},
  rogue: {hp: 99},
  sorcerer: {hp: 86, cast: [6, 16, T], pools: {'Очки чародейства': 12}},
  warlock: {hp: 99, cast: [4, 11, {level: 5, count: 3}]},
  wizard: {hp: 86, cast: [5, 16, T]}
};
const PART = {
  'battle-master': {pools: {'Кости превосходства (к10)': 5}}, 'psi-warrior': {pools: {'Кости пси-энергии (к10)': 8}}, soulknife: {pools: {'Кости пси-энергии (к10)': 8}},
  'eldritch-knight': THIRD, 'arcane-trickster': THIRD, zealot: {pools: {'Воин богов (к12)': 6}}, draconic: {hp: 98}
};
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at11 = (cls, sub) => solo(cls, 11, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom')}});

test('2024 level 12 is the limit', () => {
  assert.equal(L.maxLevel, 12);
  const c = levelUp(solo('wizard', 11, {sub: 'evoker'}));
  assert.equal(c.level, 12);
  assert.throws(() => L.begin(c, context(c)));
});

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 12`, () => {
  for (const sub of list) {
    const want = {...CLASS[cls], ...PART[sub], pools: {...CLASS[cls].pools, ...PART[sub]?.pools}}, before = at11(cls, sub), where = `${cls}/${sub}`;
    const offer = groups(before, draft(before));
    assert.ok(offer.some(g => g.id === 'asi_mode'), `${where}: an improvement at 12`);
    for (const g of offer) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 12, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 4, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    for (const [name, max] of Object.entries(want.pools)) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    assert.equal(s.extras.features.filter(f => f.name === 'Увеличение характеристик').length, cls === 'fighter' ? 4 : cls === 'rogue' ? 4 : 3, `${where}: improvements`);
    const own = names(s).filter(name => name !== 'Увеличение характеристик');
    assert.equal(new Set(own).size, own.length, `${where}: no feature twice`);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${where} slots`);
    }
  }
});

test('2024 level 12: texts that hold the class level follow it', () => {
  const at12 = (cls, sub) => state(levelUp(at11(cls, sub)));
  assert.match(feature(at12('barbarian', 'berserker'), 'Непреклонная ярость'), /равны 24/);
  assert.match(feature(at12('monk', 'open-hand'), 'Монашеская сосредоточенность'), /\(12\)/);
  assert.match(feature(at12('monk', 'open-hand'), 'Медленное падение'), /на 60/);
  assert.match(feature(at12('sorcerer', 'clockwork'), 'Источник магии'), /Очков чародейства: 12/);
  assert.match(feature(at12('fighter', 'champion'), 'Второе дыхание'), /1к10 \+ 12/);
  assert.match(feature(at12('warlock', 'celestial'), 'Лечащий свет'), /13к6/);
});

const blade = (at5 = 'thirsting-blade') => solo('warlock', 11, {sub: 'fiend', extra: {creation_invocation: 'pact-of-the-blade'}, picks: {'warlock 5': {invocations: at5 ? [at5] : []}}});
const pactNotes = c => state(c).extras.attacks.filter(a => String(a.id).startsWith('pact-')).map(a => (a.notes || []).join(' '));

test('2024 level 12: a Warlock has eight invocations, and the Devouring Blade needs the Thirsting Blade', () => {
  const before = blade();
  assert.equal(L.inspect(before, context(before)).state.classStates.warlock.invocations.length, 7);
  assert.ok(offered(before, 'invocations').includes('devouring-blade'));
  assert.equal(offered(solo('warlock', 11, {sub: 'fiend'}), 'invocations').includes('devouring-blade'), false);
  const c = levelUp(before, 'warlock', {picks: {invocations: 'devouring-blade'}});
  sound(c, 'devouring');
  assert.equal(L.inspect(c, context(c)).state.classStates.warlock.invocations.length, 8);
  assert.ok(names(state(c)).includes('Воззвание: Пожирающий клинок'));
  assert.ok(pactNotes(c).length && pactNotes(c).every(n => n.includes('три атаки') && !n.includes('две атаки')), pactNotes(c).join());
  assert.ok(pactNotes(before).every(n => n.includes('две атаки')));
});

test('2024 level 12: the Thirsting Blade taken as the replacement opens the Devouring Blade', () => {
  const before = blade(null);
  assert.equal(offered(before, 'invocations').includes('devouring-blade'), false);
  const gone = L.inspect(before, context(before)).state.classStates.warlock.invocations.find(id => id !== 'pact-of-the-blade');
  assert.ok(offered(before, 'invocations', {invocation_remove: gone, invocation_add: 'thirsting-blade'}).includes('devouring-blade'));
  const c = levelUp(before, 'warlock', {picks: {invocation_remove: gone, invocation_add: 'thirsting-blade', invocations: 'devouring-blade'}});
  sound(c, 'replaced');
  assert.ok(pactNotes(c).every(n => n.includes('три атаки')));
});
