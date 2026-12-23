'use strict';
// PHB 2024 character level 6: class tables, subclasses, the new choices, multiclass, old journals and the LSS round trip. Expected numbers are
// written by hand from the PHB (5etools XPHB) tables, never from program output.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js'), {CLASSES} = require('../classes-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const words = s => s ? s.split(' ') : [], clone = x => JSON.parse(JSON.stringify(x));
// An orc soldier with every final ability 14 (+2), no armour and no shield, as in levelup-2024-45.test.js.
function hero(cls, extra = {}) {
  const c = create({class: cls, race: 'orc', background: 'soldier', abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma: 14},
    ...(cls === 'cleric' ? {creation_order: 'protector'} : cls === 'druid' ? {creation_order: 'warden'} : cls === 'warlock' ? {creation_invocation: 'armor-of-shadows'} : {}), ...extra});
  return Object.assign(c, {creation_worn_armor: extra.creation_worn_armor || 'none', creation_shield_equipped: extra.creation_shield_equipped || 'no'});
}
const two = (cls, extra) => levelUp(hero(cls, extra), cls, {picks: cls === 'warlock' ? {invocations: ['eldritch-mind', 'devils-sight']} : {}});
function five(cls, sub, {extra, four = {asi_mode: 'plus2', asi_ability: 'constitution'}} = {}) {
  const three = levelUp(two(cls, extra), cls, {subclass: sub});
  return levelUp(levelUp(three, cls, {picks: four}), cls);
}
const casting = (s, cls) => s.extras.spellcastingByClass.find(x => x.classId === cls);
const pools = s => Object.fromEntries(s.extras.resources.filter(r => r.classId).map(r => [r.name, r.max]));
const names = s => s.extras.features.map(f => f.name);
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}

// Constitution 16 after level 4: d12 +9, d10 +9, d8 +8, d6 +7 per level. cast = [cantrips, prepared, slots] at level 6.
const T6 = {1: 4, 2: 3, 3: 3}, H6 = {1: 4, 2: 2};
const CLASS = {
  barbarian: {hp: 65, speed: 40, pools: {'Ярость': 4}},
  bard: {hp: 51, cast: [3, 10, T6]},
  cleric: {hp: 51, cast: [4, 10, T6], pools: {'Проведение божественности': 3}},
  druid: {hp: 51, cast: [3, 10, T6], pools: {'Дикий облик': 3}},
  fighter: {hp: 58, pools: {'Второе дыхание': 3, 'Всплеск действий': 1}},
  monk: {hp: 51, speed: 45, pools: {'Очки сосредоточенности': 6}, features: ['Усиленные удары']},
  paladin: {hp: 58, cast: [0, 6, H6], pools: {'Возложение рук (хиты)': 30, 'Проведение божественности (паладин)': 2}, features: ['Аура защиты']},
  ranger: {hp: 58, speed: 40, cast: [0, 6, H6], pools: {'Метка охотника без ячейки': 3}, features: ['Вездеходность']},
  rogue: {hp: 51, features: ['Экспертность']},
  sorcerer: {hp: 44, cast: [5, 10, T6], pools: {'Очки чародейства': 6}},
  warlock: {hp: 51, cast: [3, 7, {level: 3, count: 2}]},
  wizard: {hp: 44, cast: [4, 10, T6]}
};
// [subclass, features of level 6, always prepared from level 6, resources of level 6, other expectations]
const SUBCLASSES = {
  barbarian: [['berserker', 'Бездумная ярость'], ['wild-heart', 'Аспект дикой природы: Сова'], ['world-tree', 'Ветви Древа'],
    ['zealot', 'Фанатичная сосредоточенность', '', {'Воин богов (к12)': 5}]],
  bard: [['dance', 'Вдохновляющие движения|Совместный танец'], ['glamour', 'Ореол величия', 'command', {'Ореол величия': 1}], ['lore', 'Магические открытия'], ['valor', 'Дополнительная атака']],
  cleric: [['life', 'Благословенный целитель'], ['light', 'Улучшенная ограждающая вспышка'], ['trickery', 'Рокировка'], ['war', 'Благословение бога войны']],
  druid: [['land', 'Естественное восстановление', '', {'Заклинание круга без ячейки': 1, 'Естественное восстановление (ячейки)': 1}], ['moon', 'Улучшенные облики Круга'],
    ['sea', 'Связь с водами'], ['stars', 'Космическое знамение', '', {'Космическое знамение': 2}]],
  fighter: [['battle-master', ''], ['champion', ''], ['eldritch-knight', '', '', {}, {cast: [2, 4, {1: 3}]}], ['psi-warrior', '']],
  monk: [['mercy', 'Прикосновение целителя'], ['shadow', 'Шаг в тень'], ['elements', 'Стихийный выброс'], ['open-hand', 'Целостность тела', '', {'Целостность тела': 2}]],
  paladin: [['devotion', ''], ['glory', ''], ['ancients', ''], ['vengeance', '']],
  ranger: [['beast-master', ''], ['fey-wanderer', ''], ['gloom-stalker', ''], ['hunter', '']],
  rogue: [['arcane-trickster', '', '', {}, {cast: [2, 4, {1: 3}]}], ['assassin', ''], ['soulknife', ''], ['thief', '']],
  sorcerer: [['aberrant', 'Псионическое чародейство|Психическая защита'], ['clockwork', 'Бастион закона'], ['draconic', 'Родство со стихией: Кислота', '', {}, {hp: 50}], ['wild-magic', 'Искривление удачи']],
  warlock: [['archfey', 'Туманное исчезновение'], ['celestial', 'Сияющая душа', '', {'Лечащий свет (к6)': 7}], ['fiend', 'Удача темнейшего', '', {'Удача темнейшего': 2}],
    ['great-old-one', 'Провидящий боец', '', {'Провидящий боец': 1}]],
  wizard: [['abjurer', 'Проецированный щит', '', {'Волшебный щит (хиты)': 14}], ['diviner', 'Эксперт прорицания'], ['evoker', 'Построение заклинаний'],
    ['illusionist', 'Призрачные существа', 'summon-beast summon-fey', {'Вызов зверя без ячейки': 1, 'Вызов феи без ячейки': 1}]]
};

