'use strict';
// PHB 2024 character level 12: Ability Score Improvements taken again and again, the replacement of Mystic Arcanum, multiclass and old journals.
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

const at = (s, id) => s.stats.abilities[id];
const raised = c => c.advancement.entries.filter(e => e.choices.asi_mode).length;
// Strength 14: +2 at 4, 6 and 8 makes it 20.
const strong = (extra = {}) => solo('fighter', 11, {sub: 'champion', picks: {'fighter 4': asi('strength'), 'fighter 6': asi('strength'), 'fighter 8': asi('strength')}, ...extra});

test('2024 level 12: a score at 20 is not offered again, and the step to 19 is capped', () => {
  const c = strong();
  assert.equal(at(state(c), 'strength'), 20);
  assert.equal(offered(c, 'asi_ability').includes('strength'), false);
  const up = levelUp(c, 'fighter', {picks: asi('constitution')});
  assert.equal(at(state(up), 'strength'), 20);
  assert.equal(raised(up), 4);
  const nearly = solo('fighter', 11, {sub: 'champion', picks: {'fighter 4': asi('strength'), 'fighter 6': asi('strength'), 'fighter 8': asi(['strength', 'wisdom'])}});
  assert.equal(at(state(nearly), 'strength'), 19);
  const full = levelUp(nearly, 'fighter', {picks: asi('strength')});
  assert.equal(at(state(full), 'strength'), 20);
  assert.match(state(full).extras.features.filter(f => f.name === 'Увеличение характеристик').map(f => f.description).join(), /Сила \+1/);
});

test('2024 level 12: a feat is not repeated, except the Elemental Adept with another element', () => {
  const element = e => feat('elemental-adept', {feat_element: e, feat_ability: 'intelligence'});
  const wizard = solo('wizard', 11, {sub: 'evoker', picks: {'wizard 4': element('fire'), 'wizard 8': element('cold')}});
  assert.ok(offered(wizard, 'feat', {asi_mode: 'feat'}).includes('elemental-adept'));
  assert.deepEqual(offered(wizard, 'feat_element', {asi_mode: 'feat', feat: 'elemental-adept'}).filter(e => e === 'fire' || e === 'cold'), []);
  const third = levelUp(wizard, 'wizard', {picks: element('thunder')});
  sound(third, 'three adepts');
  const lines = state(third).extras.features.filter(f => f.name.startsWith('Черта: Стихийный адепт'));
  assert.equal(lines.length, 3);
  assert.equal(new Set(lines.map(f => f.description)).size, 3);
  const once = solo('fighter', 11, {sub: 'champion', picks: {'fighter 4': feat('athlete', {feat_ability: 'strength'})}});
  assert.equal(offered(once, 'feat', {asi_mode: 'feat'}).includes('athlete'), false);
});

test('2024 level 12: feats still ask for their requirements', () => {
  const wizard = offered(solo('wizard', 11, {sub: 'evoker'}), 'feat', {asi_mode: 'feat'});
  assert.equal(wizard.includes('heavy-armor-master'), false);
  assert.ok(offered(solo('fighter', 11, {sub: 'champion'}), 'feat', {asi_mode: 'feat'}).includes('heavy-armor-master'));
  // No score of 13 or more: the Grappler is not open.
  const weak = solo('wizard', 11, {sub: 'evoker', picks: {'wizard 4': asi('intelligence'), 'wizard 8': asi('constitution')}, extra: {abilities: {strength: 8, dexterity: 8, constitution: 13, intelligence: 14, wisdom: 8, charisma: 8}, abilityMethod: 'manual'}});
  assert.equal(offered(weak, 'feat', {asi_mode: 'feat'}).includes('grappler'), false);
});

// Scores entered by hand may leave fewer of them below 20 than a mode asks for. The group then asks for fewer, and journals
// with those answers (saved by earlier releases) are still read.
test('2024 level 12: with too few scores below 20 an improvement asks for fewer, and nothing is lost', () => {
  const scores = (charisma, rest = 20) => ({abilities: {strength: rest, dexterity: rest, constitution: rest, intelligence: rest, wisdom: rest, charisma}, abilityMethod: 'manual'});
  const one = solo('wizard', 3, {sub: 'evoker', extra: scores(14)});
  const single = levelUp(one, 'wizard', {picks: {asi_mode: 'plus1x2', asi_ability: 'charisma'}});
  sound(single, 'one score');
  assert.equal(at(state(single), 'charisma'), at(state(one), 'charisma') + 1);
  const none = levelUp(solo('wizard', 3, {sub: 'evoker', extra: scores(20)}));
  sound(none, 'all twenty');
  assert.equal(none.advancement.entries.at(-1).choices.asi_mode, 'plus2');
  let top = none;
  while (top.level < 12) top = levelUp(top);
  sound(top, 'all twenty at 12');
  assert.equal(top.level, 12);
});

