const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {create, levelUp, state, context} = require('./fixtures/level-2024.js');

const deps = {edition: '2024', config, rules: R, creation: C, levelup: L, spellIds: X.SPELL_IDS_2024, spellData: S.SPELLS};
const list = v => v === undefined || v === null || v === '' ? [] : [v].flat();
const page = id => config.pages.find(p => p.id === id);
const ALL = {strength: 14, dexterity: 14, constitution: 14, intelligence: 14, wisdom: 14, charisma: 14};
const texts = block => (block?.value?.data?.content || []).map(p => (p.content || []).map(n => n.text).join(''));
const data = out => JSON.parse(out[0].data);
const SECTIONS = ['prof', 'traits', 'attacks'];

function exportOf(c) {
  const {extras, stats} = state(c), race = page('race').options.find(o => o.value === c.race), names = extras.classes.map(k => k.label);
  const labels = {class: names.length > 1 ? extras.classes.map(k => `${k.label} ${k.level}`).join(' / ') : names[0], race: race.label, subrace: race.suboptions?.find(o => o.value === c.race_sub)?.label,
    background: page('background').options.find(o => o.value === c.background).label};
  return X.buildLssExport(c, labels, stats, {...extras, labels: R.LABELS, edition: '2024'});
}
// As a site that keeps only its own fields would hand the sheet back: without the creator's mark the import reads the text.
const textOnly = wrapper => { const d = JSON.parse(wrapper.data); delete d.creatorSnapshot; return {...wrapper, data: JSON.stringify(d)}; };
const read = out => I.readLssFile(JSON.stringify([out].flat().map(w => typeof w.data === 'string' && w.data.startsWith('{') ? textOnly(w) : w)), {edition: '2024'});
// The sheet as a downloaded file has it: a wrapper with `data` as a string.
const sheetOf = out => structuredClone(out[0]);
const edit = (sheet, change) => { const d = JSON.parse(sheet.data); change(d, sheet); sheet.data = JSON.stringify(d); return sheet; };

const HEROES = {
  warlock: {hero: () => create({class: 'warlock', race: 'elf', race_sub: 'drow', creation_invocation: 'pact-of-the-blade'}), steps: [['warlock'], ['warlock', {subclass: 'fiend'}]]},
  knight: {hero: () => create({class: 'fighter', race: 'human', background: 'sage'}), steps: [['fighter'], ['fighter', {subclass: 'eldritch-knight'}]]},
  wizardCleric: {hero: () => create({class: 'wizard', race: 'gnome', background: 'acolyte', abilities: {...ALL}}), steps: [['cleric'], ['wizard']]},
  paladinSorcerer: {hero: () => create({class: 'paladin', race: 'tiefling', race_sub: 'infernal', abilities: {...ALL}}), steps: [['sorcerer'], ['sorcerer']]}
};
function levels({hero, steps}) {
  const one = hero(), two = levelUp(one, ...steps[0]);
  return [one, two, levelUp(two, ...steps[1])];
}

