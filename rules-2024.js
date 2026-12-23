/* PHB 2024 catalogue and derived numbers. Same interface as rules.js, whose proficiency and ability engine it reuses. No DOM or persistent state.
   Facts were checked against the 5etools XPHB data (revision in docs/catalogue-sources/manifest.json); Russian names follow next.dnd.su. */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./rules.js') : root.CharacterRules);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CharacterRules2024 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (base) {
  'use strict';
  const {ABILITIES, SKILLS, SKILL_ABILITIES, ARTISAN_TOOLS, INSTRUMENTS, GAMING_SETS, ARMOR} = base;
  const words = value => value ? value.split(' ') : [];
  const fixed = (type, ids) => words(ids).map(id => ({type, id}));
  const choice = (type, options, count = 1, label) => ({type, options: typeof options === 'string' ? words(options) : options, count, label});
  const TOOLS = Object.fromEntries(Object.entries(base.TOOLS).filter(([id]) => !['land_vehicles', 'water_vehicles'].includes(id)));
  const LANGUAGES = {...base.LANGUAGES, common_sign: 'Общий язык жестов'};
  const STANDARD_LANGUAGES = words('common_sign draconic dwarvish elvish giant gnomish goblin halfling orc');
  const RARE_LANGUAGES = words('abyssal celestial deep_speech druidic infernal primordial sylvan thieves_cant undercommon');
  const WEAPONS = {...base.WEAPONS, handaxe: 'Одноручный топор', hand_crossbow: 'Одноручный арбалет', lance: 'Кавалерийское копьё', war_pick: 'Клевец', musket: 'Мушкет', pistol: 'Пистоль'};
  const LABELS = {...SKILLS, ...TOOLS, ...LANGUAGES, ...WEAPONS, ...ARMOR};
  const allSkills = Object.keys(SKILLS);

  // Species. Ability score increases come from the background; the lineage or legacy is stored in race_sub, like a 2014 subrace.
  const RACES = Object.create(null);
  const species = (id, data) => { RACES[id] = {abilities: {}, speed: 30, size: 'medium', ...data}; };
  species('aasimar', {sizeChoice: true, darkvision: 60, notes: [
    'Небесное сопротивление: сопротивление некротическому урону и урону излучением.',
    'Исцеляющие руки: действием «Магия» коснитесь существа и бросьте столько к4, каков ваш бонус мастерства; оно восстанавливает выпавшую сумму хитов. 1 / долгий отдых.',
    'Несущий свет: вы знаете заговор «Свет», базовая характеристика — Харизма.',
    'Небесное откровение станет доступно на 3-м уровне персонажа.']});
  species('dragonborn', {darkvision: 60, notes: [
    'Наследие драконов определяет тип урона оружия дыхания и сопротивление.',
    'Оружие дыхания: заменяет одну атаку действия «Атака»; конус 15 футов или линия 30 × 5 футов на выбор при каждом применении.',
    'Драконий полёт станет доступен на 5-м уровне персонажа.']});
  species('dwarf', {darkvision: 120, hpBonus: 1, notes: [
    'Дварфийская устойчивость: сопротивление урону ядом и преимущество на спасброски, чтобы избежать состояния «Отравленный» или окончить его.',
    'Дварфийская крепость: +1 к максимуму хитов за каждый уровень.',
    'Знание камня: бонусным действием получите чувство вибрации на 60 футов на 10 минут, пока вы на каменной поверхности или касаетесь её.']});
  species('elf', {darkvision: 60, choices: [choice('skill', 'insight perception survival', 1, 'Обострённые чувства: навык')], notes: [
    'Наследие фей: преимущество на спасброски, чтобы избежать состояния «Очарованный» или окончить его.',
    'Транс: сон не нужен, магия не усыпляет; долгий отдых занимает 4 часа медитации в сознании.'], subraces: {
    drow: {darkvision: 120, notes: ['Род дроу: тёмное зрение 120 футов и заговор «Пляшущие огоньки». На 3-м уровне персонажа — «Огонь фей», на 5-м — «Тьма».']},
    high_elf: {notes: ['Род высших эльфов: заговор «Фокусы»; после долгого отдыха его можно заменить другим заговором волшебника. На 3-м уровне персонажа — «Обнаружение магии», на 5-м — «Туманный шаг».']},
    wood_elf: {speed: 35, notes: ['Род лесных эльфов: скорость 35 футов и заговор «Искусство друидов». На 3-м уровне персонажа — «Скороход», на 5-м — «Бесследное передвижение».']}}});
  species('gnome', {size: 'small', darkvision: 60, notes: ['Гномья хитрость: преимущество на спасброски Интеллекта, Мудрости и Харизмы.'], subraces: {
    'forest-gnome': {notes: ['Род лесных гномов: заговор «Малая иллюзия» и всегда подготовленный «Разговор с животными», который можно сотворять без ячейки столько раз за долгий отдых, каков бонус мастерства.']},
    'rock-gnome': {notes: ['Род скальных гномов: заговоры «Починка» и «Фокусы». За 10 минут сотворения «Фокусов» можно создать крошечное заводное устройство (КД 5, 1 хит) с одним эффектом этого заговора; одновременно до трёх, каждое существует 8 часов.']}}});
  species('goliath', {speed: 35, powerfulBuild: true, notes: [
    'Мощное телосложение: преимущество на проверки характеристик, чтобы окончить состояние «Схваченный»; грузоподъёмность как у существа на размер больше.',
    'Большая форма станет доступна на 5-м уровне персонажа.'], subraces: {
    cloud: {notes: ['Прыжок облака: бонусным действием телепортируйтесь на расстояние до 30 футов в свободное место, которое видите.']},
    fire: {notes: ['Ожог огня: попав броском атаки и нанеся урон, нанесите цели ещё 1к10 урона огнём.']},
    frost: {notes: ['Озноб мороза: попав броском атаки и нанеся урон, нанесите цели ещё 1к6 урона холодом и уменьшите её скорость на 10 футов до начала вашего следующего хода.']},
    hill: {notes: ['Низвержение холма: попав броском атаки по существу размером не больше Большого и нанеся урон, можете сбить его с ног.']},
    stone: {notes: ['Стойкость камня: получив урон, реакцией уменьшите его на 1к12 + модификатор Телосложения.']},
    storm: {notes: ['Гром бури: получив урон от существа в пределах 60 футов, реакцией нанесите ему 1к8 урона звуком.']}}});
  species('halfling', {size: 'small', notes: [
    'Храбрый: преимущество на спасброски, чтобы избежать состояния «Испуганный» или окончить его.',
    'Проворство полуросликов: можно проходить через пространство существ, которые больше вас хотя бы на один размер, но не останавливаться в нём.',
    'Удача: выпавшую на к20 единицу в проверке, спасброске или броске атаки можно перебросить; используется новый результат.',
    'Естественная скрытность: можно прятаться, даже если вас скрывает только существо на размер больше вас.']});
  species('human', {sizeChoice: true, choices: [choice('skill', allSkills, 1, 'Умелый: навык')], notes: [
    'Находчивый: после каждого долгого отдыха вы получаете героическое вдохновение.',
    'Гибкий: вы получаете черту происхождения на выбор, в дополнение к черте предыстории.']});
  species('orc', {darkvision: 120, notes: [
    'Выброс адреналина: бонусным действием совершите Рывок и получите временные хиты, равные бонусу мастерства.',
    'Непоколебимая стойкость: при падении до 0 хитов без мгновенной смерти останьтесь с 1 хитом. 1 / долгий отдых.']});
  species('tiefling', {sizeChoice: true, darkvision: 60, notes: ['Потустороннее присутствие: вы знаете заговор «Чудотворство».'], subraces: {
    abyssal: {notes: ['Наследие Бездны: сопротивление урону ядом и заговор «Ядовитые брызги». На 3-м уровне персонажа — «Луч болезни», на 5-м — «Удержание личности».']},
    chthonic: {notes: ['Хтоническое наследие: сопротивление некротическому урону и заговор «Леденящее прикосновение». На 3-м уровне персонажа — «Псевдожизнь», на 5-м — «Луч слабости».']},
    infernal: {notes: ['Инфернальное наследие: сопротивление урону огнём и заговор «Огненный снаряд». На 3-м уровне персонажа — «Адское возмездие», на 5-м — «Тьма».']}}});

  const CLASSES = Object.create(null);
  function klass(id, hitDie, saves, skills, count, armor, weapons, extra = {}) {
    CLASSES[id] = {hitDie, saves: words(saves), grants: [...fixed('armor', armor), ...fixed('weapon', weapons)], choices: [choice('skill', skills === '*' ? allSkills : skills, count)], ...extra};
  }
  klass('barbarian', 12, 'strength constitution', 'animal_handling athletics intimidation nature perception survival', 2, 'light medium shield', 'simple martial');
  klass('bard', 8, 'dexterity charisma', '*', 3, 'light', 'simple', {toolChoices: [choice('tool', INSTRUMENTS, 3)], spellAbility: 'charisma'});
  klass('cleric', 8, 'wisdom charisma', 'history insight medicine persuasion religion', 2, 'light medium shield', 'simple', {spellAbility: 'wisdom'});
  klass('druid', 8, 'intelligence wisdom', 'arcana animal_handling insight medicine nature perception religion survival', 2, 'light shield', 'simple', {tools: ['herbalism_kit'], languages: ['druidic'], spellAbility: 'wisdom'});
  klass('fighter', 10, 'strength constitution', 'acrobatics animal_handling athletics history insight intimidation persuasion perception survival', 2, 'light medium heavy shield', 'simple martial');
  klass('monk', 8, 'strength dexterity', 'acrobatics athletics history insight religion stealth', 2, '', 'simple scimitar shortsword hand_crossbow', {toolChoices: [choice('tool', [...ARTISAN_TOOLS, ...INSTRUMENTS])]});
  klass('paladin', 10, 'wisdom charisma', 'athletics insight intimidation medicine persuasion religion', 2, 'light medium heavy shield', 'simple martial', {spellAbility: 'charisma'});
  klass('ranger', 10, 'strength dexterity', 'animal_handling athletics insight investigation nature perception stealth survival', 3, 'light medium shield', 'simple martial', {spellAbility: 'wisdom'});
  klass('rogue', 8, 'dexterity intelligence', 'acrobatics athletics deception insight intimidation investigation perception persuasion sleight_of_hand stealth', 4, 'light', 'simple rapier scimitar shortsword whip hand_crossbow', {tools: ['thieves_tools'], languages: ['thieves_cant']});
  klass('sorcerer', 6, 'constitution charisma', 'arcana deception insight intimidation persuasion religion', 2, '', 'simple', {spellAbility: 'charisma'});
  klass('warlock', 8, 'wisdom charisma', 'arcana deception history intimidation investigation nature religion', 2, 'light', 'simple', {spellAbility: 'charisma'});
  klass('wizard', 6, 'intelligence wisdom', 'arcana history insight investigation medicine nature religion', 2, '', 'simple', {spellAbility: 'intelligence'});

  // [abilities, skills, fixed tool or tool list, origin feat, spell list of Magic Initiate]
  const BACKGROUNDS = Object.create(null);
  function background(id, abilities, skills, tool, feat, featList) {
    BACKGROUNDS[id] = {abilities: words(abilities), grants: [...fixed('skill', skills), ...(typeof tool === 'string' ? fixed('tool', tool) : [])], choices: typeof tool === 'string' ? [] : [choice('tool', tool)], feat, ...(featList ? {featList} : {})};
  }
  background('acolyte', 'intelligence wisdom charisma', 'insight religion', 'calligrapher', 'magic-initiate', 'cleric');
  background('artisan', 'strength dexterity intelligence', 'investigation persuasion', ARTISAN_TOOLS, 'crafter');
  background('charlatan', 'dexterity constitution charisma', 'deception sleight_of_hand', 'forgery_kit', 'skilled');
  background('criminal', 'dexterity constitution intelligence', 'sleight_of_hand stealth', 'thieves_tools', 'alert');
  background('entertainer', 'strength dexterity charisma', 'acrobatics performance', INSTRUMENTS, 'musician');
  background('farmer', 'strength constitution wisdom', 'animal_handling nature', 'carpenter', 'tough');
  background('guard', 'strength intelligence wisdom', 'athletics perception', GAMING_SETS, 'alert');
  background('guide', 'dexterity constitution wisdom', 'stealth survival', 'cartographer', 'magic-initiate', 'druid');
  background('hermit', 'constitution wisdom charisma', 'medicine religion', 'herbalism_kit', 'healer');
  background('merchant', 'constitution intelligence charisma', 'animal_handling persuasion', 'navigator', 'lucky');
  background('noble', 'strength intelligence charisma', 'history persuasion', GAMING_SETS, 'skilled');
  background('sage', 'constitution intelligence wisdom', 'arcana history', 'calligrapher', 'magic-initiate', 'wizard');
  background('sailor', 'strength dexterity wisdom', 'acrobatics perception', 'navigator', 'tavern-brawler');
  background('scribe', 'dexterity intelligence wisdom', 'investigation perception', 'calligrapher', 'skilled');
  background('soldier', 'strength dexterity constitution', 'athletics intimidation', GAMING_SETS, 'savage-attacker');
  background('wayfarer', 'dexterity wisdom charisma', 'insight stealth', 'thieves_tools', 'lucky');

  const own = (object, key) => typeof key === 'string' && Object.hasOwn(object, key) ? object[key] : undefined;
  const PLANS = [{id: 'two_one', label: '+2 к одной и +1 к другой', choiceSlots: [2, 1]}, {id: 'three_ones', label: '+1 ко всем трём', choiceSlots: [1, 1, 1]}];
  function abilityProfile(character) {
    const source = own(BACKGROUNDS, character.background);
    return source ? {fixed: {}, plans: PLANS, distinct: true, allowed: source.abilities} : null;
  }
  const BACKGROUND_BONUSES = {missing: {id: 'background', message: 'Выберите предысторию: от неё зависят прибавки к характеристикам.'}, bonuses: 'бонусов предыстории', source: 'выбранной предыстории'};
  const abilityBonuses = (character, extra = {}) => base.abilityBonuses(character, extra, abilityProfile(character));
  const finalAbilities = (character, extra = {}) => base.finalAbilities(character, extra, abilityProfile(character));
  const validateAbilities = (character, extra = {}) => base.validateAbilities(character, extra, abilityProfile(character), BACKGROUND_BONUSES);

  const CATALOG = {RACES, CLASSES, BACKGROUNDS, LABELS, race: 'Вид', subrace: 'Наследие', missingSubrace: 'Выберите наследие.', replaceDuplicates: false, rogueToolExpertise: false};
  const resolveProficiencies = (character, extra = {}) => base.resolveProficiencies(character, extra, CATALOG);
  const getProficiencyPlan = (character, extra = {}) => base.getProficiencyPlan(character, extra, CATALOG);
  function labelFor(type, id) { return ({skill: SKILLS, tool: TOOLS, language: LANGUAGES, weapon: WEAPONS, armor: ARMOR}[type] || LABELS)[id] || id; }
  const proficiencyBonus = level => 2 + Math.floor((Math.max(1, level) - 1) / 4);

  function derivedStats(character, extra = {}) {
    const abilities = finalAbilities(character, extra), modifiers = Object.fromEntries(ABILITIES.map(id => [id, abilities[id] === null ? 0 : Math.floor((abilities[id] - 10) / 2)]));
    const race = own(RACES, character.race) || {}, sub = race.subraces && own(race.subraces, character.race_sub) || {}, raceData = {...race, ...sub};
    const klassData = own(CLASSES, character.class) || {}, proficiencies = resolveProficiencies(character, extra);
    const level = extra.effectiveLevel || 1, bonus = proficiencyBonus(level);
    // The starting class gives its maximum die; every later level adds its own roll, and per-level bonuses apply to each of them.
    const perLevel = (race.hpBonus || 0) + (extra.hpBonus || 0);
    const hp = klassData.hitDie ? (extra.hpContributions || []).reduce((sum, item) => sum + base.levelHp(item.raw, modifiers.constitution, perLevel), base.levelHp(klassData.hitDie, modifiers.constitution, perLevel)) + (extra.hpFlat || 0) : null;
    const worn = extra.armor, shield = !!extra.shield;
    const acOptions = [{label: 'Без доспеха', value: 10 + modifiers.dexterity}];
    const defenses = [extra.unarmoredDefense || character.class].flat();
    if (defenses.includes('barbarian')) acOptions.push({label: 'Защита без доспехов варвара', value: 10 + modifiers.dexterity + modifiers.constitution});
    if (defenses.includes('monk') && !shield) acOptions.push({label: 'Защита без доспехов монаха', value: 10 + modifiers.dexterity + modifiers.wisdom});
    for (const formula of extra.acFormulas || []) if (formula.shield !== false || !shield) acOptions.push({label: formula.label, value: formula.abilities.reduce((sum, id) => sum + modifiers[id], 10)});
    let ac = Math.max(...acOptions.map(option => option.value));
    if (worn) ac = Number(worn.base) + (worn.dexterity === false ? 0 : Math.min(modifiers.dexterity, worn.dexterityCap === undefined ? Infinity : worn.dexterityCap));
    ac += (shield ? 2 : 0) + (extra.acBonus || 0);
    const saves = Object.fromEntries(ABILITIES.map(id => [id, modifiers[id] + (proficiencies.savingThrows.includes(id) ? bonus : 0) + (extra.saveBonus || 0)]));
    const skillBonus = id => (extra.skillBonuses || []).filter(item => item.skill === id).reduce((sum, item) => sum + item.value, 0);
    const untrained = extra.jackOfAllTrades ? Math.floor(bonus / 2) : 0, charisma = id => SKILL_ABILITIES[id] === 'charisma' ? extra.charismaCheckBonus || 0 : 0;
    const skills = Object.fromEntries(allSkills.map(id => [id, modifiers[SKILL_ABILITIES[id]] + (proficiencies.skills.includes(id) ? bonus * (proficiencies.expertise.includes(id) ? 2 : 1) : untrained) + skillBonus(id) + charisma(id)]));
    const speed = Math.max(0, (raceData.speed || 30) + (extra.speedBonus || 0) + (!worn && !shield ? extra.unarmoredSpeedBonus || 0 : 0) - (worn && worn.type === 'heavy' && worn.strength && abilities.strength < worn.strength ? 10 : 0));
    const size = race.sizeChoice && ['small', 'medium'].includes(character.creation_size) ? character.creation_size : race.size || 'medium';
    const spellAbility = extra.spellcasting?.ability || klassData.spellAbility || null;
    // From character levels 3 and 5 the species notes stop announcing what that level brings.
    let notes = [...(race.notes || []), ...(sub.notes || [])];
    if (level >= 3) notes = notes.filter(note => !/станет доступно на 3-м уровне/.test(note)).map(note => note.replace(/На 3-м уровне персонажа — «[^»]+», на 5-м/, 'На 5-м уровне персонажа'));
    if (level >= 5) notes = notes.filter(note => !/станет доступ\S+ на 5-м уровне/.test(note)).map(note => note.replace(/ На 5-м уровне персонажа — «[^»]+»\./, ''));
    return {abilities, modifiers, proficiencies, proficiencyBonus: bonus, level, hitDice: level, hitDicePools: extra.hitDicePools || [{die: klassData.hitDie, count: level}], hitDie: klassData.hitDie || null, hp, maxHp: hp, ac, armorClass: ac, acOptions,
      speed, swim: extra.swimSpeed ? speed : 0, climb: extra.climbSpeed ? speed : 0, fly: 0, darkvision: (raceData.darkvision || 0) + (extra.darkvisionBonus || 0), initiative: modifiers.dexterity + (extra.initiativeProficiency ? bonus : 0) + (extra.initiativeBonus || 0), saves, savingThrows: saves, skills,
      passivePerception: 10 + skills.perception, passiveInvestigation: 10 + skills.investigation, spellAbility, spellSaveDc: spellAbility ? 8 + bonus + modifiers[spellAbility] : null, spellAttack: spellAbility ? bonus + modifiers[spellAbility] : null,
      carryingCapacity: abilities.strength === null ? null : abilities.strength * 15 * (race.powerfulBuild ? 2 : 1), size, notes: [...notes, ...(extra.notes || [])]};
  }
  return {ABILITIES, SKILLS, SKILL_ABILITIES, TOOLS, ARTISAN_TOOLS, INSTRUMENTS, GAMING_SETS, LANGUAGES, STANDARD_LANGUAGES, RARE_LANGUAGES, WEAPONS, ARMOR, LABELS, RACES, CLASSES, BACKGROUNDS, DEFERRED_FIELD_IDS: [], CATALOG,
    abilityProfile, abilityBonuses, finalAbilities, validateAbilities, getProficiencyPlan, resolveProficiencies, derivedStats, proficiencyBonus, levelHp: base.levelHp, optionType: base.optionType, labelFor, ruPlural: base.ruPlural};
});
