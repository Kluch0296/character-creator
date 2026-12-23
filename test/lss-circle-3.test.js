'use strict';
// Spells of circle 3 go to the sheet as cards. Releases up to 3.8.0 wrote them as text only: such sheets must still be read and merged.
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../lss-import.js'), X = require('../lss-export.js');
const F = require('./fixtures/characters.js'), F24 = require('./fixtures/level-2024.js');
const R = require('../rules.js'), O = require('../creation-options.js'), L = require('../levelup-rules.js'), D = require('../levelup-data.js').spells;
const R24 = require('../rules-2024.js'), S24 = require('../spells-2024.js').SPELLS, config = require('../config.json'), config24 = require('../config-2024.json');

const NO_CARD = 'карточки нет в каталоге LSS, добавьте вручную';
const deps = {config, rules: R, creation: O, levelup: L, spellIds: X.SPELL_IDS};
const deps24 = {edition: '2024', config: config24, rules: R24, creation: require('../creation-2024.js'), levelup: require('../advancement-2024.js'), spellIds: X.SPELL_IDS_2024, spellData: S24};
const list = value => value === undefined || value === null || value === '' ? [] : [value].flat();

// A level-5 hero whose own choice at level 5 includes these spells.
function hero14(cls, branch, picks) {
  let c = F.create(cls, branch);
  for (let level = 2; level <= 4; level++) c = F.advance(c, level === L.subclasses(cls)[0].level ? branch : undefined);
  return F.advance(c, undefined, picks);
}
function hero24(cls, picks) {
  let c = F24.create({class: cls});
  for (let level = 2; level <= 5; level++) c = F24.levelUp(c, cls, level === 5 ? {picks} : {});
  return c;
}
const sheet14 = c => {
  const extras = F.extras(c), names = {wizard: 'Волшебник', cleric: 'Жрец'};
  return X.buildLssExport(c, {class: names[c.class], subclass: extras.subclass?.label, race: 'Человек', background: 'Мудрец'}, F.stats(c), {...extras, labels: R.LABELS});
};
const sheet24 = c => {
  const {extras, stats} = F24.state(c), option = (page, value) => config24.pages.find(p => p.id === page).options.find(o => o.value === value).label;
  return X.buildLssExport(c, {class: extras.classes[0].label, subclass: extras.subclass?.label, race: option('race', c.race), background: option('background', c.background)}, stats, {...extras, labels: R24.LABELS, edition: '2024'});
};
const HEROES = [
  ['2014 wizard', () => hero14('wizard', 'evocation', {book_add: ['fireball', 'fly']}), sheet14, deps, D, c => F.extras(c).spells],
  ['2014 cleric', () => hero14('cleric', 'light'), sheet14, deps, D, c => F.extras(c).spells],
  ['2024 wizard', () => hero24('wizard', {book_add: ['fireball', 'fly']}), sheet24, deps24, S24, c => F24.state(c).extras.spells],
  ['2024 cleric', () => hero24('cleric', {prepared: ['spirit-guardians', 'dispel-magic']}), sheet24, deps24, S24, c => F24.state(c).extras.spells]
];