test('2024 LSS export of levels 1-3: no 2014 card ids, every spell in the text, hit dice and class line follow the levels', () => {
  for (const [name, spec] of Object.entries(HEROES)) for (const [index, hero] of levels(spec).entries()) {
    const level = index + 1, where = `${name} ${level}`, out = exportOf(hero), d = data(out), json = JSON.stringify(out), {extras} = state(hero);
    assert.equal(out[0].edition, '2024', where);
    assert.equal(out[0].sheetEdition, '2024', where);
    for (const id of Object.values(X.SPELL_IDS)) assert.ok(!json.includes(id), `${where}: 2014 card ${id}`);
    assert.doesNotMatch(json, /undefined|NaN|\[object/, where);
    assert.equal(d.info.level.value, level, where);
    assert.equal(d.vitality['hp-dice-current'].value, level, where);
    const classes = extras.classes, dice = new Set(classes.map(k => R.CLASSES[k.id].hitDie));
    assert.equal(d.info.charClass.value, classes.length > 1 ? classes.map(k => `${k.label} ${k.level}`).join(' / ') : classes[0].label, where);
    if (dice.size > 1) {
      assert.equal(d.vitality['hit-die'].value, 'multiclass', where);
      assert.equal(Object.values(d.vitality['hp-dice-multi']).reduce((sum, die) => sum + die.max, 0), level, where);
      assert.ok(texts(d.text.traits).some(t => t.startsWith('Кости хитов:')), where);
    } else assert.equal(d.vitality['hit-die'].value, `d${[...dice][0]}`, where);
    if (classes.length > 1) assert.ok(texts(d.text.traits).some(t => t.startsWith('Классы:')), where);
    const lines = [...texts(d.text.attacks), ...texts(d.text.traits)];
    for (const spell of extras.spells) {
      const own = lines.filter(t => t.startsWith(`${spell.label}:`) || t.startsWith(`${spell.label} (`));
      assert.ok(own.length, `${where}: no line for ${spell.label}`);
      // Only a spell without an official card asks for it to be added by hand.
      assert.equal(own.some(t => t.endsWith('карточки нет в каталоге LSS, добавьте вручную')), !X.SPELL_IDS_2024[spell.id], `${where}: ${own}`);
    }
    for (const rows of [d.weaponsList, d.bonuses]) assert.equal(new Set(rows.map(r => r.id)).size, rows.length, where);
    if (extras.spellcasting?.pactSlots) assert.ok(lines.some(t => /^Ячейки:.*короткий отдых/.test(t)), where);
  }
});

test('2024 LSS: sheets of levels up to the engine limit are accepted, a higher one is refused', () => {
  for (const [name, spec] of Object.entries(HEROES)) {
    const [, two, three] = levels(spec);
    assert.equal(read(exportOf(two)).entries[0].support.ok, true, name);
    assert.equal(read(exportOf(three)).entries[0].support.ok, true, name);
    const higher = edit(sheetOf(exportOf(three)), d => { d.info.level.value = L.maxLevel + 1; delete d.info.charClass; });
    const support = read(higher).entries[0].support;
    assert.equal(support.ok, false, name);
    assert.equal(support.code, 'level_unsupported', name);
  }
});

/* The import as the interface runs it (startLssImport), then what the player completes in the wizard: unanswered level-1
   choices are taken from the hero the sheet was made from. */
function importHero(sheet, source) {
  const {entries, errors} = read(sheet);
  assert.deepEqual(errors, []);
  assert.equal(entries[0].support.ok, true, entries[0].support.message);
  const {character, report} = I.recognize(entries[0], deps);
  const {original, ...meta} = character.lssImport;
  const hero = {...character, level: 1, lssImport: {...meta, startClass: character.class}};
  for (const key of ['abilities', 'abilityBonusPlan', 'abilityBonusChoices', 'abilityMethod', 'creation_size']) if (source[key] !== undefined) hero[key] = structuredClone(source[key]);
  for (let pass = 0; pass < 4; pass++) for (const g of C.getChoices(hero, {abilities: context(hero).abilities})) {
    const offered = g.options.map(o => o.value), have = list(hero[g.id]).filter(v => offered.includes(v));
    if (have.length === g.count) continue;
    const value = [...new Set([...have, ...list(source[g.id]), ...offered])].filter(v => offered.includes(v)).slice(0, g.count);
    hero[g.id] = g.count === 1 ? value[0] : value;
  }
  for (let pass = 0; pass < 3; pass++) for (const slot of context(hero).proficiencies.slots) if (!hero.proficiencyChoices[slot.id]) {
    const held = context(hero).proficiencies, taken = slot.expertise ? held.expertise : [...held.skills, ...held.tools, ...held.languages];
    hero.proficiencyChoices[slot.id] = [source.proficiencyChoices[slot.id], ...slot.options].find(v => v && slot.options.includes(v) && !taken.includes(v));
  }
  return {hero, original, report, meta, entry: entries[0]};
}
// Restores level 2 from the sheet: these heroes' own export answers every group, so the plan is applied as it is.
function restore(hero) {
  const ctx = context(hero), {lssHpInferred, ...plan} = I.buildRestorePlan(hero, ctx, deps);
  assert.deepEqual(L.getChoices(hero, plan, ctx).filter(g => list(plan.choices[g.id]).length !== g.count).map(g => g.id), []);
  assert.deepEqual(L.transition(hero, plan, ctx).errors, []);
  return L.commit(hero, plan, ctx);
}
// What script.js records on the sheet's source level (syncLssBaseline).
function baselineOf(hero) {
  const {stats} = state(hero);
  return {ac: stats.ac ?? stats.armorClass, speed: stats.speed, weapons: data(exportOf(hero)).weaponsList.map(row => row.name.value), ...X.creatorBaseline(exportOf(hero))};
}
const view = hero => {
  const {extras, stats, proficiencies} = state(hero), sorted = v => [...v].sort();
  return {hp: stats.hp, classes: extras.classes.map(k => `${k.id} ${k.level}`), spells: sorted(new Set(extras.spells.map(s => s.id))),
    features: sorted(extras.features.map(f => f.name)), skills: sorted(proficiencies.skills), expertise: sorted(proficiencies.expertise)};
};

const OWN_LINES = ['Моя заметка: долг кузнецу.', 'Обет молчания до рассвета.'];
const OWN_CARD = 'c'.repeat(24);
const OWN_ROW = {id: 'weapon-user-1', name: {value: 'Дедовский клинок'}, mod: {value: '+9'}, dmg: {value: '1к8+9'}};
const paragraph = text => ({type: 'paragraph', content: [{type: 'text', text}]});
const addUserData = out => edit(sheetOf(out), (d, sheet) => {
  for (const key of SECTIONS) d.text[key].value.data.content.push(...OWN_LINES.map(t => paragraph(`${t} [${key}]`)));
  d.text['notes-1'] = {value: {data: {type: 'doc', content: [paragraph('Дневник: второй день пути.')]}}};
  d.text.equipment = {value: {data: {type: 'doc', content: [paragraph('Фляга деда, моток бечёвки.')]}}};
  d.coins = {gp: {value: 123}, sp: {value: 7}};
  d.weaponsList.push(structuredClone(OWN_ROW));
  d.hiddenName = 'Выдуманный Лист_000000000';
  d.homeRule = {value: ['удача новичка']};
  sheet.spells.prepared.push(OWN_CARD);
  sheet.spells.granted.push({id: OWN_CARD, source: 'manual'});
  d.spellsInfo.abilities = {...d.spellsInfo.abilities, [OWN_CARD]: 'cha'};
  sheet.tags = ['кампания'];
});
function assertUserData(merged, generated, where) {
  const d = data(merged), g = data(generated);
  for (const key of SECTIONS) {
    // Exactly the new creator lines, then the marker, then the user's own lines once: nothing stale, nothing doubled.
    assert.deepEqual(texts(d.text[key]).filter(t => !t.startsWith('Проверьте')), [...texts(g.text[key]), X.MERGE_MARKER, ...OWN_LINES.map(t => `${t} [${key}]`)], `${where} ${key}`);
  }
  assert.deepEqual(texts(d.text['notes-1']), ['Дневник: второй день пути.'], where);
  assert.deepEqual(texts(d.text.equipment), ['Фляга деда, моток бечёвки.'], where);
  assert.equal(d.coins.gp.value, 123, where);
  assert.equal(d.coins.sp.value, 7, where);
  assert.equal(d.hiddenName, 'Выдуманный Лист_000000000', where);
  assert.deepEqual(d.homeRule, {value: ['удача новичка']}, where);
  assert.deepEqual(d.weaponsList.find(row => row.id === OWN_ROW.id), OWN_ROW, where);
  const names = d.weaponsList.map(row => row.name.value);
  assert.equal(new Set(names).size, names.length, `${where}: ${names}`);
  for (const rows of [d.weaponsList, d.bonuses]) assert.equal(new Set(rows.map(r => r.id)).size, rows.length, where);
  // Exactly the cards of the new level, then the user's one: nothing stale, nothing doubled.
  assert.deepEqual(merged[0].spells.prepared, [...generated[0].spells.prepared, OWN_CARD], where);
  assert.deepEqual(merged[0].spells.granted, [...generated[0].spells.granted, {id: OWN_CARD, source: 'manual'}], where);
  for (const key of ['book', 'slotless']) assert.deepEqual(merged[0].spells[key], generated[0].spells[key], `${where} ${key}`);
  assert.equal(d.spellsInfo.abilities[OWN_CARD], 'cha', where);
  assert.deepEqual(merged[0].tags, ['кампания'], where);
  for (const id of Object.values(X.SPELL_IDS)) assert.ok(!JSON.stringify(merged).includes(id), `${where}: 2014 card`);
}

for (const [name, spec] of Object.entries(HEROES)) test(`2024 LSS cycle (${name}): import, level up, export and merge, twice`, () => {
  const [one] = levels(spec);
  // First cycle: the level-1 sheet with the user's own data -> level 2 -> merged over it.
  const sheet1 = addUserData(exportOf(one));
  const first = importHero(sheet1, one);
  assert.equal(first.hero.class, one.class);
  assert.equal(first.hero.background, one.background);
  const two = levelUp(first.hero, ...spec.steps[0]);
  const gen2 = exportOf(two), merged2 = X.mergeLssExport(gen2, first.original, {baseline: baselineOf(first.hero)});
  assertUserData(merged2, gen2, `${name} first cycle`);
  assert.equal(data(merged2).info.level.value, 2);
  assert.deepEqual(X.mergeLssExport(gen2, sheetOf(merged2)), merged2, 'merging again changes nothing');
  // Second cycle: that merged sheet -> import -> level 2 restored -> level 3 -> merged again.
  const second = importHero(sheetOf(merged2), two);
  const restored = restore(second.hero);
  assert.deepEqual(view(restored), view(two), name);
  const three = levelUp(restored, ...spec.steps[1]);
  const gen3 = exportOf(three), merged3 = X.mergeLssExport(gen3, second.original, {baseline: baselineOf(restored)});
  assertUserData(merged3, gen3, `${name} second cycle`);
  assert.equal(data(merged3).info.level.value, 3);
  assert.equal(data(merged3).vitality['hp-dice-current'].value, 3);
  assert.equal(read(merged3).entries[0].support.ok, true);
});

test('2024 LSS: a sheet the file marks as edition 2014 is read as 2024, with a warning only', () => {
  const [one] = levels(HEROES.warlock), plain = sheetOf(exportOf(one));
  const marked = {...structuredClone(plain), edition: '2014', sheetEdition: '2014'};
  const a = read([plain]).entries[0], b = read([marked]).entries[0];
  assert.deepEqual(a.warnings, []);
  assert.deepEqual(b.support, a.support);
  assert.deepEqual(b.warnings.map(w => w.code), ['edition_mismatch']);
  assert.match(b.warnings[0].message, /2024/);
  const clean = entry => { const {character, report} = I.recognize(entry, deps); const {lssImport, ...hero} = character; return {hero, report: report.filter(r => r.field !== 'edition')}; };
  assert.deepEqual(clean(b), clean(a));
  const out = X.mergeLssExport(exportOf(levelUp(one)), marked);
  assert.equal(out[0].edition, '2024');
  assert.equal(out[0].sheetEdition, '2024');
});

// A sheet filled in by hand on the site: the native download shape with free text.
function handSheet(info, traits, extra = {}) {
  const sheet = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/lss-native-druid-1.json'), 'utf8'));
  return edit(sheet, d => {
    for (const [key, value] of Object.entries(info)) d.info[key] = {...d.info[key], value};
    d.text = {traits: {value: {data: {type: 'doc', content: traits.map(paragraph)}}}, ...extra};
  });
}

test('2024 LSS: a hand-written sheet keeps what it answers and reports the rest instead of guessing', () => {
  const sheet = handSheet({charClass: 'Воин 1', race: 'Дварф', background: 'Солдат'}, ['Люблю пироги.', 'Боевой стиль: Оборона']);
  const entry = read([sheet]).entries[0];
  assert.equal(entry.support.ok, true, entry.support.message);
  const {character, report} = I.recognize(entry, deps);
  assert.equal(character.class, 'fighter');
  assert.equal(character.race, 'dwarf');
  assert.equal(character.creation_style, 'defense');
  assert.equal(character.creation_weapon_mastery, undefined);
  assert.equal(report.find(r => r.field === 'creation_weapon_mastery')?.status, 'missing');
  for (const item of report.filter(r => r.status === 'missing')) assert.equal(character[item.field], undefined, item.field);
  assert.doesNotMatch(JSON.stringify(report), /undefined|NaN/);
  const bare = I.recognize(read([handSheet({charClass: 'Колдун', race: 'Дварф', background: 'Солдат'}, ['Ничего особенного.'])]).entries[0], deps);
  for (const id of ['creation_invocation', 'creation_cantrips', 'creation_prepared']) {
    assert.equal(bare.character[id], undefined, id);
    assert.equal(bare.report.find(r => r.field === id)?.status, 'missing', id);
  }
});

test('2024 LSS restore: a level-2 sheet without its level-2 answers leaves them open', () => {
  const [one, two] = levels(HEROES.warlock);
  const sheet = edit(sheetOf(exportOf(two)), d => {
    d.text.traits.value.data.content = d.text.traits.value.data.content.filter(p => !/^Воззвание/.test(p.content?.[0]?.text || ''));
    d.text.attacks.value.data.content = [];
  });
  const {hero} = importHero(sheet, one);
  const ctx = context(hero), plan = I.buildRestorePlan(hero, ctx, deps);
  // The first invocation is the player's level-1 pick; the two of level 2 are not on the sheet.
  assert.deepEqual(list(plan.choices.invocations), []);
  assert.ok(L.transition(hero, plan, ctx).errors.length);
  for (const [id, value] of Object.entries(plan.choices)) if (/_(add|remove)$/.test(id)) assert.equal(value, 'none', id);
});

test('2024 LSS: hostile long input is read and planned within a second', () => {
  const [one, two] = levels(HEROES.warlock), SIZE = 300000;
  const fill = unit => unit.repeat(Math.ceil(SIZE / unit.length));
  const shapes = {brackets: ['('], lines: ['a['], heads: ['Воззвание: '], spells: ['Щит (1-й уровень; '], tags: ['<'], spaces: [' '], commas: ['Оружие, ']};
  const cases = Object.entries(shapes).map(([label, [unit]]) => [label, [paragraph(fill(unit) + ';')]]);
  cases.push(['many lines', Array.from({length: 3000}, (_, n) => paragraph(`Воззвание: строка ${n} (заговор; Колдун; заговор)`))]);
  for (const [label, content] of cases) {
    const block = {value: {data: {type: 'doc', content}}};
    const sheet = edit(sheetOf(exportOf(two)), d => { for (const key of [...SECTIONS, 'spells-level-1']) d.text[key] = block; });
    const file = JSON.stringify([sheet]);
    assert.ok(file.length < I.MAX_FILE_CHARS, `${label}: ${file.length}`);
    const timed = (step, run) => { const {result, ms} = require('./fixtures/timing')(run); assert.ok(ms < 1000, `${label}, ${step}: ${ms} ms`); return result; };
    const entry = timed('read', () => I.readLssFile(file, {edition: '2024'})).entries[0];
    assert.equal(entry.support.ok, true, label);
    const {character} = timed('recognize', () => I.recognize(entry, deps));
    const hero = {...one, lssImport: character.lssImport};
    timed('plan', () => I.buildRestorePlan(hero, context(hero), deps));
    timed('merge', () => X.mergeLssExport(exportOf(one), sheet));
  }
});

const LOOKALIKES = ['Черта: Удачливый — хоумрул Мастера, 2 раза в день', 'Боевой стиль: дуэлянт по договорённости с Мастером', 'Боезапас: 20; пополнить во время отдыха',
  'Свой плащ (1-й уровень; дар деда; умение) — невидимость раз в день', 'Оружейное мастерство: тренируюсь у кузнеца', 'Щит занимает руку: факел нести некому', 'Приём: дипломатический, за ужином'];
const CARDS = ['a'.repeat(24), 'b'.repeat(24)];
const HERO = {class: 'wizard', abilities: {...ALL}, creation_cantrips: ['fire-bolt', 'light', 'mage-hand']};

test('2024 LSS merge: user lines that look like ours survive on a native sheet and on our own export', () => {
  const one = create(HERO), two = levelUp(one, 'wizard');
  for (const native of [true, false]) {
    const sheet = edit(sheetOf(exportOf(one)), d => {
      if (native) { d.weaponsList = []; d.text.traits.value.data.content = []; }
      d.text.traits.value.data.content.push(...LOOKALIKES.map(paragraph));
    });
    const merged = X.mergeLssExport(exportOf(two), I.sanitizeWrapper(sheet, undefined, '2024'), {baseline: baselineOf(one)});
    assert.deepEqual(texts(data(merged).text.traits), [...texts(data(exportOf(two)).text.traits), X.MERGE_MARKER, ...LOOKALIKES], `native ${native}`);
  }
});

test('2024 LSS merge: own cards of a sheet without an edition mark are kept, those of a 2014 one are counted as lost', () => {
  const one = create(HERO), sheet = sheetOf(exportOf(one));
  sheet.spells = {mode: 'cards', prepared: [CARDS[0]], book: [CARDS[1]]};
  const entryOf = change => { const copy = structuredClone(sheet); change(copy); const e = read(copy).entries[0]; return I.recognize(e, deps).character.lssImport.original; };
  const unmarked = entryOf(w => { delete w.edition; delete w.sheetEdition; }), marked = entryOf(w => { w.edition = w.sheetEdition = '2014'; });
  const spells = X.mergeLssExport(exportOf(one), unmarked)[0].spells;
  const ours = exportOf(one)[0].spells;
  assert.deepEqual([spells.prepared, spells.book], [[...ours.prepared, CARDS[0]], [...ours.book, CARDS[1]]]);
  assert.equal(X.lostCards2024(unmarked), 0);
  assert.deepEqual(X.mergeLssExport(exportOf(one), marked)[0].spells.prepared, ours.prepared);
  assert.equal(X.lostCards2024(marked), 2);
  // A card that is both in the book and prepared is one card.
  const twice = structuredClone(sheet); twice.spells = {mode: 'cards', prepared: CARDS, book: CARDS, slotless: [CARDS[0]], granted: [{id: CARDS[1], source: 'manual'}]};
  assert.match(I.recognize(read(twice).entries[0], deps).report.find(r => r.field === 'spell_cards').value, /^2: /);
  // Without an explicit edition the stored copy stays what 3.6.0 made of it.
  assert.equal(I.sanitizeWrapper({}, {}).edition, '2014');
});

test('2024 LSS merge: untouched attack rows follow the level, edited ones stay the user\'s', () => {
  const rows = out => Object.fromEntries(data(out).weaponsList.map(row => [row.name.value, row.dmg.value]));
  const one = create(HERO), swapped = levelUp(one, 'wizard', {picks: {cantrip_remove: 'fire-bolt', cantrip_add: 'ray-of-frost'}});
  const merge = (to, from, sheet = sheetOf(exportOf(from))) => X.mergeLssExport(exportOf(to), sheet, {baseline: baselineOf(from)});
  assert.deepEqual(rows(merge(swapped, one)), rows(exportOf(swapped)));
  const pact = create({class: 'warlock', abilities: {...ALL}, creation_cantrips: ['eldritch-blast', 'mage-hand'], creation_invocation: 'armor-of-shadows'});
  const agonizing = levelUp(pact, 'warlock', {picks: {invocations: ['agonizing-blast:eldritch-blast']}}), blast = 'Мистический заряд';
  const label = Object.keys(rows(exportOf(pact))).find(name => name.replace(/\u00ad/g, '') === blast);
  assert.notEqual(rows(exportOf(agonizing))[label], rows(exportOf(pact))[label]);
  assert.deepEqual(rows(merge(agonizing, pact)), rows(exportOf(agonizing)));
  const edited = edit(sheetOf(exportOf(pact)), d => { d.weaponsList.find(row => row.name.value === label).dmg.value = '9к9'; });
  const merged = merge(agonizing, pact, edited);
  assert.equal(rows(merged)[label], '9к9');
  const ids = new Set(data(merged).weaponsList.map(row => row.id));
  for (const bonus of data(merged).bonuses) { const target = /^weapon\.(.+)\.attack$/.exec(bonus.target || ''); if (target) assert.ok(ids.has(target[1]), bonus.target); }
});

test('2024 LSS export: a hero without a casting class gets the ability of feat and species spells', () => {
  const base = c => data(exportOf(c)).spellsInfo.base, abilities = {strength: 15, dexterity: 13, constitution: 14, intelligence: 12, wisdom: 10, charisma: 8};
  const barbarian = () => create({class: 'barbarian', race: 'orc', background: 'sage', abilities});
  const c = barbarian(), feat = state(c).extras.spells;
  assert.ok(feat.length && !state(c).extras.spellcasting);
  const code = {intelligence: 'int', wisdom: 'wis', charisma: 'cha'};
  assert.equal(base(c).code, code[feat[0].ability]);
  // Two different abilities: no single value is right, so none is written.
  const {extras, stats} = state(c), out = X.buildLssExport(c, {class: 'Варвар'}, stats, {...extras, labels: R.LABELS, edition: '2024', spells: [...feat, {...feat[0], id: 'other', ability: 'strength'}]});
  assert.ok(!data(out).spellsInfo.base.code);
  // A caster keeps the ability of the class whatever the feat uses.
  assert.equal(base(create({class: 'cleric', background: 'sage', abilities})).code, 'wis');
  assert.ok(!base(create({class: 'barbarian', race: 'orc', background: 'soldier', abilities})).code);
});

test('2024 LSS merge: a user bonus of a swapped cantrip does not move to its replacement', () => {
  const one = create(HERO), two = levelUp(one, 'wizard', {picks: {cantrip_remove: 'fire-bolt', cantrip_add: 'ray-of-frost'}});
  const plain = data(exportOf(one)), old = plain.weaponsList.find(row => row.id.startsWith('weapon-creator-spell-')), kept = plain.weaponsList.find(row => row !== old);
  const bonus = (id, row) => ({id, label: 'Дар', target: `weapon.${row.id}.attack`, expr: '2', source: {kind: 'user'}});
  const sheet = edit(sheetOf(exportOf(one)), d => { d.bonuses.push(bonus('user-old', old), bonus('user-kept', kept)); });
  const merged = data(X.mergeLssExport(exportOf(two), sheet, {baseline: baselineOf(one)}));
  assert.ok(!merged.weaponsList.some(row => row.id === old.id));
  assert.deepEqual(merged.bonuses.filter(b => b.id.startsWith('user-')), [bonus('user-kept', kept)]);
  // While the attack stays, so does its bonus.
  const same = data(X.mergeLssExport(exportOf(levelUp(one, 'wizard')), sheet, {baseline: baselineOf(one)}));
  assert.deepEqual(same.bonuses.filter(b => b.id.startsWith('user-')).map(b => b.id), ['user-old', 'user-kept']);
});

/* ---------- Spell cards of the 2024 catalogue ---------- */

const ID = X.SPELL_IDS_2024, OURS = new Map(Object.entries(ID).map(([ours, lss]) => [lss, ours])), NO_CARD = 'карточки нет в каталоге LSS, добавьте вручную';
const ours = list => list.map(id => OURS.get(id) || id);
const cardsOf = out => ({...Object.fromEntries(['prepared', 'book', 'slotless'].map(key => [key, ours(out[0].spells[key])])), granted: ours(out[0].spells.granted.map(g => g.id))});
const sorted = list => [...list].sort();
const recognized = sheet => I.recognize(read([sheet].flat()).entries[0], deps);

test('SPELL_IDS_2024 covers exactly the SRD 2024 spells of circles 0-9 from the official LSS catalogue', () => {
  // Fixture: [lssSlug, lssId, level, englishName] read from the catalogue the LSS app itself requests (2026-12-22; circles 3 to 6 — 2026-12-23).
  const catalogue = [...require('./fixtures/lss-catalog-2024-0-3.json'), ...require('./fixtures/lss-catalog-2024-4-5.json'), ...require('./fixtures/lss-catalog-2024-6-9.json').filter(row => row[2] >= 6)];
  const ALIASES = {'hideous-laughter': 'tashas-hideous-laughter', 'floating-disk': 'tensers-floating-disk', 'acid-arrow': 'melfs-acid-arrow', 'arcanists-magic-aura': 'nystuls-magic-aura', 'tiny-hut': 'leomunds-tiny-hut', 'black-tentacles': 'evards-black-tentacles', 'secret-chest': 'leomunds-secret-chest', 'faithful-hound': 'mordenkainens-faithful-hound', 'private-sanctum': 'mordenkainens-private-sanctum', 'resilient-sphere': 'otilukes-resilient-sphere', 'magnificent-mansion': 'mordenkainens-magnificent-mansion', 'arcane-sword': 'mordenkainens-sword'};
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(level => catalogue.filter(row => row[2] === level).length), [27, 57, 57, 42, 34, 38, 31, 20, 17, 16]);
  // Every circle 9 spell has a card.
  assert.deepEqual(Object.keys(S.SPELLS).filter(id => S.SPELLS[id].level === 9 && !ID[id]), []);
  // One circle 8 spell has no card either.
  assert.deepEqual(Object.keys(S.SPELLS).filter(id => S.SPELLS[id].level === 8 && !ID[id]), ['telepathy']);
  // One circle 7 spell has no card either.
  assert.deepEqual(Object.keys(S.SPELLS).filter(id => S.SPELLS[id].level === 7 && !ID[id]), ['power-word-fortify']);
  // Three circle 6 spells of the Player's Handbook have no card in the catalogue: their lines stay text.
  assert.deepEqual(Object.keys(S.SPELLS).filter(id => S.SPELLS[id].level === 6 && !ID[id]).sort(), ['arcane-gate', 'bubbling-cauldron', 'summon-fiend']);
  for (const [slug, id, level, name] of catalogue) {
    const own = ALIASES[slug] || slug;
    assert.equal(ID[own], id, slug);
    assert.equal(S.SPELLS[own].level, level, slug);
    assert.equal(name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z]+/g, '-'), slug);
    assert.match(id, /^[0-9a-f]{24}$/);
  }
  assert.equal(OURS.size, 339);
  assert.equal(Object.keys(ID).length, 339);
  const old = new Set(Object.values(X.SPELL_IDS));
  assert.ok(Object.values(ID).every(id => !old.has(id)), 'the two catalogues share no id');
  assert.deepEqual(Object.keys(S.SPELLS).filter(id => S.SPELLS[id].level <= 5 && !ID[id]).sort(), ('arcane-vigor armor-of-agathys arms-of-hadar beast-sense blade-ward cloud-of-daggers compelled-duel cordon-of-arrows crown-of-madness friends '
    + 'hail-of-thorns mind-sliver summon-beast thorn-whip thunderclap thunderous-smite toll-the-dead witch-bolt word-of-radiance wrathful-smite '
    + 'aura-of-vitality blinding-smite conjure-barrage crusaders-mantle elemental-weapon feign-death hunger-of-hadar lightning-arrow summon-fey summon-undead '
    + 'aura-of-purity fount-of-moonlight grasping-vine staggering-smite summon-aberration summon-construct summon-elemental '
    + 'banishing-smite circle-of-power conjure-volley destructive-wave jallarzis-storm-of-radiance steel-wind-strike summon-celestial swift-quiver synaptic-static yolandes-regal-presence').split(' ').sort());
  assert.equal(X.spellCardIds('2014'), X.SPELL_IDS);
  assert.equal(X.spellCardIds('2024'), ID);
});

