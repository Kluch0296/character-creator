const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {create, levelUp, state, context} = require('./fixtures/level-2024.js');

const deps = {edition: '2024', config, rules: R, creation: C, levelup: L, spellIds: {}, spellData: S.SPELLS};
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
const read = out => I.readLssFile(JSON.stringify(out), {edition: '2024'});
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

test('2024 LSS export of levels 1-3: no 2014 card ids, spells as text, hit dice and class line follow the levels', () => {
  for (const [name, spec] of Object.entries(HEROES)) for (const [index, hero] of levels(spec).entries()) {
    const level = index + 1, where = `${name} ${level}`, out = exportOf(hero), d = data(out), json = JSON.stringify(out), {extras} = state(hero);
    assert.equal(out[0].edition, '2024', where);
    assert.equal(out[0].sheetEdition, '2024', where);
    for (const key of ['prepared', 'book', 'slotless', 'granted']) assert.deepEqual(out[0].spells[key], [], `${where} ${key}`);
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
      // A damage cantrip is a weapon line; every other spell asks for its card to be added by hand.
      if (spell.level > 0) assert.ok(own.some(t => t.endsWith('карточку добавьте вручную')), `${where}: ${own}`);
    }
    for (const rows of [d.weaponsList, d.bonuses]) assert.equal(new Set(rows.map(r => r.id)).size, rows.length, where);
    if (extras.spellcasting?.pactSlots) assert.ok(lines.some(t => /^Ячейки:.*короткий отдых/.test(t)), where);
  }
});

test('2024 LSS: a level-3 sheet is refused, a level-2 one is accepted', () => {
  for (const [name, spec] of Object.entries(HEROES)) {
    const [, two, three] = levels(spec);
    assert.equal(read(exportOf(two)).entries[0].support.ok, true, name);
    const support = read(exportOf(three)).entries[0].support;
    assert.equal(support.ok, false, name);
    assert.equal(support.code, 'level_unsupported', name);
  }
});

/* The import as the interface runs it (startLssImport), then what the player completes in the wizard: unanswered level-1
   choices are taken from the hero the sheet was made from. */
function importHero(sheet, source) {
  const {entries, errors} = I.readLssFile(JSON.stringify(sheet), {edition: '2024'});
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
  assert.deepEqual(merged[0].spells.prepared, [OWN_CARD], where);
  assert.deepEqual(merged[0].spells.granted, [{id: OWN_CARD, source: 'manual'}], where);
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
  assert.equal(read(merged3).entries[0].support.code, 'level_unsupported');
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
    const timed = (step, run) => { const at = Date.now(), result = run(); assert.ok(Date.now() - at < 1000, `${label}, ${step}: ${Date.now() - at} ms`); return result; };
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
  assert.deepEqual([spells.prepared, spells.book], [[CARDS[0]], [CARDS[1]]]);
  assert.equal(X.lostCards2024(unmarked), 0);
  assert.deepEqual(X.mergeLssExport(exportOf(one), marked)[0].spells.prepared, []);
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
