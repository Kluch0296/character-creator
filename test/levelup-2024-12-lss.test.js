'use strict';
// PHB 2024 character level 12 and Long Story Short: export, import, merge and clean, with and without the creator mark.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js'), {CLASSES} = require('../classes-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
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
// A sheet read by its text: improvements, feats and Expertise come from the plan alone, the rest is answered as the hero had it.
const FROM_SHEET = /^(?:asi_|feat|extra_style$|bard_expertise$|explorer_expertise$|ranger_expertise$|metamagic$|maneuvers$|mastery_add$|arcanum)/;
function restoredByText(c) {
  let next = imported(textOnly(exportOf(c)[0]));
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    const done = (next.advancement?.entries || []).filter(e => e.classId === p.classId).length;
    const original = c.advancement.entries.filter(e => e.classId === p.classId)[done].choices;
    const choices = {...Object.fromEntries(Object.entries(original).filter(([id]) => !FROM_SHEET.test(id))), ...Object.fromEntries(Object.entries(p.choices).filter(([id]) => FROM_SHEET.test(id)))};
    next = L.commit(next, {...p, choices}, ctx);
  }
  return next;
}
const baselineOf = c => ({ac: state(c).stats.ac, speed: state(c).stats.speed, weapons: JSON.parse(exportOf(c)[0].data).weaponsList.map(row => row.name.value), ...X.creatorBaseline(exportOf(c))});
const view = c => {
  const s = state(c), {abilities, hp, ac, speed} = s.stats, held = ['skills', 'expertise', 'tools', 'savingThrows', 'armor'].map(key => [...(s.proficiencies[key] || [])].sort());
  return {abilities, hp, ac, speed, held, features: s.extras.features.map(f => f.name + ': ' + f.description).sort(), spells: s.extras.spells.map(x => `${x.id} ${x.status} ${x.ability}`).sort()};
};

const roundTrip = (name, c) => {
  const out = exportOf(c), character = imported(out[0]);
  assert.equal(character.lssImport.restore.entries.length, 11, name);
  const back = restored(character);
  assert.equal(back.level, 12, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  // Clean: a second export of the merged hero carries nothing twice.
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};

const athlete = feat('athlete', {feat_ability: 'strength'});
const HEROES = [
  // Four improvements, three of them with the very same line.
  ['fighter with four equal improvements', () => solo('fighter', 12, {sub: 'champion', picks: {'fighter 4': asi('constitution'), 'fighter 6': asi('constitution'), 'fighter 8': asi('constitution'), 'fighter 12': asi('wisdom')}})],
  ['fighter with feats between improvements', () => solo('fighter', 12, {sub: 'battle-master', picks: {'fighter 4': asi('strength'), 'fighter 6': athlete, 'fighter 8': asi('strength'), 'fighter 12': asi('constitution')}})],
  ['rogue with four improvements', () => solo('rogue', 12, {sub: 'thief', picks: {'rogue 4': asi(['intelligence', 'wisdom']), 'rogue 8': asi(['intelligence', 'wisdom']), 'rogue 10': asi(['intelligence', 'wisdom']), 'rogue 12': asi('constitution')}})],
  ['barbarian zealot', () => solo('barbarian', 12, {sub: 'zealot'})],
  ['cleric life', () => solo('cleric', 12, {sub: 'life'})],
  ['warlock arcanum kept', () => solo('warlock', 12, {sub: 'fiend', picks: {'warlock 11': {arcanum: 'eyebite'}}})],
  ['warlock arcanum swapped for one without a card', () => solo('warlock', 12, {sub: 'archfey', picks: {'warlock 11': {arcanum: 'eyebite'}, 'warlock 12': {arcanum_remove: 'eyebite', arcanum_add: 'arcane-gate'}}})],
  ['warlock devouring blade', () => solo('warlock', 12, {sub: 'fiend', extra: {creation_invocation: 'pact-of-the-blade'}, picks: {'warlock 5': {invocations: ['thirsting-blade']}, 'warlock 12': {invocations: 'devouring-blade'}}})],
  ['wizard with three Elemental Adepts', () => solo('wizard', 12, {sub: 'evoker', picks: Object.fromEntries([['wizard 4', 'fire'], ['wizard 8', 'cold'], ['wizard 12', 'thunder']].map(([key, e]) => [key, feat('elemental-adept', {feat_element: e, feat_ability: 'intelligence'})]))})],
  ['fighter 8 / wizard 4', () => build(words('fighter fighter fighter fighter wizard wizard wizard wizard fighter fighter fighter fighter'), {subs: {fighter: 'champion', wizard: 'evoker'}})]
];

for (const [name, make] of HEROES) test(`2024 LSS: level 12 ${name} is restored from the creator mark and merges clean`, () => roundTrip(name, make()));

test('2024 LSS: level 12 sheets are read by their text without the creator mark (invocations are left to the player)', () => {
  for (const [name, make] of HEROES.filter(([name]) => !name.startsWith('warlock'))) {
    const c = make(), back = restoredByText(c);
    assert.equal(back.level, 12, name);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

test('2024 LSS: without the mark the Arcanum on the sheet is read at level 11, and level 12 swaps nothing', () => {
  for (const [name, make] of HEROES.filter(([name]) => name.startsWith('warlock arcanum'))) {
    const c = make(), final = c.advancement.entries[10].choices.arcanum_add || c.advancement.entries[9].choices.arcanum;
    const from = imported(textOnly(exportOf(c)[0])).lssImport;
    const ten = {...c, level: 10, advancement: {...c.advancement, entries: c.advancement.entries.slice(0, 9)}, lssImport: from};
    const step = I.buildRestorePlan(ten, context(ten), deps);
    assert.equal(step.choices.arcanum, final, name);
    const eleven = {...c, level: 11, advancement: {...c.advancement, entries: [...ten.advancement.entries, {...c.advancement.entries[9], choices: {...c.advancement.entries[9].choices, arcanum: final}}]}, lssImport: from};
    const twelve = I.buildRestorePlan(eleven, context(eleven), deps).choices;
    assert.equal(twelve.arcanum_remove || 'none', 'none', name);
    assert.equal(twelve.arcanum_add, undefined, name);
  }
});

// The sheet does not say which level took what. A score capped at 20 may then be split between other levels, with the same scores.
test('2024 LSS: increases cut at 20 keep the scores of a sheet read by its text', () => {
  const c = solo('fighter', 12, {sub: 'battle-master', picks: {'fighter 4': asi('strength'), 'fighter 6': athlete, 'fighter 8': asi('strength'), 'fighter 12': asi('strength')}});
  const back = restoredByText(c);
  sound(back, 'capped');
  assert.equal(back.level, 12);
  assert.deepEqual(state(back).stats.abilities, state(c).stats.abilities);
  assert.equal(state(back).stats.hp, state(c).stats.hp);
});

test('2024 LSS: a swapped Arcanum replaces the old card and line when merged into the sheet of level 11', () => {
  const before = solo('warlock', 11, {sub: 'fiend', picks: {'warlock 11': {arcanum: 'eyebite'}}});
  const source = imported(exportOf(before)[0]);
  const up = levelUp(restored(source), 'warlock', {picks: {arcanum_remove: 'eyebite', arcanum_add: 'arcane-gate'}});
  const merged = X.mergeLssExport(exportOf(up), source.lssImport.original, {baseline: baselineOf(restored(source))});
  const text = sheetLines(merged).join('\n');
  assert.ok(text.includes('Магические врата'));
  assert.ok(!text.includes('Разящее око'));
  assert.ok(!JSON.stringify(merged[0].spells).includes(X.SPELL_IDS_2024.eyebite));
});