test('2024 cards: every class at levels 1-3 gets each card it has once, and only ids of its own catalogue', () => {
  const old = Object.values(X.SPELL_IDS);
  const heroes = [...Object.values(HEROES).flatMap(levels), ...Object.keys(R.CLASSES).flatMap(id => { const one = create({class: id, race: 'gnome', background: 'sage', abilities: {...ALL}}), two = levelUp(one); return [one, two, levelUp(two)]; })];
  for (const hero of heroes) {
    const where = `${hero.class} ${state(hero).extras.classes.map(k => k.id + k.level)}`, out = exportOf(hero), {spells} = out[0], info = data(out).spellsInfo, own = state(hero).extras.spells.filter(s => ID[s.id]);
    const lists = cardsOf(out), available = ours(info.available?.spells || []);
    assert.deepEqual(sorted(available), sorted(new Set(own.map(s => s.id))), where);
    for (const [key, list] of Object.entries(lists)) { assert.equal(new Set(list).size, list.length, `${where} ${key}`); for (const id of list) assert.ok(available.includes(id), `${where} ${key} ${id}`); }
    assert.deepEqual(sorted(new Set([...lists.prepared, ...lists.book])), sorted(available), where);
    for (const s of own) assert.equal(lists.prepared.includes(s.id), own.some(o => o.id === s.id && o.status !== 'spellbook'), `${where} ${s.id}`);
    assert.deepEqual(sorted(lists.book), sorted((state(hero).extras.spellcastingByClass || [state(hero).extras.spellcasting]).flatMap(c => c?.spellbook || []).filter(id => ID[id])), where);
    for (const id of lists.granted) assert.ok(lists.prepared.includes(id), `${where}: a spell that is not prepared is never granted (${id})`);
    assert.deepEqual(sorted(Object.keys(info.abilities).map(id => OURS.get(id))), sorted(available), where);
    assert.ok(!old.some(id => JSON.stringify(out).includes(id)), where);
    assert.equal(spells.mode, available.length || !state(hero).extras.spells.length ? 'cards' : 'text', where);
    assert.equal(spells.edition, '2024');
  }
});

