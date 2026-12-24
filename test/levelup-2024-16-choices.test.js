'use strict';
// PHB 2024 character level 16: Ability Score Improvements taken again and again, multiclass and the old journals.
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
const at = (s, id) => s.stats.abilities[id];
const raised = c => c.advancement.entries.filter(e => e.choices.asi_mode).length;
const path = (...parts) => parts.reduce((list, x, i) => i % 2 ? list : [...list, ...Array(parts[i + 1]).fill(x)], []);
const lines = s => s.extras.features.filter(f => f.name === 'Увеличение характеристик').map(f => f.description);
const strong = (level, picks) => solo('fighter', level, {sub: 'champion', picks});

test('2024 level 16: a fighter has six improvements, and a score stops at 20', () => {
  const c = strong(15, {'fighter 4': asi('strength'), 'fighter 6': asi('strength'), 'fighter 8': asi('strength'), 'fighter 12': asi('dexterity'), 'fighter 14': asi('dexterity')});
  assert.equal(at(state(c), 'strength'), 20);
  assert.equal(offered(c, 'asi_ability').includes('strength'), false);
  const up = levelUp(c, 'fighter', {picks: asi('dexterity')});
  sound(up, 'six improvements');
  assert.equal(raised(up), 6);
  assert.equal(at(state(up), 'dexterity'), 20);
  const nearly = strong(15, {'fighter 4': asi('strength'), 'fighter 6': asi('strength'), 'fighter 8': asi(['strength', 'wisdom']), 'fighter 12': asi('dexterity'), 'fighter 14': asi('dexterity')});
  assert.equal(at(state(nearly), 'strength'), 19);
  assert.equal(at(state(levelUp(nearly, 'fighter', {picks: asi('strength')})), 'strength'), 20);
});

test('2024 level 16: feats are not repeated, the Elemental Adept is, with another element, up to five times', () => {
  const element = e => feat('elemental-adept', {feat_element: e, feat_ability: 'intelligence'});
  const wizard = solo('wizard', 15, {sub: 'evoker', picks: {'wizard 4': element('fire'), 'wizard 8': element('cold'), 'wizard 12': element('acid')}});
  assert.ok(offered(wizard, 'feat', {asi_mode: 'feat'}).includes('elemental-adept'));
  assert.deepEqual(offered(wizard, 'feat_element', {asi_mode: 'feat', feat: 'elemental-adept'}).sort(), ['lightning', 'thunder']);
  const fourth = levelUp(wizard, 'wizard', {picks: element('thunder')});
  sound(fourth, 'four adepts');
  const adepts = state(fourth).extras.features.filter(f => f.name.startsWith('Черта: Стихийный адепт'));
  assert.equal(new Set(adepts.map(f => f.description)).size, 4);
  const once = strong(15, {'fighter 4': feat('athlete', {feat_ability: 'strength'}), 'fighter 6': feat('sentinel', {feat_ability: 'strength'}), 'fighter 8': feat('charger', {feat_ability: 'strength'})});
  const open = offered(once, 'feat', {asi_mode: 'feat'});
  for (const id of ['athlete', 'sentinel', 'charger']) assert.equal(open.includes(id), false, id);
  assert.ok(open.includes('skilled'));
});

test('2024 level 16: feats still ask for their requirements', () => {
  assert.equal(offered(solo('wizard', 15, {sub: 'evoker'}), 'feat', {asi_mode: 'feat'}).includes('heavy-armor-master'), false);
  assert.ok(offered(solo('fighter', 15, {sub: 'champion'}), 'feat', {asi_mode: 'feat'}).includes('heavy-armor-master'));
});

test('2024 level 16: with all scores at 20 the improvement asks for nothing impossible, and the hero goes up', () => {
  const scores = {abilities: {strength: 20, dexterity: 20, constitution: 20, intelligence: 20, wisdom: 20, charisma: 20}, abilityMethod: 'manual'};
  const c = solo('wizard', 15, {sub: 'evoker', extra: scores});
  for (const g of groups(c, draft(c))) assert.ok(g.count === 0 || g.options.length >= g.count, g.id);
  const up = levelUp(c);
  sound(up, 'all twenty');
  assert.equal(up.level, 16);
  assert.ok(offered(c, 'feat', {asi_mode: 'feat'}).length);
});

test('2024 level 16: improvements of two classes are counted by class level and in the order they were taken', () => {
  const order = path('fighter', 4, 'wizard', 4, 'fighter', 4, 'wizard', 4);
  const c = build(order, {subs: {fighter: 'champion', wizard: 'evoker'}, picks: {'fighter 4': asi('strength'), 'wizard 4': asi('strength'), 'fighter 6': asi('strength'), 'fighter 8': asi('constitution'), 'wizard 8': asi('constitution')}});
  sound(c, 'fighter 8 wizard 8');
  assert.equal(c.level, 16);
  assert.equal(raised(c), 5);
  assert.equal(at(state(c), 'strength'), 20);
  assert.equal(at(state(c), 'constitution'), 18);
  assert.equal(lines(state(c)).join(' ').split('Сила +').length - 1, 3);
  assert.equal(raised(build(path('barbarian', 8, 'rogue', 8), {subs: {barbarian: 'zealot', rogue: 'thief'}})), 4);
  assert.equal(raised(build(path('fighter', 15, 'wizard', 1), {subs: {fighter: 'champion'}})), 5);
});

test('2024 level 16: multiclass slots follow the character level, features the class level', () => {
  const mixed = build(path('wizard', 8, 'cleric', 8), {subs: {wizard: 'evoker', cleric: 'life'}}), s = state(mixed);
  sound(mixed, 'wizard 8 / cleric 8');
  assert.equal(s.stats.proficiencyBonus, 5);
  assert.equal(s.extras.spellcasting.slotTiers[8], 1);
  for (const x of s.extras.spellcastingByClass) assert.ok(s.extras.spells.filter(sp => sp.classId === x.classId && sp.level > 0).every(sp => sp.level <= 4), x.classId);
  const top = build(path('barbarian', 15, 'fighter', 1), {subs: {barbarian: 'berserker'}});
  sound(top, 'barbarian 15 / fighter 1');
  assert.match(feature(state(top), 'Ярость'), /\+3 к урону атак/);
});

test('2024 journals saved before level 16 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level10', 'ledger-2024-level12', 'ledger-2024-level14', 'ledger-2024-level15']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    if (file !== 'ledger-2024-level15') continue;
    const up = levelUp(character);
    assert.equal(up.level, 16, name);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
