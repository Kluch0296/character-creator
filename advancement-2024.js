/* Levelling to character level 20, the last one, with multiclassing, D&D 5e 2024 (PHB 2024). Same public interface as levelup-rules.js. Pure functions.
   A state is level-1 class projections plus the effect of every ledger entry; class texts and choices come from classes-2024.js. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./rules-2024.js'), require('./creation-2024.js'), require('./spells-2024.js'), require('./classes-2024.js'))
    : factory(root.CharacterRules2024, root.CreationOptions2024, root.SpellInfo2024, root.Classes2024);
  if (node) module.exports = api;
  else root.LevelUpRules2024 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (R, C, spellInfo, data) {
  'use strict';
  const {CLASSES, OPTIONS} = data, {SPELLS, LISTS} = spellInfo;
  const clone = x => JSON.parse(JSON.stringify(x)), arr = x => Array.isArray(x) ? x : x ? [x] : [], uniq = list => [...new Set(list)], mod = score => Math.floor((Number(score ?? 10) - 10) / 2);
  const own = (object, key) => typeof key === 'string' && object && Object.hasOwn(object, key) ? object[key] : undefined;
  const signed = n => `${n >= 0 ? '+' : ''}${n}`, record = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const swap = (list, remove, add) => !remove || remove === 'none' || !list.includes(remove) ? list : list.flatMap(id => id === remove ? arr(add) : [id]);
  const spellsOnly = list => uniq(arr(list).filter(id => own(SPELLS, id)));
  const spellName = id => own(SPELLS, id)?.label || id, spellList = (list, level) => own(LISTS, list)?.[level] || [];
  const upTo = (list, max) => Array.from({length: max}, (_, i) => spellList(list, i + 1)).flat();

  const NAMES = C.CLASS_LABELS;
  const ABILITY_NAMES = {strength: 'Сила', dexterity: 'Ловкость', constitution: 'Телосложение', intelligence: 'Интеллект', wisdom: 'Мудрость', charisma: 'Харизма'};
  // Multiclass requirements: every group needs 13+ in one of its abilities.
  const REQUIREMENTS = {barbarian: [['strength']], bard: [['charisma']], cleric: [['wisdom']], druid: [['wisdom']], fighter: [['strength', 'dexterity']], monk: [['dexterity'], ['wisdom']], paladin: [['strength'], ['charisma']], ranger: [['dexterity'], ['wisdom']], rogue: [['dexterity']], sorcerer: [['charisma']], warlock: [['charisma']], wizard: [['intelligence']]};
  // Proficiencies gained by the first level of a class that is not the starting one.
  const ENTRY = {barbarian: {armor: ['shield'], weapon: ['martial']}, bard: {armor: ['light']}, cleric: {armor: ['light', 'medium', 'shield']}, druid: {armor: ['light', 'shield']}, fighter: {armor: ['light', 'medium', 'shield'], weapon: ['martial']}, monk: {}, paladin: {armor: ['light', 'medium', 'shield'], weapon: ['martial']}, ranger: {armor: ['light', 'medium', 'shield'], weapon: ['martial']}, rogue: {armor: ['light'], tool: ['thieves_tools']}, sorcerer: {}, warlock: {armor: ['light']}, wizard: {}};
  const CASTER = {bard: 'full', cleric: 'full', druid: 'full', sorcerer: 'full', wizard: 'full', paladin: 'half', ranger: 'half', warlock: 'pact'};
  const THIRD = ['eldritch-knight', 'arcane-trickster'];
  const MAX_LEVEL = 20;
  // Every table below is indexed by class level - 1 (PACT and TIERS too) and goes up to class level 20.
  const FULL_PREPARED = [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22], HALF_PREPARED = [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15];
  const PREPARED = {bard: FULL_PREPARED, cleric: FULL_PREPARED, druid: FULL_PREPARED, wizard: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25], sorcerer: [2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
    warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15], paladin: HALF_PREPARED, ranger: HALF_PREPARED, third: [0, 0, 3, 4, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 11, 12, 13]};
  // Slot rows as strings of counts by circle; a run repeats one row for several levels.
  const rows = text => text.split(' ').flatMap(item => { const [counts, times = 1] = item.split('*'); return Array(Number(times)).fill(counts); }).map(counts => Object.fromEntries([...counts].map((count, index) => [index + 1, Number(count)])));
  const TIERS = {full: rows('2 3 42 43 432 433 4331 4332 43331 43332 433321*2 4333211*2 43332111*2 433321111 433331111 433332111 433332211'),
    half: rows('2*2 3*2 42*2 43*2 432*2 433*2 4331*2 4332*2 43331*2 43332*2'), third: [{}, {}, ...rows('2 3*3 42*3 43*3 432*3 433*3 4331*2')]};
  const PACT = Array.from({length: 20}, (_, i) => ({level: Math.min(5, Math.ceil((i + 1) / 2)), count: i >= 16 ? 4 : i >= 10 ? 3 : i ? 2 : 1}));
  // Class levels that bring an Ability Score Improvement, one more kind of weapon mastery, new invocations or a school savant spell.
  const ASI_LEVELS = {default: [4, 8, 12, 16, 19], fighter: [4, 6, 8, 12, 14, 16, 19], rogue: [4, 8, 10, 12, 16, 19]}, MASTERY_LEVELS = {barbarian: [4, 10], fighter: [4, 10, 16]}, INVOCATION_GAINS = {2: 2, 5: 2, 7: 1, 9: 1, 12: 1, 15: 1, 18: 1}, SAVANT_LEVELS = [3, 5, 7, 9, 11, 13, 15, 17];
  const asiAt = (cls, level) => (ASI_LEVELS[cls] || ASI_LEVELS.default).includes(level);
  // Epic Boons ask for character level 19, so any level that brings a feat offers them from then on; the Epic Boon feature of class
  // level 19 is that same choice. Their increase goes up to 30, every other stops at 20.
  const BOON_LEVEL = 19, abilityCap = feat => feat?.boon ? 30 : 20;
  const DAMAGE_TYPES = {acid: 'Кислота', cold: 'Холод', fire: 'Огонь', lightning: 'Электричество', necrotic: 'Некротический', poison: 'Яд', psychic: 'Психический', radiant: 'Излучение', thunder: 'Звук'};
  // A repeatable general feat may be taken again; its other feats cannot.
  const REPEATABLE_FEATS = ['elemental-adept'];
  const ELEMENTS = {acid: 'Кислота', cold: 'Холод', fire: 'Огонь', lightning: 'Электричество', thunder: 'Звук'};
  const ASI_MODES = {plus2: ['+2 к одной характеристике', 'Увеличение характеристик: одна растёт на 2, но не выше 20.'], plus1x2: ['+1 к двум характеристикам', 'Увеличение характеристик: две разные растут на 1, но не выше 20.'], feat: ['Другая черта', 'Общая черта, черта происхождения или боевого стиля, требования которой вы выполняете.']};
  // Feat choices are asked under feat_* ids; the origin feat ones are stored under the hero keys creation-2024.js understands.
  const MAGIC_PARTS = ['list', 'ability', 'cantrips', 'spell'];
  // Magical Secrets (Bard 10): prepared spells and their replacements also come from these lists.
  const SECRETS = ['bard', 'cleric', 'druid', 'wizard'];
  // Class levels with one more cantrip.
  const CANTRIP_GAINS = [4, 10];
  const LEARNERS = ['bard', 'sorcerer', 'warlock'], CANTRIP_SWAP = ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'];
  const SAVANT = {abjurer: 'abj', diviner: 'div', evoker: 'evo', illusionist: 'ill'};
  const ATTACK_CANTRIPS = ['chill-touch', 'eldritch-blast', 'fire-bolt', 'poison-spray', 'produce-flame', 'ray-of-frost', 'shocking-grasp', 'sorcerous-burst', 'starry-wisp', 'thorn-whip', 'true-strike'];
  const INVOCATION_SPELLS = {'armor-of-shadows': {id: 'mage-armor', usage: 'Без ячейки, только на себя'}, 'pact-of-the-chain': {id: 'find-familiar', usage: 'Без ячейки, действием «Магия»'}};
  const ONE_SHORT = 'одно применение восстанавливается после короткого отдыха, все — после долгого отдыха';
  const ALWAYS = 'Всегда подготовлено';
  const die = cls => R.CLASSES[cls]?.hitDie, average = cls => die(cls) / 2 + 1;
  const isClass = cls => !!own(CLASSES, cls) && !!own(R.CLASSES, cls);
  const style = id => { const item = own(C.STYLES, id); if (item) return {label: item[0], description: item[1]}; return own(OPTIONS.STYLES_EXTRA, id) || null; };
  const headOf = id => String(id).split(':')[0], tailOf = id => String(id).split(':')[1];
  const generalFeat = id => own(OPTIONS.FEATS, id), originFeat = id => own(C.FEATS, id), styleFeat = id => own(C.STYLES, id);
  // A second level feat of the same kind (Magic Initiate, Skilled) has its own fields.
  const featOwner = (state, id) => { const held = state.levelFeats.filter(f => f.id === id).length; return `level_${id.replaceAll('-', '_')}${held ? `_${held + 1}` : ''}`; };
  const raise = (abilities, bonuses) => Object.fromEntries(Object.entries(abilities).map(([id, value]) => [id, value === null || value === undefined ? value : value + (bonuses[id] || 0)]));
  // The environment as this state sees it: creation abilities plus the increases of its levels.
  const at = (env, state) => ({...env, abilities: raise(env.origin, state.bonuses || {})});
  const invocation = id => own(OPTIONS.INVOCATIONS, headOf(id));
  const lessonsOf = list => list.filter(id => invocation(id)?.feat && tailOf(id)).map(tailOf);
  const lessonKey = feat => `lesson_${feat.replaceAll('-', '_')}`;
  const lessonAnswer = (key, feat) => key.startsWith(`creation_${lessonKey(feat)}_`) || key.startsWith(`proficiency:creation:${lessonKey(feat)}-`);

  function subclasses(cls) { return Object.entries(own(CLASSES, cls)?.subclasses || {}).map(([id, s]) => ({id, class: cls, name: s.name, label: s.label, url: s.url, hint: s.hint, source: 'PH24'})); }
  const savantSchool = id => own(SAVANT, id) || null, school = id => own(SPELLS, id)?.school || null, spellLevel = id => own(SPELLS, id)?.level || 0;
  // Spells a school savant of this wizard level has taken: two at level 3 and one with every new circle.
  const savantSpells = level => SAVANT_LEVELS.filter(at => at <= level).length + (level >= 3 ? 1 : 0);
  function subclass(c, state = {}) { return subclasses(c?.class).find(s => s.id === state.subclass); }
  function label(id) {
    if (id === 'none') return 'Не заменять';
    if (typeof id !== 'string') return String(id);
    if (id.includes(':') && invocation(id)) return `${invocation(id).label}: ${label(tailOf(id))}`;
    const named = own(SPELLS, id)?.label || own(R.LABELS, id) || own(C.WEAPONS, id)?.label || originFeat(id)?.label || generalFeat(id)?.label || style(id)?.label || own(OPTIONS.INVOCATIONS, id)?.label || own(OPTIONS.METAMAGIC, id)?.label || own(OPTIONS.MANEUVERS, id)?.label || own(NAMES, id) || own(ASI_MODES, id)?.[0] || own(ELEMENTS, id) || own(DAMAGE_TYPES, id) || own(ABILITY_NAMES, id);
    if (named) return named;
    for (const cls of Object.values(CLASSES)) { const sub = own(cls.subclasses, id); if (sub) return sub.label; }
    return id;
  }

  // --- Fingerprint of the level-1 decisions --------------------------------------------------------------------
  const FOUNDATION = ['class', 'race', 'race_sub', 'background', 'abilities', 'abilityBonusChoices', 'abilityBonusPlan', 'proficiencyChoices', 'human_feature'];
  function foundation(c) {
    const keys = Object.keys(c).filter(k => FOUNDATION.includes(k) || k.startsWith('race_') || (k.startsWith('creation_') && k !== 'creation_campaign_permission'));
    return 'foundation:v2:' + JSON.stringify(Object.fromEntries(keys.sort().map(k => [k, c[k]])));
  }
  const upgradeLegacyFoundation = c => c;

  // --- State ---------------------------------------------------------------------------------------------------
  function classState(q) {
    const cls = q.class, one = value => arr(value)[0] || null;
    return {level: 1, character: q, onboarding: {}, choices: {}, picks: {}, subclass: null, cantrips: spellsOnly(q.creation_cantrips), prepared: spellsOnly(q.creation_prepared), book: spellsOnly(q.creation_spellbook),
      invocations: cls === 'warlock' ? arr(q.creation_invocation) : [], metamagic: [], style: cls === 'fighter' ? one(q.creation_style) : null, styleCantrips: [], mastery: arr(q.creation_weapon_mastery), extraCantrips: [],
      pact: cls === 'warlock' ? one(q.creation_pact_weapon) : null, tome: cls === 'warlock' ? spellsOnly(q.creation_tome_cantrips) : [], rituals: cls === 'warlock' ? spellsOnly(q.creation_tome_rituals) : []};
  }
  function mirror(state, primary) {
    const cs = own(state.classStates, primary);
    Object.assign(state, {subclass: cs?.subclass || null, known: [], book: cs?.book || [], prepared: cs?.prepared || [], cantrips: cs?.cantrips || [], invocations: cs?.invocations || [], choices: cs?.choices || {}});
    return state;
  }
  function firstState(c) {
    const state = {level: 1, entries: [], classStates: {}, feats: {}, lessons: {}, bonuses: {}, levelFeats: []};
    if (isClass(c.class)) {
      const {advancement, pendingAdvancement, lssImport, ...saved} = c;
      state.classStates[c.class] = classState({...clone(saved), level: 1});
      for (const feat of C.originFeats(c)) if (feat.id === 'magic-initiate') state.feats[feat.owner] = {cantrips: spellsOnly(c[`creation_${feat.owner}_magic_cantrips`]), spell: spellsOnly(c[`creation_${feat.owner}_magic_spell`])[0] || null};
    }
    return mirror(state, c.class);
  }
  // Level-1 view of a class that is not the starting one, built from its `cls:` answers.
  function entryCharacter(c, cls, choices) {
    const q = {class: cls, level: 1, abilities: clone(c.abilities || {}), proficiencyChoices: {}};
    for (const [key, value] of Object.entries(choices || {})) {
      if (key.startsWith(`${cls}:creation_`)) q[key.slice(cls.length + 1)] = clone(value);
      else if (key.startsWith(`${cls}:proficiency:`)) q.proficiencyChoices[key.slice(cls.length + 13)] = clone(value);
    }
    return q;
  }
  // The hero as C sees it: lesson feats from invocations and the current Magic Initiate spells.
  function heroOf(c, state, extra = {}) {
    const lessons = uniq([...lessonsOf(state.classStates.warlock?.invocations || []), ...(extra.lessons || [])]);
    const level = [...state.levelFeats, ...(extra.levelFeat ? [extra.levelFeat] : [])].filter(f => originFeat(f.id));
    if (!lessons.length && !level.length && !Object.keys(state.feats).length) return c;
    const hero = {...c};
    if (lessons.length) hero.creation_lesson_feats = lessons;
    if (level.length) { hero.creation_level_feats = level.map(f => f.id); hero.creation_level_feat_levels = level.map(f => f.level); }
    for (const [key, value] of Object.entries({...state.lessons, ...(extra.answers || {})})) if (key.startsWith('creation_')) hero[key] = value;
    for (const [owner, feat] of Object.entries(state.feats)) { hero[`creation_${owner}_magic_cantrips`] = feat.cantrips; hero[`creation_${owner}_magic_spell`] = feat.spell; }
    return hero;
  }

  // --- Environment and caches ----------------------------------------------------------------------------------
  function envOf(c, context = {}) {
    const env = {c, context, profs: new WeakMap()};
    env.abilities = env.origin = context.abilities || R.finalAbilities(c, context.baseExtras || {});
    let base = context.baseExtras;
    env.base = () => base || (base = C.derive(c, {abilities: env.abilities}));
    return env;
  }
  function profOf(env, state) {
    let prof = env.profs.get(state);
    if (!prof) { prof = R.resolveProficiencies(env.c, state.entries.length ? assemble(env, state, false) : env.base()); env.profs.set(state, prof); }
    return prof;
  }

  // --- The helper object handed to class fragments --------------------------------------------------------------
  function helpers(env, cls, level, total, sub, picks, held, extra = {}) {
    const pb = R.proficiencyBonus(total), m = id => mod(env.abilities[id]);
    return {level, total, sub, pb, mod: m, dc: id => 8 + pb + m(id), signed, min1: n => Math.max(1, n), plural: (n, forms) => R.ruPlural(n, forms), ONE_SHORT,
      equipment: {armor: null, shield: false}, skills: held.skills || [], expertise: held.expertise || [], tools: held.tools || [], languages: held.languages || [],
      pick: id => uniq([...arr(own(picks, id))]), label, book: [], isAction: id => own(SPELLS, id)?.time === '1 действие', choose() {}, replace() {}, had: () => [], chosen: () => [], removed: () => null, styleOptions: () => [], circle: id => own(SPELLS, id)?.level, saves: held.savingThrows || [],
      maneuverOptions: () => Object.entries(OPTIONS.MANEUVERS).map(([value, item]) => ({value, label: item.label, description: item.description})), maneuver: id => own(OPTIONS.MANEUVERS, id), spellOptions: () => [],
      list: kind => ({skill: () => Object.keys(R.SKILLS), tool: () => Object.keys(R.TOOLS), language: () => [...R.STANDARD_LANGUAGES, ...R.RARE_LANGUAGES].filter(id => id !== 'druidic' && id !== 'thieves_cant'), artisan: () => [...R.ARTISAN_TOOLS], instrument: () => [...R.INSTRUMENTS], standardLanguage: () => [...R.STANDARD_LANGUAGES], classSkill: () => [...R.CLASSES[cls].choices[0].options]})[kind]?.() || [],
      ...extra};
  }
  // Spells a class and its subclass keep prepared (cantrips included) at this class level.
  function granted(env, cls, level, sub, picks, total) {
    const result = [...(C.CASTING[cls]?.[3] || [])], k = helpers(env, cls, level, total, sub, picks, {});
    const add = spells => result.push(...arr(typeof spells === 'function' ? spells(k) : spells));
    if (level >= 2) add(CLASSES[cls].spells);
    const chosen = level >= 3 && own(CLASSES[cls].subclasses, sub);
    // spells, spells5, spells6…: always prepared from class level 3, 5, 6…
    for (const [key, spells] of Object.entries(chosen || {})) { const from = /^spells(\d*)$/.exec(key); if (from && level >= (Number(from[1]) || 3)) add(spells); }
    if (chosen && cls === 'wizard' && sub === 'illusionist') result.push('minor-illusion');
    // Spell Mastery keeps its two spells prepared.
    if (cls === 'wizard' && level >= 18) result.push(...arr(own(picks, 'spell_mastery_1')), ...arr(own(picks, 'spell_mastery_2')));
    // Signature Spells are always prepared as well.
    if (cls === 'wizard' && level >= 20) result.push(...arr(own(picks, 'signature_spells')));
    return spellsOnly(result);
  }
  function automaticSpells(c, state) {
    if (!isClass(c?.class)) return [];
    const cs = state?.classStates?.[c.class];
    return granted(envOf(c, {abilities: c.abilities || {}}), c.class, cs?.level || 1, cs?.subclass, cs?.picks || {}, state?.level || 1);
  }
  const casterType = (cls, level, sub) => own(CASTER, cls) || (level >= 3 && THIRD.includes(sub) ? 'third' : null);
  // Full casters reach circle 9 at class level 17. Pact slots end at circle 5: higher Warlock spells come from Mystic Arcanum.
  const maxSpellLevel = (type, level) => type === 'full' ? Math.min(9, Math.ceil(level / 2)) : type === 'pact' ? Math.min(5, Math.ceil(level / 2)) : type === 'half' ? (level >= 17 ? 5 : level >= 13 ? 4 : level >= 9 ? 3 : level >= 5 ? 2 : 1) : level >= 19 ? 4 : level >= 13 ? 3 : level >= 7 ? 2 : 1;
  // A replacement of an earlier pick of a class feature (Magical Discoveries, manoeuvres) rewrites the list of picks.
  const REPLACED_PICKS = {lore_discoveries: ['lore_remove', 'lore_add'], maneuvers: ['maneuver_remove', 'maneuver_add'], arcanum: ['arcanum_remove', 'arcanum_add']};
  const replacePicks = (picks, ch) => { for (const [key, [remove, add]] of Object.entries(REPLACED_PICKS)) if (ch[remove] && ch[remove] !== 'none' && picks[key]) picks[key] = uniq(swap(picks[key], arr(ch[remove])[0], ch[add])); return picks; };

  // --- Choices -------------------------------------------------------------------------------------------------
  // Cantrips from the species and origin feats: class cantrip groups leave them out, as at creation.
  const knownCantrips = (env, state) => [...C.raceSpells(env.c).map(spell => spell.id), ...Object.values(state.feats).flatMap(feat => feat.cantrips)];
  // Book of Shadows spells must not be prepared already, whatever class, feat or species they come from.
  const preparedAlready = (env, state) => uniq([...C.speciesProgress(heroOf(env.c, state), {abilities: env.abilities}, Math.min(MAX_LEVEL, state.level + 1)).spells.map(spell => spell.id), ...knownCantrips(env, state), ...Object.values(state.feats).flatMap(feat => arr(feat.spell)), ...featSpells(state), ...Object.entries(state.classStates).flatMap(([id, cs]) => [...cs.cantrips, ...cs.extraCantrips, ...cs.styleCantrips, ...cs.prepared, ...granted(env, id, cs.level, cs.subclass, cs.picks, state.level)])]);
  const heldStyles = state => [...Object.values(state.classStates).flatMap(cs => [cs.style, cs.extraStyle]), ...state.levelFeats.filter(f => styleFeat(f.id)).map(f => f.id)].filter(Boolean);
  const masteredBy = state => uniq([...Object.values(state.classStates).flatMap(cs => cs.mastery), ...state.levelFeats.flatMap(f => f.mastery || [])]);
  // Spells a general feat keeps prepared, fixed and chosen ones.
  const FEAT_SPELLS = {'fey-touched': ['misty-step'], 'shadow-touched': ['invisibility'], telepathic: ['detect-thoughts'], telekinetic: ['mage-hand']};
  const featSpells = state => state.levelFeats.flatMap(f => [...(own(FEAT_SPELLS, f.id) || []), ...(f.spells || [])]);

  function choiceList(env, state, p) {
    const cls = p?.classId, choices = record(p?.choices) ? p.choices : {};
    if (!isClass(cls) || state.level >= MAX_LEVEL || !isClass(env.c.class)) return [];
    env = at(env, state);
    const groups = [], option = value => typeof value === 'object' ? value : {value, label: label(value), ...(own(SPELLS, value) ? {level: SPELLS[value].level} : {})};
    // `preset` seeds normalize(): a fixed answer ('none') or the current list filtered by what is still offered.
    const add = (id, title, values, count = 1, section = 'class', description, preset, extra) => {
      const options = values.map(option), size = Math.min(count, options.length);
      if (size < 1) return;
      const group = {id, label: title, count: size, section, options, ...(description ? {description} : {}), ...extra};
      const seed = arr(preset).filter(value => options.some(item => item.value === value)).slice(0, size);
      if (seed.length) group.default = size === 1 ? seed[0] : seed;
      groups.push(group);
    };
    const replacement = (id, title, values, section) => add(id, title, [{value: 'none', label: 'Не заменять'}, ...values], 1, section, undefined, 'none');
    const removed = id => choices[id] && choices[id] !== 'none' ? arr(choices[id])[0] : null;
    const cs = state.classStates[cls];
    if (!cs) entryGroups(env, state, cls, choices, add);
    else levelGroups(env, state, cls, cs, choices, add, replacement, removed);
    magicGroups(env, state, cls, choices, replacement, add, removed);
    // Ritual Caster adds one more ritual when the proficiency bonus rises.
    if (state.levelFeats.some(f => f.id === 'ritual-caster') && R.proficiencyBonus(state.level + 1) > R.proficiencyBonus(state.level)) add('feat_ritual_add', 'Ритуальный заклинатель: ещё один ритуал', ritualSpells(env, state), 1, 'spells');
    return groups;
  }

  function entryGroups(env, state, cls, choices, add) {
    const prof = profOf(env, state), prefix = `${cls}:`, q = entryCharacter(env.c, cls, choices);
    const entrySkill = ['bard', 'ranger', 'rogue'].includes(cls) ? arr(choices[prefix + 'entry_skill']) : [];
    const weapons = [...prof.weapons, ...(ENTRY[cls].weapon || [])], mastered = masteredBy(state), styles = heldStyles(state);
    for (const group of C.classChoices(q)) {
      let options = group.options;
      if (group.id === 'creation_weapon_mastery') options = options.filter(o => !mastered.includes(o.value) && (!['paladin', 'ranger', 'rogue'].includes(cls) || weapons.includes(C.WEAPONS[o.value].group) || weapons.includes(o.value.replaceAll('-', '_'))));
      if (group.id === 'creation_cantrips') options = options.filter(o => !knownCantrips(env, state).includes(o.value));
      if (group.id === 'creation_tome_cantrips' || group.id === 'creation_tome_rituals') options = options.filter(o => !preparedAlready(env, state).includes(o.value));
      if (group.id === 'creation_style') options = options.filter(o => !styles.includes(o.value));
      add(prefix + group.id, group.label, options, group.count, group.section, group.description);
    }
    if (['bard', 'ranger', 'rogue'].includes(cls)) add(prefix + 'entry_skill', 'Дополнительный навык', (cls === 'bard' ? Object.keys(R.SKILLS) : R.CLASSES[cls].choices[0].options).filter(id => !prof.skills.includes(id)), 1, 'proficiencies');
    if (cls === 'bard') add(prefix + 'entry_instrument', 'Музыкальный инструмент', R.INSTRUMENTS.filter(id => !prof.tools.includes(id)), 1, 'proficiencies');
    const held = [...prof.skills, ...prof.tools, ...prof.languages, ...entrySkill, ...arr(choices[prefix + 'entry_instrument'])];
    for (const slot of C.classExtras(q, {abilities: env.abilities}).proficiencySlots) add(`${prefix}proficiency:${slot.id}`, slot.label, slot.options.filter(id => !held.includes(id)), 1, 'proficiencies');
    if (cls === 'rogue') add(prefix + 'entry_expertise', 'Компетентность: два ваших навыка', uniq([...prof.skills, ...entrySkill]).filter(id => !prof.expertise.includes(id)), 2, 'proficiencies');
  }

  function levelGroups(env, state, cls, cs, choices, add, replacement, removed) {
    const level = cs.level + 1, total = state.level + 1, prof = profOf(env, state), classData = CLASSES[cls];
    if (asiAt(cls, level)) asiGroups(env, state, cls, cs, choices, add);
    if (MASTERY_LEVELS[cls]?.includes(level)) add('mastery_add', 'Оружейное мастерство: ещё один вид оружия', C.masteryRule({class: cls}).options.filter(id => !masteredBy(state).includes(id) && !arr(choices.feat_mastery).includes(id)).map(value => ({value, ...C.weaponChoices[value]})), 1);
    if (level === 3) add('subclass', 'Подкласс', Object.entries(classData.subclasses).map(([value, s]) => ({value, label: s.label, description: s.hint, url: s.url, source: 'PH24'})), 1);
    const sub = level === 3 ? own(classData.subclasses, choices.subclass) && choices.subclass || null : cs.subclass;
    const picks = {...cs.picks};
    for (const [key, value] of Object.entries(choices)) picks[key] = uniq([...arr(own(cs.picks, key)), ...arr(value)]);
    replacePicks(picks, choices);
    const always = granted(env, cls, level, sub, picks, total), others = knownCantrips(env, state), styles = heldStyles(state);

    // Fighting styles.
    const styleOption = id => ({value: id, label: style(id).label, description: style(id).description});
    if ((cls === 'paladin' || cls === 'ranger') && level === 2) add('style', 'Боевой стиль', [...Object.keys(C.STYLES), ...Object.keys(OPTIONS.STYLES_EXTRA).filter(id => OPTIONS.STYLES_EXTRA[id].class === cls)].filter(id => !styles.includes(id)).map(styleOption), 1);
    if (cls === 'fighter') replacement('style_change', 'Замена боевого стиля', Object.keys(C.STYLES).filter(id => !styles.includes(id)).map(styleOption), 'class');
    const warrior = own(OPTIONS.STYLES_EXTRA, level === 2 && choices.style ? choices.style : cs.style);
    if (warrior && !cs.styleCantrips.length) add('style_cantrips', `${warrior.label}: два заговора`, spellList(warrior.list, 0).filter(id => !others.includes(id)), 2, 'spells');
    else if (warrior) {
      const spare = spellList(warrior.list, 0).filter(id => !others.includes(id) && !cs.styleCantrips.includes(id));
      // Without a cantrip to take instead, the swap is not offered: it would only lose one. Saved entries keep reading as made.
      if (spare.length || (env.replay && choices.style_cantrip_remove !== undefined)) replacement('style_cantrip_remove', `${warrior.label}: заменить заговор`, cs.styleCantrips, 'spells');
      if (removed('style_cantrip_remove')) add('style_cantrip_add', `${warrior.label}: новый заговор`, spare, 1, 'spells');
    }

    const type = casterType(cls, level, sub), target = type ? PREPARED[type === 'third' ? 'third' : cls][level - 1] : 0, max = maxSpellLevel(type, level);
    const list = type === 'third' ? 'wizard' : cls, current = cs.prepared.filter(id => !always.includes(id));
    const gone = removed('cantrip_remove'), starting = type === 'third' && !cs.cantrips.length, cantrips = starting ? arr(choices.third_cantrips) : uniq([...swap(cs.cantrips, gone, []), ...arr(choices.cantrip_add), ...arr(choices.cantrip_new)]);

    if (cls === 'warlock') invocationGroups(env, state, cs, level, choices, cantrips, always, current, add, replacement, removed, max);

    // Cantrips.
    const freeCantrips = spellList(list, 0).filter(id => !cs.cantrips.includes(id) && !others.includes(id) && !always.includes(id) && !cs.tome.includes(id) && !(type === 'third' && cls === 'rogue' && id === 'mage-hand'));
    const gains = (CANTRIP_SWAP.includes(cls) && CANTRIP_GAINS.includes(level)) || (type === 'third' && level === 10);
    if (gains) add('cantrip_new', 'Новый заговор класса', freeCantrips.filter(id => id !== choices.cantrip_add && !arr(choices.tome_cantrips).includes(id)), 1, 'spells');
    if ((CANTRIP_SWAP.includes(cls) || type === 'third') && cs.cantrips.length) {
      const bound = finalInvocations(cs, choices).filter(id => invocation(id)?.cantrip).map(tailOf);
      const spare = freeCantrips.filter(id => !arr(choices.cantrip_new).includes(id));
      // Offered only when a cantrip is left to take instead (the new one of this level comes first); saved entries read as made.
      if (spare.length > (gains && !arr(choices.cantrip_new).length ? 1 : 0) || (env.replay && choices.cantrip_remove !== undefined)) replacement('cantrip_remove', 'Замена заговора', cs.cantrips.filter(id => !bound.includes(id)), 'spells');
      if (gone) add('cantrip_add', 'Заговор взамен', spare, 1, 'spells');
    }

    if (cls === 'sorcerer') {
      const meta = id => ({value: id, label: OPTIONS.METAMAGIC[id].label, description: `${OPTIONS.METAMAGIC[id].description} (Стоимость: ${OPTIONS.METAMAGIC[id].cost} оч.)`});
      const free = Object.keys(OPTIONS.METAMAGIC).filter(id => !cs.metamagic.includes(id));
      if (level === 2) add('metamagic', 'Метамагия: два варианта', free.map(meta), 2);
      else {
        replacement('metamagic_remove', 'Замена метамагии', cs.metamagic.map(meta), 'class');
        if (removed('metamagic_remove')) add('metamagic_add', 'Новый вариант метамагии', free.filter(id => !arr(choices.metamagic).includes(id)).map(meta), 1);
        if (level === 10 || level === 17) add('metamagic', 'Метамагия: ещё два варианта', free.filter(id => id !== choices.metamagic_add).map(meta), 2);
      }
    }

    // Spells.
    if (starting) {
      const free = cls === 'rogue' ? ['mage-hand'] : [];
      add('third_cantrips', 'Заговоры волшебника', spellList('wizard', 0).filter(id => !others.includes(id) && !free.includes(id)), 2, 'spells');
      add('prepared', 'Подготовленные заклинания 1-го круга', spellList('wizard', 1).filter(id => !always.includes(id)), target, 'spells');
    } else if (type && cls === 'wizard') {
      // The school savant adds two spells with the subclass and one more with every new spell level.
      const savant = SAVANT_LEVELS.includes(level) && own(SAVANT, sub);
      if (savant) add('savant_spells', level === 3 ? 'Два заклинания школы подкласса в книгу' : 'Заклинание школы подкласса в книгу', upTo('wizard', max).filter(id => SPELLS[id].school === savant && !cs.book.includes(id) && !arr(choices.book_add).includes(id)), level === 3 ? 2 : 1, 'spells');
      // Signature Spells of level 20 are taken from the book: the last two spells may have to supply them.
      const lacking = level === 20 && cs.book.filter(id => spellLevel(id) === 3).length < 2;
      add('book_add', 'Новые заклинания в книге', upTo('wizard', max).filter(id => !cs.book.includes(id) && !arr(choices.savant_spells).includes(id)), 2, 'spells', lacking ? 'Фирменным заклинаниям нужны два заклинания 3-го круга из книги: возьмите недостающие здесь.' : undefined);
      add('prepared', 'Подготовленные заклинания', uniq([...cs.book, ...arr(choices.book_add), ...arr(choices.savant_spells)]).filter(id => !always.includes(id)), target, 'spells', 'Выбираются из книги заклинаний.', current);
    } else if (type && type !== 'third' && !LEARNERS.includes(cls)) {
      add('prepared', 'Подготовленные заклинания', upTo(list, max).filter(id => !always.includes(id)), target, 'spells', cls === 'paladin' || cls === 'ranger' ? 'За долгий отдых можно заменить одно заклинание.' : undefined, current);
    } else if (type) {
      const secrets = cls === 'bard' && level >= 10;
      const free = uniq((secrets ? SECRETS : [list]).flatMap(name => upTo(name, max))).filter(id => !current.includes(id) && !always.includes(id));
      add('learn', 'Новые подготовленные заклинания', free.filter(id => id !== choices.spell_add), target - current.length, 'spells', secrets ? 'Тайны магии: из списков барда, жреца, друида и волшебника.' : undefined);
      replacement('spell_remove', 'Замена подготовленного заклинания', current, 'spells');
      if (removed('spell_remove')) add('spell_add', 'Новое заклинание взамен', free.filter(id => !arr(choices.learn).includes(id)), 1, 'spells');
    }

    // A class cantrip that the subclass now grants frees its place; the Illusionist also replaces one known from elsewhere.
    const bonus = always.filter(id => SPELLS[id].level === 0);
    const taken = sub === 'illusionist' ? [...cantrips, ...others] : cantrips;
    const doubled = level === 3 && type !== 'third' ? bonus.filter(id => taken.includes(id)) : [];
    if (doubled.length) add(cls === 'wizard' ? 'illusion_cantrip' : 'bonus_cantrip', `Другой заговор вместо уже известного (${doubled.map(spellName).join(', ')})`, spellList(cls, 0).filter(id => !taken.includes(id) && !bonus.includes(id) && !others.includes(id) && !cs.tome.includes(id) && !arr(choices.tome_cantrips).includes(id)), doubled.length, 'spells');

    // Choices of the class and subclass themselves.
    const k = helpers(env, cls, level, total, sub, picks, prof, {equipment: equipmentOf(env), book: uniq([...cs.book, ...arr(choices.book_add), ...arr(choices.savant_spells)]),
      // Spells of several lists, cantrips up to circle `max`, that the hero does not have yet.
      spellOptions: (lists, max, min = 0) => { const taken = preparedAlready(env, state); return uniq(lists.flatMap(list => Array.from({length: max + 1 - min}, (_, i) => spellList(list, min + i)).flat())).filter(id => !taken.includes(id)); }, choose: (id, title, options, count = 1, extra = {}) => add(id, title, options, count, extra.section || 'class', extra.description),
      replace: (id, title, options, section) => replacement(id, title, options, section), removed, had: id => arr(own(cs.picks, id)), chosen: id => arr(choices[id]).filter(value => value !== 'none'),
      styleOptions: () => Object.keys(C.STYLES).filter(id => !styles.includes(id)).map(styleOption)});
    classData.choices?.(k);
    if (level >= 3 && sub) classData.subclasses[sub].choices?.(k);
  }
  function equipmentOf(env) { const base = env.base(); return {armor: base.armor || null, shield: !!base.shield}; }

  const finalInvocations = (cs, choices) => [...swap(cs.invocations, choices.invocation_remove, choices.invocation_add), ...arr(choices.invocations)];
  function invocationGroups(env, state, cs, level, choices, cantrips, always, prepared, add, replacement, removed) {
    const taken = [...arr(choices.invocations), ...arr(choices.invocation_add)];
    const gone = removed('invocation_remove'), kept = cs.invocations.filter(id => id !== gone), tomeKept = kept.includes('pact-of-the-tome');
    const gained = [...arr(choices.invocations), ...(gone ? arr(choices.invocation_add) : [])];
    const known = uniq([...cantrips, ...(tomeKept ? cs.tome : gained.includes('pact-of-the-tome') ? arr(choices.tome_cantrips) : [])]);
    const feats = C.lessonFeats(heroOf(env.c, state));
    const options = [];
    for (const [id, item] of Object.entries(OPTIONS.INVOCATIONS)) {
      // A pact-bound invocation needs its pact, kept or taken together with it.
      if (item.level > level || (item.needs && !kept.includes(item.needs) && !taken.includes(item.needs))) continue;
      const entry = (value, title) => options.push({value, label: title, description: item.description});
      if (item.cantrip) for (const spell of known) {
        if (!own(SPELLS, spell) || (item.cantrip === 'attack' ? !ATTACK_CANTRIPS.includes(spell) : SPELLS[spell].kind !== 'damage' && spell !== 'true-strike')) continue;
        if (item.minRange && !(parseFloat(SPELLS[spell].range) >= item.minRange)) continue;
        entry(`${id}:${spell}`, `${item.label}: ${spellName(spell)}`);
      } else if (item.feat) for (const feat of feats) entry(`${id}:${feat}`, `${item.label}: ${C.FEATS[feat].label}`);
      else entry(id, item.label);
    }
    const free = options.filter(o => !cs.invocations.includes(o.value));
    if (INVOCATION_GAINS[level]) add('invocations', 'Новые таинственные воззвания', free.filter(o => o.value !== choices.invocation_add), INVOCATION_GAINS[level]);
    // The Book of Shadows cannot be given up while another invocation is bound to one of its cantrips.
    const needsTome = cs.invocations.some(id => invocation(id)?.cantrip && !cs.cantrips.includes(tailOf(id)) && cs.tome.includes(tailOf(id)));
    const needed = cs.invocations.map(id => invocation(id)?.needs).filter(Boolean);
    replacement('invocation_remove', 'Замена воззвания', cs.invocations.filter(id => !(needsTome && id === 'pact-of-the-tome') && !needed.includes(id)).map(id => ({value: id, label: label(id), description: invocation(id)?.description})), 'class');
    if (gone) add('invocation_add', 'Новое воззвание взамен', free.filter(o => !arr(choices.invocations).includes(o.value)), 1);
    if (gained.includes('pact-of-the-blade')) add('pact_weapon', 'Оружие договора', Object.values(C.WEAPONS).filter(w => !w.properties.includes('ranged')).map(w => ({value: w.id, ...C.weaponChoices[w.id]})), 1);
    if (gained.includes('pact-of-the-tome')) {
      const {warlock: self, ...rest} = state.classStates, held = [...preparedAlready(env, {...state, classStates: rest}), ...always];
      const every = lvl => Object.values(SPELLS).filter(s => s.level === lvl && !held.includes(s.id));
      add('tome_cantrips', 'Книга теней: три заговора из любых списков', every(0).map(s => s.id).filter(id => !cantrips.includes(id)), 3, 'spells');
      add('tome_rituals', 'Книга теней: два ритуала 1-го круга из любых списков', every(1).filter(s => s.ritual && !prepared.includes(s.id) && !arr(choices.learn).includes(s.id) && choices.spell_add !== s.id).map(s => s.id), 2, 'spells');
    }
    const fresh = lessonsOf(gained);
    if (!fresh.length) return;
    const isFresh = key => fresh.some(feat => lessonAnswer(key, feat));
    const answers = Object.fromEntries(Object.entries(choices).filter(([key]) => isFresh(key)));
    const hero = heroOf(env.c, state, {lessons: fresh, answers});
    for (const group of C.lessonChoices(hero, {taken: [...cantrips, ...knownCantrips(env, state)]})) if (isFresh(group.id)) add(group.id, group.label, group.options, group.count, group.section, group.description);
    const prof = profOf(env, state), held = [...prof.skills, ...prof.tools], chosen = arr(Object.entries(choices).filter(([key]) => key.startsWith('feat_prof_')).map(([, value]) => value)).flat();
    for (const slot of C.derive(hero, {abilities: env.abilities, omitClass: true}).proficiencySlots) {
      const id = `proficiency:${slot.id}`;
      if (!isFresh(id)) continue;
      add(id, slot.label, slot.options.filter(value => !held.includes(value) && !chosen.includes(value)), 1, 'proficiencies');
      chosen.push(...arr(choices[id]));
    }
  }

  // --- Class level 4: Ability Score Improvement or a feat -------------------------------------------------------
  const ritualSpells = (env, state) => { const held = preparedAlready(env, state); return Object.values(SPELLS).filter(s => s.level === 1 && s.ritual && !held.includes(s.id)).map(s => s.id); };
  function hasStyleFeature(state, cls) { return cls === 'fighter' || !!state.classStates.fighter || cls === 'paladin' || cls === 'ranger' || Object.entries(state.classStates).some(([id, cs]) => (id === 'paladin' || id === 'ranger') && cs.level >= 2); }
  const canCast = (state, cls) => Object.entries(state.classStates).some(([id, cs]) => casterType(id, cs.level + (id === cls ? 1 : 0), cs.subclass));
  function featOptions(env, state, cls, choices) {
    const prof = profOf(env, state), scores = env.abilities, option = (value, item) => ({value, label: item.label, description: item.description});
    const held = state.levelFeats.map(f => f.id).filter(id => !REPEATABLE_FEATS.includes(id));
    const general = Object.entries(OPTIONS.FEATS).filter(([id, f]) => !held.includes(id) && (!f.boon || state.level + 1 >= BOON_LEVEL) && (!f.any || f.any.some(id => scores[id] >= 13)) && (!f.armor || prof.armor.includes(f.armor)) && (!f.casting || canCast(state, cls))
      && (!f.save || Object.keys(ABILITY_NAMES).some(id => !prof.savingThrows.includes(id))))
      // Boons come first: they are what the level is for.
      .sort(([, a], [, b]) => !!b.boon - !!a.boon).map(([id, f]) => option(id, f));
    // Invocations taken on this same level may bring a lesson feat; it cannot be taken twice.
    const fresh = lessonsOf([...arr(choices.invocations), ...arr(choices.invocation_add)]).filter(id => id !== 'skilled');
    const origin = C.lessonFeats(heroOf(env.c, state)).filter(id => !fresh.includes(id)).map(id => option(id, C.FEATS[id]));
    const styles = hasStyleFeature(state, cls) ? Object.keys(C.STYLES).filter(id => !heldStyles(state).includes(id)).map(id => option(id, style(id))) : [];
    return [...general, ...origin, ...styles];
  }
  function asiGroups(env, state, cls, cs, choices, add) {
    const level = cs.level + 1, epic = level === BOON_LEVEL, fallback = epic ? 'feat' : 'plus2';
    const modes = Object.entries(ASI_MODES).map(([value, [title, description]]) => ({value, label: title, description}));
    if (epic) modes.unshift({...modes.pop(), label: 'Эпический дар или другая черта', description: 'Эпический дар или иная черта, требования которой вы выполняете. Дар повышает характеристику на 1, но не выше 30.'});
    add('asi_mode', epic ? 'Эпический дар' : 'Увеличение характеристик или черта', modes, 1, 'class', undefined, fallback);
    const mode = choices.asi_mode || fallback, scores = env.abilities;
    const abilities = (amount, ids = Object.keys(ABILITY_NAMES), capped = false, cap = 20) => ids.filter(id => capped || scores[id] < cap).map(value => ({value, label: `${ABILITY_NAMES[value]} ${scores[value]} → ${Math.max(scores[value], Math.min(cap, scores[value] + amount))}`}));
    if (mode !== 'feat') { add('asi_ability', mode === 'plus2' ? 'Характеристика: +2' : 'Две характеристики: +1', abilities(mode === 'plus2' ? 2 : 1), mode === 'plus2' ? 1 : 2); return; }
    add('feat', epic ? 'Эпический дар или черта' : 'Черта', featOptions(env, state, cls, choices), 1);
    const id = choices.feat, general = generalFeat(id), prof = profOf(env, state), title = general?.label || originFeat(id)?.label;
    const single = values => values.length === 1 ? values[0].value : undefined;
    if (general) {
      // A feat may name a score that is already 20: the score stays, the rest of the feat applies.
      const values = abilities(1, general.save ? general.abilities.filter(a => !prof.savingThrows.includes(a)) : general.abilities, true, abilityCap(general));
      add('feat_ability', `${general.label}: +1 к характеристике`, values, 1, 'class', undefined, single(values), general.boon ? {cap: abilityCap(general)} : undefined);
      if (general.skill) add('feat_skill', `${general.label}: навык или компетентность в нём`, general.skill.filter(skill => !prof.expertise.includes(skill)), 1, 'proficiencies');
    }
    if (id === 'boon-energy-resistance') add('feat_resist', `${title}: два вида урона`, Object.keys(DAMAGE_TYPES), 2);
    // The boon gives every skill, so any of them without Expertise can take it.
    if (id === 'boon-skill') add('feat_expertise', `${title}: компетентность в навыке`, Object.keys(R.SKILLS).filter(skill => !prof.expertise.includes(skill)), 1, 'proficiencies');
    if (id === 'skill-expert') {
      add('feat_skill', 'Эксперт в навыке: новое владение', Object.keys(R.SKILLS).filter(skill => !prof.skills.includes(skill)), 1, 'proficiencies');
      add('feat_expertise', 'Эксперт в навыке: компетентность', uniq([...prof.skills, ...arr(choices.feat_skill)]).filter(skill => !prof.expertise.includes(skill)), 1, 'proficiencies');
    }
    if (id === 'elemental-adept') add('feat_element', 'Стихийный адепт: тип урона', Object.keys(ELEMENTS).filter(element => !state.levelFeats.some(f => f.element === element)), 1);
    if (id === 'fey-touched' || id === 'shadow-touched') {
      const schools = id === 'fey-touched' ? ['div', 'enc'] : ['ill', 'nec'], held = preparedAlready(env, state);
      add('feat_spell', `${title}: заклинание 1-го круга`, Object.values(SPELLS).filter(s => s.level === 1 && schools.includes(s.school) && !held.includes(s.id)).map(s => s.id), 1, 'spells');
    }
    if (id === 'ritual-caster') add('feat_rituals', 'Ритуальный заклинатель: ритуалы 1-го круга', ritualSpells(env, state), R.proficiencyBonus(state.level + 1), 'spells');
    if (id === 'weapon-master') add('feat_mastery', 'Мастер оружия: вид оружия', Object.values(C.WEAPONS).filter(w => (prof.weapons.includes(w.group) || prof.weapons.includes(w.id.replaceAll('-', '_'))) && !masteredBy(state).includes(w.id) && !arr(choices.mastery_add).includes(w.id)).map(w => ({value: w.id, ...C.weaponChoices[w.id]})), 1);
    if (originFeat(id)) originFeatGroups(env, state, id, cs.level + 1, choices, add);
  }
  // The questions of an origin feat, renamed from the hero keys of creation-2024.js to feat_* ids.
  function originKeys(owner, id, choices) {
    const answers = {};
    for (const part of MAGIC_PARTS) if (choices[`feat_magic_${part}`] !== undefined) answers[`creation_${owner}_magic_${part}`] = clone(choices[`feat_magic_${part}`]);
    for (let i = 0; i < 3; i++) if (choices[`feat_prof_${i}`] !== undefined) answers[`proficiency:creation:${owner}-${id}:${i}`] = arr(choices[`feat_prof_${i}`])[0];
    return answers;
  }
  function originFeatGroups(env, state, id, level, choices, add) {
    const owner = featOwner(state, id), hero = heroOf(env.c, state, {levelFeat: {id, level}, answers: originKeys(owner, id, choices)});
    const taken = [...knownCantrips(env, state), ...Object.values(state.classStates).flatMap(cs => [...cs.cantrips, ...cs.extraCantrips, ...cs.styleCantrips, ...cs.tome]), ...arr(choices.cantrip_new), ...arr(choices.cantrip_add)];
    for (const group of C.lessonChoices(hero, {taken, prefix: `creation_${owner}_`})) {
      const part = group.id.slice(`creation_${owner}_magic_`.length);
      if (MAGIC_PARTS.includes(part)) add(`feat_magic_${part}`, group.label, group.options, group.count, group.section, group.description);
    }
    const prof = profOf(env, state), held = [...prof.skills, ...prof.tools], chosen = [];
    C.derive(hero, {abilities: env.abilities, omitClass: true}).proficiencySlots.filter(slot => slot.id.startsWith(`creation:${owner}-`)).forEach((slot, i) => {
      add(`feat_prof_${i}`, slot.label, slot.options.filter(value => !held.includes(value) && !chosen.includes(value)), 1, 'proficiencies');
      chosen.push(...arr(choices[`feat_prof_${i}`]));
    });
  }
  // Records an Ability Score Improvement or feat of this class level and raises the abilities: never above 20, above it only by an Epic Boon.
  // Raises an ability up to the given limit and returns what was added: a score already above the limit stays.
  function raiseAbility(env, next, id, amount, cap = 20) {
    const applied = Math.max(0, Math.min(cap, env.abilities[id] + amount) - env.abilities[id]);
    if (own(ABILITY_NAMES, id)) next.bonuses[id] = (next.bonuses[id] || 0) + applied;
    return applied;
  }
  function applyFeat(env, next, ch, cls, level) {
    const up = (id, amount, cap) => raiseAbility(env, next, id, amount, cap);
    const mode = ch.asi_mode;
    if (mode !== 'feat') { next.levelFeats = [...next.levelFeats, {id: 'asi', classId: cls, level, raised: Object.fromEntries(arr(ch.asi_ability).map(id => [id, up(id, mode === 'plus2' ? 2 : 1)]).filter(([, amount]) => amount > 0))}]; return; }
    const id = arr(ch.feat)[0];
    if (!generalFeat(id) && !originFeat(id) && !styleFeat(id)) return;
    // The owner is named before the feat joins the list: it counts the earlier ones.
    const owner = originFeat(id) && featOwner(next, id), feat = {id, classId: cls, level};
    const ability = generalFeat(id) && arr(ch.feat_ability)[0];
    if (ability) { up(ability, 1, abilityCap(generalFeat(id))); feat.ability = ability; }
    const skill = arr(ch.feat_skill)[0];
    // Keen Mind and Observant give Expertise when the skill is already known.
    if (skill) feat[id !== 'skill-expert' && profOf(env, {...next}).skills.includes(skill) ? 'expert' : 'skill'] = skill;
    if (ch.feat_expertise) feat.expert = arr(ch.feat_expertise)[0];
    if (ch.feat_element) feat.element = arr(ch.feat_element)[0];
    if (ch.feat_spell || ch.feat_rituals) feat.spells = spellsOnly([...arr(ch.feat_spell), ...arr(ch.feat_rituals)]);
    if (ch.feat_mastery) feat.mastery = arr(ch.feat_mastery);
    if (ch.feat_resist) feat.resist = arr(ch.feat_resist);
    next.levelFeats = [...next.levelFeats, feat];
    if (originFeat(id)) {
      const answers = originKeys(owner, id, ch);
      Object.assign(next.lessons, answers);
      if (id === 'magic-initiate') next.feats[owner] = {cantrips: spellsOnly(answers[`creation_${owner}_magic_cantrips`]), spell: spellsOnly(answers[`creation_${owner}_magic_spell`])[0] || null};
    }
  }

  // Magic Initiate: one spell of each such feat may be replaced on any level.
  function magicGroups(env, state, cls, choices, replacement, add, removed) {
    if (!Object.keys(state.feats).length) return;
    const gone = choices.invocation_remove, lost = cls === 'warlock' && gone && gone !== 'none' ? lessonsOf(arr(gone)).map(lessonKey) : [];
    const known = [...knownCantrips(env, state), ...Object.values(state.classStates).flatMap(cs => [...cs.cantrips, ...cs.extraCantrips, ...cs.styleCantrips, ...cs.tome]),
      ...Object.entries(choices).flatMap(([key, value]) => /cantrip/.test(key) && !key.includes('_magic_') ? arr(value) : [])];
    for (const feat of C.originFeats(heroOf(env.c, state))) {
      const current = own(state.feats, feat.owner);
      if (!current || !feat.list || lost.includes(feat.owner)) continue;
      const title = `Посвящённый в магию (${feat.source})`;
      replacement(`${feat.owner}_magic_remove`, `${title}: заменить заклинание`, [...current.cantrips, ...arr(current.spell)], 'spells');
      const old = removed(`${feat.owner}_magic_remove`);
      if (old && own(SPELLS, old)) add(`${feat.owner}_magic_add`, `${title}: новое заклинание`, spellList(feat.list, SPELLS[old].level).filter(id => id !== current.spell && !current.cantrips.includes(id) && (SPELLS[old].level > 0 || !known.includes(id))), 1, 'spells');
    }
  }

  // --- Applying an entry ---------------------------------------------------------------------------------------
  function applyEntry(env, state, p) {
    const next = clone(state), ch = record(p.choices) ? p.choices : {}, cls = p.classId;
    env = at(env, state);
    let cs = next.classStates[cls];
    if (!cs) {
      cs = next.classStates[cls] = classState(entryCharacter(env.c, cls, ch));
      cs.onboarding = Object.fromEntries(Object.entries(ch).filter(([key]) => key.startsWith(cls + ':')).map(([key, value]) => [key.slice(cls.length + 1), clone(value)]));
    } else {
      cs.level++;
      Object.assign(cs.choices, clone(ch));
      for (const [key, value] of Object.entries(ch)) cs.picks[key] = uniq([...arr(own(cs.picks, key)), ...arr(value)]);
      replacePicks(cs.picks, ch);
      if (own(CLASSES[cls].subclasses, ch.subclass)) cs.subclass = ch.subclass;
      if (ch.style) cs.style = arr(ch.style)[0];
      if (ch.style_change && ch.style_change !== 'none') cs.style = ch.style_change;
      if (ch.extra_style) cs.extraStyle = arr(ch.extra_style)[0];
      if (ch.style_cantrips) cs.styleCantrips = arr(ch.style_cantrips);
      cs.styleCantrips = swap(cs.styleCantrips, ch.style_cantrip_remove, ch.style_cantrip_add);
      if (asiAt(cls, cs.level) && ch.asi_mode) applyFeat(env, next, ch, cls, cs.level);
      const top = cs.level === 20 && CLASSES[cls].capstone;
      if (top) cs.raised = Object.fromEntries(top.abilities.map(id => [id, raiseAbility(env, next, id, top.amount, top.max)]));
      if (ch.mastery_add) cs.mastery = uniq([...cs.mastery, ...arr(ch.mastery_add)]);
      if (cls === 'warlock') applyInvocations(next, cs, ch);
      if (ch.third_cantrips) cs.cantrips = arr(ch.third_cantrips);
      cs.cantrips = uniq([...swap(cs.cantrips, ch.cantrip_remove, ch.cantrip_add), ...arr(ch.cantrip_new)]);
      cs.metamagic = [...swap(cs.metamagic, ch.metamagic_remove, ch.metamagic_add), ...arr(ch.metamagic)];
      cs.book = uniq([...cs.book, ...arr(ch.book_add), ...arr(ch.savant_spells)]);
      if (ch.prepared !== undefined) cs.prepared = arr(ch.prepared);
      cs.prepared = uniq([...swap(cs.prepared, ch.spell_remove, ch.spell_add), ...arr(ch.learn)]);
      const always = granted(env, cls, cs.level, cs.subclass, cs.picks, p.to);
      cs.prepared = cs.prepared.filter(id => !always.includes(id));
      // A replacement for a class pick takes its place; one for a cantrip known from elsewhere is an extra cantrip.
      const kept = cs.cantrips.filter(id => !always.includes(id)), spare = [...arr(ch.illusion_cantrip), ...arr(ch.bonus_cantrip)], freed = cs.cantrips.length - kept.length;
      cs.cantrips = uniq([...kept, ...spare.slice(0, freed)]);
      cs.extraCantrips = [...cs.extraCantrips, ...spare.slice(freed)];
    }
    for (const [owner, feat] of Object.entries(next.feats)) {
      const old = ch[`${owner}_magic_remove`], fresh = arr(ch[`${owner}_magic_add`])[0];
      if (!old || old === 'none' || !fresh) continue;
      feat.cantrips = swap(feat.cantrips, old, fresh);
      if (feat.spell === old) feat.spell = fresh;
    }
    const ritual = ch.feat_ritual_add && next.levelFeats.find(f => f.id === 'ritual-caster');
    if (ritual) ritual.spells = spellsOnly([...(ritual.spells || []), ...arr(ch.feat_ritual_add)]);
    next.level = p.to;
    next.entries = [...state.entries, {version: p.version, classId: p.classId, from: p.from, to: p.to, foundation: p.foundation, hp: {mode: p.hp?.mode, value: p.hp?.value}, choices: clone(ch)}];
    return mirror(next, env.c.class);
  }
  function applyInvocations(state, cs, ch) {
    const before = cs.invocations;
    cs.invocations = finalInvocations(cs, ch);
    for (const id of before.filter(id => !cs.invocations.includes(id))) {
      if (id === 'pact-of-the-blade') cs.pact = null;
      if (id === 'pact-of-the-tome') { cs.tome = []; cs.rituals = []; }
      for (const feat of lessonsOf([id])) {
        delete state.feats[lessonKey(feat)];
        for (const key of Object.keys(state.lessons)) if (lessonAnswer(key, feat)) delete state.lessons[key];
      }
    }
    if (ch.pact_weapon) cs.pact = arr(ch.pact_weapon)[0];
    if (ch.tome_cantrips) cs.tome = arr(ch.tome_cantrips);
    if (ch.tome_rituals) cs.rituals = arr(ch.tome_rituals);
    for (const feat of lessonsOf(cs.invocations.filter(id => !before.includes(id)))) {
      for (const [key, value] of Object.entries(ch)) if (lessonAnswer(key, feat)) state.lessons[key] = clone(value);
      const owner = lessonKey(feat);
      if (feat === 'magic-initiate') state.feats[owner] = {cantrips: spellsOnly(ch[`creation_${owner}_magic_cantrips`]), spell: spellsOnly(ch[`creation_${owner}_magic_spell`])[0] || null};
    }
  }

  // --- Derived data --------------------------------------------------------------------------------------------
  // `full` adds spellcasting summaries and attack rows; proficiency and hit point queries do without them.
  function assemble(env, state, full = true) {
    env = at(env, state);
    const {c, abilities} = env, total = state.level, pb = R.proficiencyBonus(total), m = id => mod(abilities[id]);
    const hero = heroOf(c, state), e = C.derive(hero, {abilities, omitClass: true, level: total});
    const features = e.features.map(f => ({...f, source: 'PH24', level: 1})), resources = e.resources.slice(), spells = e.spells.slice();
    const slots = e.proficiencySlots.slice(), grants = [], choices = {}, expertise = [], acFormulas = [], unarmed = [], rows = [], weaponNotes = [], skillBonuses = e.skillBonuses.slice();
    const bonus = {hpFlat: 0, speedBonus: 0, unarmoredSpeedBonus: 0, initiativeBonus: 0, darkvisionBonus: 0, climbSpeed: false, swimSpeed: false, jackOfAllTrades: false, charismaCheckBonus: 0, saveBonus: 0};
    let attacksPerAction = 1, monkDie = 6;
    const cantripBonuses = [], saves = [], feats = state.levelFeats, hasFeat = id => feats.some(f => f.id === id);
    for (const feat of feats) {
      if (feat.skill) grants.push({type: 'skill', id: feat.skill, source: 'Черта'});
      if (feat.expert) expertise.push(feat.expert);
      for (const [type, ids] of Object.entries(own(FEAT_GRANTS, feat.id) || {})) ids.forEach(id => grants.push({type, id, source: `Черта: ${generalFeat(feat.id).label}`}));
      if (feat.id === 'resilient' && feat.ability) saves.push(feat.ability);
    }
    for (const [key, value] of Object.entries(state.lessons)) if (key.startsWith('proficiency:')) choices[key.slice(12)] = arr(value)[0];
    const parts = Object.entries(state.classStates).map(([cls, cs]) => {
      const primary = cls === c.class, source = NAMES[cls];
      // The class line lists every kind of weapon mastery of the class, the ones of levels 4 and 10 included.
      const built = {...cs.character, ...(cs.mastery.length ? {creation_weapon_mastery: cs.mastery} : {}), ...(cls === 'fighter' && cs.style ? {creation_style: cs.style} : {})};
      const x = C.classExtras(built, {abilities, level: total});
      const part = {cls, cs, source, features: x.features.filter(f => !f.name.startsWith('Воззвание: ')).map(f => ({...f, level: 1})), resources: x.resources.slice(), extraSpells: []};
      skillBonuses.push(...x.skillBonuses);
      grants.push(...x.fixedProficiencies);
      slots.push(...(primary ? x.proficiencySlots : x.proficiencySlots.map(slot => ({...slot, id: `${cls}:${slot.id}`}))));
      if (!primary) {
        const grant = (type, id) => grants.push({type, id, source});
        for (const [type, ids] of Object.entries(ENTRY[cls])) ids.forEach(id => grant(type, id));
        if (cls === 'druid') grant('language', 'druidic');
        if (cls === 'rogue') { grant('language', 'thieves_cant'); expertise.push(...arr(cs.onboarding.entry_expertise)); }
        arr(cs.onboarding.entry_skill).forEach(id => grant('skill', id));
        arr(cs.onboarding.entry_instrument).forEach(id => grant('tool', id));
        for (const [key, value] of Object.entries(cs.onboarding)) if (key.startsWith('proficiency:')) choices[`${cls}:${key.slice(12)}`] = arr(value)[0];
      }
      return part;
    });

    const armor = e.armor || null, shield = !!e.shield;
    e.savingThrowProficiencies = saves;
    const held = R.resolveProficiencies(c, {...e, fixedProficiencies: [...e.fixedProficiencies, ...grants], proficiencySlots: slots, progressionProficiencyChoices: choices, fixedExpertise: expertise});
    for (const part of parts) {
      const {cls, cs} = part, level = cs.level;
      const put = (list, entry) => { const index = list.findIndex(item => item.name === entry.name); if (index < 0) list.push(entry); else list[index] = entry; };
      const feature = (name, description, at = level) => put(part.features, {name, description, level: at});
      if (level >= 2) {
        const k = helpers(env, cls, level, total, cs.subclass, cs.picks, held, {
          equipment: {armor, shield}, raised: cs.raised, feature, resource: (name, max, rest = 'long-rest', recovery) => put(part.resources, {name, max, rest, ...(recovery ? {recovery} : {})}),
          drop: name => { part.features = part.features.filter(f => f.name !== name); part.resources = part.resources.filter(r => r.name !== name); },
          grant: (type, id) => grants.push({type, id, source: part.source}), expert: ids => expertise.push(...arr(ids)),
          spell: (id, info = {}) => part.extraSpells.push({id, ...info}), acFormula: (title, list, info = {}) => acFormulas.push({label: title, abilities: list, shield: info.shield !== false}),
          hp: n => { bonus.hpFlat += n; }, speed: n => { bonus.speedBonus += n; }, unarmoredSpeed: n => { bonus.unarmoredSpeedBonus += n; }, initiative: n => { bonus.initiativeBonus += n; }, darkvision: n => { bonus.darkvisionBonus += n; },
          climb: () => { bonus.climbSpeed = true; }, swim: () => { bonus.swimSpeed = true; }, saveBonus: n => { bonus.saveBonus += n; }, jack: () => { bonus.jackOfAllTrades = true; }, charismaCheck: n => { bonus.charismaCheckBonus += n; },
          extraAttack: (at, count = 2) => { attacksPerAction = Math.max(attacksPerAction, count); part.features = part.features.filter(f => !EXTRA_ATTACKS.slice(0, count - 2).includes(f.name)); feature(EXTRA_ATTACKS[count - 2], `Действием «Атака» вы атакуете ${['дважды', 'трижды', 'четырежды'][count - 2]}.`, at); },
          save: id => saves.push(id), cantripBonus: value => cantripBonuses.push({cls, value}),
          unarmed: info => unarmed.push(info), attack: info => rows.push(info), weaponNote: (filter, text) => weaponNotes.push({filter, text}),
          // Option labels of the class's own choices are needed by k.label.
          label: id => optionLabel(env, cls, cs, total, held, id)});
        CLASSES[cls].apply?.(k);
        if (level >= 3 && cs.subclass) CLASSES[cls].subclasses[cs.subclass].apply?.(k);
      }
      if (cs.style && cls !== 'fighter') feature(`Боевой стиль: ${style(cs.style).label}`, style(cs.style).description, 2);
      if (cs.extraStyle) feature(`Боевой стиль: ${style(cs.extraStyle).label}`, style(cs.extraStyle).description, 7);
      if (cls === 'monk') monkDie = data.martialDie(level);
      for (const id of cs.invocations) {
        const item = invocation(id);
        if (!item) continue;
        if (id === 'gift-of-the-depths') { bonus.swimSpeed = true; part.resources.push({name: 'Дар глубин: «Подводное дыхание» без ячейки', max: 1, rest: 'long-rest'}); }
        const note = tailOf(id) ? ` ${item.feat ? 'Черта' : 'Заговор'}: «${label(tailOf(id))}».` : '';
        part.features.push({name: `Воззвание: ${item.label}`, description: item.description + note, level: 1});
      }
      for (const id of cs.metamagic) feature(`Метамагия: ${OPTIONS.METAMAGIC[id].label}`, `${OPTIONS.METAMAGIC[id].description} Стоимость: ${OPTIONS.METAMAGIC[id].cost} ${R.ruPlural(OPTIONS.METAMAGIC[id].cost, ['очко', 'очка', 'очков'])} чародейства.`, 2);
      for (const f of part.features) features.push({...f, source: 'PH24', classId: cls, sourceClass: part.source});
      for (const r of part.resources) resources.push({...r, classId: cls});
    }

    const species = C.speciesProgress(hero, {abilities}, total);
    features.push(...species.features.map(f => ({source: 'PH24', level: 3, ...f})));
    for (const feat of feats) applyFeatEffects(feat, {c, abilities, total, pb, bonus, features, resources, spells});
    resources.push(...species.resources);
    spells.push(...species.spells);

    // Spells of the classes.
    const byClass = [];
    for (const {cls, cs, source, extraSpells} of parts) {
      const level = cs.level, type = casterType(cls, level, cs.subclass), ability = type === 'third' ? 'intelligence' : C.CASTING[cls]?.[0];
      const always = granted(env, cls, level, cs.subclass, cs.picks, total), alwaysCantrips = always.filter(id => SPELLS[id].level === 0), prepared = always.filter(id => SPELLS[id].level > 0);
      const list = [], push = (id, info) => { if (own(SPELLS, id)) list.push({id, label: spellName(id), level: SPELLS[id].level, classId: cls, ability, source, ...info}); };
      const exempt = {limitExempt: true, usage: ALWAYS};
      cs.cantrips.forEach(id => push(id, {status: 'cantrip'}));
      alwaysCantrips.forEach(id => push(id, {status: 'cantrip', ...exempt}));
      cs.extraCantrips.forEach(id => push(id, {status: 'cantrip', limitExempt: true}));
      cs.prepared.forEach(id => push(id, {status: 'prepared'}));
      prepared.forEach(id => push(id, {status: 'prepared', ...exempt}));
      cs.book.filter(id => !cs.prepared.includes(id) && !prepared.includes(id)).forEach(id => push(id, {status: 'spellbook'}));
      const warrior = own(OPTIONS.STYLES_EXTRA, cs.style);
      if (warrior) cs.styleCantrips.forEach(id => push(id, {ability: warrior.ability, source: `Боевой стиль: ${warrior.label}`, status: 'cantrip', limitExempt: true}));
      for (const id of cs.invocations) {
        const item = invocation(id), spell = item?.spell || own(INVOCATION_SPELLS, id);
        if (spell) push(spell.id, {ability: 'charisma', source: `Воззвание: ${item.label}`, status: 'invocation', usage: spell.usage, limitExempt: true, slotless: true});
      }
      [...cs.tome, ...cs.rituals].forEach(id => push(id, {ability: 'charisma', source: 'Книга теней', status: 'invocation', limitExempt: true}));
      // A spell that is already always prepared only gains the usage text.
      for (const {id, usage, ability: by, status, slotless, source: from} of extraSpells) {
        const known = list.find(spell => spell.id === id && spell.usage?.startsWith(ALWAYS));
        // A free casting of a spell the hero has prepared or written in the book is a note on that line, not a second spell.
        const own = !known && usage && !status && !from && list.find(spell => spell.id === id && ['prepared', 'spellbook'].includes(spell.status) && spell.ability === (by || spell.ability));
        if (known) { if (usage) known.usage = `${known.usage}. ${usage}`; if (by) known.ability = by; if (from) known.source = from; }
        // From the book it is castable without preparing it: the line stays a book one, outside the preparation limit.
        else if (own) Object.assign(own, {usage}, own.status === 'spellbook' ? {limitExempt: true} : {});
        else push(id, {ability: by || ability || 'wisdom', status: status || 'feature', limitExempt: true, ...(from ? {source: from} : {}), ...(usage ? {usage} : {}), ...(slotless ? {slotless} : {})});
      }
      spells.push(...list);
      if (type && full) byClass.push({classId: cls, label: source, level, type, ability, attackBonus: pb + m(ability), saveDC: 8 + pb + m(ability), ...(type === 'pact' ? {pactSlots: {...PACT[level - 1]}} : {slotTiers: {...TIERS[type][level - 1]}}),
        mode: cls === 'wizard' ? 'book' : 'prepared', cantrips: uniq([...cs.cantrips, ...cs.extraCantrips, ...alwaysCantrips, ...cs.styleCantrips]), known: [], spellbook: cs.book.slice(), prepared: uniq([...cs.prepared, ...prepared]), alwaysPrepared: prepared,
        cantripCount: cs.cantrips.length, preparedCount: PREPARED[type === 'third' ? 'third' : cls][level - 1]});
    }

    // Fixed grants that a chosen slot already provides would read as a repeated proficiency.
    const picked = new Set(Object.entries({...c.proficiencyChoices, ...choices}).filter(([id]) => !id.includes(':expertise:')).map(([, value]) => value));
    e.fixedProficiencies = [...e.fixedProficiencies, ...grants.filter(g => !(['skill', 'tool', 'language'].includes(g.type) && picked.has(g.id)))];
    e.proficiencySlots = slots;
    e.progressionProficiencyChoices = choices;
    e.fixedExpertise = uniq(expertise);
    e.features = oneExtraAttack([...new Map(features.map(f => [f.name + '\n' + f.description, f])).values()]);
    const pool = new Map();
    for (const r of resources) if (!pool.has(r.name) || pool.get(r.name).max < r.max) pool.set(r.name, r);
    e.resources = [...pool.values()];
    e.spells = [...new Map(spells.map(s => [[s.id, s.classId, s.source, s.status, s.ability].join('|'), s])).values()];
    e.skillBonuses = skillBonuses;
    Object.assign(e, bonus);
    const styles = heldStyles(state);
    e.abilityBonuses = {...e.abilityBonuses, ...state.bonuses};
    if (armor && hasFeat('medium-armor-master') && armor.type === 'medium' && abilities.dexterity >= 16) e.armor = {...armor, dexterityCap: 3};
    e.acBonus = (e.acBonus || 0) + (armor && styles.includes('defense') ? 1 : 0);
    e.acFormulas = acFormulas;
    e.unarmoredDefense = Object.keys(state.classStates);
    e.effectiveLevel = total;
    e.classes = parts.map(({cls, cs}) => ({id: cls, label: NAMES[cls], level: cs.level}));
    const dice = {};
    for (const {cls, cs} of parts) dice[die(cls)] = (dice[die(cls)] || 0) + cs.level;
    e.hitDicePools = Object.entries(dice).map(([size, count]) => ({die: Number(size), count}));
    e.hpContributions = state.entries.map(entry => ({classId: entry.classId, die: die(entry.classId), raw: Number(entry.hp?.value) || 0}));
    e.subclasses = parts.filter(part => part.cs.subclass).map(({cls, cs}) => { const s = CLASSES[cls].subclasses[cs.subclass]; return {id: cs.subclass, label: s.label, name: s.name, classId: cls, url: s.url}; });
    e.subclass = e.subclasses.find(s => s.classId === c.class) || null;
    e.levelChoices = clone(state.choices);
    const mastered = masteredBy(state);
    // Every class adds its own kinds; the creation choice alone lists the first class only.
    e.weaponMastery = mastered.map(id => C.WEAPONS[id]?.label).filter(Boolean);
    if (!full) return e;

    const casters = byClass.filter(x => x.type !== 'pact'), pact = byClass.find(x => x.type === 'pact')?.pactSlots;
    let tiers = casters[0]?.slotTiers;
    if (casters.length > 1) tiers = {...TIERS.full[Math.min(MAX_LEVEL, multiclassLevel(casters)) - 1]};
    e.spellcastingByClass = byClass.map(({type, ...entry}) => entry);
    e.spellcasting = byClass.length ? {...e.spellcastingByClass[0], ...(tiers ? {slotTiers: tiers} : {}), ...(pact ? {pactSlots: pact} : {}), slots: tiers ? tiers[1] : pact.count, slotLevel: tiers ? 1 : pact.level, slotRecovery: tiers ? 'long-rest' : 'short-rest'} : null;

    const warlock = state.classStates.warlock, invocations = warlock?.invocations || [];
    const bound = id => invocations.filter(value => headOf(value) === id && tailOf(value)).map(tailOf);
    const prof = R.resolveProficiencies(c, e);
    e.attacks = C.buildAttacks({abilities, proficiencyBonus: pb, equipment: e.equipment, armor, shield, weapons: prof.weapons, styles: uniq(styles), mastered,
      martialArts: !!state.classStates.monk, martialDie: monkDie, level: total, feats: C.originFeats(hero).map(feat => feat.id), pactWeapon: invocations.includes('pact-of-the-blade') ? warlock.pact : null,
      spells: e.spells.filter(s => s.ability).map(({id, label: title, ability}) => ({id, label: title, ability})), unarmed, boundCantrips: {agonizing: bound('agonizing-blast'), repelling: bound('repelling-blast'), spear: bound('eldritch-spear')}, warlockLevel: warlock?.level, distinct: true});
    // Potent Spellcasting: the Wisdom modifier joins the damage of the cantrips the class itself gives.
    for (const {cls, value} of cantripBonuses) {
      const cs = state.classStates[cls], mine = [...cs.cantrips, ...cs.extraCantrips, ...granted(env, cls, cs.level, cs.subclass, cs.picks, total).filter(id => SPELLS[id].level === 0)];
      for (const row of e.attacks) if (value && row.cantrip && row.ability === 'wisdom' && mine.includes(row.cantripId)) Object.assign(row, {damage: `${row.damage}${signed(value)}`, damageBonus: value});
    }
    for (const info of rows) {
      const value = m(info.ability);
      e.attacks.push({group: 'natural', properties: [], notes: [], ...info, proficient: true, attackBonus: pb + value, damageBonus: value, damage: `${info.damage}${signed(value)}`});
    }
    if (attacksPerAction > 1) weaponNotes.push({filter: row => row.group !== 'spell', text: `Дополнительная атака: ${['две', 'три', 'четыре'][attacksPerAction - 2]} атаки действием «Атака».`});
    const pactAttacks = invocations.includes('devouring-blade') ? 3 : invocations.includes('thirsting-blade') ? 2 : 1;
    if (pactAttacks > attacksPerAction) weaponNotes.push({filter: row => String(row.id).startsWith('pact-'), text: pactAttacks === 3 ? 'Пожирающий клинок: три атаки этим оружием действием «Атака».' : 'Жаждущий клинок: две атаки этим оружием действием «Атака».'});
    const rolled = row => !row.save && !row.weaponRider;
    const pactRow = row => String(row.id).startsWith('pact-');
    if (invocations.includes('lifedrinker')) weaponNotes.push({filter: pactRow, text: 'Пьющий жизни: раз в ход ещё 1к6 некротического, психического урона или излучением; можно потратить Кость Хитов и восстановить бросок + ТЕЛ.'});
    if (invocations.includes('eldritch-smite')) { const slot = PACT[warlock.level - 1].level; weaponNotes.push({filter: pactRow, text: `Мистическая кара: раз в ход, потратив ячейку договора, ещё ${slot + 1}к8 силового урона; цель не крупнее Огромной можно сбить с ног.`}); }
    if (hasFeat('boon-combat-prowess')) weaponNotes.push({filter: rolled, text: 'Дар боевой удали: промах можно сделать попаданием, раз до начала вашего следующего хода.'});
    const offense = feats.find(f => f.id === 'boon-irresistible-offense');
    if (offense) weaponNotes.push({filter: rolled, text: `Дар неотразимого нападения: при 20 на к20 ещё ${abilities[offense.ability]} урона того же вида.`});
    if (hasFeat('great-weapon-master')) weaponNotes.push({filter: row => (row.properties || []).includes('heavy'), text: `Мастер тяжёлого оружия: в действии «Атака» ещё +${pb} урона.`});
    for (const {filter, text} of weaponNotes) for (const row of e.attacks) if (filter(row)) row.notes = uniq([...(row.notes || []), text]);
    return e;
  }
  // Names of the feature by the number of attacks, from two.
  const EXTRA_ATTACKS = ['Дополнительная атака', 'Две дополнительные атаки', 'Три дополнительные атаки'];
  // Extra Attack of two classes does not add up: one line stays, of the most attacks, and keeps the cantrip of the College of Valor.
  function oneExtraAttack(features) {
    const lines = features.filter(f => EXTRA_ATTACKS.includes(f.name));
    if (lines.length < 2) return features;
    const rank = f => EXTRA_ATTACKS.indexOf(f.name) * 2 + (f.description.includes('заговором') ? 1 : 0);
    const best = lines.reduce((a, b) => rank(b) > rank(a) ? b : a), cantrip = lines.find(f => f.description.includes('заговором'));
    const kept = cantrip && cantrip !== best ? {...best, description: best.description + ' Одну из атак можно заменить заговором, накладываемым действием.'} : best;
    return features.flatMap(f => (f === best ? [kept] : lines.includes(f) ? [] : [f]));
  }
  const FEAT_GRANTS = {chef: {tool: ['cook']}, poisoner: {tool: ['poisoner_kit']}, 'heavily-armored': {armor: ['heavy']}, 'lightly-armored': {armor: ['light', 'shield']}, 'moderately-armored': {armor: ['medium']}, 'martial-weapon-training': {weapon: ['martial']}, 'boon-skill': {skill: Object.keys(R.SKILLS)}};
  // Everything a feat or Ability Score Improvement of a level shows on the sheet: its feature line, resources, spells and speeds.
  function applyFeatEffects(feat, {c, abilities, total, pb, bonus, features, resources, spells}) {
    // A second line with the same words would be taken for a copy of the first.
    const push = (name, text) => {
      let description = text;
      for (let n = 2; features.some(f => f.name === name && f.description === description); n++) description = `${text} Получено повторно (${n}).`;
      features.push({name, description, source: 'PH24', level: feat.level, classId: feat.classId});
    };
    if (feat.id === 'asi') { push('Увеличение характеристик', Object.entries(feat.raised).map(([id, n]) => `${ABILITY_NAMES[id]} +${n}`).join(', ') + ' (не выше 20).'); return; }
    // Origin feats get their lines from creation-2024.js; a fighting style needs its own.
    if (styleFeat(feat.id)) { push(`Боевой стиль: ${style(feat.id).label}`, style(feat.id).description); return; }
    const item = generalFeat(feat.id);
    if (!item) return;
    const notes = [feat.ability ? `${ABILITY_NAMES[feat.ability]} +1.` : '', feat.element ? `Выбранный урон: ${ELEMENTS[feat.element].toLowerCase()}.` : '', feat.skill ? `Владение: ${label(feat.skill)}.` : '', feat.expert ? `Компетентность: ${label(feat.expert)}.` : '', feat.mastery ? `Приём: ${label(feat.mastery[0])}.` : '', feat.resist ? `Сопротивление урону: ${feat.resist.map(label).join(', ')}.` : '',
      feat.id === 'boon-energy-resistance' ? `Сл спасброска ${8 + pb + mod(abilities.constitution)}, урон 2к12${mod(abilities.constitution) ? signed(mod(abilities.constitution)) : ''}.` : ''].filter(Boolean).join(' ');
    push(`Черта: ${item.label}`, `${item.description}${notes ? ` ${notes}` : ''}`);
    const resource = (name, max, rest = 'long-rest', recovery) => resources.push({name, max, rest, classId: feat.classId, ...(recovery ? {recovery} : {})});
    if (feat.id === 'athlete') bonus.climbSpeed = true;
    if (feat.id === 'speedy') bonus.speedBonus += 10;
    if (feat.id === 'chef') resource('Угощения повара', pb);
    if (feat.id === 'mage-slayer') resource('Защищённый разум', 1, 'short-rest');
    if (feat.id === 'ritual-caster') resource('Быстрый ритуал', 1);
    if (feat.id === 'boon-speed') bonus.speedBonus += 30;
    if (feat.id === 'boon-fortitude') bonus.hpFlat += 40;
    if (feat.id === 'boon-fate') resource('Дар судьбы: 2к4', 1, 'short-rest', 'восстанавливается при броске инициативы, после короткого или долгого отдыха');
    if (feat.id === 'boon-recovery') { resource('Последний рубеж', 1); resource('Кости восстановления (к10)', 10); }
    const fixed = own(FEAT_SPELLS, feat.id) || [], source = `Черта: ${item.label}`;
    for (const id of [...fixed, ...(feat.spells || [])]) {
      const spell = SPELLS[id], entry = {id, label: spell.label, level: spell.level, classId: feat.classId, ability: feat.ability, source, limitExempt: true};
      if (!spell.level) spells.push({...entry, status: 'cantrip'});
      else if (feat.id === 'ritual-caster') spells.push({...entry, status: 'feat', usage: ALWAYS});
      else { spells.push({...entry, status: 'feat', usage: 'Всегда подготовлено; раз за долгий отдых без ячейки, а также за счёт ячеек'}); resource(`«${spell.label}» без ячейки (черта)`, 1); }
    }
  }
  // PHB 2024: all full caster levels, half the Paladin and Ranger levels (rounded up), a third of the Fighter and Rogue ones (rounded down).
  function multiclassLevel(casters) {
    const sum = type => casters.reduce((total, x) => total + (x.type === type ? x.level : 0), 0);
    return sum('full') + Math.ceil(sum('half') / 2) + Math.floor(sum('third') / 3);
  }
  function optionLabel(env, cls, cs, total, held, id) {
    const known = label(id);
    if (known !== id) return known;
    let found = id;
    const sub = cs.subclass, k = helpers(env, cls, 2, total, sub, cs.picks, held, {choose: (group, title, options) => { const item = options.find(o => o?.value === id); if (item) found = item.label; }});
    k.styleOptions = () => Object.keys(C.STYLES).map(value => ({value, label: style(value).label}));
    for (let level = 2; level <= cs.level; level++) { k.level = level; CLASSES[cls].choices?.(k); if (level >= 3 && sub) CLASSES[cls].subclasses[sub].choices?.(k); }
    return found;
  }

  // --- Ledger --------------------------------------------------------------------------------------------------
  const groupError = g => `${g.label}: выберите ${g.count} ${g.count === 1 ? 'вариант' : R.ruPlural(g.count, ['различный вариант', 'различных варианта', 'различных вариантов'])}.`;
  const unmetRequirements = (abilities, ids) => ids.flatMap(cls => REQUIREMENTS[cls].filter(any => !any.some(id => Number(abilities[id]) >= 13)).map(any => `${NAMES[cls]}: ${any.map(id => ABILITY_NAMES[id]).join(' или ')} ≥ 13`));
  function step(env, state, p, replay) {
    const fail = (id, message) => ({errors: [{id, field: id, message}], state});
    if (!p || p.version !== 2 || p.from !== state.level || p.to !== state.level + 1 || p.to > MAX_LEVEL || p.to < 2) return fail('level', `Разрешён только следующий уровень, максимум ${MAX_LEVEL}.`);
    if (p.foundation !== foundation(env.c)) return fail('foundation', 'Основные выборы изменились. Сначала явно сбросьте зависимую прокачку.');
    const cls = p.classId;
    if (!isClass(cls) || !isClass(env.c.class)) return fail('classId', 'Выберите допустимый класс.');
    if (!record(p.choices)) return fail('choices', 'Повреждены выборы повышения.');
    const hp = p.hp;
    if (!hp || !['average', 'roll'].includes(hp.mode) || !Number.isInteger(hp.value) || hp.value < 1 || hp.value > die(cls) || (hp.mode === 'average' && hp.value !== average(cls))) return fail('hp', `Укажите среднее класса либо целый результат броска от 1 до ${die(cls)}.`);
    if (!state.classStates[cls]) {
      const unmet = unmetRequirements(at(env, state).abilities, [...Object.keys(state.classStates), cls]);
      if (unmet.length) return fail('classId', unmet.join('; '));
    }
    // A damaged save may hold a one-item list where a single value belongs.
    p = {...p, choices: Object.fromEntries(Object.entries(p.choices).map(([key, value]) => [key, Array.isArray(value) && value.length === 1 ? value[0] : value]))};
    const groups = choiceList(replay ? {...env, replay} : env, state, p), errors = [];
    for (const g of groups) {
      const selected = arr(p.choices[g.id]);
      if (selected.length !== g.count || uniq(selected).length !== selected.length || !selected.every(value => g.options.some(o => o.value === value))) errors.push({id: g.id, field: g.id, message: groupError(g)});
    }
    for (const key of Object.keys(p.choices)) if (!groups.some(g => g.id === key)) errors.push({id: key, field: key, message: `Неизвестный или неактивный выбор: ${key}.`});
    if (errors.length) return {errors, state};
    const next = applyEntry(env, state, p);
    if (!replay) {
      const before = profOf(env, state).errors, conflicts = profOf(env, next).errors.filter(error => !before.some(old => old.id === error.id && old.message === error.message));
      if (conflicts.length) return {errors: conflicts.map(error => ({...error, field: error.id})), state};
    }
    return {errors: [], state: next};
  }
  function replayed(env) {
    const c = env.c, ledger = c.advancement, start = () => firstState(c), warnings = [];
    let state = start(), errors = [];
    if (ledger !== undefined && (!ledger || ledger.version !== 2 || ledger.edition !== '2024' || !Array.isArray(ledger.entries))) return {state, errors: [{id: 'advancement', field: 'advancement', message: 'Повреждён журнал повышения.'}], warnings};
    try {
      for (const entry of ledger?.entries || []) { const result = step(env, state, entry, true); if (result.errors.length) { errors = result.errors; break; } state = result.state; }
    } catch (error) { errors = [{id: 'advancement', field: 'advancement', message: 'Повреждён журнал повышения.'}]; }
    if (!errors.length && c.level !== undefined && c.level !== state.level) errors = [{id: 'level', field: 'level', message: 'Уровень не совпадает с последовательным журналом. Повышение не применяется.'}];
    return {state: errors.length ? start() : state, errors, warnings};
  }
  const inspect = (c, context = {}) => replayed(envOf(c, context));
  const stateFor = (env, previous) => previous?.classStates ? previous : replayed(env).state;

  function getChoices(c, p, context = {}, previous) { const env = envOf(c, context); return choiceList(env, stateFor(env, previous), p); }
  function transition(c, p, context = {}, previous) { const env = envOf(c, context); return step(env, stateFor(env, previous), p, false); }

  // Drops answers that are no longer offered and fills preset ones, until nothing changes.
  function settle(env, state, p) {
    if (!record(p?.choices)) return p;
    let choices = clone(p.choices);
    for (let round = 0; round < 10; round++) {
      const next = {};
      for (const g of choiceList(env, state, {...p, choices})) {
        const had = Object.hasOwn(choices, g.id), old = arr(choices[g.id]), kept = uniq(old).filter(value => g.options.some(o => o.value === value)).slice(0, g.count);
        if (kept.length) next[g.id] = g.count === 1 ? kept[0] : kept;
        else if (had && !old.length) next[g.id] = choices[g.id];
        else if (g.default !== undefined) next[g.id] = clone(g.default);
      }
      const same = Object.keys(next).length === Object.keys(choices).length && Object.keys(next).every(key => JSON.stringify(next[key]) === JSON.stringify(choices[key]));
      choices = next;
      if (same) break;
    }
    return {...p, choices};
  }
  function normalize(c, p, context = {}) {
    const env = envOf(c, context), checked = replayed(env);
    return checked.errors.length || !isClass(p?.classId) ? p && clone(p) : settle(env, checked.state, clone(p));
  }
  function begin(c, context = {}) {
    const env = envOf(c, context), {state, errors} = replayed(env);
    if (errors.length) throw new Error(errors[0].message);
    if (!isClass(c.class)) throw new Error('Выберите допустимый класс.');
    if (state.level >= MAX_LEVEL) throw new Error(`Достигнут предел: ${MAX_LEVEL}-й уровень.`);
    return settle(env, state, {version: 2, classId: c.class, from: state.level, to: state.level + 1, foundation: foundation(c), hp: {mode: 'average', value: average(c.class)}, choices: {}});
  }
  function classOptions(c, context = {}) {
    const env = envOf(c, context), {state} = replayed(env);
    return Object.keys(REQUIREMENTS).map(id => {
      const existing = state.classStates[id], unmet = existing ? [] : unmetRequirements(at(env, state).abilities, [...Object.keys(state.classStates), id]);
      return {value: id, label: NAMES[id], level: existing?.level || 0, nextLevel: (existing?.level || 0) + 1, eligible: !unmet.length, requirements: REQUIREMENTS[id].map(any => `${any.map(a => ABILITY_NAMES[a]).join(' или ')} ≥ 13`).join('; '), unmet, url: CLASSES[id]?.url};
    });
  }
  function selectClass(c, p, classId, context = {}) {
    const env = envOf(c, context), {state} = replayed(env);
    if (!isClass(classId) || (!state.classStates[classId] && unmetRequirements(at(env, state).abilities, [...Object.keys(state.classStates), classId]).length)) throw new Error('Не выполнены требования мультикласса.');
    return settle(env, state, {...p, version: 2, classId, hp: {mode: 'average', value: average(classId)}, choices: {}});
  }
  function commit(c, p, context = {}) {
    const env = envOf(c, context), checked = replayed(env);
    if (checked.errors.length) throw new Error(checked.errors[0].message);
    const result = step(env, checked.state, p, false);
    if (result.errors.length) throw new Error(result.errors[0].message);
    const next = clone(c);
    next.level = result.state.level;
    next.advancement = {version: 2, edition: '2024', entries: clone(result.state.entries)};
    delete next.pendingAdvancement;
    return next;
  }
  function reset(c) { const next = clone(c); delete next.advancement; delete next.pendingAdvancement; next.level = 1; return next; }
  // The true difference of maximum hit points, also for an unfinished draft.
  function hpGain(c, p, context = {}) {
    const env = envOf(c, context), {state} = replayed(env), cls = isClass(p?.classId) ? p.classId : c.class, raw = Number(p?.hp?.value) || 0;
    const next = applyEntry(env, state, {...p, classId: cls, from: state.level, to: state.level + 1, hp: {mode: p?.hp?.mode, value: raw}});
    const hp = s => R.derivedStats(c, s.entries.length ? assemble(env, s, false) : env.base()).hp;
    // With a raised Constitution the bonus also carries the hit points of the earlier levels.
    const gain = hp(next) - hp(state), constitution = mod(at(env, next).abilities.constitution);
    return {die: die(cls), raw: p?.hp?.value, constitution, bonus: gain - Math.max(1, raw + constitution), gain};
  }
  function derive(c, context = {}, base = {}, providedState) {
    const env = envOf(c, context.baseExtras || !Object.keys(base).length ? context : {...context, baseExtras: base});
    const inspected = providedState?.classStates ? {state: providedState, errors: []} : replayed(env), state = inspected.state;
    if (!state.entries.length) return {...clone(base), effectiveLevel: 1, progressionErrors: inspected.errors, classes: isClass(c.class) ? [{id: c.class, label: NAMES[c.class], level: 1}] : []};
    return {...assemble(env, state), progressionErrors: inspected.errors};
  }
  function setSpellNames(names) { for (const [id, spell] of Object.entries(SPELLS)) names[id] = spell.label; }

  return {maxLevel: MAX_LEVEL, asiAt, foundation, upgradeLegacyFoundation, subclass, subclasses, savantSchool, savantSpells, school, spellLevel, spellList: (cls, max, c, state, exact) => exact ? spellList(cls, max).slice() : upTo(cls, max), automaticSpells, getChoices, inspect, transition, begin, selectClass, normalize, classOptions, hpGain, commit, reset, derive, label, setSpellNames};
});