test('2024 cards: the wizard book, prepared spells, species and feat spells', () => {
  const book = ['shield', 'sleep', 'alarm', 'witch-bolt', 'identify', 'grease'];
  const c = create({class: 'wizard', race: 'gnome', background: 'sage', creation_cantrips: ['fire-bolt', 'light', 'toll-the-dead'], creation_spellbook: book, creation_prepared: ['shield', 'sleep', 'witch-bolt', 'alarm'],
    creation_background_magic_cantrips: ['mage-hand', 'message'], creation_background_magic_spell: 'mage-armor'});
  const out = exportOf(c), cards = cardsOf(out), lines = texts(data(out).text.attacks);
  assert.deepEqual(sorted(cards.book), sorted(book.filter(id => id !== 'witch-bolt')));
  assert.deepEqual(sorted(cards.prepared), sorted(['fire-bolt', 'light', 'shield', 'sleep', 'alarm', 'minor-illusion', 'speak-with-animals', 'mage-hand', 'message', 'mage-armor']));
  // Gnome and Magic Initiate spells are outside the class limits, yet slots may pay for them: LSS must not mark them as slotless.
  assert.deepEqual(sorted(cards.granted), sorted(['minor-illusion', 'speak-with-animals', 'mage-hand', 'message', 'mage-armor']));
  assert.deepEqual(cards.slotless, []);
  assert.deepEqual(lines.filter(t => t.endsWith(NO_CARD)).map(t => t.split(' (')[0]), ['toll-the-dead', 'witch-bolt'].map(id => S.SPELLS[id].label));
  // A levelled hero lists the feat first: a spell of both the feat and the class is cast with the class ability.
  const both = levelUp(create({...HERO, race: 'human', background: 'acolyte', creation_spellbook: book, creation_human_feat: 'magic-initiate', creation_human_magic_list: 'wizard', creation_human_magic_cantrips: ['mage-hand', 'message'], creation_human_magic_spell: 'shield', creation_human_magic_ability: 'charisma'}), 'wizard');
  assert.ok(state(both).extras.spells.filter(s => s.id === 'shield').length > 1);
  assert.equal(data(exportOf(both)).spellsInfo.abilities[ID.shield], 'int');
});

