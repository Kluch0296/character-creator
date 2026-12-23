// The result screen of an advanced hero shows what the hero has now, not the answers given at creation.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {createDOM, loadScript, flush, editionConfigs, pickEdition} = require('./fixtures/dom.js');
const two = require('./fixtures/level-2024.js');
const one = require('./fixtures/characters.js');

async function result(edition, hero) {
  const dom = createDOM(), context = loadScript(dom, editionConfigs);
  await flush();
  if (vm.runInContext('activeEdition().id', context) !== edition) await pickEdition(dom, edition);
  context.saved = JSON.stringify(hero);
  vm.runInContext('character = JSON.parse(saved); currentPageIndex = config.pages.length; renderPage()', context);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(activeLevelUp().inspect(character, getAdvancementContext()).errors)', context)), []);
  const rows = new Map(dom.root.querySelectorAll('.summary-item').map(node => [node.children[0].textContent, node.children[1].textContent]));
  const name = id => vm.runInContext(`activeSpells().get(${JSON.stringify(id)})?.label || activeLevelUp().label(${JSON.stringify(id)})`, context);
  return {dom, context, rows, name, names: ids => ids.map(name).join(', ')};
}
const classState = (app, cls) => JSON.parse(vm.runInContext(`JSON.stringify((s => s.state || s)(activeLevelUp().inspect(character, getAdvancementContext()).state.classStates.${cls}))`, app.context));
const row = (app, start) => [...app.rows].find(([term]) => term.startsWith(start))?.[1];

test('2024 result: a replaced fighting style is the one listed', async () => {
  let c = two.levelUp(two.create({class: 'fighter', creation_style: 'archery'}), 'fighter', {picks: {style_change: 'defense'}});
  const app = await result('2024', c);
  assert.equal(row(app, 'Боевой стиль'), app.name('defense'));
});

test('2024 result: replaced cantrips and prepared spells are the ones listed', async () => {
  const hero = two.create({class: 'bard', background: 'entertainer'});
  const [oldCantrip] = hero.creation_cantrips, [oldSpell] = hero.creation_prepared;
  const c = two.levelUp(hero, 'bard', {picks: {cantrip_remove: oldCantrip, spell_remove: oldSpell}});
  const app = await result('2024', c), now = classState(app, 'bard');
  assert.ok(!now.cantrips.includes(oldCantrip) && !now.prepared.includes(oldSpell));
  assert.equal(row(app, 'Заговоры'), app.names(now.cantrips));
  assert.equal(row(app, 'Подготовленные'), app.names(now.prepared));
});

test('2024 result: a wizard lists the whole spellbook and the current preparation', async () => {
  const c = two.levelUp(two.create({class: 'wizard', background: 'sage'}));
  const app = await result('2024', c), now = classState(app, 'wizard');
  assert.equal(row(app, 'Книга волшебника'), app.names(now.book));
  assert.equal(row(app, 'Подготовленные'), app.names(now.prepared));
  assert.ok(now.book.length > 6);
});

test('2024 result: a replaced invocation and the weapon it gave disappear', async () => {
  const hero = two.create({class: 'warlock', creation_invocation: 'pact-of-the-blade'});
  const c = two.levelUp(hero, 'warlock', {picks: {invocation_remove: 'pact-of-the-blade'}});
  const app = await result('2024', c), now = classState(app, 'warlock');
  assert.ok(!now.invocations.includes('pact-of-the-blade'));
  assert.equal(row(app, 'Таинственные воззвания'), app.names(now.invocations));
  assert.equal(row(app, 'Оружие договора'), undefined);
});