for (const [cls, list] of Object.entries(SUBCLASSES)) test(`2024 ${cls}: every subclass at level 6`, () => {
  assert.equal(list.length, Object.keys(CLASSES[cls].subclasses).length);
  for (const [sub, added, spells = '', own = {}, other = {}] of list) {
    const want = {...CLASS[cls], ...other}, before = five(cls, sub), c = levelUp(before), s = state(c), where = `${cls}/${sub}`;
    assert.equal(c.level, 6, where);
    sound(c, where);
    assert.equal(s.stats.proficiencyBonus, 3, where);
    assert.equal(s.stats.hp, want.hp, `${where} hp`);
    if (want.speed) assert.equal(s.stats.speed, want.speed, `${where} speed`);
    for (const [name, max] of Object.entries({...want.pools, ...own})) assert.equal(pools(s)[name], max, `${where}: ${name}`);
    const shown = names(s), had = names(state(before));
    for (const name of [...(want.features || []), ...added.split('|').filter(Boolean)]) {
      assert.ok(shown.includes(name), `${where}: no «${name}»`);
      if (name !== 'Дополнительная атака') assert.ok(!had.includes(name), `${where}: «${name}» already at 5`);
    }
    for (const id of words(spells)) assert.ok(s.extras.spells.some(x => x.id === id && x.status === 'prepared' && x.limitExempt), `${where}: ${id}`);
    if (want.cast) {
      const [cantrips, prepared, slots] = want.cast, x = casting(s, cls);
      assert.equal(x.cantripCount, cantrips, `${where} cantrips`);
      assert.equal(x.preparedCount, prepared, `${where} prepared count`);
      assert.equal(x.prepared.length - x.alwaysPrepared.length, prepared, `${where} prepared`);
      assert.deepEqual(clone(s.extras.spellcasting.pactSlots || s.extras.spellcasting.slotTiers), slots, `${where} slots`);
    }
  }
});