test('2024 cards: only spells that never take a slot are slotless', () => {
  const warlock = create({class: 'warlock', creation_invocation: 'armor-of-shadows', creation_cantrips: ['eldritch-blast', 'mage-hand'], creation_prepared: ['armor-of-agathys', 'charm-person']});
  const cards = cardsOf(exportOf(warlock));
  assert.deepEqual(cards.slotless, ['mage-armor']);
  assert.deepEqual(cards.granted, ['mage-armor']);
  assert.deepEqual(sorted(cards.prepared), ['charm-person', 'eldritch-blast', 'mage-armor', 'mage-hand']);
  assert.deepEqual(data(exportOf(warlock)).spellsPact, {'slots-1': {value: 1}});
  assert.deepEqual(cardsOf(exportOf(levelUp(warlock, 'warlock', {picks: {invocations: ['misty-visions', 'mask-of-many-faces']}}))).slotless.sort(), ['disguise-self', 'mage-armor', 'silent-image']);
  // The wizard levels of the same hero can cast Mage Armor with a slot.
  const mixed = levelUp(create({class: 'warlock', abilities: {...ALL}, creation_invocation: 'armor-of-shadows'}), 'wizard', {picks: {'wizard:creation_spellbook': ['mage-armor', 'sleep', 'shield', 'alarm', 'identify', 'grease'], 'wizard:creation_prepared': ['mage-armor', 'sleep', 'shield', 'alarm']}});
  assert.deepEqual(cardsOf(exportOf(mixed)).slotless, []);
  const tome = cardsOf(exportOf(create({class: 'warlock', creation_invocation: 'pact-of-the-tome'})));
  assert.deepEqual(tome.slotless, []);
  const shadow = levelUp(levelUp(create({class: 'monk'})), 'monk', {subclass: 'shadow'});
  assert.deepEqual(cardsOf(exportOf(shadow)).slotless, ['darkness']);
  const wild = levelUp(levelUp(create({class: 'barbarian', race: 'dwarf', background: 'soldier'})), 'barbarian', {subclass: 'wild-heart'});
  assert.deepEqual(cardsOf(exportOf(wild)), {prepared: ['speak-with-animals'], book: [], slotless: ['speak-with-animals'], granted: ['speak-with-animals']});
});

