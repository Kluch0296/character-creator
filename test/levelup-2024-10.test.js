'use strict';
// PHB 2024 character level 10: the features and table numbers of every class and subclass of the tenth class level.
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


const T10 = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2}, H10 = {1: 4, 2: 3, 3: 2};
// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 10.
const CLASS = {
  barbarian: {hp: 105, speed: 40, pools: {'Ярость': 4}, fresh: []},
  bard: {hp: 83, cast: [4, 15, T10], fresh: ['Тайны магии']},
  cleric: {hp: 83, cast: [5, 15, T10], pools: {'Проведение божественности': 3, 'Божественное вмешательство': 1}, fresh: ['Божественное вмешательство']},
  druid: {hp: 83, cast: [4, 15, T10], pools: {'Дикий облик': 3}, fresh: []},
  fighter: {hp: 94, pools: {'Второе дыхание': 4, 'Всплеск действий': 1, 'Неукротимый': 1}, fresh: []},
  monk: {hp: 83, speed: 50, pools: {'Очки сосредоточенности': 10}, fresh: ['Усиленная сосредоточенность', 'Самовосстановление']},
  paladin: {hp: 94, cast: [0, 9, H10], pools: {'Возложение рук (хиты)': 50, 'Проведение божественности (паладин)': 2}, fresh: ['Аура отваги']},
  ranger: {hp: 94, speed: 40, cast: [0, 9, H10], pools: {'Метка охотника без ячейки': 4}, fresh: ['Неутомимость']},
  rogue: {hp: 83, fresh: []},
  sorcerer: {hp: 72, cast: [6, 15, T10], pools: {'Очки чародейства': 10}, fresh: []},
  warlock: {hp: 83, cast: [4, 10, {level: 5, count: 2}], pools: {'Магическая искусность': 1}, fresh: []},
  wizard: {hp: 72, cast: [5, 15, T10], fresh: []}
};
const PART = {
  berserker: {fresh: ['Возмездие']}, 'wild-heart': {fresh: ['Говорящий с природой']}, 'world-tree': {fresh: ['Таранные корни']},
  zealot: {fresh: ['Вдохновляющее присутствие'], pools: {'Вдохновляющее присутствие': 1}},
  land: {fresh: ['Защита природы']}, moon: {fresh: ['Лунный шаг']}, sea: {fresh: ['Рождённый бурей']}, stars: {fresh: ['Мерцающие созвездия']},
  'battle-master': {pools: {'Кости превосходства (к10)': 5}}, champion: {fresh: ['Героический воин']}, 'psi-warrior': {fresh: ['Защищённый разум'], pools: {'Кости пси-энергии (к8)': 8}},
  'eldritch-knight': {cast: [3, 7, {1: 4, 2: 3}], fresh: ['Мистический удар']}, 'arcane-trickster': {cast: [3, 7, {1: 4, 2: 3}]}, soulknife: {pools: {'Кости пси-энергии (к8)': 8}},
  draconic: {hp: 82}, archfey: {fresh: ['Чарующая защита'], pools: {'Чарующая защита': 1}}, celestial: {fresh: ['Небесная стойкость']}, fiend: {fresh: ['Стойкость исчадия']},
  'great-old-one': {fresh: ['Мистический сглаз', 'Щит мыслей']}, abjurer: {fresh: ['Разрушитель заклинаний']}, diviner: {fresh: ['Третий глаз'], pools: {'Третий глаз': 1}},
  evoker: {fresh: ['Усиленное воплощение']}, illusionist: {fresh: ['Иллюзорный двойник'], pools: {'Иллюзорный двойник': 1}}
};
// Spells kept prepared from class level 10.
const ALWAYS10 = {abjurer: 'counterspell dispel-magic', 'great-old-one': 'hex'};
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at9 = (cls, sub) => solo(cls, 9, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls])}});

test('2024 level 10 is the limit', () => {
  assert.equal(L.maxLevel, 10);
  const c = levelUp(solo('wizard', 9, {sub: 'evoker'}));
  assert.equal(c.level, 10);
  assert.throws(() => L.begin(c, context(c)));
});

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 10`, () => {
  assert.equal(list.length, Object.keys(CLASSES[cls].subclasses).length);
  for (const [sub] of list) {
    const want = {...CLASS[cls], ...PART[sub], pools: {...CLASS[cls].pools, ...PART[sub]?.pools}}, before = at9(cls, sub), c = levelUp(before), s = state(c), where = `${cls}/${sub}`;
    assert.equal(c.level, 10, where);
    sound(c, where);
    for (const g of groups(before, draft(before))) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    assert.equal(s.stats.proficiencyBonus, 4, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    if (want.speed || sub === 'glory') assert.equal(s.stats.speed, want.speed || 40, `${where} speed`);
    for (const [name, max] of Object.entries(want.pools)) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    const had = names(state(before));
    for (const name of [...CLASS[cls].fresh, ...(PART[sub]?.fresh || [])]) {
      assert.ok(!had.includes(name), `${where}: ${name} is new`);
      assert.ok(names(s).includes(name), `${where}: ${name}`);
    }
    for (const id of words(ALWAYS10[sub])) assert.ok(s.extras.spells.some(x => x.id === id && x.limitExempt), `${where}: ${id}`);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${where} slots`);
      assert.equal(x.prepared.filter(id => !x.alwaysPrepared.includes(id)).length, prepared, `${where} prepared`);
      const mod = Math.floor((s.stats.abilities[x.ability] - 10) / 2);
      assert.equal(x.saveDC, 12 + mod, `${where} DC`);
    }
  }
});
