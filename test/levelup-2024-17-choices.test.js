'use strict';
// PHB 2024 character level 17: choices of the level, the ninth circle, multiclass and the old journals.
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
const at16 = (cls, sub, extra = {}) => solo(cls, 16, {sub, picks: {[`${cls} 4`]: asi('constitution'), 'fighter 6': asi('dexterity'), [`${cls} 8`]: asi(NEXT[cls]), 'rogue 10': asi('wisdom'), [`${cls} 12`]: asi('wisdom'), 'fighter 14': asi('charisma'), [`${cls} 16`]: asi(NEXT[cls]), 'cleric 7': {blessed_strikes: 'divine-strike'}, ...extra}});

const path = (...parts) => parts.reduce((list, x, i) => i % 2 ? list : [...list, ...Array(parts[i + 1]).fill(x)], []);
const ninth = list => Object.values(S.SPELLS).filter(s => s.level === 9 && S.LISTS[list][9].includes(s.id)).map(s => s.id);

test('2024 level 17: there are sixteen circle 9 spells, and every one is on a class list', () => {
  const all = Object.values(S.SPELLS).filter(s => s.level === 9);
  assert.equal(all.length, 16);
  for (const s of all) assert.ok(Object.values(S.LISTS).some(list => list[9]?.includes(s.id)), s.id);
  for (const cls of ['paladin', 'ranger']) assert.equal(S.LISTS[cls][9], undefined);
});

test('2024 level 17: a warlock takes a circle 9 arcanum, keeps the others and may later only swap within a circle', () => {
  const before = at16('warlock', 'fiend'), offer = offered(before, 'arcanum');
  assert.deepEqual([...offer].sort(), ninth('warlock').sort());
  const c = levelUp(before, 'warlock', {picks: {arcanum: 'foresight'}}), s = state(c);
  sound(c, 'warlock 17');
  const arcana = s.extras.spells.filter(x => x.source === 'Таинственный арканум');
  assert.deepEqual(arcana.map(x => S.SPELLS[x.id].level).sort(), [6, 7, 8, 9]);
  assert.ok(arcana.every(x => x.slotless));
  assert.equal(pools(s)['Таинственный арканум: «Предвидение»'], 1);
  const held = arcana.find(x => S.SPELLS[x.id].level === 8).id;
  const offers = offered(before, 'arcanum_add', {arcanum_remove: held});
  assert.ok(offers.length && offers.every(id => S.SPELLS[id].level === 8 && id !== held), 'the swap stays in its circle');
  assert.equal(offered(before, 'arcanum_remove').includes('foresight'), false);
});

test('2024 level 17: a sorcerer gains two more Metamagic options, not the held ones', () => {
  const before = at16('sorcerer', 'aberrant'), held = state(before).extras.features.filter(f => f.name.startsWith('Метамагия: ')).length;
  assert.equal(held, 4);
  const p = draft(before), group = groups(before, p).find(g => g.id === 'metamagic');
  assert.equal(group.count, 2);
  const c = levelUp(before), s = state(c);
  assert.equal(names(s).filter(name => name.startsWith('Метамагия: ')).length, 6);
  const metamagic = names(s).filter(name => name.startsWith('Метамагия: '));
  assert.equal(new Set(metamagic).size, 6);
});

test('2024 level 17: full casters may take circle 9 spells', () => {
  for (const cls of ['cleric', 'druid']) {
    const before = at16(cls, SUBCLASSES[cls][0]);
    assert.ok(ninth(cls).every(id => offered(before, 'prepared').includes(id)), cls);
  }
  for (const cls of ['bard', 'sorcerer']) {
    const before = at16(cls, SUBCLASSES[cls][0]);
    assert.ok(ninth(cls).every(id => offered(before, 'learn').includes(id)), cls);
  }
  // Magical Secrets: the bard also sees the ninth circle of the other three lists.
  const bard = at16('bard', 'lore'), seen = offered(bard, 'learn');
  for (const list of ['cleric', 'druid', 'wizard']) assert.ok(ninth(list).every(id => seen.includes(id)), list);
  const picked = levelUp(bard, 'bard', {picks: {learn: 'mass-heal'}});
  assert.ok(state(picked).extras.spells.some(x => x.id === 'mass-heal' && x.classId === 'bard'));
});