test('2024 cards: a multiclass hero with a wizard shows the book; what is not prepared is not granted', () => {
  const [, two, three] = levels(HEROES.wizardCleric), second = levelUp(create({class: 'cleric', abilities: {...ALL}}), 'wizard');
  for (const hero of [two, three, second]) {
    const out = exportOf(hero), cards = cardsOf(out), wizard = state(hero).extras.spellcastingByClass.find(c => c.classId === 'wizard');
    assert.equal(data(out).spellsInfo.available.classes[0], 'wizard');
    assert.deepEqual(sorted(data(out).spellsInfo.available.classes), ['cleric', 'wizard']);
    assert.deepEqual(sorted(cards.book), sorted(wizard.spellbook.filter(id => ID[id])));
    assert.deepEqual(sorted(cards.granted), sorted(cards.prepared));
    assert.ok(cards.book.some(id => !cards.prepared.includes(id)));
    const abilities = data(out).spellsInfo.abilities;
    for (const id of cards.book.filter(id => !state(hero).extras.spells.some(s => s.id === id && s.ability !== 'intelligence'))) assert.equal(abilities[ID[id]], 'int', id);
    assert.ok(Object.values(abilities).includes('wis'));
  }
});

const BARE = {class: 'paladin', background: 'soldier', race: 'dwarf', creation_prepared: ['compelled-duel', 'wrathful-smite']};
test('2024 cards: a caster without a single card opens in the text mode, where LSS shows the slots', () => {
  const c = create(BARE), out = exportOf(c), empty = {prepared: [], book: [], slotless: [], granted: []};
  assert.equal(out[0].spells.mode, 'text');
  assert.deepEqual(cardsOf(out), empty);
  assert.deepEqual(data(out).spells, {'slots-1': {value: 2}});
  assert.equal(texts(data(out).text.attacks).filter(t => t.endsWith(NO_CARD)).length, 2);
  // One card is enough for the card mode; a hero without spells keeps the default.
  assert.equal(exportOf(levelUp(c))[0].spells.mode, 'cards');
  assert.equal(exportOf(create({class: 'fighter', background: 'soldier', race: 'dwarf'}))[0].spells.mode, 'cards');
  // The user's own card on such a sheet switches the merged one to cards.
  const sheet = sheetOf(out);
  assert.equal(X.mergeLssExport(out, sheet)[0].spells.mode, 'text');
  sheet.spells.prepared.push(ID.bless);
  assert.equal(X.mergeLssExport(out, sheet)[0].spells.mode, 'cards');
  // Spells typed on the spell tab are visible only in the text mode, so such a sheet keeps it.
  const typed = edit(sheetOf(exportOf(levelUp(c))), (d, w) => { w.spells.mode = 'text'; d.text['spells-level-1'] = {value: {data: {type: 'doc', content: [paragraph('Моя кара')]}}}; });
  assert.equal(X.mergeLssExport(exportOf(levelUp(c)), typed)[0].spells.mode, 'text');
  typed.spells.mode = 'cards';
  assert.equal(X.mergeLssExport(exportOf(levelUp(c)), typed)[0].spells.mode, 'cards');
});

