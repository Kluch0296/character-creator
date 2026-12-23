'use strict';
// PHB 2024 character level 7: class tables, subclasses, the new choices, spells of circle 4, multiclass, old journals and the LSS round trip.
// Expected numbers are written by hand from the PHB (5etools XPHB) tables, never from program output.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js'), {CLASSES} = require('../classes-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const words = s => s ? s.split(' ') : [], clone = x => JSON.parse(JSON.stringify(x));
// An orc soldier with every final ability 14 (+2), no armour and no shield, as in levelup-2024-6.test.js.
function hero(cls, extra = {}) {
  const c = create({class: cls, race: 'orc', background: 'soldier', abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14},
    ...(cls === 'cleric' ? {creation_order: 'protector'} : cls === 'druid' ? {creation_order: 'warden'} : cls === 'warlock' ? {creation_invocation: 'armor-of-shadows'} : {}), ...extra});
  return Object.assign(c, {creation_worn_armor: 'none', creation_shield_equipped: 'no'});
}
const two = (cls, extra) => levelUp(hero(cls, extra), cls, {picks: cls === 'warlock' ? {invocations: ['eldritch-mind', 'devils-sight']} : {}});
function six(cls, sub, {extra, four = {asi_mode: 'plus2', asi_ability: 'constitution'}, three = {}, sixth = {}} = {}) {
  let c = levelUp(two(cls, extra), cls, {subclass: sub, picks: three});
  c = levelUp(levelUp(c, cls, {picks: four}), cls);
  return levelUp(c, cls, {picks: sixth});
}
const seven = (cls, sub, picks = {}, options = {}) => levelUp(six(cls, sub, options), cls, {picks});
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const pools = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const names = s => s.extras.features.map(f => f.name);
const feature = (s, name) => s.extras.features.find(f => f.name === name)?.description;
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
const offered = (c, id, p = draft(c)) => groups(c, p).find(g => g.id === id)?.options.map(o => o.value);
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}
const refused = (c, choices, id) => assert.ok(L.transition(c, {...draft(c), choices}, context(c)).errors.some(e => e.id === id), `${id} ${JSON.stringify(choices[id])}`);

