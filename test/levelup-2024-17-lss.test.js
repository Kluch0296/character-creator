'use strict';
// PHB 2024 character level 17 and Long Story Short: export, import, merge and clean, with and without the creator mark.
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


// Charm Person was picked before the College gave it: the sheet cannot say so, and the later groups then ask for one pick fewer than
// the hero once made. The plan is followed as a player would: open spell groups are answered with spells of the sheet.
function restoredByPlayer(c, onPlan) {
  let next = imported(textOnly(exportOf(c)[0]));
  const onSheet = state(c).extras.spells.map(x => x.id);
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps), original = c.advancement.entries[next.advancement?.entries.length || 0].choices;
    onPlan?.(p, next);
    let q = p;
    for (let guard = 0; guard < 20; guard++) {
      const open = L.getChoices(next, q, ctx, L.inspect(next, ctx).state).find(g => [q.choices[g.id] ?? []].flat().length < g.count);
      if (!open) break;
      const held = [q.choices[open.id] ?? []].flat(), taken = Object.values(q.choices).flat();
      const from = open.section === 'spells' ? onSheet : [original[open.id] ?? []].flat();
      const offered = open.options.map(o => o.value), wanted = from.filter(id => offered.includes(id) && !taken.includes(id));
      // An invocation of the hero that an earlier level already took leaves any free one: the sheet holds the same set.
      const values = [...held, ...(wanted.length ? wanted : offered.filter(id => !held.includes(id) && !taken.includes(id)))].slice(0, open.count);
      q = {...q, choices: {...q.choices, [open.id]: open.count === 1 ? values[0] : values}};
    }
    next = L.commit(next, q, ctx);
  }
  return next;
}

const roundTrip = (name, c) => {
  const out = exportOf(c), character = imported(out[0]);
  assert.equal(character.lssImport.restore.entries.length, 16, name);
  const back = restored(character);
  assert.equal(back.level, 17, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};

const many = (cls, sub, picks) => solo(cls, 17, {sub, picks});
const HEROES = [
  ['barbarian zealot', () => solo('barbarian', 17, {sub: 'zealot'})],
  ['bard lore with circle 9', () => many('bard', 'lore', {'bard 17': {learn: 'power-word-kill'}})],
  ['cleric light', () => many('cleric', 'light', {})],
  ['druid moon', () => solo('druid', 17, {sub: 'moon'})],
  ['fighter psi warrior', () => solo('fighter', 17, {sub: 'psi-warrior'})],
  ['monk open hand', () => solo('monk', 17, {sub: 'open-hand'})],
  ['paladin glory', () => solo('paladin', 17, {sub: 'glory'})],
  ['ranger gloom stalker', () => solo('ranger', 17, {sub: 'gloom-stalker'})],
  ['rogue soulknife', () => solo('rogue', 17, {sub: 'soulknife'})],
  ['sorcerer wild magic', () => solo('sorcerer', 17, {sub: 'wild-magic'})],
  ['wizard illusionist', () => solo('wizard', 17, {sub: 'illusionist'})],
  ['fighter with six improvements', () => many('fighter', 'champion', {'fighter 4': asi('strength'), 'fighter 6': asi('strength'), 'fighter 8': feat('heavy-armor-master', {feat_ability: 'strength'}), 'fighter 12': asi('constitution'), 'fighter 14': asi('constitution'), 'fighter 16': asi(['constitution', 'dexterity'])})],
  ['fighter 9 / wizard 8', () => build([...Array(9).fill('fighter'), ...Array(8).fill('wizard')], {subs: {fighter: 'champion', wizard: 'evoker'}})],
  ['barbarian 16 / fighter 1', () => build([...Array(16).fill('barbarian'), 'fighter'], {subs: {barbarian: 'berserker'}})]
];

for (const [name, make] of HEROES) test(`2024 LSS: level 17 ${name} is restored from the creator mark and merges clean`, () => roundTrip(name, make()));

test('2024 LSS: level 17 sheets are read by their text without the creator mark', () => {
  for (const [name, make] of HEROES) {
    const c = make(), back = restoredByText(c);
    assert.equal(back.level, 17, name);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

test('2024 LSS: a warlock of level 17 with its arcana of the sixth to ninth circles is read by its text', () => {
  const c = levelUp(solo('warlock', 16, {sub: 'celestial'}), 'warlock', {picks: {arcanum: 'true-polymorph'}}), back = restoredByPlayer(c);
  assert.equal(back.level, 17);
  sound(back, 'warlock 17');
  assert.deepEqual(view(back), view(c));
});

test('2024 LSS: circle 9 spells go out as cards with a slot of the circle', () => {
  const c = many('bard', 'lore', {'bard 17': {learn: 'power-word-kill'}}), out = exportOf(c), data = JSON.parse(out[0].data);
  assert.equal(data.spells['slots-9'].value, 1);
  assert.ok(out[0].spells.prepared.includes(X.SPELL_IDS_2024['power-word-kill']));
  assert.ok(sheetLines(out).some(line => /9-й круг/.test(line)));
  const warlock = JSON.parse(exportOf(solo('warlock', 17, {sub: 'fiend'}))[0].data);
  assert.equal(warlock.spellsPact['slots-5'].value, 4);
});

test('2024 LSS: a level 16 sheet loses its outdated lines on the way to level 17', () => {
  for (const [cls, sub, gone, came] of [['barbarian', 'berserker', /ещё 1к10 урона|\+1к10 урона и толчок/, /2к10 урона того же типа/], ['fighter', 'champion', /1к10 \+ 16 |бонусом \+16/, /Три использования/],
    ['monk', 'mercy', /кость урона к10|1к10 \+ 16 хитов/, /Рука абсолютного милосердия/], ['paladin', 'ancients', /48 хитов|из запаса в 80/, /51 хитов/], ['warlock', 'celestial', /Запас из 17к6|Три ячейки/, /Запас из 18к6/]]) {
    const before = solo(cls, 16, {sub}), character = imported(exportOf(before)[0]), back = restored(character), up = levelUp(back);
    // The app records the baseline while the hero is still at the level of the sheet.
    const merged = X.mergeLssExport(exportOf(up), character.lssImport.original, {baseline: baselineOf(back)}), lines = sheetLines(merged);
    assert.ok(lines.some(l => came.test(l)), `${sub}: ${came}`);
    assert.deepEqual(lines.filter(l => gone.test(l)), [], sub);
  }
});

test('a level 9 arcanum with a colon in its name is read back without the creator mark', () => {
  for (const spell of ['power-word-kill']) {
    const before = solo('warlock', 17, {sub: 'fiend', picks: {'warlock 17': {arcanum: spell}}});
    let planned;
    restoredByPlayer(before, (p, hero) => { if (hero.level === 16) planned = p.choices.arcanum; });
    assert.equal(planned, spell, spell);
  }
});
