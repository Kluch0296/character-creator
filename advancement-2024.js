/* Levelling to character level 3 with multiclassing, D&D 5e 2024 (PHB 2024). Same public interface as levelup-rules.js. Pure functions.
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
  const PREPARED = {bard: [4, 5, 6], cleric: [4, 5, 6], druid: [4, 5, 6], wizard: [4, 5, 6], sorcerer: [2, 4, 6], warlock: [2, 3, 4], paladin: [2, 3, 4], ranger: [2, 3, 4], third: [0, 0, 3]};
  const TIERS = {full: [{1: 2}, {1: 3}, {1: 4, 2: 2}], half: [{1: 2}, {1: 2}, {1: 3}], third: [{}, {}, {1: 2}]};
  const PACT = [{level: 1, count: 1}, {level: 1, count: 2}, {level: 2, count: 2}];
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
  const invocation = id => own(OPTIONS.INVOCATIONS, headOf(id));
  const lessonsOf = list => list.filter(id => invocation(id)?.feat && tailOf(id)).map(tailOf);
  const lessonKey = feat => `lesson_${feat.replaceAll('-', '_')}`;
  const lessonAnswer = (key, feat) => key.startsWith(`creation_${lessonKey(feat)}_`) || key.startsWith(`proficiency:creation:${lessonKey(feat)}-`);

  function subclasses(cls) { return Object.entries(own(CLASSES, cls)?.subclasses || {}).map(([id, s]) => ({id, class: cls, name: s.name, label: s.label, url: s.url, hint: s.hint, source: 'PH24'})); }
  function subclass(c, state = {}) { return subclasses(c?.class).find(s => s.id === state.subclass); }
  function label(id) {
    if (id === 'none') return 'Не заменять';
    if (typeof id !== 'string') return String(id);
    if (id.includes(':') && invocation(id)) return `${invocation(id).label}: ${label(tailOf(id))}`;
    const named = own(SPELLS, id)?.label || own(R.LABELS, id) || own(C.WEAPONS, id)?.label || own(C.FEATS, id)?.label || style(id)?.label || own(OPTIONS.INVOCATIONS, id)?.label || own(OPTIONS.METAMAGIC, id)?.label || own(OPTIONS.MANEUVERS, id)?.label || own(NAMES, id);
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
    const state = {level: 1, entries: [], classStates: {}, feats: {}, lessons: {}};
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
    if (!lessons.length && !Object.keys(state.feats).length) return c;
    const hero = {...c};
    if (lessons.length) hero.creation_lesson_feats = lessons;
    for (const [key, value] of Object.entries({...state.lessons, ...(extra.answers || {})})) if (key.startsWith('creation_lesson_')) hero[key] = value;
    for (const [owner, feat] of Object.entries(state.feats)) { hero[`creation_${owner}_magic_cantrips`] = feat.cantrips; hero[`creation_${owner}_magic_spell`] = feat.spell; }
    return hero;
  }

  // --- Environment and caches ----------------------------------------------------------------------------------
  function envOf(c, context = {}) {
    const env = {c, context, profs: new WeakMap()};
    env.abilities = context.abilities || R.finalAbilities(c, context.baseExtras || {});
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
      pick: id => uniq([...arr(own(picks, id))]), label, choose() {},
      maneuverOptions: () => Object.entries(OPTIONS.MANEUVERS).map(([value, item]) => ({value, label: item.label, description: item.description})), maneuver: id => own(OPTIONS.MANEUVERS, id),
      list: kind => ({skill: () => Object.keys(R.SKILLS), tool: () => Object.keys(R.TOOLS), language: () => [...R.STANDARD_LANGUAGES, ...R.RARE_LANGUAGES].filter(id => id !== 'druidic' && id !== 'thieves_cant'), artisan: () => [...R.ARTISAN_TOOLS], instrument: () => [...R.INSTRUMENTS], standardLanguage: () => [...R.STANDARD_LANGUAGES], classSkill: () => [...R.CLASSES[cls].choices[0].options]})[kind]?.() || [],
      ...extra};
  }
  // Spells a class and its subclass keep prepared (cantrips included) at this class level.
  function granted(env, cls, level, sub, picks, total) {
    const result = [...(C.CASTING[cls]?.[3] || [])], k = helpers(env, cls, level, total, sub, picks, {});
    const add = spells => result.push(...arr(typeof spells === 'function' ? spells(k) : spells));
    if (level >= 2) add(CLASSES[cls].spells);
    const chosen = level >= 3 && own(CLASSES[cls].subclasses, sub);
    if (chosen) add(chosen.spells);
    if (chosen && cls === 'wizard' && sub === 'illusionist') result.push('minor-illusion');
    return spellsOnly(result);
  }
  function automaticSpells(c, state) {
    if (!isClass(c?.class)) return [];
    const cs = state?.classStates?.[c.class];
    return granted(envOf(c, {abilities: c.abilities || {}}), c.class, cs?.level || 1, cs?.subclass, cs?.picks || {}, state?.level || 1);
  }
  const casterType = (cls, level, sub) => own(CASTER, cls) || (level >= 3 && THIRD.includes(sub) ? 'third' : null);
  const maxSpellLevel = (type, level) => (type === 'full' || type === 'pact') && level >= 3 ? 2 : 1;

  // --- Choices -------------------------------------------------------------------------------------------------
  // Cantrips from the species and origin feats: class cantrip groups leave them out, as at creation.
  const knownCantrips = (env, state) => [...C.raceSpells(env.c).map(spell => spell.id), ...Object.values(state.feats).flatMap(feat => feat.cantrips)];
  // Book of Shadows spells must not be prepared already, whatever class, feat or species they come from.
  const preparedAlready = (env, state) => uniq([...C.speciesProgress(heroOf(env.c, state), {abilities: env.abilities}, Math.min(3, state.level + 1)).spells.map(spell => spell.id), ...knownCantrips(env, state), ...Object.values(state.feats).flatMap(feat => arr(feat.spell)), ...Object.entries(state.classStates).flatMap(([id, cs]) => [...cs.cantrips, ...cs.extraCantrips, ...cs.styleCantrips, ...cs.prepared, ...granted(env, id, cs.level, cs.subclass, cs.picks, state.level)])]);
  const heldStyles = state => Object.values(state.classStates).map(cs => cs.style).filter(Boolean);

  function choiceList(env, state, p) {
    const cls = p?.classId, choices = record(p?.choices) ? p.choices : {};
    if (!isClass(cls) || state.level >= 3 || !isClass(env.c.class)) return [];
    const groups = [], option = value => typeof value === 'object' ? value : {value, label: label(value), ...(own(SPELLS, value) ? {level: SPELLS[value].level} : {})};
    // `preset` seeds normalize(): a fixed answer ('none') or the current list filtered by what is still offered.
    const add = (id, title, values, count = 1, section = 'class', description, preset) => {
      const options = values.map(option), size = Math.min(count, options.length);
      if (size < 1) return;
      const group = {id, label: title, count: size, section, options, ...(description ? {description} : {})};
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
    return groups;
  }

  function entryGroups(env, state, cls, choices, add) {
    const prof = profOf(env, state), prefix = `${cls}:`, q = entryCharacter(env.c, cls, choices);
    const entrySkill = ['bard', 'ranger', 'rogue'].includes(cls) ? arr(choices[prefix + 'entry_skill']) : [];
    const weapons = [...prof.weapons, ...(ENTRY[cls].weapon || [])], mastered = Object.values(state.classStates).flatMap(cs => cs.mastery), styles = heldStyles(state);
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
    if (level === 3) add('subclass', 'Подкласс', Object.entries(classData.subclasses).map(([value, s]) => ({value, label: s.label, description: s.hint, url: s.url, source: 'PH24'})), 1);
    const sub = level === 3 ? own(classData.subclasses, choices.subclass) && choices.subclass || null : cs.subclass;
    const picks = {...cs.picks};
    for (const [key, value] of Object.entries(choices)) picks[key] = uniq([...arr(own(cs.picks, key)), ...arr(value)]);
    const always = granted(env, cls, level, sub, picks, total), others = knownCantrips(env, state), styles = heldStyles(state);

    // Fighting styles.
    const styleOption = id => ({value: id, label: style(id).label, description: style(id).description});
    if ((cls === 'paladin' || cls === 'ranger') && level === 2) add('style', 'Боевой стиль', [...Object.keys(C.STYLES), ...Object.keys(OPTIONS.STYLES_EXTRA).filter(id => OPTIONS.STYLES_EXTRA[id].class === cls)].filter(id => !styles.includes(id)).map(styleOption), 1);
    if (cls === 'fighter') replacement('style_change', 'Замена боевого стиля', Object.keys(C.STYLES).filter(id => !styles.includes(id)).map(styleOption), 'class');
    const warrior = own(OPTIONS.STYLES_EXTRA, level === 2 && choices.style ? choices.style : cs.style);
    if (warrior && !cs.styleCantrips.length) add('style_cantrips', `${warrior.label}: два заговора`, spellList(warrior.list, 0).filter(id => !others.includes(id)), 2, 'spells');
    else if (warrior) {
      replacement('style_cantrip_remove', `${warrior.label}: заменить заговор`, cs.styleCantrips, 'spells');
      if (removed('style_cantrip_remove')) add('style_cantrip_add', `${warrior.label}: новый заговор`, spellList(warrior.list, 0).filter(id => !others.includes(id) && !cs.styleCantrips.includes(id)), 1, 'spells');
    }

    const type = casterType(cls, level, sub), target = type ? PREPARED[type === 'third' ? 'third' : cls][level - 1] : 0, max = maxSpellLevel(type, level);
    const list = type === 'third' ? 'wizard' : cls, current = cs.prepared.filter(id => !always.includes(id));
    const gone = removed('cantrip_remove'), cantrips = type === 'third' && !cs.cantrips.length ? arr(choices.third_cantrips) : uniq([...swap(cs.cantrips, gone, []), ...arr(choices.cantrip_add)]);

    if (cls === 'warlock') invocationGroups(env, state, cs, level, choices, cantrips, always, current, add, replacement, removed);

    // Cantrips.
    if (CANTRIP_SWAP.includes(cls) && cs.cantrips.length) {
      const bound = finalInvocations(cs, choices).filter(id => invocation(id)?.cantrip).map(tailOf);
      replacement('cantrip_remove', 'Замена заговора', cs.cantrips.filter(id => !bound.includes(id)), 'spells');
      if (gone) add('cantrip_add', 'Новый заговор', spellList(list, 0).filter(id => !cs.cantrips.includes(id) && !others.includes(id) && !always.includes(id) && !cs.tome.includes(id)), 1, 'spells');
    }

    if (cls === 'sorcerer') {
      const meta = id => ({value: id, label: OPTIONS.METAMAGIC[id].label, description: `${OPTIONS.METAMAGIC[id].description} (Стоимость: ${OPTIONS.METAMAGIC[id].cost} оч.)`});
      const free = Object.keys(OPTIONS.METAMAGIC).filter(id => !cs.metamagic.includes(id));
      if (level === 2) add('metamagic', 'Метамагия: два варианта', free.map(meta), 2);
      else {
        replacement('metamagic_remove', 'Замена метамагии', cs.metamagic.map(meta), 'class');
        if (removed('metamagic_remove')) add('metamagic_add', 'Новый вариант метамагии', free.map(meta), 1);
      }
    }

    // Spells.
    if (type === 'third') {
      const free = cls === 'rogue' ? ['mage-hand'] : [];
      add('third_cantrips', 'Заговоры волшебника', spellList('wizard', 0).filter(id => !others.includes(id) && !free.includes(id)), 2, 'spells');
      add('prepared', 'Подготовленные заклинания 1-го круга', spellList('wizard', 1).filter(id => !always.includes(id)), target, 'spells');
    } else if (type && cls === 'wizard') {
      const savant = level === 3 && own(SAVANT, sub);
      if (savant) add('savant_spells', 'Два заклинания школы подкласса в книгу', upTo('wizard', max).filter(id => SPELLS[id].school === savant && !cs.book.includes(id) && !arr(choices.book_add).includes(id)), 2, 'spells');
      add('book_add', 'Новые заклинания в книге', upTo('wizard', max).filter(id => !cs.book.includes(id) && !arr(choices.savant_spells).includes(id)), 2, 'spells');
      add('prepared', 'Подготовленные заклинания', uniq([...cs.book, ...arr(choices.book_add), ...arr(choices.savant_spells)]).filter(id => !always.includes(id)), target, 'spells', 'Выбираются из книги заклинаний.', current);
    } else if (type && !LEARNERS.includes(cls)) {
      add('prepared', 'Подготовленные заклинания', upTo(list, max).filter(id => !always.includes(id)), target, 'spells', cls === 'paladin' || cls === 'ranger' ? 'За долгий отдых можно заменить одно заклинание.' : undefined, current);
    } else if (type) {
      const free = upTo(list, max).filter(id => !current.includes(id) && !always.includes(id));
      add('learn', 'Новые подготовленные заклинания', free.filter(id => id !== choices.spell_add), target - current.length, 'spells');
      replacement('spell_remove', 'Замена подготовленного заклинания', current, 'spells');
      if (removed('spell_remove')) add('spell_add', 'Новое заклинание взамен', free.filter(id => !arr(choices.learn).includes(id)), 1, 'spells');
    }

    // A class cantrip that the subclass now grants frees its place; the Illusionist also replaces one known from elsewhere.
    const bonus = always.filter(id => SPELLS[id].level === 0);
    const taken = sub === 'illusionist' ? [...cantrips, ...others] : cantrips;
    const doubled = level === 3 && type !== 'third' ? bonus.filter(id => taken.includes(id)) : [];
    if (doubled.length) add(cls === 'wizard' ? 'illusion_cantrip' : 'bonus_cantrip', `Другой заговор вместо уже известного (${doubled.map(spellName).join(', ')})`, spellList(cls, 0).filter(id => !taken.includes(id) && !bonus.includes(id) && !others.includes(id) && !cs.tome.includes(id) && !arr(choices.tome_cantrips).includes(id)), doubled.length, 'spells');

    // Choices of the class and subclass themselves.
    const k = helpers(env, cls, level, total, sub, picks, prof, {equipment: equipmentOf(env), choose: (id, title, options, count = 1, extra = {}) => add(id, title, options, count, extra.section || 'class', extra.description)});
    classData.choices?.(k);
    if (level === 3 && sub) classData.subclasses[sub].choices?.(k);
  }
  function equipmentOf(env) { const base = env.base(); return {armor: base.armor || null, shield: !!base.shield}; }

  const finalInvocations = (cs, choices) => [...swap(cs.invocations, choices.invocation_remove, choices.invocation_add), ...arr(choices.invocations)];
  function invocationGroups(env, state, cs, level, choices, cantrips, always, prepared, add, replacement, removed) {
    const gone = removed('invocation_remove'), kept = cs.invocations.filter(id => id !== gone), tomeKept = kept.includes('pact-of-the-tome');
    const gained = [...arr(choices.invocations), ...(gone ? arr(choices.invocation_add) : [])];
    const known = uniq([...cantrips, ...(tomeKept ? cs.tome : gained.includes('pact-of-the-tome') ? arr(choices.tome_cantrips) : [])]);
    const feats = C.lessonFeats(heroOf(env.c, state));
    const options = [];
    for (const [id, item] of Object.entries(OPTIONS.INVOCATIONS)) {
      if (item.level > level) continue;
      const entry = (value, title) => options.push({value, label: title, description: item.description});
      if (item.cantrip) for (const spell of known) {
        if (!own(SPELLS, spell) || (item.cantrip === 'attack' ? !ATTACK_CANTRIPS.includes(spell) : SPELLS[spell].kind !== 'damage' && spell !== 'true-strike')) continue;
        if (item.minRange && !(parseFloat(SPELLS[spell].range) >= item.minRange)) continue;
        entry(`${id}:${spell}`, `${item.label}: ${spellName(spell)}`);
      } else if (item.feat) for (const feat of feats) entry(`${id}:${feat}`, `${item.label}: ${C.FEATS[feat].label}`);
      else entry(id, item.label);
    }
    const free = options.filter(o => !cs.invocations.includes(o.value));
    if (level === 2) add('invocations', 'Новые таинственные воззвания', free.filter(o => o.value !== choices.invocation_add), 2);
    // The Book of Shadows cannot be given up while another invocation is bound to one of its cantrips.
    const needsTome = cs.invocations.some(id => invocation(id)?.cantrip && !cs.cantrips.includes(tailOf(id)) && cs.tome.includes(tailOf(id)));
    replacement('invocation_remove', 'Замена воззвания', cs.invocations.filter(id => !(needsTome && id === 'pact-of-the-tome')).map(id => ({value: id, label: label(id), description: invocation(id)?.description})), 'class');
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
    const prof = profOf(env, state), held = [...prof.skills, ...prof.tools], chosen = [];
    for (const slot of C.derive(hero, {abilities: env.abilities, omitClass: true}).proficiencySlots) {
      const id = `proficiency:${slot.id}`;
      if (!isFresh(id)) continue;
      add(id, slot.label, slot.options.filter(value => !held.includes(value) && !chosen.includes(value)), 1, 'proficiencies');
      chosen.push(...arr(choices[id]));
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
    let cs = next.classStates[cls];
    if (!cs) {
      cs = next.classStates[cls] = classState(entryCharacter(env.c, cls, ch));
      cs.onboarding = Object.fromEntries(Object.entries(ch).filter(([key]) => key.startsWith(cls + ':')).map(([key, value]) => [key.slice(cls.length + 1), clone(value)]));
    } else {
      cs.level++;
      Object.assign(cs.choices, clone(ch));
      for (const [key, value] of Object.entries(ch)) cs.picks[key] = uniq([...arr(own(cs.picks, key)), ...arr(value)]);
      if (own(CLASSES[cls].subclasses, ch.subclass)) cs.subclass = ch.subclass;
      if (ch.style) cs.style = arr(ch.style)[0];
      if (ch.style_change && ch.style_change !== 'none') cs.style = ch.style_change;
      if (ch.style_cantrips) cs.styleCantrips = arr(ch.style_cantrips);
      cs.styleCantrips = swap(cs.styleCantrips, ch.style_cantrip_remove, ch.style_cantrip_add);
      if (cls === 'warlock') applyInvocations(next, cs, ch);
      if (ch.third_cantrips) cs.cantrips = arr(ch.third_cantrips);
      cs.cantrips = swap(cs.cantrips, ch.cantrip_remove, ch.cantrip_add);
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
    const {c, abilities} = env, total = state.level, pb = R.proficiencyBonus(total), m = id => mod(abilities[id]);
    const hero = heroOf(c, state), e = C.derive(hero, {abilities, omitClass: true});
    const features = e.features.map(f => ({...f, source: 'PH24', level: 1})), resources = e.resources.slice(), spells = e.spells.slice();
    const slots = e.proficiencySlots.slice(), grants = [], choices = {}, expertise = [], acFormulas = [], unarmed = [], rows = [], weaponNotes = [], skillBonuses = e.skillBonuses.slice();
    const bonus = {hpFlat: 0, speedBonus: 0, unarmoredSpeedBonus: 0, initiativeBonus: 0, darkvisionBonus: 0, climbSpeed: false, jackOfAllTrades: false, charismaCheckBonus: 0};
    for (const [key, value] of Object.entries(state.lessons)) if (key.startsWith('proficiency:')) choices[key.slice(12)] = arr(value)[0];
    const parts = Object.entries(state.classStates).map(([cls, cs]) => {
      const primary = cls === c.class, source = NAMES[cls];
      const x = C.classExtras(cls === 'fighter' && cs.style ? {...cs.character, creation_style: cs.style} : cs.character, {abilities});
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
    const held = R.resolveProficiencies(c, {...e, fixedProficiencies: [...e.fixedProficiencies, ...grants], proficiencySlots: slots, progressionProficiencyChoices: choices, fixedExpertise: expertise});
    for (const part of parts) {
      const {cls, cs} = part, level = cs.level;
      const put = (list, entry) => { const index = list.findIndex(item => item.name === entry.name); if (index < 0) list.push(entry); else list[index] = entry; };
      const feature = (name, description, at = level) => put(part.features, {name, description, level: at});
      if (level >= 2) {
        const k = helpers(env, cls, level, total, cs.subclass, cs.picks, held, {
          equipment: {armor, shield}, feature, resource: (name, max, rest = 'long-rest', recovery) => put(part.resources, {name, max, rest, ...(recovery ? {recovery} : {})}),
          drop: name => { part.features = part.features.filter(f => f.name !== name); part.resources = part.resources.filter(r => r.name !== name); },
          grant: (type, id) => grants.push({type, id, source: part.source}), expert: ids => expertise.push(...arr(ids)),
          spell: (id, info = {}) => part.extraSpells.push({id, ...info}), acFormula: (title, list, info = {}) => acFormulas.push({label: title, abilities: list, shield: info.shield !== false}),
          hp: n => { bonus.hpFlat += n; }, speed: n => { bonus.speedBonus += n; }, unarmoredSpeed: n => { bonus.unarmoredSpeedBonus += n; }, initiative: n => { bonus.initiativeBonus += n; }, darkvision: n => { bonus.darkvisionBonus += n; },
          climb: () => { bonus.climbSpeed = true; }, jack: () => { bonus.jackOfAllTrades = true; }, charismaCheck: n => { bonus.charismaCheckBonus += n; },
          unarmed: info => unarmed.push(info), attack: info => rows.push(info), weaponNote: (filter, text) => weaponNotes.push({filter, text}),
          // Option labels of the class's own choices are needed by k.label.
          label: id => optionLabel(env, cls, cs, total, held, id)});
        CLASSES[cls].apply?.(k);
        if (level >= 3 && cs.subclass) CLASSES[cls].subclasses[cs.subclass].apply?.(k);
      }
      if (cs.style && cls !== 'fighter') feature(`Боевой стиль: ${style(cs.style).label}`, style(cs.style).description, 2);
      for (const id of cs.invocations) {
        const item = invocation(id);
        if (!item) continue;
        const note = tailOf(id) ? ` ${item.feat ? 'Черта' : 'Заговор'}: «${label(tailOf(id))}».` : '';
        part.features.push({name: `Воззвание: ${item.label}`, description: item.description + note, level: 1});
      }
      for (const id of cs.metamagic) feature(`Метамагия: ${OPTIONS.METAMAGIC[id].label}`, `${OPTIONS.METAMAGIC[id].description} Стоимость: ${OPTIONS.METAMAGIC[id].cost} ${R.ruPlural(OPTIONS.METAMAGIC[id].cost, ['очко', 'очка', 'очков'])} чародейства.`, 2);
      for (const f of part.features) features.push({...f, source: 'PH24', classId: cls, sourceClass: part.source});
      for (const r of part.resources) resources.push({...r, classId: cls});
    }

    const species = C.speciesProgress(hero, {abilities}, total);
    features.push(...species.features.map(f => ({source: 'PH24', level: 3, ...f})));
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
      for (const {id, usage, ability: by, status, slotless} of extraSpells) {
        const known = list.find(spell => spell.id === id && spell.usage?.startsWith(ALWAYS));
        if (known) { if (usage) known.usage = `${known.usage}. ${usage}`; if (by) known.ability = by; }
        else push(id, {ability: by || ability || 'wisdom', status: status || 'feature', limitExempt: true, ...(usage ? {usage} : {}), ...(slotless ? {slotless} : {})});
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
    e.features = [...new Map(features.map(f => [f.name + '\n' + f.description, f])).values()];
    const pool = new Map();
    for (const r of resources) if (!pool.has(r.name) || pool.get(r.name).max < r.max) pool.set(r.name, r);
    e.resources = [...pool.values()];
    e.spells = [...new Map(spells.map(s => [[s.id, s.classId, s.source, s.status, s.ability].join('|'), s])).values()];
    e.skillBonuses = skillBonuses;
    Object.assign(e, bonus);
    const styles = heldStyles(state);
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
    const mastered = uniq(Object.values(state.classStates).flatMap(cs => cs.mastery));
    // Every class adds its own kinds; the creation choice alone lists the first class only.
    e.weaponMastery = mastered.map(id => C.WEAPONS[id]?.label).filter(Boolean);
    if (!full) return e;

    const casters = byClass.filter(x => x.type !== 'pact'), pact = byClass.find(x => x.type === 'pact')?.pactSlots;
    let tiers = casters[0]?.slotTiers;
    if (casters.length > 1) tiers = {...TIERS.full[Math.min(3, multiclassLevel(casters)) - 1]};
    e.spellcastingByClass = byClass.map(({type, ...entry}) => entry);
    e.spellcasting = byClass.length ? {...e.spellcastingByClass[0], ...(tiers ? {slotTiers: tiers} : {}), ...(pact ? {pactSlots: pact} : {}), slots: tiers ? tiers[1] : pact.count, slotLevel: tiers ? 1 : pact.level, slotRecovery: tiers ? 'long-rest' : 'short-rest'} : null;

    const warlock = state.classStates.warlock, invocations = warlock?.invocations || [];
    const bound = id => invocations.filter(value => headOf(value) === id && tailOf(value)).map(tailOf);
    const prof = R.resolveProficiencies(c, e);
    e.attacks = C.buildAttacks({abilities, proficiencyBonus: pb, equipment: e.equipment, armor, shield, weapons: prof.weapons, styles: uniq(styles), mastered,
      martialArts: !!state.classStates.monk, feats: C.originFeats(hero).map(feat => feat.id), pactWeapon: invocations.includes('pact-of-the-blade') ? warlock.pact : null,
      spells: e.spells.filter(s => s.ability).map(({id, label: title, ability}) => ({id, label: title, ability})), unarmed, boundCantrips: {agonizing: bound('agonizing-blast'), repelling: bound('repelling-blast'), spear: bound('eldritch-spear')}, warlockLevel: warlock?.level, distinct: true});
    for (const info of rows) {
      const value = m(info.ability);
      e.attacks.push({group: 'natural', properties: [], notes: [], ...info, proficient: true, attackBonus: pb + value, damageBonus: value, damage: `${info.damage}${signed(value)}`});
    }
    for (const {filter, text} of weaponNotes) for (const row of e.attacks) if (filter(row)) row.notes = uniq([...(row.notes || []), text]);
    return e;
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
    for (let level = 2; level <= cs.level; level++) { k.level = level; CLASSES[cls].choices?.(k); if (level === 3 && sub) CLASSES[cls].subclasses[sub].choices?.(k); }
    return found;
  }

  // --- Ledger --------------------------------------------------------------------------------------------------
  const groupError = g => `${g.label}: выберите ${g.count} ${g.count === 1 ? 'вариант' : R.ruPlural(g.count, ['различный вариант', 'различных варианта', 'различных вариантов'])}.`;
  const unmetRequirements = (abilities, ids) => ids.flatMap(cls => REQUIREMENTS[cls].filter(any => !any.some(id => Number(abilities[id]) >= 13)).map(any => `${NAMES[cls]}: ${any.map(id => ABILITY_NAMES[id]).join(' или ')} ≥ 13`));
  function step(env, state, p, replay) {
    const fail = (id, message) => ({errors: [{id, field: id, message}], state});
    if (!p || p.version !== 2 || p.from !== state.level || p.to !== state.level + 1 || p.to > 3 || p.to < 2) return fail('level', 'Разрешён только следующий уровень, максимум 3.');
    if (p.foundation !== foundation(env.c)) return fail('foundation', 'Основные выборы изменились. Сначала явно сбросьте зависимую прокачку.');
    const cls = p.classId;
    if (!isClass(cls) || !isClass(env.c.class)) return fail('classId', 'Выберите допустимый класс.');
    if (!record(p.choices)) return fail('choices', 'Повреждены выборы повышения.');
    const hp = p.hp;
    if (!hp || !['average', 'roll'].includes(hp.mode) || !Number.isInteger(hp.value) || hp.value < 1 || hp.value > die(cls) || (hp.mode === 'average' && hp.value !== average(cls))) return fail('hp', `Укажите среднее класса либо целый результат броска от 1 до ${die(cls)}.`);
    if (!state.classStates[cls]) {
      const unmet = unmetRequirements(env.abilities, [...Object.keys(state.classStates), cls]);
      if (unmet.length) return fail('classId', unmet.join('; '));
    }
    // A damaged save may hold a one-item list where a single value belongs.
    p = {...p, choices: Object.fromEntries(Object.entries(p.choices).map(([key, value]) => [key, Array.isArray(value) && value.length === 1 ? value[0] : value]))};
    const groups = choiceList(env, state, p), errors = [];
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
    if (state.level >= 3) throw new Error('Достигнут предел: 3-й уровень.');
    return settle(env, state, {version: 2, classId: c.class, from: state.level, to: state.level + 1, foundation: foundation(c), hp: {mode: 'average', value: average(c.class)}, choices: {}});
  }
  function classOptions(c, context = {}) {
    const env = envOf(c, context), {state} = replayed(env);
    return Object.keys(REQUIREMENTS).map(id => {
      const existing = state.classStates[id], unmet = existing ? [] : unmetRequirements(env.abilities, [...Object.keys(state.classStates), id]);
      return {value: id, label: NAMES[id], level: existing?.level || 0, nextLevel: (existing?.level || 0) + 1, eligible: !unmet.length, requirements: REQUIREMENTS[id].map(any => `${any.map(a => ABILITY_NAMES[a]).join(' или ')} ≥ 13`).join('; '), unmet, url: CLASSES[id]?.url};
    });
  }
  function selectClass(c, p, classId, context = {}) {
    const env = envOf(c, context), {state} = replayed(env);
    if (!isClass(classId) || (!state.classStates[classId] && unmetRequirements(env.abilities, [...Object.keys(state.classStates), classId]).length)) throw new Error('Не выполнены требования мультикласса.');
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
    const gain = hp(next) - hp(state), constitution = mod(R.finalAbilities(c, env.base()).constitution);
    return {die: die(cls), raw: p?.hp?.value, constitution, bonus: gain - Math.max(1, raw + constitution), gain};
  }
  function derive(c, context = {}, base = {}, providedState) {
    const env = envOf(c, context.baseExtras || !Object.keys(base).length ? context : {...context, baseExtras: base});
    const inspected = providedState?.classStates ? {state: providedState, errors: []} : replayed(env), state = inspected.state;
    if (!state.entries.length) return {...clone(base), effectiveLevel: 1, progressionErrors: inspected.errors, classes: isClass(c.class) ? [{id: c.class, label: NAMES[c.class], level: 1}] : []};
    return {...assemble(env, state), progressionErrors: inspected.errors};
  }
  function setSpellNames(names) { for (const [id, spell] of Object.entries(SPELLS)) names[id] = spell.label; }

  return {foundation, upgradeLegacyFoundation, subclass, subclasses, spellList: (cls, max, c, state, exact) => exact ? spellList(cls, max).slice() : upTo(cls, max), automaticSpells, getChoices, inspect, transition, begin, selectClass, normalize, classOptions, hpGain, commit, reset, derive, label, setSpellNames};
});
