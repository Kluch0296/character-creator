const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), S = require('../spells-2024.js'), Editions = require('../editions.js'), {buildLssExport, SPELL_IDS} = require('../lss-export.js');
const config = require('../config-2024.json'), config2014 = require('../config.json');
const {create, resolve} = require('./fixtures/characters-2024.js');
const page = (id, source = config) => source.pages.find(item => item.id === id);
const attack = (result, id) => result.extras.attacks.find(item => item.id === id);
const values = options => options.map(item => item.value).sort();

test('2024 catalogue: the page options, the rules and the creation data name the same things', () => {
  assert.deepEqual(values(page('class').elements[0].options), Object.keys(R.CLASSES).sort());
  assert.deepEqual(values(page('background').options), Object.keys(R.BACKGROUNDS).sort());
  assert.deepEqual(values(page('race').options), Object.keys(R.RACES).sort());
  for (const option of page('race').options) assert.deepEqual(values(option.suboptions || []), Object.keys(R.RACES[option.value].subraces || {}).sort(), option.value);
  assert.equal(Object.keys(R.CLASSES).length, 12);
  assert.equal(Object.keys(R.BACKGROUNDS).length, 16);
  assert.equal(Object.keys(R.RACES).length, 10);
  for (const [id, item] of Object.entries(R.BACKGROUNDS)) {
    assert.equal(item.abilities.length, 3, id);
    assert.ok(C.FEATS[item.feat], id);
    assert.ok(C.BACKGROUND_KITS[id], id);
  }
  for (const id of Object.keys(R.CLASSES)) assert.equal(C.CLASS_KITS[id].at(-1).items.length, 0, id);
  assert.deepEqual(page('general'), page('general', config2014));
  for (const option of [...page('class').elements[0].options, ...page('race').options]) assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '..', option.image)), option.image);
});

test('2024 catalogue: every spell list entry has a card, every weapon a label and a mastery', () => {
  for (const [list, levels] of Object.entries(S.LISTS)) levels.forEach((ids, level) => ids.forEach(id => assert.equal(S.get(id)?.level, level, `${list}: ${id}`)));
  for (const spell of Object.values(S.SPELLS)) for (const key of ['label', 'schoolLabel', 'kindLabel', 'time', 'range', 'text']) assert.ok(spell[key], `${spell.id}.${key}`);
  for (const weapon of Object.values(C.WEAPONS)) { assert.ok(weapon.label, weapon.id); assert.ok(C.MASTERIES[weapon.mastery], weapon.id); }
});

test('2024: every class, species, lineage and background combination can be completed', () => {
  for (const id of Object.keys(R.CLASSES)) for (const [race, data] of Object.entries(R.RACES)) for (const sub of Object.keys(data.subraces || {none: 1})) for (const background of Object.keys(R.BACKGROUNDS)) {
    const {errors, stats, extras} = resolve(create({class: id, race, race_sub: sub === 'none' ? undefined : sub, background}));
    assert.deepEqual(errors, [], `${id}/${race}/${sub}/${background}`);
    assert.ok(stats.hp > 0 && stats.ac >= 9);
    assert.ok(extras.spells.every(spell => spell.label && spell.ability), `${id}/${race}/${background}`);
    assert.ok(extras.equipment.every(item => item.label && item.label !== item.id), `${id}/${background}`);
  }
});

test('2024: every human origin feat, order and invocation leads to a complete hero', () => {
  for (const feat of Object.keys(C.FEATS)) for (const background of ['acolyte', 'scribe', 'farmer']) {
    if (R.BACKGROUNDS[background].feat === feat && !['skilled', 'magic-initiate'].includes(feat)) continue;
    assert.deepEqual(resolve(create({race: 'human', background, class: 'cleric', creation_human_feat: feat})).errors, [], `${background}/${feat}`);
  }
  for (const creation_invocation of ['armor-of-shadows', 'eldritch-mind', 'pact-of-the-blade', 'pact-of-the-chain', 'pact-of-the-tome']) assert.deepEqual(resolve(create({class: 'warlock', creation_invocation})).errors, []);
  for (const [id, order] of [['cleric', 'protector'], ['cleric', 'thaumaturge'], ['druid', 'magician'], ['druid', 'warden']]) assert.deepEqual(resolve(create({class: id, creation_order: order})).errors, []);
});

