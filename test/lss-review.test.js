'use strict';
// Review findings of PR 32: what an edit on the site changes must not be undone by the creator's mark, and a fixed +1 must not count twice.
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../lss-import.js'), X = require('../lss-export.js');
const R = require('../rules.js'), O = require('../creation-options.js'), L = require('../levelup-rules.js');
const F = require('./fixtures/characters.js');
const config = require('../config.json');

const deps = {config, rules: R, creation: O, levelup: L, spellIds: X.SPELL_IDS};
const CLASS = {rogue: 'Плут', cleric: 'Жрец', wizard: 'Волшебник', fighter: 'Воин'};
const labels = c => ({class: CLASS[c.class], race: 'Человек', background: 'Мудрец'});
function exportOf(c) {
  const extras = F.extras(c);
  return X.buildLssExport(c, {...labels(c), subclass: extras.subclass?.label}, F.stats(c), {...extras, labels: R.LABELS});
}
// The sheet after `edit` of its data, read back.
function read(out, edit = () => {}) {
  const wrapper = JSON.parse(JSON.stringify(out[0])), data = JSON.parse(wrapper.data);
  edit(data);
  wrapper.data = JSON.stringify(data);
  return I.recognize(I.readLssFile(JSON.stringify([wrapper])).entries[0], deps);
}
const byMark = result => result.report.some(row => row.field === 'snapshot');
const para = text => ({type: 'paragraph', content: [{type: 'text', text}]});
const editLine = (data, key, from, to) => {
  const row = data.text[key].value.data.content.find(p => p.content?.[0]?.text.startsWith(from));
  assert.ok(row, from);
  row.content[0].text = to;
};
const standard = {strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8};
const rogue = () => F.create('rogue', null, {abilities: standard, abilityMethod: 'standard'});

test('an untouched sheet is taken by the mark', () => {
  assert.ok(byMark(read(exportOf(rogue()))));
});

test('expertise moved to another skill on the site is not undone by the mark', () => {
  const out = exportOf(rogue()), skills = JSON.parse(out[0].data).skills;
  const from = Object.keys(skills).find(name => skills[name].isProf === 2), to = Object.keys(skills).find(name => skills[name].isProf === 1);
  const result = read(out, data => { data.skills[from].isProf = 1; data.skills[to].isProf = 2; });
  assert.ok(!byMark(result));
  const held = F.context(result.character);
  const expertise = R.resolveProficiencies(result.character, O.derive(result.character, held)).expertise;
  assert.ok(expertise.includes(to.replaceAll(' ', '_')) && !expertise.includes(from.replaceAll(' ', '_')), String(expertise));
});

const EDITS = {
  'a saving throw': data => { data.saves.cha.isProf = !data.saves.cha.isProf; },
  'a language': data => editLine(data, 'prof', 'Языки:', 'Языки: Общий, Эльфийский, Орочий'),
  'the tools': data => editLine(data, 'prof', 'Инструменты:', 'Инструменты: Инструменты кузнеца'),
  'the race': data => { data.info.race.value = 'Дварф — Горный дварф'; },
  'the background': data => { data.info.background.value = 'Отшельник'; }
};
for (const [what, edit] of Object.entries(EDITS)) if (what !== 'a saving throw') test(`${what} changed on the site sends the sheet to the text path`, () => {
  assert.ok(!byMark(read(exportOf(rogue()), edit)));
});
test('a subclass changed on the site sends the sheet to the text path', () => {
  const c = F.advance(F.create('cleric', null, {abilities: standard, abilityMethod: 'standard'}));
  const out = exportOf(c);
  assert.ok(byMark(read(out)));
  assert.ok(!byMark(read(out, data => { data.info.charSubclass.value = 'Домен Обмана'; })));
});
test('a spell without a card removed from the text sends the sheet to the text path', () => {
  const c = F.create('wizard', null, {abilities: standard, abilityMethod: 'standard'}), out = exportOf(c);
  const extras = F.extras(c), cardless = extras.spells.find(s => !X.SPELL_IDS[s.id]);
  assert.ok(byMark(read(out)));
  if (cardless) assert.ok(!byMark(read(out, data => editLine(data, 'attacks', cardless.label + ' (', 'другое'))));
});

// Four levels of a fighter; the fourth takes a feat with a fixed +1.
function featHero(feat, strength) {
  let c = F.create('fighter', null, {abilities: {...standard, strength}, abilityMethod: 'manual', creation_armor: 'chain-mail'});
  c = F.advance(c);
  c = F.advance(c, 'champion');
  return F.advance(c, undefined, {asi_mode: 'feat', feat});
}
for (const strength of [16, 19]) test(`a feat with a fixed increase is not counted twice on a sheet without the mark (Strength ${strength})`, () => {
  const c = featHero('heavy-armor-master', strength), out = exportOf(c), before = JSON.parse(out[0].data).stats.str.score;
  const result = read(out, data => { delete data.creatorSnapshot; });
  assert.equal(result.character.abilities.strength, strength, `final ${before}`);
});

