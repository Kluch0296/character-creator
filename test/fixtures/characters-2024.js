const R = require('../../rules-2024.js'), C = require('../../creation-2024.js');
const GUIDE = {barbarian: 'strength constitution dexterity', bard: 'charisma dexterity constitution', cleric: 'wisdom constitution strength', druid: 'wisdom constitution dexterity', fighter: 'strength constitution dexterity', monk: 'dexterity wisdom constitution', paladin: 'strength charisma constitution', ranger: 'dexterity wisdom constitution', rogue: 'dexterity constitution wisdom', sorcerer: 'charisma constitution dexterity', warlock: 'charisma constitution dexterity', wizard: 'intelligence constitution dexterity'};
const context = c => ({abilities: R.finalAbilities(c, C.derive(c, {abilities: R.finalAbilities(c)}))});
// Fills every open choice with the first (or the given) valid options, the way a player would walk through the steps.
function create(overrides = {}) {
  const c = {level: 1, class: 'fighter', race: 'dwarf', background: 'soldier', name: 'Проверка', abilityMethod: 'standard', ...overrides};
  const race = R.RACES[c.race];
  if (race.subraces && !c.race_sub) c.race_sub = Object.keys(race.subraces)[0];
  const first = GUIDE[c.class].split(' '), order = [...first, ...R.ABILITIES.filter(id => !first.includes(id))];
  c.abilities ||= Object.fromEntries(order.map((id, index) => [id, [15, 14, 13, 12, 10, 8][index]]));
  const allowed = R.BACKGROUNDS[c.background].abilities;
  c.abilityBonusPlan ||= 'three_ones';
  c.abilityBonusChoices ||= Object.fromEntries(allowed.map((id, index) => [`slot_${index}`, id]));
  for (let pass = 0; pass < 6; pass++) {
    const open = C.getChoices(c, context(c)).filter(group => { const list = [c[group.id]].flat().filter(Boolean); return list.length !== group.count || list.some(id => !group.options.some(o => o.value === id)); });
    if (!open.length) break;
    // Dependent lists change after each pick, so one group is settled at a time.
    for (const group of open) { const now = C.getChoices(c, context(c)).find(item => item.id === group.id); if (now) c[now.id] = now.count > 1 ? now.options.slice(0, now.count).map(o => o.value) : now.options[0]?.value; }
  }
  c.proficiencyChoices ||= {};
  for (let pass = 0; pass < 2; pass++) {
    const plan = R.resolveProficiencies(c, C.derive(c, context(c))), used = new Set(plan.fixed.map(g => `${g.type}:${g.id}`));
    // The narrowest lists are served first, or a free choice could take their only option.
    for (const slot of [...plan.slots].sort((a, b) => Number(!!a.expertise) - Number(!!b.expertise) || a.options.length - b.options.length)) {
      const key = id => `${slot.expertise ? 'x' : R.optionType(slot.type, id)}:${id}`, id = slot.options.find(value => !used.has(key(value)));
      if (id) { c.proficiencyChoices[slot.id] = id; used.add(key(id)); }
    }
  }
  return c;
}
function resolve(c) {
  const abilities = context(c).abilities, first = C.derive(c, {abilities}), proficiencies = R.resolveProficiencies(c, first), extras = C.derive(c, {abilities, proficiencies});
  return {extras, proficiencies: R.resolveProficiencies(c, extras), stats: R.derivedStats(c, extras), errors: [...R.validateAbilities(c, extras), ...C.validate(c, {abilities}), ...R.resolveProficiencies(c, extras).errors]};
}
module.exports = {create, resolve};
