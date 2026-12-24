'use strict';
// PHB 2024 character level 19 of a multiclass hero: an Epic Boon asks for level 19 of the character, whatever class takes it.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../rules-2024.js'), C = require('../creation-2024.js'), L = require('../advancement-2024.js'), S = require('../spells-2024.js');
const X = require('../lss-export.js'), I = require('../lss-import.js'), config = require('../config-2024.json'), {OPTIONS} = require('../classes-2024.js');
const {levelUp, state, draft, context, create} = require('./fixtures/level-2024.js');

const groups = (c, p) => L.getChoices(c, p, context(c), L.inspect(c, context(c)).state);
const boonsOffered = (c, cls) => { const p = draft(c, cls, {picks: {asi_mode: 'feat'}}); return groups(c, p).find(g => g.id === 'feat').options.map(o => o.value).filter(id => OPTIONS.FEATS[id]?.boon); };
function sound(c, where) {
  assert.deepEqual(L.inspect(c, context(c)).errors, [], where);
  assert.deepEqual(state(c).proficiencies.errors, [], where);
}
// `first` class levels of the starting class, then `second` levels of the other one.
function build(cls, first, other, second) {
  let c = create({class: cls, ...(cls === 'fighter' ? {abilities: {strength: 15, constitution: 14, dexterity: 12, intelligence: 13, wisdom: 10, charisma: 8}} : {})});
  for (let level = 2; level <= first; level++) c = levelUp(c, cls);
  for (let level = 1; level <= second; level++) c = levelUp(c, other);
  return c;
}

const fighter = build('fighter', 15, 'wizard', 3);
test('2024 multiclass: fighter 15 / wizard 3 takes a boon with the sixteenth fighter level', () => {
  assert.equal(fighter.level, 18);
  assert.ok(boonsOffered(fighter, 'fighter').includes('boon-fortitude'));
  const c = levelUp(fighter, 'fighter', {picks: {asi_mode: 'feat', feat: 'boon-speed', feat_ability: 'strength'}});
  sound(c, 'fighter 16 / wizard 3');
  assert.equal(c.level, 19);
  assert.equal(state(c).stats.speed, state(fighter).stats.speed + 30);
  assert.ok(state(c).stats.abilities.strength > 20);
  assert.ok(boonsOffered(fighter, 'wizard').includes('boon-fate'), 'the fourth wizard level is character level 19 too');
});

test('2024 multiclass: below character level 19 no boon is offered or accepted', () => {
  const lower = build('fighter', 15, 'wizard', 2);
  assert.equal(lower.level, 17);
  assert.deepEqual(boonsOffered(lower, 'fighter'), []);
  const p = draft(lower, 'fighter', {picks: {asi_mode: 'feat', feat: 'tough'}});
  const forced = {...p, choices: {...p.choices, feat: 'boon-speed', feat_ability: 'strength'}};
  assert.ok(L.transition(lower, forced, context(lower)).errors.some(e => e.id === 'feat'));
  assert.throws(() => L.commit(lower, forced, context(lower)));
});

const deps = {edition: '2024', config, rules: R, creation: C, levelup: L, spellIds: X.SPELL_IDS_2024, spellData: S.SPELLS};
const page = id => config.pages.find(p => p.id === id);
function sheet(c) {
  const {extras, stats} = state(c), race = page('race').options.find(o => o.value === c.race);
  return X.buildLssExport(c, {class: extras.classes.map(k => `${k.label} ${k.level}`).join(' / '), race: race.label, subrace: race.suboptions?.find(o => o.value === c.race_sub)?.label,
    background: page('background').options.find(o => o.value === c.background).label}, stats, {...extras, labels: R.LABELS, edition: '2024'})[0];
}
const view = c => { const s = state(c); return {abilities: s.stats.abilities, hp: s.stats.hp, speed: s.stats.speed, features: s.extras.features.map(f => f.name).sort(), classes: s.extras.classes.map(k => `${k.id} ${k.level}`)}; };
function restore(c, marked) {
  const wrapper = sheet(c), data = JSON.parse(wrapper.data);
  if (!marked) delete data.creatorSnapshot;
  let next = I.recognize(I.readLssFile(JSON.stringify([{...wrapper, data: JSON.stringify(data)}]), {edition: '2024'}).entries[0], deps).character;
  while ((next.level || 1) < c.level) {
    const ctx = context(next), {lssHpInferred, step, ...p} = I.buildRestorePlan(next, ctx, deps);
    let q = p;
    if (!marked) {
      // What the sheet cannot say (spells, subclass picks) is answered as the hero had it; feats and increases come from the plan.
      const done = (next.advancement?.entries || []).filter(e => e.classId === p.classId).length, original = c.advancement.entries.filter(e => e.classId === p.classId)[done].choices;
      const plain = id => !/^(?:asi_|feat)/.test(id);
      q = {...p, choices: {...Object.fromEntries(Object.entries(original).filter(([id]) => plain(id))), ...Object.fromEntries(Object.entries(p.choices).filter(([id]) => !plain(id)))}};
    }
    next = L.commit(next, q, ctx);
  }
  return next;
}

const owners = [['the starting class', levelUp(fighter, 'fighter', {picks: {asi_mode: 'feat', feat: 'boon-fortitude', feat_ability: 'constitution'}})],
  ['the second class', levelUp(build('wizard', 15, 'fighter', 3), 'fighter', {picks: {asi_mode: 'feat', feat: 'boon-speed', feat_ability: 'intelligence'}})]];
for (const [who, c] of owners) for (const marked of [true, false]) test(`2024 LSS: a multiclass boon of ${who} is restored ${marked ? 'from the creator mark' : 'from the sheet text'}`, () => {
  const back = restore(c, marked);
  sound(back, who);
  assert.equal(back.level, 19);
  assert.deepEqual(view(back), view(c));
});
