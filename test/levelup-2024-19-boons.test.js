'use strict';
// PHB 2024 Epic Boons (XPHB, category EB): what each one does to the sheet, and the limit of 30 of their increase.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../advancement-2024.js'), R = require('../rules-2024.js'), {OPTIONS} = require('../classes-2024.js');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');
const ledger = require('./fixtures/ledger-2024-level18.json');

const clone = x => JSON.parse(JSON.stringify(x));
const at18 = name => clone(ledger[name].character);
const BOONS = Object.keys(OPTIONS.FEATS).filter(id => OPTIONS.FEATS[id].boon);
const take = (name, feat, picks = {}) => {
  const c = levelUp(at18(name), undefined, {picks: {asi_mode: 'feat', feat, ...picks}});
  assert.deepEqual(L.inspect(c, context(c)).errors, [], feat);
  assert.deepEqual(state(c).proficiencies.errors, [], feat);
  return {c, s: state(c), before: state(at18(name))};
};
const line = (s, feat) => s.extras.features.find(f => f.name === 'Черта: ' + OPTIONS.FEATS[feat].label).description;
const resources = s => Object.fromEntries(s.extras.resources.map(r => [r.name, [r.max, r.rest]]));
const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
const HERO = 'fighter champion 15', CASTER = 'wizard evoker 15';

test('2024 boons: the twelve of the source, none repeatable within the levels offered', () => {
  assert.equal(BOONS.length, 12);
});

test('2024 boons: each raises one allowed score by 1, above 20 up to 30', () => {
  for (const feat of BOONS) {
    const item = OPTIONS.FEATS[feat], name = item.casting ? CASTER : HERO, before = at18(name);
    const g = groups(before, draft(before, before.class, {picks: {feat}})).find(x => x.id === 'feat_ability');
    assert.deepEqual(g.options.map(o => o.value), item.abilities, feat);
    assert.equal(g.cap, 30, feat);
    const scores = state(before).stats.abilities, best = item.abilities.reduce((a, b) => scores[b] > scores[a] ? b : a);
    const {s} = take(name, feat, {feat_ability: best});
    assert.equal(s.stats.abilities[best], scores[best] + 1, feat);
    assert.match(line(s, feat), new RegExp(`${({strength: 'Сила', dexterity: 'Ловкость', constitution: 'Телосложение', intelligence: 'Интеллект', wisdom: 'Мудрость', charisma: 'Харизма'})[best]} \\+1\\.`), feat);
  }
  assert.deepEqual(OPTIONS.FEATS['boon-spell-recall'].abilities, ['intelligence', 'wisdom', 'charisma']);
  assert.deepEqual(OPTIONS.FEATS['boon-irresistible-offense'].abilities, ['strength', 'dexterity']);
  const {s, before} = take(HERO, 'boon-fate', {feat_ability: 'strength'});
  assert.equal(before.stats.abilities.strength, 20);
  assert.equal(s.stats.abilities.strength, 21);
  assert.equal(s.stats.modifiers.strength, 5);
});

test('2024 boons: the other increases still stop at 20', () => {
  const before = at18(HERO), strength = state(before).stats.abilities.strength;
  assert.equal(strength, 20);
  const plain = groups(before, draft(before, before.class, {picks: {asi_mode: 'plus2'}})).find(x => x.id === 'asi_ability');
  assert.ok(!plain.options.some(o => o.value === 'strength'));
  const feat = groups(before, draft(before, before.class, {picks: {feat: 'great-weapon-master'}})).find(x => x.id === 'feat_ability');
  assert.equal(feat.options[0].label, 'Сила 20 → 20');
  assert.equal(take(HERO, 'great-weapon-master').s.stats.abilities.strength, 20);
});

test('2024 boons: the hit points of Fortitude and of a raised Constitution', () => {
  const fort = take(HERO, 'boon-fortitude', {feat_ability: 'strength'});
  const plain = take(HERO, 'boon-fate', {feat_ability: 'strength'});
  assert.equal(fort.s.stats.hp, plain.s.stats.hp + 40);
  const before = at18(HERO), ctx = context(before), p = draft(before, before.class, {picks: {feat: 'boon-fortitude', feat_ability: 'strength'}});
  assert.equal(L.hpGain(before, p, ctx).gain, fort.s.stats.hp - state(before).stats.hp);
});

