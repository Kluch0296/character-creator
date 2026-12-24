'use strict';
// PHB 2024 character level 16: an Ability Score Improvement for every class, the growing numbers and the limit.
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

const SUBCLASSES = Object.fromEntries(Object.entries(CLASSES).map(([cls, x]) => [cls, Object.keys(x.subclasses)]));
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at14 = (cls, sub, extra = {}) => solo(cls, 14, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom'), 'cleric 7': {blessed_strikes: 'divine-strike'}, ...extra}});
const at15 = (cls, sub, extra = {}) => solo(cls, 15, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom'), 'fighter 14': asi('charisma'), 'cleric 7': {blessed_strikes: 'divine-strike'}, ...extra}});
// Level 16 brings no new class or subclass feature: every class gets an Ability Score Improvement (XPHB class tables).
// Prepared spells and slots of level 16.
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1}, H = {1: 4, 2: 3, 3: 3, 4: 2};
const CAST = {bard: [4, 18, T], cleric: [5, 18, T], druid: [4, 18, T], paladin: [0, 12, H], ranger: [0, 12, H], sorcerer: [6, 18, T], warlock: [4, 13, {level: 5, count: 3}], wizard: [5, 21, T]};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 16`, () => {
  for (const sub of list) {
    const before = at15(cls, sub), where = `${cls}/${sub}`, pending = draft(before), found = groups(before, pending);
    for (const g of found) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    assert.ok(found.some(g => g.id === 'asi_mode'), where);
    assert.equal(found.some(g => g.id === 'mastery_add'), cls === 'fighter', where);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 16, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 5, where);
    assert.deepEqual([...new Set(names(s))].sort(), [...new Set(names(state(before)))].sort(), `${where}: no feature appears or disappears`);
    const own = names(s).filter(name => name !== 'Увеличение характеристик');
    assert.equal(new Set(own).size, own.length, `${where}: no feature twice`);
    if (CAST[cls]) {
      const [cantrips, prepared, slots] = CAST[cls], x = casting(s, cls);
      assert.deepEqual([x.cantripCount, x.preparedCount], [cantrips, prepared], where);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, where);
    }
  }
});

test('2024 level 16 is the limit', () => {
  assert.equal(L.maxLevel, 16);
  const c = levelUp(solo('wizard', 15, {sub: 'evoker'}));
  assert.equal(c.level, 16);
  assert.throws(() => L.begin(c, context(c)));
});

test('2024 level 16: numbers and texts that change with the level', () => {
  const up = (cls, sub, extra) => state(levelUp(at15(cls, sub, extra)));
  const barbarian = up('barbarian', 'berserker');
  assert.match(feature(barbarian, 'Ярость'), /\+4 к урону атак/);
  assert.doesNotMatch(feature(barbarian, 'Ярость'), /\+3/);
  assert.match(feature(state(at15('barbarian', 'berserker')), 'Ярость'), /\+3 к урону атак/);
  assert.match(feature(barbarian, 'Бешенство'), /4к6/);
  assert.match(feature(barbarian, 'Непреклонная ярость'), / 32 /);
  assert.equal(pools(barbarian)['Ярость'], 5);
  const zealot = up('barbarian', 'zealot');
  assert.match(feature(zealot, 'Божественная ярость'), /1к6 \+ 8 /);
  assert.match(feature(zealot, 'Фанатичная сосредоточенность'), /\+4\)/);
  assert.match(feature(up('barbarian', 'world-tree'), 'Жизненная сила Древа'), /16 временных хитов.*4к6/);
  assert.equal(pools(up('monk', 'mercy'))['Очки сосредоточенности'], 16);
  assert.match(feature(up('monk', 'open-hand'), 'Медленное падение'), / 80\./);
  assert.equal(pools(up('sorcerer', 'draconic'))['Очки чародейства'], 16);
  assert.match(feature(up('sorcerer', 'clockwork'), 'Чародейское восстановление'), /до 8 /);
  assert.equal(pools(up('paladin', 'devotion'))['Возложение рук (хиты)'], 80);
  assert.match(feature(up('paladin', 'ancients'), 'Бессмертный страж'), /48 хитов/);
  assert.match(feature(up('paladin', 'glory'), 'Воодушевляющий удар'), /2к8 \+ 16 /);
  assert.match(feature(up('cleric', 'life'), 'Сохранение жизни'), / 80 хитов/);
  assert.match(feature(up('cleric', 'light'), 'Сияние рассвета'), /2к10 \+ 16 /);
  assert.match(feature(up('druid', 'moon'), 'Облики круга'), /временные хиты — 48/);
  assert.match(feature(up('druid', 'land'), 'Дикий облик'), /на 8 часов/);
  const ward = up('wizard', 'abjurer');
  assert.equal(pools(ward)['Волшебный щит (хиты)'], 32 + ward.stats.modifiers.intelligence);
  assert.equal(pools(up('warlock', 'celestial'))['Лечащий свет (к6)'], 17);
  assert.match(feature(up('rogue', 'assassin'), 'Ликвидация'), /ещё 16 урона/);
  assert.match(feature(up('rogue', 'thief'), 'Коварная атака'), /8к6/);
  assert.match(feature(up('fighter', 'champion'), 'Второе дыхание'), /1к10 \+ 16 /);
  assert.match(feature(up('ranger', 'beast-master'), 'Первичный спутник: Земной зверь'), /хиты 85 \(костей хитов 16к8\)/);
});

test('2024 level 16: fighter mastery grows to six kinds and third casters to eleven spells and three third-circle slots', () => {
  for (const sub of ['champion', 'eldritch-knight']) {
    const before = at15('fighter', sub), had = state(before).extras.weaponMastery, got = state(levelUp(before)).extras.weaponMastery;
    assert.deepEqual([had.length, got.length, new Set(got).size], [5, 6, 6], sub);
  }
  for (const [cls, sub] of [['fighter', 'eldritch-knight'], ['rogue', 'arcane-trickster']]) {
    const x = casting(up(cls, sub), cls);
    assert.equal(x.preparedCount, 11, sub);
    assert.deepEqual(clone(x.slotTiers), {1: 4, 2: 3, 3: 3}, sub);
  }
  function up(cls, sub) { return state(levelUp(at15(cls, sub))); }
});