const data = out => JSON.parse(out[0].data);
const attacks = d => d.text.attacks.value.data.content;
const cardIds = out => [...['prepared', 'book', 'slotless'].flatMap(key => out[0].spells[key]), ...out[0].spells.granted.map(g => g.id)];
const third = (d, spells) => spells.filter(s => d.ids[s.id] && d.data[s.id].level === 3);
function read(out, d, change = () => {}) {
  const wrapper = structuredClone(out[0]), sheet = JSON.parse(wrapper.data);
  change(sheet, wrapper);
  wrapper.data = JSON.stringify(sheet);
  return I.recognize(I.readLssFile(JSON.stringify([wrapper]), d.edition ? {edition: d.edition} : undefined).entries[0], d);
}
const byMark = result => result.report.some(row => row.field === 'snapshot');
// What release 3.8.0 wrote for the same hero: no id of circle 3 anywhere and the lines ask to add the card by hand.
function asReleased(out, d, spells) {
  const wrapper = structuredClone(out[0]), sheet = JSON.parse(wrapper.data), missing = third(d, spells), gone = new Set(missing.map(s => d.ids[s.id]));
  const keep = ids => ids.filter(id => !gone.has(id));
  for (const key of ['prepared', 'book', 'slotless']) wrapper.spells[key] = keep(wrapper.spells[key]);
  wrapper.spells.granted = wrapper.spells.granted.filter(g => !gone.has(g.id));
  if (sheet.spellsInfo.available?.spells) sheet.spellsInfo.available.spells = keep(sheet.spellsInfo.available.spells);
  for (const id of gone) delete sheet.spellsInfo.abilities[id];
  for (const p of attacks(sheet)) if (missing.some(s => p.content?.[0]?.text.startsWith(`${s.label} (`))) p.content[0].text += ` — ${NO_CARD}`;
  wrapper.data = JSON.stringify(sheet);
  return [wrapper];
}

for (const [name, make, exportOf, d, spellData, spellsOf] of HEROES) {
  const own = {...d, ids: d.spellIds, data: spellData};
  test(`${name}: circle 3 goes as cards and is read back`, () => {
    const c = make(), out = exportOf(c), spells = third(own, spellsOf(c));
    assert.ok(spells.length, 'no spell of circle 3');
    for (const spell of spells) {
      const id = d.spellIds[spell.id], lines = attacks(data(out)).map(p => p.content?.[0]?.text || '').filter(text => text.startsWith(`${spell.label} (`));
      assert.ok(cardIds(out).includes(id), spell.id);
      assert.equal(out[0].spells.book.includes(id), c.class === 'wizard', `${spell.id} in the book`);
      assert.equal(lines.length, 1, spell.id);
      assert.ok(!lines[0].includes(NO_CARD), lines[0]);
    }
    for (const key of ['prepared', 'book', 'slotless']) assert.equal(new Set(out[0].spells[key]).size, out[0].spells[key].length, key);
    assert.ok(byMark(read(out, d)));
    // Without the mark the sheet still names them.
    const bare = read(out, d, sheet => { delete sheet.creatorSnapshot; });
    const plan = bare.character.lssImport.restore, found = d.edition ? list(plan.spells).map(s => s.id) : list(plan.spellIds);
    for (const spell of spells) assert.ok(found.includes(spell.id), `${spell.id} is lost by the text path: ${found}`);
  });

  test(`${name}: a sheet of release 3.8.0 is still taken by the mark and merges without doubles`, () => {
    const c = make(), out = exportOf(c), spells = spellsOf(c), old = asReleased(out, own, spells);
    assert.ok(byMark(read(old, d)));
    const merged = X.mergeLssExport(exportOf(c), old[0]);
    assert.deepEqual(merged[0].spells, out[0].spells);
    assert.deepEqual(attacks(data(merged)), attacks(data(out)));
    // A card the player added by hand for one of them is not doubled either.
    const added = structuredClone(old[0]);
    added.spells.prepared.push(d.spellIds[third(own, spells)[0].id]);
    const again = X.mergeLssExport(exportOf(c), added);
    for (const key of ['prepared', 'book', 'slotless']) assert.equal(new Set(again[0].spells[key]).size, again[0].spells[key].length, key);
  });

  test(`${name}: a card of circle 3 removed on the site is not brought back by the mark`, () => {
    const c = make(), out = exportOf(c), id = d.spellIds[third(own, spellsOf(c))[0].id];
    assert.ok(!byMark(read(out, d, (sheet, wrapper) => {
      for (const key of ['prepared', 'book', 'slotless']) wrapper.spells[key] = wrapper.spells[key].filter(x => x !== id);
      wrapper.spells.granted = wrapper.spells.granted.filter(g => g.id !== id);
      sheet.spellsInfo.available.spells = sheet.spellsInfo.available.spells.filter(x => x !== id);
    })));
  });
}
