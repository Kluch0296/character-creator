'use strict';
// PHB 2024 multiclassing up to character level 3. The tables below are copied by hand from the rules, never from program output.
// A representative sample of class pairs always runs; FULL_2024=1 adds every ordered pair and three-class combination.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../advancement-2024.js'), {SPELLS, LISTS} = require('../spells-2024.js');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const CLASSES = ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'];
const clone = x => JSON.parse(JSON.stringify(x)), sorted = list => [...list].sort();
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
// Each inner list is one requirement: 13 or more in any of its abilities.
const NEEDS = {barbarian: [['strength']], bard: [['charisma']], cleric: [['wisdom']], druid: [['wisdom']], fighter: [['strength', 'dexterity']], monk: [['dexterity'], ['wisdom']], paladin: [['strength'], ['charisma']], ranger: [['dexterity'], ['wisdom']], rogue: [['dexterity']], sorcerer: [['charisma']], warlock: [['charisma']], wizard: [['intelligence']]};
const DIE = {barbarian: 12, fighter: 10, paladin: 10, ranger: 10, bard: 8, cleric: 8, druid: 8, monk: 8, rogue: 8, warlock: 8, sorcerer: 6, wizard: 6};
// What the first level of a class that is not the starting one grants.
const ENTRY = {
  barbarian: {armor: 'shield', weapons: 'martial'}, bard: {armor: 'light', skills: 1, tools: 1}, cleric: {armor: 'light medium shield'}, druid: {armor: 'light shield', languages: 1},
  fighter: {armor: 'light medium shield', weapons: 'martial'}, monk: {}, paladin: {armor: 'light medium shield', weapons: 'martial'}, ranger: {armor: 'light medium shield', weapons: 'martial', skills: 1},
  rogue: {armor: 'light', tools: 1, skills: 1, languages: 2, expertise: 2}, sorcerer: {}, warlock: {armor: 'light'}, wizard: {}
};
// Prepared spells of one class by its own level.
const PREPARED = {bard: [4, 5, 6], cleric: [4, 5, 6], druid: [4, 5, 6], wizard: [4, 5, 6], sorcerer: [2, 4, 6], warlock: [2, 3, 4], paladin: [2, 3, 4], ranger: [2, 3, 4]};
const CANTRIPS = {bard: 2, cleric: 3, druid: 2, sorcerer: 4, warlock: 2, wizard: 3, paladin: 0, ranger: 0};
const ABILITY = {bard: 'charisma', cleric: 'wisdom', druid: 'wisdom', paladin: 'charisma', ranger: 'wisdom', sorcerer: 'charisma', warlock: 'charisma', wizard: 'intelligence'};

// Every final ability is 14 unless given; the soldier adds +1 to Strength, Dexterity and Constitution.
// Orders and invocations are fixed so that they grant no proficiency of their own.
function hero(cls, finals = {}, extra = {}) {
  const all = {strength: 14, dexterity: 14, constitution: 14, intelligence: 14, wisdom: 14, charisma: 14, ...finals};
  const abilities = Object.fromEntries(Object.entries(all).map(([id, value]) => [id, value - (['strength', 'dexterity', 'constitution'].includes(id) ? 1 : 0)]));
  return Object.assign(create({class: cls, race: 'orc', background: 'soldier', abilities, creation_order: cls === 'cleric' ? 'thaumaturge' : cls === 'druid' ? 'magician' : undefined, creation_invocation: cls === 'warlock' ? 'armor-of-shadows' : undefined, ...extra}),
    {creation_worn_armor: 'none', creation_shield_equipped: 'no'});
}
const entryPicks = cls => cls === 'cleric' ? {'cleric:creation_order': 'thaumaturge'} : cls === 'druid' ? {'druid:creation_order': 'magician'} : cls === 'warlock' ? {'warlock:creation_invocation': 'armor-of-shadows'} : {};
// Takes one level in each class of `path` after the starting one.
function build(first, ...path) {
  let c = hero(first);
  for (const cls of path) c = levelUp(c, cls, {picks: L.inspect(c, context(c)).state.classStates[cls] ? {} : entryPicks(cls)});
  return c;
}