test('2024: ability bonuses come from the background and stay inside its three abilities', () => {
  const c = create({background: 'soldier', abilityBonusPlan: 'two_one', abilityBonusChoices: {slot_0: 'strength', slot_1: 'constitution'}});
  const {stats} = resolve(c);
  assert.deepEqual([stats.abilities.strength, stats.abilities.constitution, stats.abilities.dexterity], [17, 15, 13]);
  assert.notDeepEqual(resolve({...c, abilityBonusChoices: {slot_0: 'charisma', slot_1: 'constitution'}}).errors, []);
  assert.notDeepEqual(resolve({...c, abilityBonusChoices: {slot_0: 'strength', slot_1: 'strength'}}).errors, []);
  assert.notDeepEqual(resolve({...c, background: undefined, proficiencyChoices: {}}).errors, []);
});

test('2024: hit points, armour and initiative of a dwarf farmer barbarian and a criminal rogue', () => {
  // d12 + CON 3 (14+1=15 → +2) + dwarf 1 + Tough 2.
  const barbarian = resolve(create({class: 'barbarian', race: 'dwarf', background: 'farmer', creation_equipment: 'a'}));
  assert.equal(barbarian.stats.hp, 12 + 2 + 1 + 2);
  assert.equal(barbarian.stats.ac, 10 + barbarian.stats.modifiers.dexterity + barbarian.stats.modifiers.constitution);
  assert.equal(barbarian.stats.darkvision, 120);
  assert.deepEqual(barbarian.extras.resources.find(item => item.name === 'Ярость').max, 2);
  const rogue = resolve(create({class: 'rogue', race: 'halfling', background: 'criminal', creation_worn_armor: 'leather'}));
  assert.equal(rogue.stats.initiative, rogue.stats.modifiers.dexterity + 2);
  assert.equal(rogue.stats.ac, 11 + rogue.stats.modifiers.dexterity);
  assert.ok(rogue.proficiencies.languages.length === 5 && rogue.proficiencies.languages.includes('thieves_cant'));
  assert.equal(rogue.proficiencies.expertise.length, 2);
});

test('2024: fighting styles, weapon mastery and heavy weapons reach the attack rows', () => {
  const archer = resolve(create({class: 'fighter', creation_equipment: 'b', creation_style: 'archery', creation_weapon_mastery: ['longbow', 'scimitar', 'shortsword']}));
  const bow = attack(archer, 'longbow'), dex = archer.stats.modifiers.dexterity;
  assert.equal(bow.attackBonus, dex + 2 + 2);
  assert.match(bow.notes.join(' '), /Замедляющее/);
  const guard = create({class: 'fighter', creation_equipment: 'a', creation_style: 'defense', creation_worn_armor: 'chain-mail'});
  assert.equal(resolve(guard).stats.ac, 17);
  const duelist = resolve(create({class: 'fighter', creation_equipment: 'a', creation_style: 'dueling'}));
  assert.equal(attack(duelist, 'flail').damageBonus, duelist.stats.modifiers.strength + 2);
  assert.equal(attack(duelist, 'greatsword').damageBonus, duelist.stats.modifiers.strength);
  const weak = resolve(create({class: 'fighter', creation_equipment: 'a', abilities: {strength: 8, dexterity: 15, constitution: 14, intelligence: 13, wisdom: 12, charisma: 10}, background: 'criminal'}));
  assert.match(attack(weak, 'greatsword').notes.join(' '), /с помехой/);
});

