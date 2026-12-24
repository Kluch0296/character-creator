'use strict';
// PHB 2024 character level 18 and Long Story Short: export, import, merge and clean, with and without the creator mark.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level17.json');

const clone = x => JSON.parse(JSON.stringify(x));
// Heroes of level 17 from the fixture, raised one level.
const at17 = name => clone(ledger[name].character);
const at18 = (name, picks = {}) => levelUp(at17(name), undefined, {picks});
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
const FROM_SHEET = /^(?:asi_|feat|extra_style$|bard_expertise$|explorer_expertise$|ranger_expertise$|metamagic$|maneuvers$|mastery_add$|arcanum|spell_mastery)/;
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
function restoredByPlayer(c, onPlan, order = ids => ids) {
  let next = imported(textOnly(exportOf(c)[0]));
  const onSheet = order(state(c).extras.spells.map(x => x.id));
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
  assert.equal(character.lssImport.restore.entries.length, 17, name);
  const back = restored(character);
  assert.equal(back.level, 18, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};


const HEROES = Object.keys(ledger).filter(name => /^(barbarian zealot|bard lore|cleric light|druid moon|fighter (battle-master|champion|eldritch-knight|psi-warrior)|monk open-hand|paladin glory|ranger gloom-stalker|rogue soulknife|sorcerer (draconic|wild-magic)|warlock fiend|wizard (illusionist|evoker)) /.test(name) || /^(fighter wizard|warlock fighter) /.test(name));

for (const name of HEROES) test(`2024 LSS: level 18 ${name} is restored from the creator mark and merges clean`, () => roundTrip(name, at18(name)));

test('2024 LSS: level 18 sheets are read by their text without the creator mark', () => {
  for (const name of HEROES) {
    // The sheet cannot say which invocation each level took: the player fills those.
    const c = at18(name), back = /warlock/.test(name) ? restoredByPlayer(c) : restoredByText(c);
    assert.equal(back.level, 18, name);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

test('2024 LSS: Spell Mastery is read from its line without the creator mark', () => {
  const base = at17('wizard evoker 15'), p0 = draft(base), offered = id => L.getChoices(base, p0, context(base), L.inspect(base, context(base)).state).find(g => g.id === id).options.map(o => o.value);
  // Not the first of each list, so that a default could not pass for the sheet.
  const picks = {spell_mastery_1: offered('spell_mastery_1').at(-1), spell_mastery_2: offered('spell_mastery_2').at(-1)};
  const c = at18('wizard evoker 15', picks);
  const text = state(c).extras.features.find(f => f.name === 'Мастерство заклинателя').description;
  for (const id of Object.values(picks)) assert.ok(text.includes(`«${L.label(id)}»`), id);
  let planned;
  const back = restoredByPlayer(c, (p, hero) => { if (hero.level === 17) planned = p.choices; });
  assert.deepEqual([planned.spell_mastery_1, planned.spell_mastery_2], [picks.spell_mastery_1, picks.spell_mastery_2]);
  assert.deepEqual(view(back), view(c));
});

test('2024 LSS: a level 17 sheet loses its outdated lines on the way to level 18', () => {
  for (const [name, gone, came] of [['paladin devotion 15', /эманации 10 футов|из запаса в 85/, /эманации 30 футов/], ['druid moon 15', /Колдовать в облике нельзя/, /Заклинания зверя/],
    ['fighter battle-master 15', /к10\)|\(к10/, /Кости превосходства \(к12\)/], ['cleric life 15', /Три использования/, /Четыре использования/], ['monk mercy 15', /сосредоточенности: 17|17\)/, /Совершенная защита/]]) {
    const before = at17(name), character = imported(exportOf(before)[0]), back = restored(character), up = levelUp(back);
    const merged = X.mergeLssExport(exportOf(up), character.lssImport.original, {baseline: baselineOf(back)}), lines = sheetLines(merged);
    assert.ok(lines.some(l => came.test(l)), `${name}: ${came}`);
    assert.deepEqual(lines.filter(l => gone.test(l)), [], name);
  }
});

test('2024 LSS: a line of the user under a heading of ours survives the merge', () => {
  const before = at17('barbarian zealot 15'), out = exportOf(before), data = JSON.parse(out[0].data), mine = 'Ярость: кричу имя клана';
  data.text.traits.value.data.content.push({type: 'paragraph', content: [{type: 'text', text: mine}]});
  const character = imported({...out[0], data: JSON.stringify(data)}), back = restored(character), up = levelUp(back);
  const merged = X.mergeLssExport(exportOf(up), character.lssImport.original, {baseline: baselineOf(back)});
  assert.ok(sheetLines(merged).includes(mine));
  // Our own lines of the previous level are replaced, not kept beside the new ones.
  assert.equal(sheetLines(merged).filter(line => line.startsWith('Ярость:')).length, sheetLines(exportOf(up)).filter(line => line.startsWith('Ярость:')).length + 1);
  // Also under a heading that only the new level brings.
  const rogue = exportOf(at17('rogue soulknife 15')), sheet = JSON.parse(rogue[0].data), note = 'Неуловимость: спросить у ведущего';
  sheet.text.traits.value.data.content.push({type: 'paragraph', content: [{type: 'text', text: note}]});
  const loaded = imported({...rogue[0], data: JSON.stringify(sheet)}), was = restored(loaded);
  const lines = sheetLines(X.mergeLssExport(exportOf(levelUp(was)), loaded.lssImport.original, {baseline: baselineOf(was)}));
  assert.ok(lines.includes(note));
  assert.equal(lines.filter(line => line.startsWith('Неуловимость')).length, 2);
  // And through one more load and save.
  const again = imported(merged[0]), hero = restored(again);
  assert.ok(sheetLines(X.mergeLssExport(exportOf(hero), again.lssImport.original, {baseline: baselineOf(hero)})).includes(mine));
});

test('2024 LSS: an evoker without the creator mark keeps school spells for the school savant', () => {
  // The sheet lists the prepared spells first: the two evocations of the savant stand among the spells of the first six.
  const book = ['mage-armor', 'shield', 'sleep', 'silent-image', 'longstrider', 'jump'], school = ['magic-missile', 'chromatic-orb'];
  let c = create({class: 'wizard', race: 'orc', background: 'sage', abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14},
    creation_spellbook: book, creation_prepared: book.slice(0, 4)});
  c = levelUp(c, 'wizard', {picks: {book_add: ['identify', 'fog-cloud']}});
  c = levelUp(c, 'wizard', {subclass: 'evoker', picks: {savant_spells: school, book_add: ['alarm', 'grease'], prepared: [...school, ...book.slice(0, 4)]}});
  const written = c => state(c).extras.spellcastingByClass[0].spellbook.slice().sort(), evocation = id => S.SPELLS[id].school === 'evo';
  assert.deepEqual(imported(textOnly(exportOf(c)[0])).creation_spellbook.filter(evocation), []);
  // The player answers the open book groups with the spells of the book, the other schools first.
  const back = restoredByPlayer(c, undefined, () => [...written(c).filter(id => !evocation(id)), ...written(c).filter(evocation)]);
  assert.deepEqual(written(back), written(c));
});