test('2024 level 6 opens only its own choices, and each one is checked', () => {
  const offered = (cls, sub) => { const c = five(cls, sub); return groups(c, L.begin(c, context(c))); };
  const ids = list => list.map(g => g.id);
  assert.ok(ids(offered('rogue', 'thief')).includes('rogue_expertise'));
  assert.ok(ids(offered('barbarian', 'wild-heart')).includes('wild_aspect'));
  assert.ok(ids(offered('sorcerer', 'draconic')).includes('draconic_element'));
  assert.ok(ids(offered('bard', 'lore')).includes('lore_discoveries'));
  assert.ok(ids(offered('fighter', 'champion')).includes('asi_mode'));
  assert.ok(!ids(offered('warlock', 'fiend')).includes('invocations'), 'five invocations at 5 and at 6');
  assert.ok(!ids(offered('wizard', 'evoker')).includes('savant_spells'), 'no new spell level');
  assert.ok(!ids(offered('wizard', 'evoker')).includes('asi_mode'));
  for (const [cls, sub, id, wrong] of [['rogue', 'thief', 'rogue_expertise', ['stealth', 'stealth']], ['barbarian', 'wild-heart', 'wild_aspect', 'bear'],
    ['sorcerer', 'draconic', 'draconic_element', 'thunder'], ['bard', 'lore', 'lore_discoveries', ['magic-missile', 'spirit-guardians-x']]]) {
    const c = five(cls, sub), p = draft(c);
    assert.ok(L.transition(c, {...p, choices: {...p.choices, [id]: wrong}}, context(c)).errors.some(e => e.id === id), id);
    const without = clone(p); delete without.choices[id];
    assert.ok(L.transition(c, without, context(c)).errors.some(e => e.id === id), `${id} is required`);
  }
});

test('2024 rogue 6: two more expertise skills on top of the first two', () => {
  const before = five('rogue', 'thief'), c = levelUp(before), picks = c.advancement.entries[4].choices.rogue_expertise;
  assert.equal(picks.length, 2);
  assert.equal(state(c).proficiencies.expertise.length, state(before).proficiencies.expertise.length + 2);
  for (const id of picks) assert.ok(state(c).proficiencies.expertise.includes(id), id);
});

test('2024 wild heart 6: each aspect changes what it says', () => {
  const base = state(five('barbarian', 'wild-heart')).stats;
  for (const [pick, key] of [['owl', 'darkvision'], ['panther', 'climb'], ['salmon', 'swim']]) {
    const c = levelUp(five('barbarian', 'wild-heart'), 'barbarian', {picks: {wild_aspect: pick}}), s = state(c).stats;
    assert.equal(s[key], key === 'darkvision' ? base.darkvision + 60 : s.speed, pick);
    for (const other of ['darkvision', 'climb', 'swim'].filter(x => x !== key)) assert.equal(s[other], base[other], `${pick} ${other}`);
  }
});

test('2024 lore 6: discoveries are always prepared, come from three lists and leave the bard spells alone', () => {
  const before = five('bard', 'lore'), c = levelUp(before, 'bard', {picks: {lore_discoveries: ['guidance', 'fireball']}}), s = state(c), x = casting(s, 'bard');
  sound(c, 'lore');
  assert.ok(x.alwaysPrepared.includes('fireball') && x.cantrips.includes('guidance'));
  assert.equal(x.prepared.length - x.alwaysPrepared.length, 10);
  for (const id of ['guidance', 'fireball']) assert.equal(s.extras.spells.find(y => y.id === id).source, 'Магические открытия', id);
  const p = draft(before), options = groups(before, p).find(g => g.id === 'lore_discoveries').options.map(o => o.value);
  assert.ok(options.includes('cure-wounds') || casting(state(before), 'bard').prepared.includes('cure-wounds'));
  assert.ok(options.every(id => S.SPELLS[id].level <= 3 && ['cleric', 'druid', 'wizard'].some(list => S.LISTS[list][S.SPELLS[id].level]?.includes(id))));
  for (const id of [...casting(state(before), 'bard').prepared, ...casting(state(before), 'bard').cantrips]) assert.ok(!options.includes(id), id);
});

