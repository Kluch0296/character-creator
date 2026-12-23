'use strict';
// PHB 2024 character level 11: the features and table numbers of every class and subclass of the eleventh class level.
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


const T11 = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1}, H11 = {1: 4, 2: 3, 3: 3};
// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 11.
const CLASS = {
  barbarian: {hp: 115, pools: {'Ярость': 4}, fresh: ['Неослабевающая ярость']},
  bard: {hp: 91, cast: [4, 16, T11]},
  cleric: {hp: 91, cast: [5, 16, T11], pools: {'Проведение божественности': 3}},
  druid: {hp: 91, cast: [4, 16, T11], pools: {'Дикий облик': 3}},
  fighter: {hp: 103, pools: {'Второе дыхание': 4}},
  monk: {hp: 91, pools: {'Очки сосредоточенности': 11}},
  paladin: {hp: 103, cast: [0, 10, H11], pools: {'Возложение рук (хиты)': 55, 'Проведение божественности (паладин)': 3}, fresh: ['Сияющие удары']},
  ranger: {hp: 103, cast: [0, 10, H11], pools: {'Метка охотника без ячейки': 4}},
  rogue: {hp: 91, fresh: ['Улучшенный хитрый удар']},
  sorcerer: {hp: 79, cast: [6, 16, T11], pools: {'Очки чародейства': 11}},
  warlock: {hp: 91, cast: [4, 11, {level: 5, count: 3}], fresh: ['Таинственный арканум']},
  wizard: {hp: 79, cast: [5, 16, T11]}
};
const PART = {
  'battle-master': {pools: {'Кости превосходства (к10)': 5}}, 'psi-warrior': {pools: {'Кости пси-энергии (к10)': 8}},
  'eldritch-knight': {cast: [3, 8, {1: 4, 2: 3}]}, 'arcane-trickster': {cast: [3, 8, {1: 4, 2: 3}]}, soulknife: {pools: {'Кости пси-энергии (к10)': 8}},
  zealot: {pools: {'Воин богов (к12)': 5}},
  mercy: {fresh: ['Шквал исцеления и вреда'], pools: {'Шквал исцеления и вреда': 2}}, shadow: {fresh: ['Улучшенный шаг в тень']},
  elements: {fresh: ['Поступь стихий']}, 'open-hand': {fresh: ['Стремительный шаг']},
  'beast-master': {fresh: ['Звериная ярость']}, 'fey-wanderer': {fresh: ['Подкрепление фей'], pools: {'Призыв феи без ячейки': 1}},
  'gloom-stalker': {fresh: ['Шквал сумрачного охотника']}, hunter: {fresh: ['Превосходная добыча охотника']},
  draconic: {hp: 90}
};
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at10 = (cls, sub) => solo(cls, 10, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom')}});

test('2024 level 11 is the limit', () => {
  assert.equal(L.maxLevel, 11);
  const c = levelUp(solo('wizard', 10, {sub: 'evoker'}));
  assert.equal(c.level, 11);
  assert.throws(() => L.begin(c, context(c)));
});

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 11`, () => {
  assert.equal(list.length, Object.keys(CLASSES[cls].subclasses).length);
  for (const [sub] of list) {
    const want = {...CLASS[cls], ...PART[sub], pools: {...CLASS[cls].pools, ...PART[sub]?.pools}}, before = at10(cls, sub), c = levelUp(before), s = state(c), where = `${cls}/${sub}`;
    assert.equal(c.level, 11, where);
    sound(c, where);
    for (const g of groups(before, draft(before))) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    assert.equal(s.stats.proficiencyBonus, 4, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    for (const [name, max] of Object.entries(want.pools)) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    const had = names(state(before));
    for (const name of [...(CLASS[cls].fresh || []), ...(PART[sub]?.fresh || [])]) {
      assert.ok(!had.includes(name), `${where}: ${name} is new`);
      assert.ok(names(s).includes(name), `${where}: ${name}`);
    }
    const own = names(s).filter(name => name !== 'Увеличение характеристик');
    assert.equal(new Set(own).size, own.length, `${where}: no feature twice`);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.deepEqual(clone(x.pactSlots || x.slotTiers), slots, `${where} slots`);
      assert.equal(x.prepared.filter(id => !x.alwaysPrepared.includes(id)).length, prepared, `${where} prepared`);
    }
  }
});

test('2024 level 11: numbers that grow are replaced, not repeated', () => {
  const monk = state(levelUp(at10('monk', 'open-hand')));
  assert.match(feature(monk, 'Целостность тела'), /1к10/);
  assert.match(monk.extras.attacks.find(a => a.id === 'unarmed').damage, /^1d10/);
  const fighterState = state(levelUp(at10('fighter', 'champion')));
  assert.match(feature(fighterState, 'Дополнительная атака'), /трижды/);
  const notes = fighterState.extras.attacks.flatMap(a => a.notes || []);
  assert.ok(notes.includes('Дополнительная атака: три атаки действием «Атака».'));
  assert.ok(!notes.includes('Дополнительная атака: две атаки действием «Атака».'));
  assert.match(feature(state(levelUp(at10('ranger', 'fey-wanderer'))), 'Ужасающие удары'), /1к6/);
  assert.match(feature(state(levelUp(at10('ranger', 'gloom-stalker'))), 'Угроза из засады'), /2к8/);
  const paladin = state(levelUp(at10('paladin', 'devotion')));
  assert.ok(paladin.extras.attacks.filter(a => a.id === 'unarmed').every(a => a.notes.some(n => n.startsWith('Сияющие удары'))));
});

test('Arcane Recovery never offers a slot of circle 6', () => {
  const c = solo('wizard', 11, {sub: 'evoker'}), text = L.derive(c, context(c)).features.find(f => f.name === 'Магическое восстановление').description;
  assert.match(text, /не больше 6, каждая не выше 5-го круга/);
});