test('an increase cut short by the limit of 20 is written as it was applied', () => {
  let c = F.create('fighter', null, {abilities: {...standard, strength: 18}, abilityMethod: 'manual', creation_armor: 'chain-mail'});
  c = F.advance(F.advance(c), 'champion');
  c = F.advance(c, undefined, {asi_mode: 'plus2', asi_ability: 'strength'});
  const out = exportOf(c);
  assert.equal(JSON.parse(out[0].data).stats.str.score, 20);
  assert.equal(read(out, data => { delete data.creatorSnapshot; }).character.abilities.strength, 18);
});

test('2024: the feat line carries the chosen ability, and nothing reaching 20 is written as applied', () => {
  const F24 = require('./fixtures/level-2024.js'), R24 = require('../rules-2024.js'), config24 = require('../config-2024.json');
  const scores = {strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8};
  for (const [abilities, line] of [[scores, 'Прибавка черты за уровень: Сила +1.'], [{...scores, strength: 17}, 'Прибавка черты за уровень: Сила +1.']]) {
    let c = F24.create({class: 'fighter', abilities, abilityMethod: 'manual', abilityBonusPlan: 'two_one', abilityBonusChoices: {slot_0: 'strength', slot_1: 'dexterity'}});
    for (let level = 2; level <= 4; level++) c = F24.levelUp(c, 'fighter', level === 4 ? {picks: {asi_mode: 'feat', feat: 'heavy-armor-master', feat_ability: 'strength'}} : {});
    const {extras, stats} = F24.state(c), race = config24.pages.find(p => p.id === 'race').options.find(o => o.value === c.race);
    const data = JSON.parse(X.buildLssExport(c, {class: 'Воин', race: race.label}, stats, {...extras, labels: R24.LABELS, edition: '2024'})[0].data);
    const written = data.text.traits.value.data.content.map(p => p.content?.[0]?.text || '').filter(text => text.startsWith('Прибавка черты'));
    assert.deepEqual(written, [line], `Strength ${stats.abilities.strength}`);
  }
});

test('2024: an increase cut short by the limit of 20 is written as it was applied, and the old «+2» still reads', () => {
  const F24 = require('./fixtures/level-2024.js'), R24 = require('../rules-2024.js'), S24 = require('../spells-2024.js'), config24 = require('../config-2024.json');
  const deps24 = {edition: '2024', config: config24, rules: R24, creation: require('../creation-2024.js'), levelup: require('../advancement-2024.js'), spellIds: X.SPELL_IDS_2024, spellData: S24.SPELLS};
  let c = F24.create({class: 'fighter', abilities: {...standard, strength: 17, dexterity: 14}, abilityMethod: 'manual', abilityBonusPlan: 'two_one', abilityBonusChoices: {slot_0: 'strength', slot_1: 'dexterity'}});
  for (let level = 2; level <= 4; level++) c = F24.levelUp(c, 'fighter', level === 4 ? {picks: {asi_mode: 'plus2', asi_ability: 'strength'}} : {});
  const {extras, stats} = F24.state(c);
  assert.equal(stats.abilities.strength, 20);
  const out = X.buildLssExport(c, {class: 'Воин', race: config24.pages.find(p => p.id === 'race').options.find(o => o.value === c.race).label}, stats, {...extras, labels: R24.LABELS, edition: '2024'});
  const readBare = line => {
    const sheet = JSON.parse(out[0].data);
    delete sheet.creatorSnapshot;
    if (line) editLine(sheet, 'traits', 'Увеличение характеристик', line);
    const hero = I.recognize(I.readLssFile(JSON.stringify([{...out[0], data: JSON.stringify(sheet)}]), {edition: '2024'}).entries[0], deps24).character;
    // The scores of creation, background increases included: the level-4 increase is taken off the total.
    return R24.finalAbilities(hero, deps24.creation.derive(hero, {abilities: R24.finalAbilities(hero)})).strength;
  };
  assert.ok(JSON.parse(out[0].data).text.traits.value.data.content.some(p => p.content?.[0]?.text === 'Увеличение характеристик: Сила +1 (не выше 20).'));
  assert.equal(readBare(), 19);
  assert.equal(readBare('Увеличение характеристик: Сила +2 (не выше 20).'), 18);
});