test('2024 boons: an odd Constitution raised by a boon adds a hit point for every level', () => {
  let c = create({class: 'fighter', abilities: {strength: 14, dexterity: 13, constitution: 14, intelligence: 12, wisdom: 10, charisma: 8}});
  const ability = {4: 'strength', 6: 'strength', 8: 'strength', 12: 'dexterity', 14: 'dexterity', 16: 'wisdom'};
  for (let level = 2; level <= 18; level++) c = levelUp(c, 'fighter', level === 3 ? {subclass: 'champion'} : ability[level] ? {picks: {asi_mode: 'plus2', asi_ability: ability[level]}} : {});
  const before = state(c).stats;
  assert.equal(before.abilities.constitution % 2, 1);
  const after = state(levelUp(c, 'fighter', {picks: {feat: 'boon-fate', feat_ability: 'constitution'}})).stats;
  // The hero is a dwarf (+1 a level). Level 19: the d10 average, the new modifier and the dwarf's one; one more for each of the eighteen earlier levels.
  assert.equal(after.hp - before.hp, 6 + after.modifiers.constitution + 1 + 18);
});

test('2024 boons: speed, resources and attack rows', () => {
  const speed = take(HERO, 'boon-speed');
  assert.equal(speed.s.stats.speed, speed.before.stats.speed + 30);
  assert.deepEqual(resources(take(HERO, 'boon-fate').s)['Дар судьбы: 2к4'], [1, 'short-rest']);
  const recovery = resources(take(HERO, 'boon-recovery').s);
  assert.deepEqual([recovery['Последний рубеж'], recovery['Кости восстановления (к10)']], [[1, 'long-rest'], [10, 'long-rest']]);
  const notes = s => s.extras.attacks.filter(a => !a.save).map(a => (a.notes || []).join(' '));
  for (const text of notes(take(HERO, 'boon-combat-prowess').s)) assert.match(text, /Дар боевой удали/);
  const offense = take(HERO, 'boon-irresistible-offense', {feat_ability: 'strength'});
  for (const text of notes(offense.s)) assert.match(text, /при 20 на к20 ещё 21 урона/);
  const wizard = take(CASTER, 'boon-combat-prowess').s;
  for (const row of wizard.extras.attacks.filter(a => a.save)) assert.doesNotMatch((row.notes || []).join(' '), /Дар боевой удали/);
});

test('2024 boons: Energy Resistance takes two damage types and computes its save', () => {
  const before = at18(HERO), g = groups(before, draft(before, before.class, {picks: {feat: 'boon-energy-resistance'}})).find(x => x.id === 'feat_resist');
  assert.equal(g.count, 2);
  assert.equal(g.options.length, 9);
  const {s} = take(HERO, 'boon-energy-resistance', {feat_resist: ['fire', 'necrotic'], feat_ability: 'constitution'});
  const con = s.stats.modifiers.constitution;
  assert.match(line(s, 'boon-energy-resistance'), new RegExp(`Сопротивление урону: Огонь, Некротический\\. Сл спасброска ${8 + 6 + con}, урон 2к12\\+${con}\\.`));
});

test('2024 boons: Skill gives every skill and one Expertise', () => {
  const before = at18('rogue thief 15'), held = state(before).proficiencies;
  const g = groups(before, draft(before, before.class, {picks: {feat: 'boon-skill'}})).find(x => x.id === 'feat_expertise');
  assert.ok(!g.options.some(o => held.expertise.includes(o.value)));
  assert.equal(g.options.length, Object.keys(R.SKILLS).length - held.expertise.length);
  const pick = g.options.find(o => !held.skills.includes(o.value)).value;
  const {s} = take('rogue thief 15', 'boon-skill', {feat_expertise: pick});
  assert.deepEqual(Object.keys(R.SKILLS).filter(id => !s.proficiencies.skills.includes(id)), []);
  assert.ok(s.proficiencies.expertise.includes(pick));

});

test('2024 boons: the plain ones show their text', () => {
  for (const [feat, words] of [['boon-dimensional-travel', /30 футов/], ['boon-night-spirit', /Невидимым/], ['boon-truesight', /60 футов/], ['boon-spell-recall', /1к4/]]) {
    const {s} = take(feat === 'boon-spell-recall' ? CASTER : HERO, feat);
    assert.match(line(s, feat), words, feat);
  }
});