test('2024 multiclass requirements: 13+ for the new class and every class already held', () => {
  const low = {strength: 8, dexterity: 8, constitution: 14, intelligence: 8, wisdom: 8, charisma: 8};
  for (const held of CLASSES) for (const next of CLASSES) {
    if (held === next) continue;
    const need = [...NEEDS[held], ...NEEDS[next]], finals = {...low, ...Object.fromEntries(need.map(any => [any[0], 13]))};
    const eligible = f => { const c = hero(held, f, {creation_order: undefined}); return L.classOptions(c, context(c)).find(o => o.value === next); };
    assert.equal(eligible(finals).eligible, true, `${held} > ${next}`);
    assert.deepEqual(eligible(finals).unmet, []);
    // Lower one required group at a time: both its alternatives drop below 13.
    for (const any of need) {
      const found = eligible({...finals, ...Object.fromEntries(any.map(id => [id, 12]))});
      // A group may still be met by another requirement's ability (Fighter takes Strength or Dexterity).
      const rest = need.every(group => group.some(id => (any.includes(id) ? 12 : finals[id]) >= 13));
      assert.equal(found.eligible, rest, `${held} > ${next} without ${any}`);
    }
  }
});

test('2024 Fighter takes Strength or Dexterity, Monk and Paladin need both', () => {
  const eligible = (finals, next) => { const c = hero('wizard', finals); return L.classOptions(c, context(c)).find(o => o.value === next).eligible; };
  const low = {strength: 8, dexterity: 8, wisdom: 8, charisma: 8};
  assert.equal(eligible({...low, strength: 13}, 'fighter'), true);
  assert.equal(eligible({...low, dexterity: 13}, 'fighter'), true);
  assert.equal(eligible({...low, dexterity: 13}, 'monk'), false);
  assert.equal(eligible({...low, strength: 13}, 'paladin'), false);
  assert.equal(eligible({...low, strength: 13, charisma: 13}, 'paladin'), true);
});

test('2024 an unmet requirement blocks the new class but not the held one', () => {
  const c = hero('wizard', {intelligence: 10}), ctx = context(c), p = L.begin(c, ctx);
  assert.equal(p.classId, 'wizard');
  assert.equal(L.classOptions(c, ctx).find(o => o.value === 'wizard').eligible, true);
  assert.equal(L.classOptions(c, ctx).find(o => o.value === 'sorcerer').eligible, false);
  assert.throws(() => L.selectClass(c, p, 'sorcerer', ctx));
  assert.ok(L.transition(c, {...p, classId: 'sorcerer', hp: {mode: 'average', value: 4}, choices: {}}, ctx).errors.length);
  assert.equal(levelUp(c).level, 2);
});

test('2024 a second class grants its entry proficiencies, no saving throws and no equipment', () => {
  for (const cls of CLASSES) {
    const first = cls === 'sorcerer' ? 'wizard' : 'sorcerer', one = hero(first), two = levelUp(one, cls, {picks: entryPicks(cls)});
    const a = state(one), b = state(two), want = ENTRY[cls];
    for (const kind of ['armor', 'weapons']) assert.deepEqual(sorted(b.proficiencies[kind].filter(id => !a.proficiencies[kind].includes(id))), sorted((want[kind] || '').split(' ').filter(Boolean)), `${cls} ${kind}`);
    for (const kind of ['skills', 'tools', 'languages', 'expertise']) assert.equal(b.proficiencies[kind].length - a.proficiencies[kind].length, want[kind] || 0, `${cls} ${kind}`);
    assert.deepEqual(b.proficiencies.savingThrows, a.proficiencies.savingThrows, cls);
    assert.deepEqual(b.proficiencies.errors, [], cls);
    assert.deepEqual(b.extras.equipment, a.extras.equipment, cls);
    assert.deepEqual(b.extras.money, a.extras.money, cls);
  }
  const rogue = state(build('sorcerer', 'rogue')).proficiencies;
  assert.ok(rogue.languages.includes('thieves_cant') && rogue.tools.includes('thieves_tools'));
  assert.ok(state(build('sorcerer', 'druid')).proficiencies.languages.includes('druidic'));
});