// Constitution 16 after level 4: d12 +10, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 7.
const T7 = {1: 4, 2: 3, 3: 3, 4: 1}, H7 = {1: 4, 2: 3};
const CLASS = {
  barbarian: {hp: 75, speed: 40, pools: {'Ярость': 4}, features: ['Дикий инстинкт', 'Инстинктивный прыжок']},
  bard: {hp: 59, cast: [3, 11, T7], features: ['Контрочарование']},
  cleric: {hp: 59, cast: [4, 11, T7], pools: {'Проведение божественности': 3}, features: ['Благословленные удары: Божественный удар']},
  druid: {hp: 59, cast: [3, 11, T7], pools: {'Дикий облик': 3}, features: ['Ярость стихий: Мощные заклинания']},
  fighter: {hp: 67, pools: {'Второе дыхание': 3, 'Всплеск действий': 1}},
  monk: {hp: 59, speed: 45, pools: {'Очки сосредоточенности': 7}, features: ['Увёртливость']},
  paladin: {hp: 67, cast: [0, 7, H7], pools: {'Возложение рук (хиты)': 35, 'Проведение божественности (паладин)': 2}},
  ranger: {hp: 67, speed: 40, cast: [0, 7, H7], pools: {'Метка охотника без ячейки': 3}},
  rogue: {hp: 59, features: ['Увёртливость', 'Надёжный талант']},
  sorcerer: {hp: 51, cast: [5, 11, T7], pools: {'Очки чародейства': 7}, features: ['Воплощение чародейства']},
  warlock: {hp: 59, cast: [3, 8, {level: 4, count: 2}]},
  wizard: {hp: 51, cast: [4, 11, T7]}
};
// [subclass, features of level 7, always prepared from level 7, resources of level 7, other expectations]
const THIRD = {cast: [2, 5, {1: 4, 2: 2}]};
const SUBCLASSES = {
  barbarian: [['berserker', ''], ['wild-heart', ''], ['world-tree', ''], ['zealot', '', '', {'Воин богов (к12)': 5}]],
  bard: [['dance', ''], ['glamour', ''], ['lore', ''], ['valor', '']],
  cleric: [['life', '', 'aura-of-life death-ward'], ['light', '', 'arcane-eye wall-of-fire'], ['trickery', '', 'confusion dimension-door'], ['war', '', 'fire-shield freedom-of-movement']],
  druid: [['land', '', 'blight'], ['moon', '', 'fount-of-moonlight'], ['sea', '', 'control-water ice-storm'], ['stars', '']],
  fighter: [['battle-master', 'Познай своего врага', '', {'Познай своего врага': 1, 'Кости превосходства (к8)': 5}], ['champion', 'Боевой стиль: *'],
    ['eldritch-knight', 'Боевая магия', '', {}, THIRD], ['psi-warrior', 'Адепт-телекинетик: Усиленный пси прыжок|Адепт-телекинетик: Телекинетический толчок', '', {'Усиленный пси прыжок': 1, 'Кости пси-энергии (к8)': 6}]],
  monk: [['mercy', ''], ['shadow', ''], ['elements', ''], ['open-hand', '']],
  paladin: [['devotion', 'Аура преданности'], ['glory', 'Аура рвения', '', {}, {speed: 40}], ['ancients', 'Аура опеки'], ['vengeance', 'Неумолимый мститель']],
  ranger: [['beast-master', 'Исключительная дрессировка'], ['fey-wanderer', 'Заманивающий трюк'], ['gloom-stalker', 'Железный разум'], ['hunter', 'Оборонительная тактика: Побег от орды']],
  rogue: [['arcane-trickster', '', '', {}, THIRD], ['assassin', ''], ['soulknife', ''], ['thief', '']],
  sorcerer: [['aberrant', '', 'evards-black-tentacles summon-aberration'], ['clockwork', '', 'freedom-of-movement summon-construct'],
    ['draconic', '', 'arcane-eye charm-monster', {}, {hp: 58}], ['wild-magic', '']],
  warlock: [['archfey', '', 'dominate-beast greater-invisibility'], ['celestial', '', 'guardian-of-faith wall-of-fire', {'Лечащий свет (к6)': 8}],
    ['fiend', '', 'fire-shield wall-of-fire'], ['great-old-one', '', 'confusion summon-aberration']],
  wizard: [['abjurer', '', '', {'Волшебный щит (хиты)': 16}], ['diviner', ''], ['evoker', ''], ['illusionist', '']]
};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 7`, () => {
  assert.equal(list.length, Object.keys(CLASSES[cls].subclasses).length);
  for (const [sub, added, spells = '', own = {}, other = {}] of list) {
    const want = {...CLASS[cls], ...other}, before = six(cls, sub), c = levelUp(before), s = state(c), where = `${cls}/${sub}`;
    assert.equal(c.level, 7, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 3, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    if (want.speed) assert.equal(s.stats.speed, want.speed, `${where} speed`);
    for (const [name, max] of Object.entries({...want.pools, ...own})) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    const shown = names(s), had = names(state(before));
    for (const name of [...(want.features || []), ...added.split('|').filter(x => x && !x.includes('*'))]) {
      assert.ok(shown.includes(name), `${where}: no «${name}»`);
      assert.ok(!had.includes(name), `${where}: «${name}» already at 6`);
    }
    for (const id of words(spells)) assert.ok(s.extras.spells.some(x => x.id === id && x.status === 'prepared' && x.limitExempt), `${where}: ${id}`);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.equal(x.prepared.length - x.alwaysPrepared.length, prepared, `${where} prepared`);
      assert.deepEqual(clone(s.extras.spellcasting.pactSlots || s.extras.spellcasting.slotTiers), slots, `${where} slots`);
    }
  }
});

test('2024 level 7 opens only its own choices, and each one is checked', () => {
  const ids = (cls, sub) => { const c = six(cls, sub); return groups(c, L.begin(c, context(c))).map(g => g.id); };
  for (const [cls, sub, id, wrong] of [['cleric', 'life', 'blessed_strikes', 'primal-strike'], ['druid', 'sea', 'elemental_fury', 'divine-strike'], ['fighter', 'champion', 'extra_style', 'blessed_warrior'],
    ['fighter', 'battle-master', 'maneuvers', ['parry', 'parry']], ['ranger', 'hunter', 'defensive_tactics', 'colossus_slayer'], ['warlock', 'fiend', 'invocations', 'lifedrinker'], ['wizard', 'evoker', 'savant_spells', 'mage-armor']]) {
    assert.ok(ids(cls, sub).includes(id), `${cls}: ${id}`);
    const c = six(cls, sub), p = draft(c), without = clone(p.choices); delete without[id];
    refused(c, {...p.choices, [id]: wrong}, id);
    refused(c, without, id);
  }
  // Nothing else asks anything new: a gloom stalker without Wisdom saves takes them without a question, a sorcerer only the usual swaps.
  assert.ok(!ids('ranger', 'gloom-stalker').includes('iron_mind'));
  assert.deepEqual(ids('sorcerer', 'draconic').filter(id => !/remove|learn/.test(id)), []);
  for (const cls of ['barbarian', 'monk', 'rogue', 'paladin']) assert.deepEqual(ids(cls, Object.keys(CLASSES[cls].subclasses)[0]).filter(id => !/style|prepared|cantrip|learn|remove/.test(id)), [], cls);
});

test('2024 cleric and druid 7: Potent Spellcasting adds Wisdom to the class cantrips, the strikes mark weapons', () => {
  const row = (s, id) => s.extras.attacks.find(a => a.cantripId === id);
  const weapons = s => s.extras.attacks.filter(a => !['spell', 'unarmed'].includes(a.group));
  for (const [cls, sub, group, potent, strike, cantrip, die] of [['cleric', 'life', 'blessed_strikes', 'potent-spellcasting', 'divine-strike', 'sacred-flame', '2d8'],
    ['druid', 'sea', 'elemental_fury', 'potent-spellcasting', 'primal-strike', 'produce-flame', '2d8']]) {
    const before = six(cls, sub, {extra: {creation_cantrips: cls === 'cleric' ? ['sacred-flame', 'guidance', 'light'] : ['produce-flame', 'guidance']}});
    assert.equal(row(state(before), cantrip).damage, die);
    const mighty = levelUp(before, cls, {picks: {[group]: potent}}), blade = levelUp(before, cls, {picks: {[group]: strike}});
    sound(mighty, cls); sound(blade, cls);
    assert.equal(row(state(mighty), cantrip).damage, `${die}+2`);
    assert.equal(row(state(blade), cantrip).damage, die);
    const noted = s => weapons(s).filter(a => (a.notes || []).some(n => n.includes('+1к8'))).length;
    assert.ok(weapons(state(blade)).length && noted(state(blade)) === weapons(state(blade)).length, `${cls} strike note`);
    assert.equal(noted(state(mighty)), 0);
  }
  // Divine Spark grows with the level.
  assert.ok(feature(state(six('cleric', 'life')), 'Божественная искра').includes('1к8'));
  assert.ok(feature(state(seven('cleric', 'life')), 'Божественная искра').includes('2к8'));
});

test('2024 land druid 7: every land brings its spell of circle 4', () => {
  for (const [land, spell] of [['arid', 'blight'], ['polar', 'ice-storm'], ['temperate', 'freedom-of-movement'], ['tropical', 'polymorph']]) {
    const s = state(seven('druid', 'land', {}, {three: {land}}));
    assert.ok(casting(s, 'druid').alwaysPrepared.includes(spell), land);
  }
});

test('2024 battle master 7: two more manoeuvres, a fifth die and one optional swap', () => {
  const before = six('fighter', 'battle-master'), old = before.advancement.entries[1].choices.maneuvers, p = draft(before);
  const taken = c => names(state(c)).filter(n => n.startsWith('Приём: ')).length;
  assert.equal(p.choices.maneuver_remove, 'none');
  assert.ok(offered(before, 'maneuvers').every(id => !old.includes(id)));
  const c = levelUp(before);
  assert.equal(taken(c), 5);
  const swapped = levelUp(before, 'fighter', {picks: {maneuvers: ['parry', 'rally'].filter(id => !old.includes(id)).concat(['riposte', 'trip-attack']).filter((id, i, a) => !old.includes(id) && a.indexOf(id) === i).slice(0, 2), maneuver_remove: old[0]}});
  sound(swapped, 'swap');
  assert.equal(taken(swapped), 5);
  const answers = swapped.advancement.entries[5].choices, kept = L.inspect(swapped, context(swapped)).state.classStates.fighter.picks.maneuvers;
  assert.ok(!kept.includes(old[0]) && kept.includes(answers.maneuver_add) && answers.maneuvers.every(id => kept.includes(id)));
  assert.equal(new Set(kept).size, 5);
  refused(before, {...p.choices, maneuver_remove: old[0]}, 'maneuver_add');
  refused(before, {...p.choices, maneuver_remove: old[0], maneuver_add: p.choices.maneuvers[0]}, 'maneuver_add');
});

test('2024 champion 7: a second fighting style that no source repeats and that counts in the numbers', () => {
  const before = six('fighter', 'champion', {extra: {creation_style: 'archery'}}), options = offered(before, 'extra_style');
  assert.ok(!options.includes('archery') && options.includes('defense') && options.length === 9);
  refused(before, {...draft(before).choices, extra_style: 'archery'}, 'extra_style');
  const c = levelUp(before, 'fighter', {picks: {extra_style: 'defense'}});
  sound(c, 'second style');
  assert.deepEqual(names(state(c)).filter(n => n.startsWith('Боевой стиль: ')).sort(), ['Боевой стиль: Оборона', 'Боевой стиль: Стрельба']);
  // Neither a swap of the first style nor a later feat may repeat it.
  const p = draft(before, 'fighter', {picks: {extra_style: 'defense'}});
  assert.ok(!groups(before, p).find(g => g.id === 'style_change').options.some(o => o.value === 'archery'));
  refused(before, {...p.choices, style_change: 'defense'}, 'extra_style');
  const multi = L.selectClass(c, {version: 2}, 'fighter', context(c));
  assert.equal(multi.classId, 'fighter');
});

test('2024 gloom stalker 7: Wisdom saves, or Intelligence or Charisma when Wisdom is held already', () => {
  const plain = seven('ranger', 'gloom-stalker');
  assert.ok(state(plain).proficiencies.savingThrows.includes('wisdom'));
  assert.equal(state(plain).stats.saves.wisdom, state(six('ranger', 'gloom-stalker')).stats.saves.wisdom + 3);
  const before = six('ranger', 'gloom-stalker', {four: {asi_mode: 'feat', feat: 'resilient', feat_ability: 'wisdom'}});
  assert.deepEqual(offered(before, 'iron_mind'), ['intelligence', 'charisma']);
  const c = levelUp(before, 'ranger', {picks: {iron_mind: 'charisma'}}), s = state(c);
  sound(c, 'iron mind');
  assert.ok(s.proficiencies.savingThrows.includes('charisma') && !s.proficiencies.savingThrows.includes('intelligence'));
  assert.ok(names(s).includes('Железный разум: Харизма'));
});

test('2024 lore 7: one discovery may be swapped, also for a spell of circle 4', () => {
  const before = six('bard', 'lore', {sixth: {lore_discoveries: ['guidance', 'fireball']}}), p = draft(before);
  assert.equal(p.choices.lore_remove, 'none');
  assert.ok(!groups(before, p).some(g => g.id === 'lore_add'));
  sound(levelUp(before), 'kept');
  const c = levelUp(before, 'bard', {picks: {lore_remove: 'fireball', lore_add: 'wall-of-fire'}}), s = state(c), x = casting(s, 'bard');
  sound(c, 'swapped');
  assert.ok(x.alwaysPrepared.includes('wall-of-fire') && x.cantrips.includes('guidance') && !x.prepared.includes('fireball'));
  assert.equal(x.prepared.length - x.alwaysPrepared.length, 11);
  assert.equal(s.extras.spells.find(y => y.id === 'wall-of-fire').source, 'Магические открытия');
  assert.ok(!feature(s, 'Магические открытия').includes('Огненный шар'));
  // The new one is neither the dropped spell nor one the bard is learning on this level.
  const swap = draft(before, 'bard', {picks: {lore_remove: 'fireball'}}), options = groups(before, swap).find(g => g.id === 'lore_add').options.map(o => o.value);
  assert.ok(!options.includes('fireball') && options.every(id => S.SPELLS[id].level <= 4));
  for (const id of [swap.choices.learn].flat()) assert.ok(!options.includes(id), id);
  refused(before, {...p.choices, lore_remove: 'fireball'}, 'lore_add');
});

test('2024 warlock 7: a sixth invocation, and those of level 7 only from now on', () => {
  const before = six('warlock', 'fiend');
  assert.ok(offered(before, 'invocations').includes('whispers-of-the-grave'));
  const c = levelUp(before, 'warlock', {picks: {invocations: 'whispers-of-the-grave'}}), s = state(c);
  sound(c, 'whispers');
  assert.equal(names(s).filter(n => n.startsWith('Воззвание: ')).length, 6);
  assert.ok(s.extras.spells.some(x => x.id === 'speak-with-dead' && x.status === 'invocation'));
  const five = levelUp(levelUp(levelUp(two('warlock'), 'warlock', {subclass: 'fiend'}), 'warlock'), 'warlock');
  assert.ok(!offered(five, 'invocations')?.includes('whispers-of-the-grave'));
  assert.ok(!offered(five, 'invocation_add', draft(five, 'warlock', {picks: {invocation_remove: 'devils-sight'}}))?.includes('whispers-of-the-grave'));
});

test('2024 wizard 7: the school savant adds one spell and the book may take circle 4', () => {
  const before = six('wizard', 'evoker'), savant = offered(before, 'savant_spells');
  assert.ok(savant.includes('wall-of-fire') && savant.every(id => S.SPELLS[id].school === 'evo' && S.SPELLS[id].level <= 4));
  assert.equal(groups(before, draft(before)).find(g => g.id === 'savant_spells').count, 1);
  const c = levelUp(before, 'wizard', {picks: {savant_spells: 'wall-of-fire', book_add: ['polymorph', 'banishment']}});
  sound(c, 'wizard');
  const x = casting(state(c), 'wizard');
  for (const id of ['wall-of-fire', 'polymorph', 'banishment']) assert.ok(x.spellbook.includes(id), id);
  assert.equal(x.spellbook.length, casting(state(before), 'wizard').spellbook.length + 3);
});

test('2024 third casters reach circle 2 at level 7, half casters stay there', () => {
  for (const [cls, sub] of [['fighter', 'eldritch-knight'], ['rogue', 'arcane-trickster']]) {
    const before = six(cls, sub);
    assert.ok(offered(before, 'learn').some(id => S.SPELLS[id].level === 2), sub);
    assert.ok(offered(before, 'learn').every(id => S.SPELLS[id].level <= 2), sub);
  }
  assert.ok(offered(six('paladin', 'devotion'), 'prepared').every(id => S.SPELLS[id].level <= 2));
});

test('2024 spells of circle 4: all of the Player’s Handbook, in their class lists, with their flags', () => {
  const fourth = Object.values(S.SPELLS).filter(x => x.level === 4);
  assert.equal(fourth.length, 41);
  for (const x of fourth) assert.ok(x.label && x.text && x.time && x.range && Object.keys(S.LISTS).some(list => S.LISTS[list][4].includes(x.id)), x.id);
  assert.deepEqual(Object.fromEntries(Object.entries(S.LISTS).map(([cls, list]) => [cls, list[4].length])), {bard: 11, cleric: 10, druid: 21, paladin: 6, ranger: 7, sorcerer: 13, warlock: 6, wizard: 29});
  for (const list of Object.values(S.LISTS)) for (const id of list[4]) assert.equal(S.SPELLS[id]?.level, 4, id);
  assert.deepEqual(fourth.filter(x => x.ritual).map(x => x.id), ['divination']);
  assert.equal(fourth.filter(x => x.concentration).length, 24);
  // Every full caster and the warlock may take one at level 7, never earlier.
  for (const cls of ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard']) {
    const sub = Object.keys(CLASSES[cls].subclasses)[0], before = six(cls, sub), id = cls === 'wizard' ? 'book_add' : ['cleric', 'druid'].includes(cls) ? 'prepared' : 'learn';
    assert.ok(offered(before, id).some(spell => S.SPELLS[spell].level === 4), cls);
    assert.ok(!Object.values(before.advancement.entries).flatMap(e => Object.values(e.choices).flat()).some(value => S.SPELLS[value]?.level === 4), cls);
  }
});

test('2024 multiclass at character level 7: shared slots, circles by class level and features by class level', () => {
  const rows = [
    ['cleric wizard cleric wizard cleric wizard cleric', T7, null],
    ['paladin sorcerer paladin sorcerer sorcerer sorcerer sorcerer', {1: 4, 2: 3, 3: 3}, null],
    ['ranger druid druid druid druid druid druid', T7, null],
    ['warlock bard warlock bard bard bard warlock', H7, {level: 2, count: 2}],
    ['barbarian monk barbarian monk barbarian monk barbarian', null, null]
  ];
  for (const [path, slots, pact] of rows) {
    const [first, ...rest] = path.split(' ');
    let c = hero(first);
    for (const cls of rest) c = levelUp(c, cls);
    const s = state(c);
    sound(c, path);
    assert.equal(c.level, 7, path);
    assert.deepEqual(clone(s.extras.spellcasting?.slotTiers || null), slots, path);
    assert.deepEqual(clone(s.extras.spellcasting?.pactSlots || null), pact, path);
    // No class is high enough for circle 4, whatever the shared slots say.
    for (const x of s.extras.spellcastingByClass || []) assert.ok([...x.prepared, ...x.spellbook].filter(id => !x.alwaysPrepared.includes(id)).every(id => S.SPELLS[id].level <= 3), `${path} ${x.classId}`);
    assert.ok(!names(s).some(n => n.startsWith('Благословленные удары') || n === 'Увёртливость'), path);
  }
  // A species trait follows the character level, not the class level.
  let c = hero('fighter', {race: 'tiefling', race_sub: 'infernal', creation_racial_spell_ability: 'charisma'});
  for (const cls of words('fighter fighter fighter rogue rogue rogue')) c = levelUp(c, cls);
  sound(c, 'tiefling 7');
  assert.ok(state(c).extras.spells.some(x => x.id === 'darkness'));
});

test('2024 multiclass: every pair of classes reaches character level 7', () => {
  const ids = Object.keys(CLASS);
  for (const [a, b] of ids.map((id, i) => [id, ids[(i + 7) % ids.length]])) {
    let c = hero(a);
    for (const cls of [a, a, b, b, b, b]) c = levelUp(c, cls);
    assert.equal(c.level, 7, `${a} ${b}`);
    sound(c, `${a} ${b}`);
  }
});

// The journals and their sheets were written by the code of release 3.9.0, before level 7.
test('2024 journals of levels 1-6 saved before level 7 are read unchanged and go up', () => {
  const saved = require('./fixtures/ledger-2024-level6.json');
  assert.deepEqual([...new Set(Object.values(saved).map(x => x.character.level))].sort(), [1, 2, 3, 4, 5, 6]);
  for (const [name, {character, hp, features, spells}] of Object.entries(saved)) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    if (character.level !== 6) continue;
    const up = levelUp(character);
    assert.equal(up.level, 7, name);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, 5)), character.advancement.entries, name);
  }
});

// --- LSS ----------------------------------------------------------------------------------------------------------
const deps = {edition: '2024', config, rules: R, creation: C, levelup: L, spellIds: X.SPELL_IDS_2024, spellData: S.SPELLS};
const page = id => config.pages.find(p => p.id === id);
const texts = block => (block?.value?.data?.content || []).map(p => (p.content || []).map(n => n.text).join(''));
const sheetLines = out => { const d = JSON.parse(out[0].data); return ['prof', 'traits', 'attacks'].flatMap(key => texts(d.text[key])); };
function exportOf(c) {
  const {extras, stats} = state(c), race = page('race').options.find(o => o.value === c.race), classes = extras.classes;
  const labels = {class: classes.length > 1 ? classes.map(k => `${k.label} ${k.level}`).join(' / ') : classes[0].label, race: race.label, subrace: race.suboptions?.find(o => o.value === c.race_sub)?.label,
    background: page('background').options.find(o => o.value === c.background).label};
  return X.buildLssExport(c, labels, stats, {...extras, labels: R.LABELS, edition: '2024'});
}
const textOnly = wrapper => { const d = JSON.parse(wrapper.data); delete d.creatorSnapshot; return {...wrapper, data: JSON.stringify(d)}; };
const imported = wrapper => { const file = I.readLssFile(JSON.stringify([wrapper]), {edition: '2024'}); assert.equal(file.entries[0].support.ok, true); return I.recognize(file.entries[0], deps).character; };
function restored(character) {
  const {entries, sourceLevel = entries.length + 1} = character.lssImport.restore;
  let next = character;
  while (next.level < sourceLevel) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    next = L.commit(next, p, ctx);
  }
  return next;
}
const baselineOf = c => ({ac: state(c).stats.ac, speed: state(c).stats.speed, weapons: JSON.parse(exportOf(c)[0].data).weaponsList.map(row => row.name.value), ...X.creatorBaseline(exportOf(c))});
const view = c => { const s = state(c); return {stats: s.stats, features: s.extras.features.map(f => f.name + ': ' + f.description).sort(), spells: s.extras.spells.map(x => x.id + ' ' + x.status).sort(), attacks: s.extras.attacks.map(a => `${a.label} ${a.damage}`).sort()}; };

// [name, hero, the choices of level 7 a sheet read by its text must give back]
const LSS = [
  ['cleric', () => seven('cleric', 'light', {blessed_strikes: 'potent-spellcasting'}), ['blessed_strikes']],
  ['druid', () => seven('druid', 'moon', {elemental_fury: 'primal-strike'}), ['elemental_fury']],
  ['battle master', () => seven('fighter', 'battle-master'), ['maneuvers']],
  ['champion', () => seven('fighter', 'champion', {extra_style: 'defense'}), ['extra_style']],
  ['gloom stalker', () => seven('ranger', 'gloom-stalker', {iron_mind: 'charisma'}, {four: {asi_mode: 'feat', feat: 'resilient', feat_ability: 'wisdom'}}), ['iron_mind']],
  ['hunter', () => seven('ranger', 'hunter', {defensive_tactics: 'multiattack_defense'}), ['defensive_tactics']],
  ['warlock', () => seven('warlock', 'fiend', {invocations: 'whispers-of-the-grave'}), ['invocations']],
  ['wizard', () => seven('wizard', 'evoker', {savant_spells: 'wall-of-fire', book_add: ['polymorph', 'banishment']}), []],
  ['lore bard', () => seven('bard', 'lore', {lore_remove: 'fireball', lore_add: 'wall-of-fire'}, {sixth: {lore_discoveries: ['guidance', 'fireball']}}), []]
];
test('2024 LSS: a sheet of level 7 is restored from the creator mark exactly and merges without doubled lines', () => {
  for (const [name, build] of LSS) {
    const c = build(), out = exportOf(c), character = imported(out[0]);
    assert.equal(character.lssImport.restore.entries.length, 6, name);
    const back = restored(character);
    assert.deepEqual(view(back), view(c), name);
    const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
    assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
    assert.deepEqual(merged[0].spells, out[0].spells, name);
  }
});

test('2024 LSS: a sheet of level 7 without the mark is read by its text, choices of level 7 included', () => {
  for (const [name, build, ids] of LSS) {
    const c = build(), read = imported(textOnly(exportOf(c)[0]));
    assert.equal(read.lssImport.restore.sourceLevel, 7, name);
    const before = {...clone(c), level: 6, lssImport: read.lssImport};
    before.advancement.entries.length = 5;
    const plan = I.buildRestorePlan(before, context(before), deps), wanted = c.advancement.entries[5].choices;
    for (const id of ids) assert.deepEqual([plan.choices[id] || []].flat().sort(), [wanted[id]].flat().sort(), `${name} ${id}`);
  }
  // The manoeuvres of level 3 are the first ones of the sheet.
  const c = seven('fighter', 'battle-master'), read = imported(textOnly(exportOf(c)[0]));
  const before = {...clone(c), level: 2, lssImport: read.lssImport};
  before.advancement.entries.length = 1;
  assert.deepEqual([...I.buildRestorePlan(before, context(before), deps).choices.maneuvers].sort(), [...c.advancement.entries[1].choices.maneuvers].sort());
});

test('2024 LSS: spells of circle 4 go as cards of the 2024 catalogue, the others stay in the text', () => {
  const c = seven('wizard', 'evoker', {savant_spells: 'wall-of-fire', book_add: ['polymorph', 'summon-aberration']}), out = exportOf(c), data = JSON.parse(out[0].data);
  for (const id of ['wall-of-fire', 'polymorph']) assert.ok(out[0].spells.book.includes(X.SPELL_IDS_2024[id]), id);
  assert.equal(X.SPELL_IDS_2024['summon-aberration'], undefined);
  assert.ok(sheetLines(out).some(line => line.startsWith('Вызов аберрации (4-й уровень') && line.includes('карточки нет')));
  assert.deepEqual(data.spells['slots-4'], {value: 1});
  const read = imported(textOnly(out[0])), found = read.lssImport.restore.spells.map(x => x.id);
  for (const id of ['wall-of-fire', 'polymorph', 'summon-aberration']) assert.ok(found.includes(id), id);
});
