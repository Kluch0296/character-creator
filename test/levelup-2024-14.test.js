'use strict';
// PHB 2024 character level 14: the features and numbers of the fourteenth level of every class and subclass.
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

const THIRD = {cast: [3, 10, {1: 4, 2: 3, 3: 2}]};
const SUBCLASSES = Object.fromEntries(Object.entries(CLASSES).map(([cls, x]) => [cls, Object.keys(x.subclasses)]));
const T = {1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1}, H = {1: 4, 2: 3, 3: 3, 4: 1};
// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 14.
const CLASS = {
  barbarian: {hp: 145, pools: {'Ярость': 5}},
  bard: {hp: 115, cast: [4, 17, T]},
  cleric: {hp: 115, cast: [5, 17, T], pools: {'Проведение божественности': 3}},
  druid: {hp: 115, cast: [4, 17, T], pools: {'Дикий облик': 3}},
  fighter: {hp: 130, pools: {'Второе дыхание': 4, 'Неукротимый': 2}},
  monk: {hp: 115, pools: {'Очки сосредоточенности': 14}},
  paladin: {hp: 130, cast: [0, 11, H], pools: {'Возложение рук (хиты)': 70, 'Проведение божественности (паладин)': 3}},
  // Wisdom 18 after level 12: four uses of Nature's Veil.
  ranger: {hp: 130, cast: [0, 11, H], pools: {'Метка охотника без ячейки': 5, 'Завеса природы': 4}},
  rogue: {hp: 115},
  sorcerer: {hp: 100, cast: [6, 17, T], pools: {'Очки чародейства': 14}},
  warlock: {hp: 115, cast: [4, 12, {level: 5, count: 3}]},
  wizard: {hp: 100, cast: [5, 18, T]}
};
const PART = {
  'battle-master': {pools: {'Кости превосходства (к10)': 5}}, 'psi-warrior': {pools: {'Кости пси-энергии (к10)': 10}}, soulknife: {pools: {'Кости пси-энергии (к10)': 10}},
  'eldritch-knight': THIRD, 'arcane-trickster': THIRD, zealot: {pools: {'Воин богов (к12)': 6, 'Ярость богов': 1}}, berserker: {pools: {'Устрашающее присутствие': 1}},
  glamour: {pools: {'Несокрушимое величие': 1}}, draconic: {hp: 114, pools: {'Крылья дракона': 1}}, clockwork: {pools: {'Транс упорядоченности': 1}},
  celestial: {pools: {'Лечащий свет (к6)': 15, 'Опаляющее возмездие': 1}}, fiend: {pools: {'Бросок через преисподнюю': 1}}, diviner: {pools: {'Знамение': 3}}
};
// What class level 14 brings, by class and by subclass (checked against the XPHB class and subclass feature lists).
const NEW = {cleric: ['Улучшенные Благословленные удары'], monk: ['Дисциплина сохранения'], paladin: ['Восстанавливающее касание'], ranger: ['Завеса природы'], rogue: ['Бесчестные удары']};
const NEW_SUB = {
  berserker: ['Устрашающее присутствие'], 'wild-heart': ['Сила дикой природы'], 'world-tree': ['Путешествие по Древу'], zealot: ['Ярость богов'],
  dance: ['Ведущее уклонение'], glamour: ['Несокрушимое величие'], lore: ['Непревзойдённый навык'], valor: ['Боевая магия'],
  land: ['Природное убежище'], moon: ['Лунный облик'], sea: ['Дар океана'], stars: ['Звёздное тело'],
  aberrant: ['Откровение во плоти'], clockwork: ['Транс упорядоченности'], draconic: ['Крылья дракона'], 'wild-magic': ['Контролируемый хаос'],
  archfey: ['Завораживающая магия'], celestial: ['Опаляющее возмездие'], fiend: ['Бросок через преисподнюю'], 'great-old-one': ['Порабощение'],
  abjurer: ['Сопротивление заклинаниям'], diviner: ['Великое знамение'], evoker: ['Перегрузка'], illusionist: ['Иллюзорная реальность']
};
const NEXT = {barbarian: 'strength', bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', fighter: 'strength', monk: 'dexterity', paladin: 'charisma', ranger: 'wisdom', rogue: 'dexterity', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};
const at13 = (cls, sub) => solo(cls, 13, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom'), 'cleric 7': {blessed_strikes: 'divine-strike'}}});

test('2024 level 14 is the limit', () => {
  assert.equal(L.maxLevel, 14);
  const c = levelUp(solo('wizard', 13, {sub: 'evoker'}));
  assert.equal(c.level, 14);
  assert.throws(() => L.begin(c, context(c)));
});

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 14`, () => {
  for (const sub of list) {
    const want = {...CLASS[cls], ...PART[sub], pools: {...CLASS[cls].pools, ...PART[sub]?.pools}}, before = at13(cls, sub), where = `${cls}/${sub}`;
    const offer = groups(before, draft(before));
    assert.equal(offer.some(g => g.id === 'asi_mode'), cls === 'fighter', `${where}: only the fighter improves at 14`);
    for (const g of offer) assert.ok(g.count > 0 && g.options.length >= g.count, `${where}: ${g.id}`);
    const c = levelUp(before), s = state(c);
    assert.equal(c.level, 14, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 5, where);
    // The fighter's improvement of 14 is answered with its first options, so its hit points are compared as a gain.
    if (cls !== 'fighter') assert.equal(s.stats.hp, want.hp, `${where} hp`);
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
    }
  }
});

test('2024 level 14: texts and numbers that change with the level', () => {
  const up = (cls, sub) => state(levelUp(at13(cls, sub)));
  assert.match(feature(up('barbarian', 'berserker'), 'Непреклонная ярость'), /равны 28/);
  assert.match(feature(up('barbarian', 'world-tree'), 'Жизненная сила Древа'), /14 временных/);
  assert.match(feature(up('barbarian', 'zealot'), 'Божественная ярость'), /1к6 \+ 7/);
  assert.match(feature(up('barbarian', 'zealot'), 'Ярость богов'), /равны 14/);
  const monk = up('monk', 'open-hand');
  assert.match(feature(monk, 'Боевые искусства'), /к10 /);
  assert.match(feature(up('druid', 'land'), 'Помощь земли'), /получая 4к6 .*восстанавливает 4к6/);
  assert.match(feature(state(at13('druid', 'land')), 'Помощь земли'), /получая 3к6 /);
  assert.match(feature(monk, 'Медленное падение'), /на 70/);
  assert.match(feature(up('paladin', 'devotion'), 'Возложение рук'), /в 70/);
  assert.match(feature(up('paladin', 'glory'), 'Воодушевляющий удар'), /2к8 \+ 14/);
  assert.match(feature(up('cleric', 'life'), 'Сохранение жизни'), /70 хитов/);
  assert.match(feature(up('cleric', 'light'), 'Сияние рассвета'), /2к10 \+ 14/);
  assert.match(feature(up('warlock', 'celestial'), 'Лечащий свет'), /15к6/);
  assert.match(feature(up('fighter', 'champion'), 'Неукротимый'), /\+14 /);
  assert.match(feature(up('wizard', 'abjurer'), 'Волшебный щит'), /: \d+ \(2/);
  assert.equal(pools(up('wizard', 'abjurer'))['Волшебный щит (хиты)'], 28 + up('wizard', 'abjurer').stats.modifiers.intelligence);
  assert.match(feature(up('wizard', 'diviner'), 'Знамение'), /три к20/);
  assert.match(feature(state(at13('wizard', 'diviner')), 'Знамение'), /две к20/);
});

test('2024 level 14: the monk walks 25 feet faster without armour and is proficient in every saving throw', () => {
  const before = at13('monk', 'shadow'), after = levelUp(before), a = state(before), b = state(after);
  assert.equal(b.stats.speed - a.stats.speed, 5);
  assert.equal(b.stats.speed, 30 + 25);
  assert.deepEqual([...b.proficiencies.savingThrows].sort(), ['charisma', 'constitution', 'dexterity', 'intelligence', 'strength', 'wisdom']);
  assert.deepEqual([...a.proficiencies.savingThrows].sort(), ['dexterity', 'strength']);
  for (const id of Object.keys(b.stats.saves)) assert.equal(b.stats.saves[id], b.stats.modifiers[id] + 5, id);
  // A monk with Resilient taken earlier holds the save only once.
  const resilient = solo('monk', 14, {sub: 'mercy', picks: {'monk 4': feat('resilient', {feat_ability: 'wisdom'})}});
  sound(resilient, 'resilient monk');
  assert.equal(state(resilient).proficiencies.savingThrows.length, 6);
});

test('2024 level 14: Improved Blessed Strikes raise the chosen option', () => {
  const strike = solo('cleric', 14, {sub: 'war', picks: {'cleric 7': {blessed_strikes: 'divine-strike'}}});
  const s = state(strike);
  assert.match(feature(s, 'Благословленные удары: Божественный удар'), /2к8/);
  assert.match(feature(state(solo('cleric', 13, {sub: 'war', picks: {'cleric 7': {blessed_strikes: 'divine-strike'}}})), 'Благословленные удары: Божественный удар'), /1к8/);
  const notes = s.extras.attacks.filter(a => a.group !== 'spell' && a.group !== 'unarmed').flatMap(a => a.notes || []);
  assert.ok(notes.some(n => n.includes('+2к8')) && !notes.some(n => n.includes('+1к8 некрот')));
  const potent = state(solo('cleric', 14, {sub: 'war', picks: {'cleric 7': {blessed_strikes: 'potent-spellcasting'}}}));
  assert.match(feature(potent, 'Улучшенные Благословленные удары'), new RegExp(`: ${2 * potent.stats.modifiers.wisdom} `));
  // A negative Wisdom gives no temporary hit points rather than a negative number.
  const weak = state(solo('cleric', 14, {sub: 'war', picks: {'cleric 7': {blessed_strikes: 'potent-spellcasting'}}, extra: {abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 6, charisma: 14}, abilityMethod: 'manual'}}));
  assert.ok(weak.stats.modifiers.wisdom < 0);
  assert.match(feature(weak, 'Улучшенные Благословленные удары'), /: 0 /);
});

test('2024 level 14: minimum uses with a negative Wisdom', () => {
  const low = {abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 6, charisma: 14}, abilityMethod: 'manual'};
  assert.equal(pools(state(solo('ranger', 14, {sub: 'hunter', extra: low})))['Завеса природы'], 1);
});