test('2024 paladin 6: the aura adds the Charisma modifier to every saving throw, at least 1', () => {
  for (const [charisma, bonus] of [[14, 2], [8, 1]]) {
    const extra = {abilities: {strength: 13, dexterity: 13, constitution: 13, intelligence: 14, wisdom: 14, charisma}};
    // Charisma 8 is below the multiclass minimum only; a single-class paladin keeps it.
    const before = five('paladin', 'devotion', {extra}), c = levelUp(before);
    const was = state(before).stats.saves, now = state(c).stats.saves;
    for (const id of Object.keys(was)) assert.equal(now[id], was[id] + bonus, `${charisma} ${id}`);
  }
});

test('2024 fighter 6: a second feat or increase beside the one of level 4', () => {
  const lines = c => state(c).extras.features.filter(f => f.name === 'Увеличение характеристик' || f.name.startsWith('Черта:')).map(f => `${f.name}: ${f.description}`);
  const twice = levelUp(five('fighter', 'champion'), 'fighter', {picks: {asi_mode: 'plus2', asi_ability: 'constitution'}});
  sound(twice, 'two increases');
  assert.equal(state(twice).stats.abilities.constitution, 18);
  assert.equal(lines(twice).filter(line => line.startsWith('Увеличение')).length, 2, 'equal increases stay two lines');
  assert.equal(new Set(lines(twice)).size, lines(twice).length);

  const feats = levelUp(five('fighter', 'champion', {four: {asi_mode: 'feat', feat: 'resilient', feat_ability: 'wisdom'}}), 'fighter', {picks: {asi_mode: 'feat', feat: 'chef', feat_ability: 'wisdom'}});
  sound(feats, 'two feats');
  assert.equal(state(feats).stats.abilities.wisdom, 16);
  assert.ok(state(feats).proficiencies.savingThrows.includes('wisdom') && state(feats).proficiencies.tools.includes('cook'));

  const held = five('fighter', 'champion', {four: {asi_mode: 'feat', feat: 'athlete', feat_ability: 'strength'}});
  const p = {...draft(held), choices: {asi_mode: 'feat'}}, offered = groups(held, p).find(g => g.id === 'feat').options.map(o => o.value);
  assert.ok(!offered.includes('athlete') && offered.includes('elemental-adept') === false && offered.includes('chef'));
});

test('2024 fighter 4 and 6: a repeated origin feat and elemental adept keep two separate choices', () => {
  const pick = (feat, rest) => ({asi_mode: 'feat', feat, ...rest});
  // Magic Initiate twice: the second takes another list and has its own fields.
  const first = five('fighter', 'champion', {four: pick('magic-initiate', {feat_magic_list: 'cleric'})});
  const both = levelUp(first, 'fighter', {picks: pick('magic-initiate', {feat_magic_list: 'druid'})});
  sound(both, 'magic initiate twice');
  const s = state(both), initiates = s.extras.features.filter(f => f.name.startsWith('Черта: Посвящённый в магию'));
  assert.ok(initiates.length >= 2, initiates.map(f => f.name).join());
  for (const list of ['cleric', 'druid']) assert.equal(s.extras.spells.filter(x => (x.source || '').includes('Посвящённый') && (S.LISTS[list][0] || []).includes(x.id)).length >= 2, true, list);
  const again = five('fighter', 'champion', {four: pick('skilled')}), skilled = levelUp(again, 'fighter', {picks: pick('skilled')});
  sound(skilled, 'skilled twice');
  assert.equal(state(skilled).proficiencies.skills.length + state(skilled).proficiencies.tools.length, state(again).proficiencies.skills.length + state(again).proficiencies.tools.length + 3);
});