test('2024: monk weapons use the d6 martial arts die and Dexterity', () => {
  const monk = resolve(create({class: 'monk', race: 'orc', background: 'sailor'})), dex = monk.stats.modifiers.dexterity;
  assert.equal(attack(monk, 'dagger').damage, `1d6+${dex}`);
  assert.equal(attack(monk, 'unarmed').damage, `1d6+${dex}`);
  assert.equal(monk.stats.ac, 10 + dex + monk.stats.modifiers.wisdom);
});

test('2024: spellcasting counts, slots and always prepared spells', () => {
  const expected = {bard: [2, 4], cleric: [3, 4], druid: [2, 4], paladin: [0, 2], ranger: [0, 2], sorcerer: [4, 2], warlock: [2, 2], wizard: [3, 4]};
  for (const [id, [cantrips, prepared]] of Object.entries(expected)) {
    const {spellcasting} = resolve(create({class: id, race: 'orc', background: 'farmer', creation_order: id === 'cleric' ? 'protector' : 'warden'})).extras;
    assert.deepEqual([spellcasting.cantrips.length, spellcasting.prepared.length - spellcasting.alwaysPrepared.length], [cantrips, prepared], id);
    if (id === 'warlock') assert.deepEqual(spellcasting.pactSlots, {level: 1, count: 1}); else assert.deepEqual(spellcasting.slotTiers, {1: 2}, id);
  }
  assert.equal(resolve(create({class: 'wizard'})).extras.spellcasting.spellbook.length, 6);
  assert.ok(resolve(create({class: 'ranger'})).extras.spells.some(spell => spell.id === 'hunters-mark' && spell.status === 'prepared'));
  const thaumaturge = resolve(create({class: 'cleric', race: 'orc', background: 'farmer', creation_order: 'thaumaturge'}));
  assert.equal(thaumaturge.extras.spellcasting.cantrips.length, 4);
  assert.equal(thaumaturge.stats.skills.arcana, thaumaturge.stats.modifiers.intelligence + thaumaturge.stats.modifiers.wisdom + (thaumaturge.proficiencies.skills.includes('arcana') ? 2 : 0));
  for (const id of ['barbarian', 'fighter', 'monk', 'rogue']) assert.equal(resolve(create({class: id})).extras.spellcasting, null);
});

test('2024: a cantrip learnt from the species leaves the class, feat and tome lists', () => {
  const ids = (c, id) => C.getChoices(c).find(group => group.id === id).options.map(option => option.value);
  const tiefling = create({class: 'warlock', race: 'tiefling', race_sub: 'abyssal', background: 'sage', creation_invocation: 'pact-of-the-tome'});
  for (const id of ['creation_cantrips', 'creation_background_magic_cantrips', 'creation_tome_cantrips']) assert.ok(!ids(tiefling, id).includes('poison-spray'), id);
  const taken = [...tiefling.creation_cantrips, ...tiefling.creation_background_magic_cantrips];
  assert.ok(taken.every(id => !ids(tiefling, 'creation_tome_cantrips').includes(id)));
});

test('2024: a second Magic Initiate needs another spell list; other origin feats do not repeat', () => {
  const lists = C.getChoices({race: 'human', background: 'acolyte', creation_human_feat: 'magic-initiate'}).find(group => group.id === 'creation_human_magic_list');
  assert.deepEqual(values(lists.options), ['druid', 'wizard']);
  const feats = background => C.getChoices({race: 'human', background}).find(group => group.id === 'creation_human_feat').options.map(option => option.value);
  assert.ok(!feats('criminal').includes('alert'));
  assert.ok(feats('noble').includes('skilled'));
});

