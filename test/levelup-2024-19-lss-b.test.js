'use strict';
// PHB 2024 character level 19 and Long Story Short: export, import, merge and clean, with and without the creator mark.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level18.json');

const clone = x => JSON.parse(JSON.stringify(x));
// Heroes of level 18 from the fixture, raised one level.
const at18 = name => clone(ledger[name].character);
const at19 = (name, picks = {}) => levelUp(at18(name), undefined, {picks});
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
  assert.equal(character.lssImport.restore.entries.length, 18, name);
  const back = restored(character);
  assert.equal(back.level, 19, name);
  assert.deepEqual(view(back), view(c), name);
  const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
  assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  assert.deepEqual(merged[0].spells, out[0].spells, name);
  const lines = sheetLines(merged).filter(line => line.length > 30);
  assert.equal(new Set(lines).size, lines.length, name);
};


const byText = (c, name) => /warlock/.test(name) ? restoredByPlayer(c) : restoredByText(c);

const HEROES = ['barbarian zealot 15', 'bard lore 15', 'cleric light 15', 'druid moon 15', 'monk open-hand 15', 'paladin glory 15', 'ranger gloom-stalker 15', 'rogue soulknife 15', 'sorcerer draconic 15', 'warlock fiend 15', 'wizard illusionist 15', 'fighter wizard 6/6', 'warlock fighter 10/2'];
for (const name of HEROES) test(`2024 LSS: level 19 ${name} is restored from the creator mark and merges clean`, () => roundTrip(name, at19(name)));

test('2024 LSS: level 19 sheets are read by their text without the creator mark', () => {
  for (const name of HEROES) {
    const c = at19(name), back = byText(c, name);
    assert.equal(back.level, 19, name);
    sound(back, name);
    assert.deepEqual(view(back), view(c), name);
  }
});

test('2024 LSS: a level 18 sheet loses its outdated lines on the way to level 19', () => {
  for (const [name, gone, came] of [['paladin devotion 15', /запаса в 90/, /запаса в 95/], ['monk mercy 15', /сосредоточенности \(18\)/, /Черта: Дар боевой удали/], ['rogue thief 15', /\+9к6/, /\+10к6/]]) {
    const before = at18(name), character = imported(exportOf(before)[0]), back = restored(character), up = levelUp(back);
    const merged = X.mergeLssExport(exportOf(up), character.lssImport.original, {baseline: baselineOf(back)}), lines = sheetLines(merged);
    assert.ok(lines.some(l => came.test(l)), `${name}: ${came}`);
    assert.deepEqual(lines.filter(l => gone.test(l)), [], name);
  }
});