const WIZARD = {...HERO, race: 'dwarf', background: 'soldier', creation_spellbook: ['shield', 'sleep', 'alarm', 'identify', 'grease', 'jump'], creation_prepared: ['shield', 'sleep', 'alarm', 'identify']};
const swap = (list, from, to) => list.map(id => id === ID[from] ? ID[to] : id);
test('2024 import: the cards tell what is prepared now, what was added and what was removed', () => {
  const sheet = sheetOf(exportOf(create(WIZARD)));
  assert.deepEqual(sorted(recognized(sheet).character.creation_prepared), sorted(WIZARD.creation_prepared));
  assert.equal(recognized(sheet).report.find(r => r.field === 'spell_cards').status, 'recognized');
  // Another book spell is prepared on the site; the text is still the old one.
  const other = structuredClone(sheet);
  other.spells.prepared = swap(other.spells.prepared, 'shield', 'grease');
  const seen = recognized(other).character;
  assert.deepEqual(sorted(seen.creation_prepared), sorted(['grease', 'sleep', 'alarm', 'identify']));
  assert.deepEqual(sorted(seen.creation_spellbook), sorted(WIZARD.creation_spellbook));
  // A cleric swaps a prepared card for one the text does not name.
  const cleric = create({class: 'cleric', race: 'dwarf', background: 'soldier', creation_prepared: ['bless', 'command', 'cure-wounds', 'sanctuary']}), changed = sheetOf(exportOf(cleric));
  changed.spells.prepared = swap(changed.spells.prepared, 'bless', 'bane');
  const {character, report} = recognized(changed);
  assert.deepEqual(sorted(character.creation_prepared), ['bane', 'command', 'cure-wounds', 'sanctuary']);
  assert.match(report.find(r => r.field === 'spell_cards').value, new RegExp(`без строки в тексте: ${S.SPELLS.bane.label}$`));
  // A removed card with nothing in its place: the text still answers, marked for a check.
  changed.spells.prepared = changed.spells.prepared.filter(id => id !== ID.bane);
  const short = recognized(changed);
  assert.deepEqual(sorted(short.character.creation_prepared), sorted(cleric.creation_prepared));
  assert.equal(short.report.find(r => r.field === 'creation_prepared').status, 'check');
});

test('2024 import: a sheet with cards and no spell text is read by its cards', () => {
  const source = create(WIZARD), sheet = edit(sheetOf(exportOf(source)), d => { d.text.attacks.value.data.content = []; d.weaponsList = []; });
  sheet.spells.prepared.push(OWN_CARD, X.SPELL_IDS.bless);
  const {character, report} = recognized(sheet);
  for (const key of ['creation_cantrips', 'creation_spellbook', 'creation_prepared']) assert.deepEqual(sorted(character[key]), sorted(source[key]), key);
  assert.match(report.find(r => r.field === 'spell_cards').value, /^11: распознано 9, остальных нет/);
});