test('2024 the first level of every class is complete on a second class', () => {
  const s = cls => state(levelUp(hero(cls === 'sorcerer' ? 'wizard' : 'sorcerer'), cls, {picks: entryPicks(cls)}));
  const has = (cls, name) => assert.ok(s(cls).extras.features.some(f => f.name.startsWith(name)), `${cls}: ${name}`);
  for (const [cls, name] of [['barbarian', 'Ярость'], ['bard', 'Бардовское вдохновение'], ['cleric', 'Божественный орден'], ['druid', 'Друидический язык'], ['druid', 'Природный орден'], ['fighter', 'Боевой стиль'], ['fighter', 'Второе дыхание'],
    ['monk', 'Боевые искусства'], ['paladin', 'Возложение рук'], ['ranger', 'Избранный враг'], ['rogue', 'Коварная атака'], ['rogue', 'Воровской жаргон'], ['sorcerer', 'Врождённое чародейство'], ['warlock', 'Воззвание'], ['warlock', 'Магия договора'], ['wizard', 'Магическое восстановление']]) has(cls, name);
  for (const cls of ['barbarian', 'fighter', 'paladin', 'ranger', 'rogue']) has(cls, 'Оружейное мастерство');
});

test('2024 second-class hit points are average or rolled, at least 1, and pooled by die', () => {
  // Fighter 10 + 2, then a Wizard level: 4 + 2.
  const c = hero('fighter'), two = levelUp(c, 'wizard');
  assert.equal(state(two).stats.hp, 18);
  assert.deepEqual(Object.fromEntries(state(two).stats.hitDicePools.map(x => [x.die, x.count])), {10: 1, 6: 1});
  assert.equal(state(levelUp(two, 'barbarian')).stats.hp, 18 + 9);
  assert.equal(state(levelUp(c, 'barbarian', {method: 12})).stats.hp, 12 + 14);
  assert.deepEqual(state(levelUp(levelUp(c, 'paladin'), 'ranger')).stats.hitDicePools, [{die: 10, count: 3}]);
  const frail = hero('fighter', {constitution: 3});
  assert.equal(state(frail).stats.hp, 6);
  assert.equal(state(levelUp(frail, 'wizard')).stats.hp, 7);
  assert.equal(state(levelUp(frail, 'wizard', {method: 1})).stats.hp, 7);
  assert.equal(L.hpGain(frail, draft(frail, 'wizard'), context(frail)).gain, 1);
});

test('2024 proficiency bonus and level follow the total level', () => {
  const s = state(build('fighter', 'wizard', 'cleric'));
  assert.equal(s.stats.level, 3);
  assert.equal(s.stats.proficiencyBonus, 2);
  assert.deepEqual(s.extras.classes.map(x => [x.id, x.level]), [['fighter', 1], ['wizard', 1], ['cleric', 1]]);
});

// [path, shared slots, pact slots]
const SLOTS = [
  [['cleric', 'wizard'], {1: 3}], [['cleric', 'wizard', 'wizard'], {1: 4, 2: 2}], [['bard', 'sorcerer', 'druid'], {1: 4, 2: 2}],
  [['wizard', 'paladin'], {1: 3}], [['wizard', 'ranger', 'ranger'], {1: 3}], [['wizard', 'wizard', 'paladin'], {1: 4, 2: 2}], [['cleric', 'paladin', 'ranger'], {1: 3}],
  [['paladin', 'ranger'], {1: 2}], [['paladin', 'paladin', 'ranger'], {1: 3}], [['ranger', 'ranger', 'paladin'], {1: 3}],
  [['fighter', 'wizard'], {1: 2}], [['wizard', 'fighter', 'fighter'], {1: 2}], [['wizard', 'wizard', 'fighter'], {1: 3}], [['ranger', 'ranger', 'rogue'], {1: 2}], [['paladin', 'fighter', 'paladin'], {1: 2}],
  [['warlock', 'wizard'], {1: 2}, {level: 1, count: 1}], [['warlock', 'warlock', 'wizard'], {1: 2}, {level: 1, count: 2}], [['wizard', 'wizard', 'warlock'], {1: 3}, {level: 1, count: 1}],
  [['warlock', 'cleric', 'bard'], {1: 3}, {level: 1, count: 1}], [['warlock', 'paladin'], {1: 2}, {level: 1, count: 1}],
  [['warlock', 'fighter', 'fighter'], undefined, {level: 1, count: 1}], [['barbarian', 'warlock', 'warlock'], undefined, {level: 1, count: 2}]
];
test('2024 slot tables: full, half (round up), one caster class and Pact Magic apart', () => {
  for (const [[first, ...path], shared, pact] of SLOTS) {
    const {spellcasting} = state(build(first, ...path)).extras, where = [first, ...path].join(' > ');
    assert.deepEqual(clone(spellcasting.slotTiers || null), shared || null, where);
    assert.deepEqual(clone(spellcasting.pactSlots || null), pact || null, where);
  }
});