test('2024 level 17: the wizard writes three circle 9 spells at most, one of them of the school of the subclass', () => {
  for (const [sub, school] of [['abjurer', 'abj'], ['diviner', 'div'], ['evoker', 'evo'], ['illusionist', 'ill']]) {
    const before = at16('wizard', sub), savant = offered(before, 'savant_spells');
    assert.ok(savant.every(id => S.SPELLS[id].school === school), sub);
    const own = ninth('wizard').filter(id => S.SPELLS[id].school === school);
    assert.ok(own.every(id => savant.includes(id)), sub);
    assert.ok(ninth('wizard').filter(id => S.SPELLS[id].school !== school).every(id => offered(before, 'book_add').includes(id)), sub);
    const c = levelUp(before), s = casting(state(c), 'wizard');
    assert.equal(s.spellbook.length - casting(state(before), 'wizard').spellbook.length, 3, sub);
    assert.equal(s.preparedCount, 22);
  }
});

test('2024 level 17: the Ritual Caster takes one more ritual when the bonus rises to +6', () => {
  const before = solo('wizard', 16, {sub: 'evoker', picks: {'wizard 4': feat('ritual-caster', {feat_ability: 'intelligence'})}});
  assert.equal(groups(before, draft(before)).find(g => g.id === 'feat_ritual_add')?.count, 1);
  const c = levelUp(before);
  sound(c, 'ritual caster 17');
  const rituals = s => s.extras.spells.filter(x => x.source?.includes('Ритуальный заклинатель')).length;
  assert.equal(rituals(state(c)) - rituals(state(before)), 1);
});

test('2024 level 17: multiclass slots, bonus and dice follow the character level, features the class level', () => {
  const mixed = build(path('wizard', 16, 'cleric', 1), {subs: {wizard: 'evoker'}}), s = state(mixed);
  sound(mixed, 'wizard 16 / cleric 1');
  assert.equal(s.stats.proficiencyBonus, 6);
  assert.equal(s.extras.spellcasting.slotTiers[9], 1);
  assert.ok(s.extras.spells.every(x => S.SPELLS[x.id].level < 9), 'a slot of circle 9, no spell of it');
  const fighter = build(path('fighter', 16, 'rogue', 1), {subs: {fighter: 'champion'}}), f = state(fighter);
  sound(fighter, 'fighter 16 / rogue 1');
  assert.deepEqual([pools(f)['Всплеск действий'], pools(f)['Неукротимый']], [1, 2]);
  const monk = build(path('monk', 16, 'fighter', 1), {subs: {monk: 'open-hand'}});
  assert.ok(!names(state(monk)).includes('Дрожащая ладонь'));
  assert.match(feature(state(monk), 'Боевые искусства'), /к10/);
  const paladin = build(path('paladin', 16, 'ranger', 1), {subs: {paladin: 'devotion'}}), p = state(paladin);
  assert.ok(!p.extras.spells.some(x => x.id === 'commune'));
  const half = build(path('wizard', 9, 'cleric', 8), {subs: {wizard: 'evoker', cleric: 'life'}});
  sound(half, 'wizard 9 / cleric 8');
  assert.equal(state(half).extras.spellcasting.slotTiers[9], 1);
  assert.ok(!names(state(half)).includes('Высшее исцеление'));
});

test('2024 level 17: every ordered pair of classes can reach 17 from 16, sampled in both orders', () => {
  const classes = Object.keys(CLASSES);
  const ready = (cls, level) => level >= 3 ? {[cls]: SUBCLASSES[cls][0]} : {};
  for (let i = 0; i < classes.length; i++) {
    const a = classes[i], b = classes[(i + 5) % classes.length], extra = {abilities: {strength: 15, dexterity: 15, constitution: 14, intelligence: 15, wisdom: 15, charisma: 15}};
    const c = build(path(a, 3, b, 13), {subs: {...ready(a, 3), ...ready(b, 13)}, extra});
    const next = levelUp(c, i % 2 ? a : b);
    assert.equal(next.level, 17, a + ' ' + b);
    sound(next, a + ' ' + b);
    assert.equal(state(next).stats.proficiencyBonus, 6);
  }
});

test('2024 journals saved before level 17 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level10', 'ledger-2024-level12', 'ledger-2024-level14', 'ledger-2024-level15', 'ledger-2024-level16']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    if (file !== 'ledger-2024-level16') continue;
    const up = levelUp(character);
    assert.equal(up.level, 17, name);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