test('2024 elemental adept twice takes two different damage types', () => {
  const four = {asi_mode: 'feat', feat: 'elemental-adept', feat_element: 'fire'};
  const c = five('fighter', 'eldritch-knight', {four}), p = {...draft(c), choices: {asi_mode: 'feat', feat: 'elemental-adept'}};
  const elements = groups(c, p).find(g => g.id === 'feat_element').options.map(o => o.value);
  assert.ok(!elements.includes('fire') && elements.length === 4);
});

test('2024 multiclass at character level 6: shared slots, class levels and feats by class level', () => {
  const rows = [
    ['cleric wizard cleric wizard cleric wizard', T6, null],
    ['paladin sorcerer paladin sorcerer sorcerer sorcerer', {1: 4, 2: 3, 3: 2}, null],
    ['ranger druid druid druid druid druid', T6, null],
    ['warlock bard warlock bard bard bard', {1: 4, 2: 3}, {level: 1, count: 2}],
    ['barbarian monk barbarian monk barbarian monk', null, null]
  ];
  for (const [path, slots, pact] of rows) {
    const [first, ...rest] = path.split(' ');
    let c = hero(first);
    for (const cls of rest) c = levelUp(c, cls);
    const s = state(c);
    sound(c, path);
    assert.equal(c.level, 6, path);
    assert.equal(s.stats.proficiencyBonus, 3, path);
    assert.deepEqual(clone(s.extras.spellcasting?.slotTiers || null), slots, path);
    assert.deepEqual(clone(s.extras.spellcasting?.pactSlots || null), pact, path);
  }
  // Class level 6 of a fighter brings the second feat; character level 6 of anything else brings none.
  let c = five('fighter', 'champion');
  const p = L.selectClass(c, L.begin(c, context(c)), 'rogue', context(c));
  assert.ok(!groups(c, p).some(g => g.id === 'asi_mode'));
  c = levelUp(c, 'rogue');
  sound(c, 'fighter 5 / rogue 1');
  assert.ok(!c.advancement.entries[4].choices.asi_mode);
});

test('2024 multiclass: every pair of classes reaches character level 6', () => {
  const ids = Object.keys(CLASS);
  for (const [a, b] of ids.map((id, i) => [id, ids[(i + 5) % ids.length]])) {
    let c = hero(a);
    for (const cls of [a, a, b, b, b]) c = levelUp(c, cls);
    assert.equal(c.level, 6, `${a} ${b}`);
    sound(c, `${a} ${b}`);
  }
});

test('2024 journals of level 5 saved before level 6 are read unchanged and go up', () => {
  const saved = require('./fixtures/ledger-2024-level5.json');
  for (const [name, {character, hp}] of Object.entries(saved)) {
    assert.equal(character.level, 5, name);
    sound(character, name);
    assert.equal(state(character).stats.hp, hp, name);
    const up = levelUp(character);
    assert.equal(up.level, 6, name);
    sound(up, name);
    assert.deepEqual(clone(up.advancement.entries.slice(0, 4)), character.advancement.entries, name);
  }
});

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
// The levels of the sheet taken again the way the wizard does it: the plan of the import, one level at a time.
function restored(character) {
  // A plan from the creator's mark lists its entries, a plan read from the text names the level of the sheet.
  const {entries, sourceLevel = entries.length + 1} = character.lssImport.restore;
  let next = character;
  while (next.level < sourceLevel) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    next = L.commit(next, p, ctx);
  }
  return next;
}
const baselineOf = c => ({ac: state(c).stats.ac, speed: state(c).stats.speed, weapons: JSON.parse(exportOf(c)[0].data).weaponsList.map(row => row.name.value), ...X.creatorBaseline(exportOf(c))});
const view = c => { const s = state(c); return {stats: s.stats, features: s.extras.features.map(f => f.name + ': ' + f.description).sort(), spells: s.extras.spells.map(x => x.id + ' ' + x.status).sort()}; };

