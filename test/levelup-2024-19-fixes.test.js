'use strict';
// Three older defects of the 2024 sheet: a free casting listed as a second spell, two invocations without a note on the pact
// weapon, and a multiclass sheet whose Expertise needs a skill of the second class.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {levelUp, state, context, create} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level18.json');

const clone = x => JSON.parse(JSON.stringify(x));
const at18 = name => clone(ledger[name].character);

test('2024: the Third Eye of a diviner does not list See Invisibility twice', () => {
  const book = state(at18('wizard diviner 15')).extras.spells.filter(s => s.id === 'see-invisibility');
  assert.equal(book.length, 1);
  assert.match(book[0].usage, /Третий глаз/);
  assert.equal(book[0].status, 'spellbook');
  assert.equal(book[0].limitExempt, true);
  let c = create({class: 'wizard', abilities: {strength: 8, dexterity: 13, constitution: 14, intelligence: 15, wisdom: 12, charisma: 10}});
  for (let level = 2; level <= 10; level++) c = levelUp(c, 'wizard', level === 3 ? {subclass: 'diviner', picks: {book_add: ['see-invisibility']}} : level === 4 ? {picks: {prepared: 'see-invisibility'}} : {});
  const prepared = state(c).extras.spells.filter(s => s.id === 'see-invisibility');
  assert.deepEqual(prepared.map(s => s.status), ['prepared']);
  assert.match(prepared[0].usage, /Третий глаз/);
});

test('2024: the pact weapon names Lifedrinker and Eldritch Smite', () => {
  let c = create({class: 'warlock', creation_invocation: 'pact-of-the-blade', abilities: {strength: 8, dexterity: 13, constitution: 14, intelligence: 12, wisdom: 10, charisma: 15}});
  for (let level = 2; level <= 9; level++) c = levelUp(c, 'warlock', level === 3 ? {subclass: 'fiend'} : level === 5 ? {picks: {invocations: 'eldritch-smite'}} : level === 9 ? {picks: {invocations: 'lifedrinker'}} : {});
  const attacks = state(c).extras.attacks, pact = attacks.filter(a => String(a.id).startsWith('pact-'));
  assert.ok(pact.length);
  for (const row of pact) {
    assert.match(row.notes.join(' '), /Пьющий жизни/);
    // Pact slots of warlock 9 are of circle 5: 1d8 and one more for each circle.
    assert.match(row.notes.join(' '), /Мистическая кара: .*6к8/);
  }
  for (const row of attacks.filter(a => !String(a.id).startsWith('pact-'))) assert.doesNotMatch((row.notes || []).join(' '), /Пьющий жизни|Мистическая кара/);
});

const deps = {edition: '2024', config, rules: R, creation: C, levelup: L, spellIds: X.SPELL_IDS_2024, spellData: S.SPELLS};
const page = id => config.pages.find(p => p.id === id);
function textOnly(c) {
  const {extras, stats} = state(c), race = page('race').options.find(o => o.value === c.race);
  const wrapper = X.buildLssExport(c, {class: extras.classes.map(k => `${k.label} ${k.level}`).join(' / '), race: race.label, background: page('background').options.find(o => o.value === c.background).label}, stats, {...extras, labels: R.LABELS, edition: '2024'})[0];
  const data = JSON.parse(wrapper.data); delete data.creatorSnapshot;
  return {...wrapper, data: JSON.stringify(data)};
}

test('2024 LSS: the Third Eye casts an unprepared book spell: its card is granted, and a sheet read by text does not call it prepared', () => {
  const c = at18('wizard diviner 15'), id = X.SPELL_IDS_2024['see-invisibility'], sheet = textOnly(c);
  assert.ok(sheet.spells.book.includes(id));
  assert.ok(sheet.spells.prepared.includes(id));
  assert.ok(sheet.spells.granted.some(g => g.id === id));
  // Any other unprepared book spell stays a plain book card.
  const plain = state(c).extras.spells.filter(s => s.status === 'spellbook' && !s.limitExempt && X.SPELL_IDS_2024[s.id]).map(s => X.SPELL_IDS_2024[s.id]);
  assert.ok(plain.length);
  assert.ok(plain.every(x => sheet.spells.book.includes(x) && !sheet.spells.prepared.includes(x)));
  let next = I.recognize(I.readLssFile(JSON.stringify([sheet]), {edition: '2024'}).entries[0], deps).character;
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps), original = c.advancement.entries[(next.level || 1) - 1].choices;
    assert.ok(![p.choices.prepared].flat().includes('see-invisibility'));
    next = L.commit(next, {...p, choices: original}, ctx);
  }
  assert.equal(next.level, c.level);
});

test('2024 LSS: a ranger whose Expertise sits on a bard skill is restored from the sheet text', () => {
  const c = at18('ranger bard 6/6');
  let next = I.recognize(I.readLssFile(JSON.stringify([textOnly(c)]), {edition: '2024'}).entries[0], deps).character;
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    const done = (next.advancement?.entries || []).filter(e => e.classId === p.classId).length;
    const original = c.advancement.entries.filter(e => e.classId === p.classId)[done].choices;
    // The plan reads Expertise; everything else is answered as the hero had it.
    const choices = {...original, ...Object.fromEntries(Object.entries(p.choices).filter(([id]) => /expertise$/.test(id)))};
    next = L.commit(next, {...p, choices}, ctx);
  }
  const held = x => [...state(x).proficiencies.expertise].sort();
  assert.deepEqual(held(next), held(c));
  assert.equal(next.level, c.level);
});

test('2024 merge: a pact weapon row written before its new notes still follows the level', () => {
  let c = create({class: 'warlock', creation_invocation: 'pact-of-the-blade', abilities: {strength: 8, dexterity: 13, constitution: 14, intelligence: 12, wisdom: 10, charisma: 15}});
  for (let level = 2; level <= 9; level++) c = levelUp(c, 'warlock', level === 3 ? {subclass: 'fiend'} : level === 9 ? {picks: {invocations: 'lifedrinker'}} : level === 4 || level === 8 ? {picks: {asi_mode: 'plus2', asi_ability: 'constitution'}} : {});
  let up = c;
  for (let level = 10; level <= 12; level++) up = levelUp(up, 'warlock', level === 12 ? {picks: {asi_mode: 'plus2', asi_ability: 'charisma'}} : {});
  const page = id => config.pages.find(p => p.id === id);
  const sheet = hero => { const {extras, stats} = state(hero); return X.buildLssExport(hero, {class: extras.classes[0].label, race: page('race').options.find(o => o.value === hero.race).label,
    background: page('background').options.find(o => o.value === hero.background).label}, stats, {...extras, labels: R.LABELS, edition: '2024'}); };
  const older = sheet(c), data = JSON.parse(older[0].data);
  for (const row of data.weaponsList) row.notes.value = row.notes.value.replace(/(?:^|; )Пьющий жизни: .*?\+ ТЕЛ\./, '').replace(/^; /, '');
  const written = [{...older[0], data: JSON.stringify(data)}];
  const merged = JSON.parse(X.mergeLssExport(sheet(up), written, {baseline: X.creatorBaseline(sheet(c))})[0].data);
  const rows = d => d.weaponsList.filter(row => /договора/.test(row.name.value)).map(row => [row.dmg.value, row.notes.value]);
  assert.ok(rows(data).length);
  assert.deepEqual(rows(merged), rows(JSON.parse(sheet(up)[0].data)));
});