test('2024 a third caster alone uses its own table', () => {
  for (const [cls, sub] of [['fighter', 'eldritch-knight'], ['rogue', 'arcane-trickster']]) {
    const c = levelUp(build(cls, cls), cls, {subclass: sub}), {spellcasting} = state(c).extras;
    assert.deepEqual(clone(spellcasting.slotTiers), {1: 2}, sub);
    assert.equal(spellcasting.pactSlots, undefined, sub);
  }
});

test('2024 each class prepares spells by its own level', () => {
  const s = state(build('wizard', 'wizard', 'cleric')), casting = Object.fromEntries(s.extras.spellcastingByClass.map(x => [x.classId, x]));
  assert.equal(casting.wizard.prepared.length, 5);
  assert.equal(casting.wizard.spellbook.length, 8);
  assert.equal(casting.cleric.prepared.length, 4);
  assert.deepEqual([casting.wizard.cantripCount, casting.cleric.cantripCount], [3, 4]);
  // Shared slots reach the 2nd level, but neither class can prepare such spells.
  assert.deepEqual(clone(s.extras.spellcasting.slotTiers), {1: 4, 2: 2});
  for (const x of Object.values(casting)) assert.ok([...x.prepared, ...x.spellbook].every(id => SPELLS[id].level === 1), x.classId);
  assert.ok(casting.cleric.prepared.every(id => LISTS.cleric[1].includes(id)));
});

test('2024 styles and weapon masteries are not repeated across classes; the best armour formula applies', () => {
  const paladin = levelUp(build('fighter', 'paladin'), 'paladin'), styles = state(paladin).extras.features.filter(f => f.name.startsWith('Боевой стиль: ')).map(f => f.name);
  assert.equal(styles.length, 2);
  assert.equal(new Set(styles).size, 2);
  const mastery = L.inspect(paladin, context(paladin)).state.classStates, picked = [...mastery.fighter.mastery, ...mastery.paladin.mastery];
  assert.equal(picked.length, 5);
  assert.equal(new Set(picked).size, 5);
  const ac = finals => { let c = hero('barbarian', finals); c = levelUp(c, 'monk'); return state(c).stats.ac; };
  assert.equal(ac({constitution: 16, wisdom: 14}), 15);
  assert.equal(ac({constitution: 14, wisdom: 18}), 16);
});

test('2024 multiclass reset, frozen inputs and nothing past the limit', () => {
  const one = freeze(hero('cleric')), two = freeze(levelUp(one, 'wizard')), three = freeze(levelUp(two, 'fighter'));
  state(three);
  assert.equal(three.level, 3);
  assert.deepEqual(clone(L.reset(three)), {...clone(one), level: 1});
  let top = levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(three, 'wizard'), 'cleric'), 'wizard'), 'cleric'), 'wizard'), 'cleric');
  assert.equal(top.level, 9);
  assert.equal((top = levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(levelUp(top, 'wizard'), 'cleric'), 'wizard'), 'cleric'), 'wizard'), 'cleric'), 'wizard'), 'cleric'), 'wizard')).level, L.maxLevel - 2);
  assert.equal((top = levelUp(levelUp(top, 'cleric'), 'wizard')).level, L.maxLevel);
  assert.throws(() => L.begin(top, context(top)));
  assert.equal(two.advancement.entries.length, 1);
});