// What the wizard wrote before it knew the 2024 cards: no ids and another ending of the spell lines.
const oldSheet = hero => edit(sheetOf(exportOf(hero)), (d, sheet) => {
  sheet.spells = {mode: 'cards', prepared: [], book: [], slotless: [], edition: '2024', granted: []};
  if (d.spellsInfo.available) delete d.spellsInfo.available.spells;
  d.spellsInfo.abilities = {};
  const labels = new Map(state(hero).extras.spells.map(s => [s.label, s]));
  for (const p of d.text.attacks.value.data.content) { const t = p.content?.[0]; if (t && labels.has(t.text.split(' (')[0])) t.text = `${t.text.replace(` — ${NO_CARD}`, '')} — карточку добавьте вручную`; }
});
test('2024 import: sheets exported before the cards still load, level up and get their cards', () => {
  for (const [name, spec] of Object.entries(HEROES)) {
    const [one, two, three] = levels(spec), sheet = oldSheet(two), {hero, original, meta} = importHero(sheet, one), restored = restore(hero);
    assert.deepEqual(view(restored), view(two), name);
    assert.equal(meta.cards, undefined, name);
    const merged = X.mergeLssExport(exportOf(three), original, {baseline: baselineOf(restored)});
    assert.deepEqual(merged[0].spells, exportOf(three)[0].spells, name);
    for (const key of SECTIONS) assert.deepEqual(texts(data(merged).text[key]), texts(data(exportOf(three)).text[key]), `${name} ${key}: no old line is left as the user's`);
  }
  // Cards added by hand to such a sheet do not turn the other lines into removed spells.
  const old = oldSheet(create(WIZARD));
  old.spells.prepared = [ID.shield, ID.grease];
  assert.deepEqual(sorted(recognized(old).character.creation_prepared), sorted(WIZARD.creation_prepared));
});

test('2024 restore: the cards of a multiclass sheet are not taken as already given', () => {
  const one = create({class: 'wizard', race: 'dwarf', background: 'soldier', abilities: {...ALL}}), two = levelUp(one, 'cleric'), sheet = sheetOf(exportOf(two));
  const {hero, meta} = importHero(sheet, one), restored = restore(hero), cleric = h => state(h).extras.spellcastingByClass.find(c => c.classId === 'cleric');
  assert.deepEqual(sorted(cleric(restored).prepared), sorted(cleric(two).prepared));
  assert.deepEqual(sorted(cleric(restored).cantrips), sorted(cleric(two).cantrips));
  assert.deepEqual(sorted(meta.cards), sorted(data(exportOf(two)).spellsInfo.available.spells));
  // Without the text the cards still answer for the spells only one of the classes has; a card both could have is only reported.
  const mute = edit(structuredClone(sheet), d => { d.text.attacks.value.data.content = []; });
  const {character, report} = recognized(mute), byClass = character.lssImport.restore.spells;
  const lists = {wizard: C.spellList('wizard', 0).concat(C.spellList('wizard', 1)), cleric: C.spellList('cleric', 0).concat(C.spellList('cleric', 1))};
  assert.ok(byClass.some(s => s.cat === 'class' && s.source === 'жрец') && byClass.some(s => s.cat === 'other'));
  for (const s of byClass) assert.equal(s.cat, lists.wizard.includes(s.id) !== lists.cleric.includes(s.id) ? 'class' : 'other', s.id);
  assert.match(report.find(r => r.field === 'spell_cards').value, /только карточкой/);
});

test('2024 restore: a scroll copied into the book on the site is not taken for a spell of the level', () => {
  const one = create(WIZARD), two = levelUp(one, 'wizard', {picks: {book_add: ['detect-magic', 'feather-fall']}}), sheet = sheetOf(exportOf(two));
  sheet.spells.book.push(ID['magic-missile']);
  const {hero, original, meta} = importHero(sheet, one), restored = restore(hero), book = h => state(h).extras.spellcasting.spellbook;
  assert.deepEqual(sorted(book(restored)), sorted(book(two)));
  const three = levelUp(restored, 'wizard', {subclass: 'evoker'}), merged = X.mergeLssExport(exportOf(three), original, {baseline: {...baselineOf(restored), cards: meta.cards}});
  assert.deepEqual(merged[0].spells.book, [...new Set([...exportOf(three)[0].spells.book, ID['magic-missile']])]);
});

test('2024 merge: our old cards leave with their spells, the cards the user added stay', () => {
  const one = create(WIZARD), sheet = addUserData(exportOf(one)), HIGH = '698197aaaaaaaaaaaaaaaaaa';
  sheet.spells.prepared.push(ID.web, HIGH); sheet.spells.book.push(ID.web);
  const {character} = recognized(sheet), original = character.lssImport.original;
  const two = levelUp(one, 'wizard', {picks: {cantrip_remove: 'fire-bolt', cantrip_add: 'ray-of-frost'}});
  const merge = (to, baseline) => X.mergeLssExport(exportOf(to), original, {baseline});
  // The sheet names its own cards (lssImport.cards) and so does the export at its level (baseline.cards): either is enough.
  for (const baseline of [baselineOf(one), {...baselineOf(one), cards: character.lssImport.cards}]) {
    const merged = merge(two, baseline), gen = exportOf(two)[0].spells;
    assert.deepEqual(merged[0].spells.prepared, [...gen.prepared, OWN_CARD, ID.web, HIGH]);
    assert.deepEqual(merged[0].spells.book, [...gen.book, ID.web]);
    assert.ok(!merged[0].spells.prepared.includes(ID['fire-bolt']));
    assert.deepEqual(X.mergeLssExport(exportOf(two), sheetOf(merged), {baseline}), merged, 'merging again changes nothing');
  }
  // Without any record of what we wrote nothing is thrown away.
  assert.ok(merge(two, {})[0].spells.prepared.includes(ID['fire-bolt']));
  // A card the user added by hand becomes ours once the hero learns the spell: one card, by our lists.
  const manual = sheetOf(exportOf(one)); manual.spells.prepared.push(ID.light, ID['ray-of-frost']); manual.spells.granted.push({id: ID['ray-of-frost'], source: 'manual'});
  assert.deepEqual(X.mergeLssExport(exportOf(two), manual, {baseline: baselineOf(one)})[0].spells, exportOf(two)[0].spells);
});

test('2024 merge: the edition mark decides only for unknown cards, 2014 cards are counted and never slip in', () => {
  const one = create(WIZARD), sheet = sheetOf(exportOf(one));
  sheet.spells.prepared.push(X.SPELL_IDS.bless, X.SPELL_IDS.web, ID.web, OWN_CARD);
  assert.equal(X.lostCards2024(sheet), 2);
  const kept = X.mergeLssExport(exportOf(one), sheet)[0].spells.prepared;
  assert.deepEqual(kept.slice(-2), [ID.web, OWN_CARD]);
  assert.ok(!kept.includes(X.SPELL_IDS.bless) && !kept.includes(X.SPELL_IDS.web));
  sheet.edition = sheet.sheetEdition = '2014';
  assert.equal(X.lostCards2024(sheet), 3);
  assert.deepEqual(X.mergeLssExport(exportOf(one), sheet)[0].spells.prepared.slice(-1), [ID.web]);
});
