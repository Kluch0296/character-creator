// Errors found by checking the 2024 engine against the 5etools XPHB data.
const test = require('node:test'), assert = require('node:assert/strict');
const {SPELLS} = require('../spells-2024.js');
const {create, levelUp, state} = require('./fixtures/level-2024.js');

test('2024 World Tree names its temporary hit points correctly at level 5', () => {
  let c = create({class: 'barbarian'});
  for (let level = 2; level <= 5; level++) c = levelUp(c, 'barbarian', level === 3 ? {subclass: 'world-tree'} : {});
  const feature = state(c).extras.features.find(f => f.name === 'Жизненная сила Древа');
  assert.match(feature.description, /получаете 5 временных хитов\./);
});

test('2024 cantrips without an attack row say what character level 5 changes', () => {
  assert.match(SPELLS['true-strike'].text, /5-го уровня.*1к6/);
  assert.match(SPELLS.shillelagh.text, /5-го уровня.*к10/);
  assert.match(SPELLS['spare-the-dying'].text, /5-го уровня.*30 фт/);
});

test('2024 Goodberry has the XPHB range', () => {
  assert.equal(SPELLS.goodberry.range, 'касание');
});