// Independent check of one finished hero of level 3; `path` lists the class of every level.
function check(path) {
  const where = path.join(' > '), c = build(...path), ctx = context(c), inspected = L.inspect(c, ctx), s = state(c), levels = {};
  for (const cls of path) levels[cls] = (levels[cls] || 0) + 1;
  assert.deepEqual(inspected.errors, [], where);
  assert.deepEqual(s.proficiencies.errors, [], where);
  assert.equal(c.level, 3, where);
  assert.equal(s.stats.hp, DIE[path[0]] + 2 + path.slice(1).reduce((sum, cls) => sum + DIE[cls] / 2 + 3, 0), `${where} hp`);
  const dice = {};
  for (const cls of path) dice[DIE[cls]] = (dice[DIE[cls]] || 0) + 1;
  assert.deepEqual(Object.fromEntries(s.stats.hitDicePools.map(x => [x.die, x.count])), dice, `${where} hit dice`);

  const casting = s.extras.spellcastingByClass || [], casters = Object.keys(levels).filter(cls => ABILITY[cls]);
  assert.deepEqual(sorted(casting.map(x => x.classId)), sorted(casters), `${where} casters`);
  for (const x of casting) {
    const free = x.alwaysPrepared, where2 = `${where}: ${x.classId}`;
    assert.equal(x.level, levels[x.classId], where2);
    assert.equal(x.ability, ABILITY[x.classId], where2);
    assert.equal(x.saveDC, 8 + 2 + 2, where2);
    assert.equal(x.cantripCount, CANTRIPS[x.classId] + (['cleric', 'druid'].includes(x.classId) ? 1 : 0), `${where2} cantrips`);
    assert.equal(x.prepared.filter(id => !free.includes(id)).length, PREPARED[x.classId][x.level - 1], `${where2} prepared`);
    assert.equal(new Set(x.prepared).size, x.prepared.length, where2);
    const max = x.level === 3 && !['paladin', 'ranger'].includes(x.classId) ? 2 : 1;
    assert.ok(x.prepared.filter(id => !free.includes(id)).every(id => SPELLS[id].level <= max), `${where2} spell level`);
  }
  // Slots: one Spellcasting class keeps its own table, several use full + half of Paladin and Ranger (round up).
  const shared = casters.filter(cls => cls !== 'warlock'), half = cls => ['paladin', 'ranger'].includes(cls);
  const table = [{1: 2}, {1: 3}, {1: 4, 2: 2}];
  let slots = null;
  if (shared.length === 1) slots = half(shared[0]) ? [{1: 2}, {1: 2}, {1: 3}][levels[shared[0]] - 1] : table[levels[shared[0]] - 1];
  else if (shared.length) slots = table[shared.filter(cls => !half(cls)).reduce((n, cls) => n + levels[cls], 0) + Math.ceil(shared.filter(half).reduce((n, cls) => n + levels[cls], 0) / 2) - 1];
  assert.deepEqual(clone(s.extras.spellcasting?.slotTiers || null), slots, `${where} slots`);
  assert.deepEqual(clone(s.extras.spellcasting?.pactSlots || null), levels.warlock ? [{level: 1, count: 1}, {level: 1, count: 2}, {level: 2, count: 2}][levels.warlock - 1] : null, `${where} pact`);

  const rows = s.extras.attacks.map(a => a.id), names = s.extras.features.map(f => `${f.name}\n${f.description}`);
  assert.equal(new Set(rows).size, rows.length, `${where} attack rows`);
  assert.equal(new Set(names).size, names.length, `${where} features`);
  assert.doesNotMatch(JSON.stringify([s.extras.features, s.extras.resources, s.extras.attacks, s.extras.spells]), /undefined|NaN|\[object/, where);
}

test('2024 representative class pairs and three-class heroes', () => {
  CLASSES.forEach((a, index) => {
    const b = CLASSES[(index + 1) % 12], far = CLASSES[(index + 5) % 12];
    check([a, b, a]);
    check([a, far, far]);
    check([a, b, far]);
  });
});

test('2024 every ordered pair and three-class combination', {skip: process.env.FULL_2024 !== '1' && 'set FULL_2024=1'}, () => {
  for (const a of CLASSES) for (const b of CLASSES) {
    if (a === b) continue;
    check([a, b, a]);
    check([a, b, b]);
    check([a, a, b]);
    for (const third of CLASSES) if (third !== a && third !== b) check([a, b, third]);
  }
});