const LSS = [
  ['lore bard', () => levelUp(five('bard', 'lore'), 'bard', {picks: {lore_discoveries: ['guidance', 'fireball']}})],
  ['twice-increased fighter', () => levelUp(five('fighter', 'champion'), 'fighter', {picks: {asi_mode: 'plus2', asi_ability: 'constitution'}})],
  ['wild heart', () => levelUp(five('barbarian', 'wild-heart'), 'barbarian', {picks: {wild_aspect: 'salmon'}})],
  ['draconic', () => levelUp(five('sorcerer', 'draconic'), 'sorcerer', {picks: {draconic_element: 'lightning'}})],
  ['thief', () => levelUp(five('rogue', 'thief'))],
  ['illusionist', () => levelUp(five('wizard', 'illusionist'))]
];
test('2024 LSS: a sheet of level 6 is restored from the creator mark exactly and merges without doubled lines', () => {
  for (const [name, build] of LSS) {
    const c = build(), out = exportOf(c), character = imported(out[0]);
    assert.equal(character.lssImport.restore.entries.length, 5, name);
    const back = restored(character);
    assert.deepEqual(view(back), view(c), name);
    const merged = X.mergeLssExport(exportOf(back), character.lssImport.original, {baseline: baselineOf(back)});
    assert.deepEqual(sheetLines(merged).filter(Boolean).sort(), sheetLines(out).filter(Boolean).sort(), name);
  }
});
// Without the mark the lower levels of a bard or sorcerer stay partly open (the sheet does not say which level learned which spell), so the plan
// of level 6 is read against the hero's own first five levels.
test('2024 LSS: a sheet of level 6 without the mark is read by its text, choices of level 6 included', () => {
  for (const [name, build] of LSS) {
    const c = build(), read = imported(textOnly(exportOf(c)[0]));
    assert.equal(read.lssImport.restore.sourceLevel, 6, name);
    const before = {...clone(c), level: 5, lssImport: read.lssImport};
    before.advancement.entries.length = 4;
    const plan = I.buildRestorePlan(before, context(before), deps), wanted = c.advancement.entries[4].choices;
    for (const id of ['wild_aspect', 'draconic_element', 'asi_mode']) assert.equal(plan.choices[id], wanted[id], `${name} ${id}`);
    for (const id of ['lore_discoveries', 'rogue_expertise', 'asi_ability']) assert.deepEqual([plan.choices[id] || []].flat().sort(), [wanted[id] || []].flat().sort(), `${name} ${id}`);
    if (name === 'twice-increased fighter') {
      assert.equal(read.lssImport.restore.asiList.length, 2);
      // Both increases are taken off before the creation scores are solved.
      assert.equal(R.finalAbilities(read).constitution, R.finalAbilities(c).constitution);
    }
  }
});

// The sheet text does not say which level took which feat: the feat lines, in their order, are the levels.
test('2024 LSS text only: two feats keep their order and abilities, and a feat taken twice is offered twice', () => {
  const feat = (id, ability) => ({asi_mode: 'feat', feat: id, ...(ability ? {feat_ability: ability} : {})});
  const fighter = (four, six) => levelUp(five('fighter', 'champion', {four}), 'fighter', {picks: six});
  for (const [four, six] of [[feat('resilient', 'wisdom'), feat('athlete', 'strength')], [feat('athlete', 'strength'), feat('resilient', 'wisdom')],
    [feat('skilled'), feat('skilled')], [feat('magic-initiate'), feat('magic-initiate')]]) {
    const name = four.feat + ' then ' + six.feat, c = fighter(four, six), character = imported(textOnly(exportOf(c)[0]));
    // The plan of level 4 and of level 6, each asked on a copy of the hero who has the levels before it.
    for (const [level, want] of [[4, four], [6, six]]) {
      const before = {...c, level: level - 1, advancement: {...c.advancement, entries: c.advancement.entries.slice(0, level - 2)}, lssImport: character.lssImport};
      const got = I.buildRestorePlan(before, context(before), deps).choices;
      assert.equal(got.feat, want.feat, `${name}: level ${level}`);
      if (want.feat_ability) assert.equal(String(got.feat_ability), want.feat_ability, `${name}: level ${level} ability`);
    }
  }
});