test('2024 level 12: improvements of two classes are counted by class level and in the order they were taken', () => {
  const path = words('fighter fighter fighter fighter wizard wizard wizard wizard fighter fighter fighter fighter');
  const c = build(path, {subs: {fighter: 'champion', wizard: 'evoker'}, picks: {'fighter 4': asi('strength'), 'wizard 4': asi('strength'), 'fighter 6': asi('strength'), 'fighter 8': asi('constitution')}});
  sound(c, 'fighter 8 wizard 4');
  assert.equal(c.level, 12);
  assert.equal(raised(c), 4);
  assert.equal(at(state(c), 'strength'), 20);
  // Fighter 11 and Wizard 1: no improvement of the Wizard.
  const eleven = build(words('fighter fighter fighter fighter fighter fighter fighter fighter fighter fighter fighter wizard'), {subs: {fighter: 'champion'}});
  assert.equal(raised(eleven), 3);
  const six = build(words('barbarian barbarian barbarian barbarian barbarian barbarian rogue rogue rogue rogue rogue rogue'), {subs: {barbarian: 'zealot', rogue: 'thief'}});
  assert.equal(raised(six), 2);
});

const six = S.LISTS.warlock[6];
const lock = () => solo('warlock', 11, {sub: 'fiend', picks: {'warlock 11': {arcanum: 'eyebite'}}});

test('2024 level 12: Mystic Arcanum may be kept or swapped for another spell of its circle', () => {
  const c = lock();
  assert.deepEqual(offered(c, 'arcanum_remove').sort(), ['eyebite', 'none']);
  assert.equal(draft(c).choices.arcanum_remove, 'none');
  assert.equal(offered(c, 'arcanum'), undefined);
  const kept = levelUp(c), k = state(kept);
  sound(kept, 'kept');
  assert.ok(k.extras.spells.some(x => x.id === 'eyebite') && pools(k)['Таинственный арканум: «Разящее око»'] === 1);

  assert.deepEqual(offered(c, 'arcanum_add', {arcanum_remove: 'eyebite'}).sort(), six.filter(id => id !== 'eyebite').sort());
  const up = levelUp(c, 'warlock', {picks: {arcanum_remove: 'eyebite', arcanum_add: 'arcane-gate'}}), s = state(up), x = casting(s, 'warlock');
  sound(up, 'swapped');
  assert.equal(s.extras.spells.filter(y => y.id === 'eyebite').length, 0);
  const gate = s.extras.spells.filter(y => y.id === 'arcane-gate');
  assert.equal(gate.length, 1);
  assert.ok(gate[0].slotless && gate[0].limitExempt);
  assert.ok(!x.prepared.includes('arcane-gate'));
  assert.equal(x.preparedCount, 11);
  assert.equal(x.prepared.filter(id => !x.alwaysPrepared.includes(id)).length, 11);
  assert.equal(pools(s)['Таинственный арканум: «Магические врата»'], 1);
  assert.equal(pools(s)['Таинственный арканум: «Разящее око»'], undefined);
  assert.match(feature(s, 'Таинственный арканум'), /Магические врата/);
  assert.doesNotMatch(feature(s, 'Таинственный арканум'), /Разящее око/);
  assert.ok(offered(c, 'learn') === undefined || offered(c, 'learn').every(id => S.SPELLS[id].level <= 5));
  // The new spell is required once the old one is given up.
  const ctx = context(c), p = draft(c);
  assert.throws(() => L.commit(c, {...p, choices: {...p.choices, arcanum_remove: 'eyebite'}}, ctx));
});

test('2024 level 12: another class never offers the Arcanum, and a Warlock who gains it has nothing to swap', () => {
  const mixed = build(words('fighter warlock warlock warlock warlock warlock warlock warlock warlock warlock warlock'), {subs: {warlock: 'fiend'}, picks: {}});
  assert.equal(mixed.level, 11);
  const next = draft(mixed, 'fighter');
  assert.ok(!groups(mixed, next).some(g => g.id.startsWith('arcanum')));
  const gained = draft(mixed, 'warlock');
  assert.deepEqual(groups(mixed, gained).filter(g => g.id.startsWith('arcanum')).map(g => g.id), ['arcanum']);
  const c = levelUp(mixed, 'warlock');
  sound(c, 'fighter 1 warlock 11');
  assert.equal(c.level, 12);
  assert.equal(Object.keys(pools(state(c))).filter(n => n.startsWith('Таинственный арканум')).length, 1);
});

test('2024 journals saved before level 12 are read unchanged and go up', () => {
  for (const file of ['ledger-2024-level9', 'ledger-2024-level11']) for (const [name, {character, hp, features, spells}] of Object.entries(require(`./fixtures/${file}.json`))) {
    sound(character, name);
    const s = state(character);
    assert.equal(s.stats.hp, hp, name);
    assert.deepEqual(names(s).sort(), features, name);
    assert.deepEqual(s.extras.spells.map(x => `${x.id} ${x.status}`).sort(), spells, name);
    let up = character;
    while (up.level < 12) up = levelUp(up);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, character.advancement.entries.length)), character.advancement.entries, name);
  }
});
