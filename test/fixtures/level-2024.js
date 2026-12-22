// Shared helpers for levelled 2024 heroes. levelUp answers every open group through LevelUpRules2024, one group at a time,
// because later lists depend on earlier answers. Inputs are never mutated.
const R = require('../../rules-2024.js'), C = require('../../creation-2024.js'), L = require('../../advancement-2024.js');
const {create} = require('./characters-2024.js');
const list = value => value === undefined || value === null || value === '' ? [] : [value].flat();

function context(c) {
  const abilities = R.finalAbilities(c), first = C.derive(c, {abilities}), proficiencies = R.resolveProficiencies(c, first);
  return {abilities, baseExtras: C.derive(c, {abilities, proficiencies}), proficiencies};
}
// The finished sheet of a hero of any level.
function state(c) {
  const ctx = context(c), extras = L.derive(c, ctx, ctx.baseExtras);
  return {extras, stats: R.derivedStats(c, extras), proficiencies: R.resolveProficiencies(c, extras)};
}
// A pending level with every group answered. `picks` = {groupId: value or values} are used first, the rest is filled with the first
// free options (preset defaults stay). `method` = 'average' (default) or the rolled number.
function draft(character, cls = character.class, {picks = {}, subclass, method = 'average'} = {}) {
  const ctx = context(character), inspected = L.inspect(character, ctx);
  if (inspected.errors.length) throw new Error(`inspect: ${inspected.errors[0].message}`);
  let p = L.begin(character, ctx);
  if (p.classId !== cls) p = L.selectClass(character, p, cls, ctx);
  if (method !== 'average') p = {...p, hp: {mode: 'roll', value: method}};
  const wanted = {...(subclass ? {subclass} : {}), ...picks};
  for (let guard = 0; guard < 80; guard++) {
    p = L.normalize(character, p, ctx);
    const groups = L.getChoices(character, p, ctx, inspected.state);
    const open = groups.find(group => {
      const chosen = list(p.choices[group.id]), want = list(wanted[group.id]).filter(value => group.options.some(o => o.value === value));
      return chosen.length !== group.count || !want.every(value => chosen.includes(value));
    });
    if (!open) {
      for (const [id, value] of Object.entries(picks)) if (!list(value).every(item => list(p.choices[id]).includes(item))) throw new Error(`${cls}: pick ${id}=${value} is not offered (${groups.map(g => g.id).join(', ')})`);
      if (subclass && groups.some(group => group.id === 'subclass') && p.choices.subclass !== subclass) throw new Error(`${cls}: unknown subclass ${subclass}`);
      return p;
    }
    const offered = open.options.map(o => o.value), used = new Set(Object.entries(p.choices).filter(([id]) => id !== open.id).flatMap(([, value]) => list(value)));
    const want = list(wanted[open.id]).filter(value => offered.includes(value)), rest = offered.filter(value => value !== 'none' && !want.includes(value));
    const values = [...new Set([...want, ...list(p.choices[open.id]), ...rest.filter(value => !used.has(value)), ...rest])].slice(0, open.count);
    p = {...p, choices: {...p.choices, [open.id]: open.count === 1 ? values[0] : values}};
  }
  throw new Error(`${cls}: the choices do not settle`);
}
function levelUp(character, cls = character.class, options = {}) {
  return L.commit(character, draft(character, cls, options), context(character));
}
module.exports = {levelUp, state, draft, context, create};