test('2024 result: a replaced Magic Initiate spell is the one listed', async () => {
  const hero = two.create({class: 'fighter', background: 'acolyte'});
  const key = Object.keys(hero).find(id => /^creation_.+_magic_cantrips$/.test(id)), owner = key.slice('creation_'.length, -'_magic_cantrips'.length);
  const old = hero[key][0];
  const c = two.levelUp(hero, 'fighter', {picks: {[`${owner}_magic_remove`]: old}});
  const app = await result('2024', c), now = JSON.parse(vm.runInContext(`JSON.stringify(activeLevelUp().inspect(character, getAdvancementContext()).state.feats.${owner})`, app.context));
  assert.ok(!now.cantrips.includes(old));
  assert.ok([...app.rows.values()].includes(app.names(now.cantrips)));
  assert.ok(![...app.rows.values()].some(value => value.split(', ').includes(app.name(old))));
});

test('2024 result: a style and invocations gained by a second class are listed', async () => {
  let c = two.levelUp(two.create({class: 'wizard', abilities: {intelligence: 15, strength: 14, charisma: 13, constitution: 12, dexterity: 10, wisdom: 8}, background: 'sage'}), 'paladin');
  c = two.levelUp(c, 'paladin');
  let app = await result('2024', c);
  assert.equal(row(app, 'Боевой стиль'), app.name(classState(app, 'paladin').style));
  c = two.levelUp(two.create({class: 'fighter', creation_style: 'archery', abilities: {strength: 15, charisma: 14, constitution: 13, dexterity: 12, wisdom: 10, intelligence: 8}}), 'warlock');
  app = await result('2024', c);
  assert.equal(row(app, 'Таинственные воззвания'), app.names(classState(app, 'warlock').invocations));
});

test('2014 result: an artificer cantrip and a known spell replaced on level-up are the ones listed', async () => {
  let hero = one.create('artificer');
  const [oldCantrip] = hero.creation_cantrips;
  let app = await result('2014', one.advance(hero, null, {cantrip_remove: oldCantrip}));
  assert.ok(!classState(app, 'artificer').cantrips.includes(oldCantrip));
  assert.equal(row(app, 'Заговоры'), app.names(classState(app, 'artificer').cantrips));
  hero = one.create('sorcerer', 'draconic');
  const [oldSpell] = hero.creation_known_spells;
  app = await result('2014', one.advance(hero, null, {spell_remove: oldSpell}));
  const now = classState(app, 'sorcerer');
  assert.ok(!now.known.includes(oldSpell));
  assert.equal(row(app, 'Известные заклинания'), app.names(now.known));
});

test('2014 result: a wizard spellbook and preparation follow the level-up', async () => {
  const app = await result('2014', one.advance(one.create('wizard'), 'evocation'));
  const now = classState(app, 'wizard');
  assert.equal(row(app, 'Книга волшебника'), app.names(now.book));
  assert.equal(row(app, 'Подготовленные'), app.names(now.prepared));
  assert.ok(now.book.length > 6);
});

test('2014 result: a fighting style gained at the second level is listed', async () => {
  const app = await result('2014', one.advance(one.create('paladin'), null, {style: 'defense'}));
  assert.ok(row(app, 'Боевой стиль'));
});

// Metamagic and the side sheet already read the engine; these keep them that way.
test('a replaced metamagic option and cantrip leave the features and the level-up preview', async () => {
  let hero = two.levelUp(two.create({class: 'sorcerer'}), 'sorcerer');
  let app = await result('2024', hero);
  const [oldMeta] = classState(app, 'sorcerer').metamagic, [oldCantrip] = hero.creation_cantrips;
  const plan = two.draft(hero, 'sorcerer', {picks: {metamagic_remove: oldMeta, cantrip_remove: oldCantrip}});
  app = await result('2024', two.levelUp(hero, 'sorcerer', {picks: {metamagic_remove: oldMeta, cantrip_remove: oldCantrip}}));
  assert.ok(!app.dom.root.textContent.includes(`Метамагия: ${app.name(oldMeta)}`));
  app.context.saved = JSON.stringify({...hero, pendingAdvancement: {...plan, step: 3}});
  vm.runInContext('character = JSON.parse(saved); renderPage()', app.context);
  const sheet = app.dom.root.querySelector('.advancement-sheet').textContent;
  assert.ok(sheet.includes('Предпросмотр повышения') && !sheet.includes(app.name(oldCantrip)), sheet);
});