test('2024: pact weapon attacks with Charisma, kits carry the chosen tool and the gold', () => {
  const warlock = resolve(create({class: 'warlock', race: 'orc', background: 'charlatan', creation_invocation: 'pact-of-the-blade', creation_pact_weapon: 'greatsword'}));
  const row = attack(warlock, 'pact-greatsword');
  assert.deepEqual([row.ability, row.attackBonus], ['charisma', 2 + warlock.stats.modifiers.charisma]);
  const abilities = {strength: 8, dexterity: 16, constitution: 12, intelligence: 10, wisdom: 10, charisma: 13};
  const agile = weapon => attack(resolve(create({class: 'warlock', race: 'orc', background: 'farmer', abilities, creation_invocation: 'pact-of-the-blade', creation_pact_weapon: weapon})), `pact-${weapon}`);
  assert.deepEqual([agile('rapier').ability, agile('rapier').attackBonus, agile('rapier').damage], ['dexterity', 5, '1d8+3']);
  assert.equal(agile('longsword').ability, 'charisma');
  const c = create({class: 'monk', background: 'soldier', creation_background_equipment: 'a', creation_equipment: 'a'}), {extras} = resolve(c);
  assert.ok(extras.equipment.some(item => item.id === c.proficiencyChoices['background:soldier:0:0']));
  assert.ok(extras.equipment.some(item => item.id === c.proficiencyChoices['class:monk:1:0']));
  assert.equal(extras.money.gp, 11 + 14);
  assert.equal(resolve({...c, creation_background_equipment: 'b', creation_equipment: 'b'}).extras.money.gp, 100);
});

test('2024: a class can be asked for alone, which the coming multiclass step needs', () => {
  const c = create({class: 'cleric', race: 'human', background: 'acolyte'});
  const ids = C.classChoices(c).map(group => group.id);
  assert.deepEqual(ids, ['creation_order', 'creation_cantrips', 'creation_prepared']);
  const extras = C.classExtras(c, {abilities: c.abilities});
  assert.deepEqual([extras.equipment, extras.attacks, extras.proficiencySlots, extras.money], [[], [], [], {}]);
  assert.ok(extras.spellcasting && extras.features.every(item => !item.name.startsWith('Черта')));
});

test('2024 export: the sheet is marked 2024, has no 2014 spell cards and keeps the numbers', () => {
  const c = create({class: 'cleric', race: 'human', background: 'acolyte', creation_order: 'thaumaturge'}), {extras, stats} = resolve(c);
  const [file] = buildLssExport(c, {class: 'Жрец', race: 'Человек'}, stats, {...extras, labels: R.LABELS}), data = JSON.parse(file.data);
  assert.deepEqual([file.edition, file.sheetEdition, file.spells.edition], ['2024', '2024', '2024']);
  assert.ok(file.spells.prepared.length);
  for (const id of Object.values(SPELL_IDS)) assert.ok(!JSON.stringify(file).includes(id), id);
  assert.equal(data.vitality['hp-max'].value, stats.hp);
  assert.deepEqual(data.bonuses.filter(item => item.id.startsWith('bonus-creator-skill-')).map(item => item.target), ['skill.arcana', 'skill.religion']);
  const text = JSON.stringify(data.text);
  for (const spell of extras.spells) assert.ok(text.includes(spell.label), spell.id);
  assert.doesNotMatch(text, /undefined|NaN|\[object/);
});

test('2024 export: Sorcerous Burst leaves its damage type to the player', () => {
  const c = create({class: 'sorcerer', creation_cantrips: ['sorcerous-burst', 'light', 'mending', 'message']}), {extras, stats} = resolve(c);
  const [file] = buildLssExport(c, {}, stats, extras), row = JSON.parse(file.data).weaponsList.find(item => item.name.value === 'Чародейский выброс');
  assert.equal(row.dmgType.value, 'на выбор');
});

test('editions: an unknown saved id opens the default edition and drafts never share a key', () => {
  assert.equal(Editions.select('2077').id, '2014');
  assert.equal(Editions.select(null).id, '2014');
  assert.equal(Editions.select('__proto__').id, '2014');
  assert.equal(new Set(Editions.list.map(item => item.storageKey)).size, 2);
  assert.deepEqual(Object.keys(Editions.get('2014').terms).sort(), Object.keys(Editions.get('2024').terms).sort());
  assert.equal(Editions.get('2024').advancement, true);
});
