/* Level-one character creation, D&D 5e 2024 (PHB 2024). Same interface as creation-options.js. No DOM or persistent state.
   Class and character parts are separate functions so that a later multiclass step can ask for a class alone (classChoices/classExtras). */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./rules-2024.js'), require('./spells-2024.js')) : factory(root.CharacterRules2024, root.SpellInfo2024);
  if (node) module.exports = api;
  else root.CreationOptions2024 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (rules, spellInfo) {
  'use strict';
  const words = value => value ? value.split(' ') : [];
  const unique = list => [...new Set(list)];
  const values = value => Array.isArray(value) ? value : value ? [value] : [];
  const mod = score => Math.floor((Number(score || 10) - 10) / 2);
  const signed = value => `${value >= 0 ? '+' : ''}${value}`;
  const own = (object, key) => typeof key === 'string' && Object.hasOwn(object, key) ? object[key] : undefined;
  const ABILITIES = {strength: 'Сила', dexterity: 'Ловкость', constitution: 'Телосложение', intelligence: 'Интеллект', wisdom: 'Мудрость', charisma: 'Харизма'};
  const SHORT = {strength: 'СИЛ', dexterity: 'ЛОВ', constitution: 'ТЕЛ', intelligence: 'ИНТ', wisdom: 'МДР', charisma: 'ХАР'};
  const MENTAL = ['intelligence', 'wisdom', 'charisma'];
  const CLASSES = {barbarian: 'Варвар', bard: 'Бард', cleric: 'Жрец', druid: 'Друид', fighter: 'Воин', monk: 'Монах', paladin: 'Паладин', ranger: 'Следопыт', rogue: 'Плут', sorcerer: 'Чародей', warlock: 'Колдун', wizard: 'Волшебник'};
  // [ability, cantrips, prepared spells, always prepared spells]; Wizard's Order and similar bonuses are added in castingOf.
  const CASTING = {bard: ['charisma', 2, 4], cleric: ['wisdom', 3, 4], druid: ['wisdom', 2, 4, ['speak-with-animals']], paladin: ['charisma', 0, 2], ranger: ['wisdom', 0, 2, ['hunters-mark']], sorcerer: ['charisma', 4, 2], warlock: ['charisma', 2, 2], wizard: ['intelligence', 3, 4]};
  const {SPELLS, LISTS} = spellInfo;
  const SPELL_NAMES = Object.fromEntries(Object.values(SPELLS).map(spell => [spell.id, spell.label]));
  const spellList = (list, level) => own(LISTS, list)?.[level] || [];
  const spellsOfLevel = level => Object.values(SPELLS).filter(spell => spell.level === level);

  const DAMAGE_TEXT = {acid: 'кислотой', cold: 'холодом', fire: 'огнём', force: 'силовым полем', lightning: 'электричеством', necrotic: 'некротической энергией', piercing: 'колющим уроном', poison: 'ядом', psychic: 'психической энергией', radiant: 'излучением', thunder: 'звуком', chosen: 'выбранного типа'};
  // [r — ranged, m — melee spell attack, or the ability of the saving throw; damage; type; note]
  const CANTRIP_ATTACKS = {
    'acid-splash': ['dexterity', '1d6', 'acid', 'Сфера радиусом 5 футов в пределах 60 футов.'],
    'chill-touch': ['m', '1d10', 'necrotic', 'Цель не восстанавливает хиты до конца вашего следующего хода.'],
    'eldritch-blast': ['r', '1d10', 'force', 'Дистанция 120 футов.'], 'fire-bolt': ['r', '1d10', 'fire', 'Дистанция 120 футов.'],
    'mind-sliver': ['intelligence', '1d6', 'psychic', 'Дистанция 60 футов; −1к4 к следующему спасброску цели.'],
    'poison-spray': ['r', '1d12', 'poison', 'Дистанция 30 футов.'], 'produce-flame': ['r', '1d8', 'fire', 'Бросок пламени на 60 футов.'],
    'ray-of-frost': ['r', '1d8', 'cold', 'Дистанция 60 футов; скорость цели −10 футов.'],
    'sacred-flame': ['dexterity', '1d8', 'radiant', 'Дистанция 60 футов; укрытие на три четверти и половину не помогает.'],
    'shocking-grasp': ['m', '1d8', 'lightning', 'Цель не может совершать провоцированные атаки до начала своего следующего хода.'],
    'sorcerous-burst': ['r', '1d8', 'chosen', 'Дистанция 120 футов; тип на выбор: кислота, холод, огонь, электричество, яд, психический или звук.'],
    'starry-wisp': ['r', '1d8', 'radiant', 'Дистанция 60 футов.'], 'thorn-whip': ['m', '1d6', 'piercing', 'Дистанция 30 футов; подтягивает цель до 10 футов.'],
    thunderclap: ['constitution', '1d6', 'thunder', 'Все существа в пределах 5 футов.'], 'toll-the-dead': ['wisdom', '1d8', 'necrotic', 'Дистанция 60 футов; 1к12, если у цели не все хиты.'],
    'vicious-mockery': ['wisdom', '1d6', 'psychic', 'Дистанция 60 футов; помеха на следующую атаку цели.'], 'word-of-radiance': ['constitution', '1d6', 'radiant', 'Выбранные существа в пределах 5 футов.']
  };

  const MASTERIES = {
    cleave: ['Прорубающее', 'при попадании атакуйте этим оружием второе существо в 5 футах от первого; к урону не добавляется положительный модификатор. Раз в ход.'],
    graze: ['Секущее', 'при промахе цель получает урон, равный модификатору характеристики атаки.'],
    nick: ['Быстрое', 'дополнительная атака второй рукой лёгким оружием входит в действие «Атака», а не тратит бонусное действие. Раз в ход.'],
    push: ['Отталкивающее', 'при попадании оттолкните цель размером не больше Большого на 10 футов.'],
    sap: ['Ослабляющее', 'при попадании цель с помехой совершает следующую атаку до начала вашего следующего хода.'],
    slow: ['Замедляющее', 'при попадании с уроном скорость цели уменьшается на 10 футов до начала вашего следующего хода.'],
    topple: ['Опрокидывающее', 'при попадании цель совершает спасбросок Телосложения или падает ничком.'],
    vex: ['Отвлекающее', 'при попадании с уроном следующая ваша атака по этой цели до конца вашего следующего хода — с преимуществом.']
  };
  const WEAPONS = Object.create(null);
  for (const [group, rows] of Object.entries({
    simple: `club 1d4 bludgeoning slow light|dagger 1d4 piercing nick finesse light thrown|greatclub 1d8 bludgeoning push two-handed|handaxe 1d6 slashing vex light thrown|javelin 1d6 piercing slow thrown|light-hammer 1d4 bludgeoning nick light thrown|mace 1d6 bludgeoning sap|quarterstaff 1d6/1d8 bludgeoning topple versatile|sickle 1d4 slashing nick light|spear 1d6/1d8 piercing sap thrown versatile|dart 1d4 piercing vex ranged finesse thrown|light-crossbow 1d8 piercing slow ranged ammunition loading two-handed|shortbow 1d6 piercing vex ranged ammunition two-handed|sling 1d4 bludgeoning slow ranged ammunition`,
    martial: `battleaxe 1d8/1d10 slashing topple versatile|flail 1d8 bludgeoning sap|glaive 1d10 slashing graze heavy reach two-handed|greataxe 1d12 slashing cleave heavy two-handed|greatsword 2d6 slashing graze heavy two-handed|halberd 1d10 slashing cleave heavy reach two-handed|lance 1d10 piercing topple heavy reach two-handed|longsword 1d8/1d10 slashing sap versatile|maul 2d6 bludgeoning topple heavy two-handed|morningstar 1d8 piercing sap|pike 1d10 piercing push heavy reach two-handed|rapier 1d8 piercing vex finesse|scimitar 1d6 slashing nick finesse light|shortsword 1d6 piercing vex finesse light|trident 1d8/1d10 piercing topple thrown versatile|warhammer 1d8/1d10 bludgeoning push versatile|war-pick 1d8/1d10 piercing sap versatile|whip 1d4 slashing slow finesse reach|blowgun 1 piercing vex ranged ammunition loading|hand-crossbow 1d6 piercing vex ranged ammunition light loading|heavy-crossbow 1d10 piercing push ranged ammunition heavy loading two-handed|longbow 1d8 piercing slow ranged ammunition heavy two-handed|musket 1d12 piercing slow ranged ammunition loading two-handed|pistol 1d10 piercing vex ranged ammunition loading`
  })) for (const row of rows.split('|')) {
    const [id, dice, type, mastery, ...properties] = row.split(' '), [damage, versatile] = dice.split('/');
    WEAPONS[id] = {id, label: rules.WEAPONS[id.replaceAll('-', '_')], damage, ...(versatile ? {versatile} : {}), type, group, properties, mastery};
  }
  const has = (weapon, property) => weapon.properties.includes(property);
  const ARMOR = {
    none: {label: 'Без доспеха', base: 10, dex: Infinity}, leather: {label: 'Кожаный доспех', base: 11, dex: Infinity, type: 'light'},
    'studded-leather': {label: 'Проклёпанный кожаный доспех', base: 12, dex: Infinity, type: 'light'}, 'chain-shirt': {label: 'Кольчужная рубаха', base: 13, dex: 2, type: 'medium'},
    'chain-mail': {label: 'Кольчуга', base: 16, dex: 0, type: 'heavy', strength: 13, stealthDisadvantage: true}
  };
  const ITEMS = {
    ...rules.TOOLS, ...Object.fromEntries(Object.values(WEAPONS).map(weapon => [weapon.id, weapon.label])), ...Object.fromEntries(Object.entries(ARMOR).map(([id, armor]) => [id, armor.label])),
    shield: 'Щит', arrows: 'Стрелы', bolts: 'Арбалетные болты', quiver: 'Колчан', 'explorer-pack': 'Набор путешественника', 'dungeoneer-pack': 'Набор исследователя подземелий', 'burglar-pack': 'Набор взломщика', 'priest-pack': 'Набор священника', 'scholar-pack': 'Набор учёного', 'entertainer-pack': 'Набор артиста',
    'holy-symbol': 'Священный символ', 'druidic-focus': 'Друидическая фокусировка (веточка омелы)', crystal: 'Магическая фокусировка (кристалл)', orb: 'Магическая фокусировка (сфера)', spellbook: 'Книга заклинаний', robe: 'Мантия', 'occult-book': 'Книга (оккультные знания)', 'prayer-book': 'Книга (молитвы)', 'history-book': 'Книга (история)', 'philosophy-book': 'Книга (философия)',
    parchment: 'Пергамент (лист)', pouch: 'Поясной кошель', 'travel-clothes': 'Дорожная одежда', 'fine-clothes': 'Отличная одежда', costume: 'Костюм', crowbar: 'Ломик', mirror: 'Зеркало', perfume: 'Духи', 'healer-kit': 'Набор лекаря', 'iron-pot': 'Железный котелок', shovel: 'Лопата', 'hooded-lantern': 'Закрытый фонарь', manacles: 'Кандалы', bedroll: 'Спальник', tent: 'Палатка', lamp: 'Лампа', oil: 'Масло (фляга)', rope: 'Верёвка',
    'background-tool': 'Инструмент предыстории (выбирается на шаге «Владения»)', 'class-tool': 'Инструмент монаха (выбирается на шаге «Владения»)', 'chosen-instrument': 'Музыкальный инструмент (на выбор)', 'chosen-gaming-set': 'Игровой набор (на выбор)'
  };
  const kit = text => words(text).map(token => { const [id, quantity] = token.split('*'); return [id, Number(quantity) || 1]; });
  // Packages are [items, gold]; the last one of every class is gold only.
  const pack = (items, gold) => ({items: kit(items), gold});
  const CLASS_KITS = {
    barbarian: [pack('greataxe handaxe*4 explorer-pack', 15), pack('', 75)], bard: [pack('leather dagger*2 chosen-instrument entertainer-pack', 19), pack('', 90)],
    cleric: [pack('chain-shirt shield mace holy-symbol priest-pack', 7), pack('', 110)], druid: [pack('leather shield sickle quarterstaff explorer-pack herbalism_kit', 9), pack('', 50)],
    fighter: [pack('chain-mail greatsword flail javelin*8 dungeoneer-pack', 4), pack('studded-leather scimitar shortsword longbow arrows*20 quiver dungeoneer-pack', 11), pack('', 155)],
    monk: [pack('spear dagger*5 class-tool explorer-pack', 11), pack('', 50)], paladin: [pack('chain-mail shield longsword javelin*6 holy-symbol priest-pack', 9), pack('', 150)],
    ranger: [pack('studded-leather scimitar shortsword longbow arrows*20 quiver druidic-focus explorer-pack', 7), pack('', 150)], rogue: [pack('leather dagger*2 shortsword shortbow arrows*20 quiver thieves_tools burglar-pack', 8), pack('', 100)],
    sorcerer: [pack('spear dagger*2 crystal dungeoneer-pack', 28), pack('', 50)], warlock: [pack('leather sickle dagger*2 orb occult-book scholar-pack', 15), pack('', 100)], wizard: [pack('dagger*2 quarterstaff robe spellbook scholar-pack', 5), pack('', 55)]
  };
  const BACKGROUND_KITS = {
    acolyte: pack('calligrapher prayer-book holy-symbol parchment*10 robe', 8), artisan: pack('background-tool pouch*2 travel-clothes', 32), charlatan: pack('forgery_kit costume fine-clothes', 15), criminal: pack('dagger*2 thieves_tools crowbar pouch*2 travel-clothes', 16),
    entertainer: pack('background-tool costume*2 mirror perfume travel-clothes', 11), farmer: pack('sickle carpenter healer-kit iron-pot shovel travel-clothes', 30), guard: pack('spear light-crossbow bolts*20 background-tool hooded-lantern manacles quiver travel-clothes', 12), guide: pack('shortbow arrows*20 cartographer bedroll quiver tent travel-clothes', 3),
    hermit: pack('quarterstaff herbalism_kit bedroll philosophy-book lamp oil*3 travel-clothes', 16), merchant: pack('navigator pouch*2 travel-clothes', 22), noble: pack('background-tool fine-clothes perfume', 29), sage: pack('quarterstaff calligrapher history-book parchment*8 robe', 8),
    sailor: pack('dagger navigator rope travel-clothes', 20), scribe: pack('calligrapher fine-clothes lamp oil*3 parchment*12', 23), soldier: pack('spear shortbow arrows*20 background-tool healer-kit quiver travel-clothes', 14), wayfarer: pack('dagger*2 thieves_tools chosen-gaming-set bedroll pouch*2 travel-clothes', 16)
  };
  const BACKGROUND_GOLD = 50;

  const DRAGONS = {black: ['Чёрный', 'acid'], blue: ['Синий', 'lightning'], brass: ['Латунный', 'fire'], bronze: ['Бронзовый', 'lightning'], copper: ['Медный', 'acid'], gold: ['Золотой', 'fire'], green: ['Зелёный', 'poison'], red: ['Красный', 'fire'], silver: ['Серебряный', 'cold'], white: ['Белый', 'cold']};
  const STYLES = {
    archery: ['Стрельба', '+2 к броскам атаки дальнобойным оружием.'], blind_fighting: ['Сражение вслепую', 'Слепое зрение на 10 футов.'], defense: ['Оборона', '+1 к КД, пока на вас лёгкий, средний или тяжёлый доспех.'],
    dueling: ['Дуэлянт', '+2 к урону рукопашным оружием в одной руке, если другого оружия в руках нет.'], great_weapon: ['Сражение большим оружием', 'При атаке рукопашным оружием, которое вы держите двумя руками, выпавшие на костях урона 1 и 2 считаются за 3.'],
    interception: ['Перехват', 'Когда видимое существо попадает по другой цели в 5 футах от вас, реакцией уменьшите урон на 1к10 + бонус мастерства. Нужен щит либо простое или воинское оружие в руке.'],
    protection: ['Защита', 'Со щитом: реакцией дайте помеху атаке по союзнику в 5 футах от вас и последующим атакам по нему до начала вашего следующего хода, пока вы рядом.'],
    thrown_weapon: ['Сражение метательным оружием', '+2 к урону дальнобойной атаки метательным оружием.'], two_weapon: ['Сражение двумя оружиями', 'Добавляйте модификатор характеристики к урону дополнительной атаки лёгким оружием.'],
    unarmed: ['Сражение без оружия', 'Безоружный удар наносит 1к6 + СИЛ, а без оружия и щита в руках — 1к8 + СИЛ. В начале хода 1к4 дробящего урона одному схваченному вами существу.']
  };
  const ORDERS = {
    cleric: {protector: ['Защитник', 'Владение воинским оружием и тяжёлыми доспехами.'], thaumaturge: ['Чудотворец', 'Ещё один заговор жреца и бонус к проверкам Интеллекта (Магия и Религия), равный модификатору Мудрости (минимум +1).']},
    druid: {magician: ['Ведун', 'Ещё один заговор друида и бонус к проверкам Интеллекта (Магия и Природа), равный модификатору Мудрости (минимум +1).'], warden: ['Страж', 'Владение воинским оружием и средними доспехами.']}
  };
  const INVOCATIONS = {
    'armor-of-shadows': ['Доспех теней', '«Доспехи мага» на себя без траты ячейки.'], 'eldritch-mind': ['Мистический разум', 'Преимущество на спасброски Телосложения для поддержания концентрации.'],
    'pact-of-the-blade': ['Договор клинка', 'Бонусным действием создайте оружие договора или свяжите себя с магическим оружием; атакуйте им с Харизмой.'],
    'pact-of-the-chain': ['Договор цепи', '«Обретение фамильяра» действием «Магия» без ячейки; доступны особые облики фамильяра.'],
    'pact-of-the-tome': ['Договор гримуара', 'Книга теней: три заговора и два ритуала 1-го круга из любых списков.']
  };
  const FEATS = {
    alert: ['Бдительный', 'Добавьте бонус мастерства к инициативе. Сразу после броска можно обменяться инициативой с согласным союзником, если вы оба дееспособны.'],
    crafter: ['Мастеровой', 'Владение тремя ремесленными инструментами, скидка 20 % на немагические предметы; после долгого отдыха можно быстро изготовить простой предмет, который развалится после следующего долгого отдыха.'],
    healer: ['Лекарь', 'Набором лекаря действием «Использование» дайте существу в 5 футах потратить кость хитов: оно восстановит её результат + ваш бонус мастерства. Единицы на костях лечения можно перебросить.'],
    lucky: ['Везучий', 'Очки удачи: получите преимущество на проверку к20 или дайте помеху атаке по вам.'],
    'magic-initiate': ['Посвящённый в магию', 'Два заговора и одно заклинание 1-го круга из списка жреца, друида или волшебника. Заклинание всегда подготовлено: раз за долгий отдых без ячейки, а также за счёт ваших ячеек.'],
    musician: ['Музыкант', 'Владение тремя музыкальными инструментами. После короткого или долгого отдыха сыграйте и дайте героическое вдохновение союзникам, число которых не больше бонуса мастерства.'],
    'savage-attacker': ['Неистово атакующий', 'Раз в ход при попадании оружием бросьте кости урона оружия дважды и выберите любой результат.'],
    skilled: ['Одарённый', 'Владение любыми тремя навыками или инструментами.'],
    'tavern-brawler': ['Дебошир', 'Безоружный удар наносит 1к4 + СИЛ, единицы урона можно перебросить; есть владение импровизированным оружием. Раз в ход удар действием «Атака» также отталкивает цель на 5 футов.'],
    tough: ['Крепкий', 'Максимум хитов увеличен на 2 за каждый уровень персонажа.']
  };
  const FAST_CRAFTING = words('carpenter leatherworker mason potter smith tinker weaver woodcarver');
  const named = catalog => Object.fromEntries(Object.entries(catalog).map(([id, [label, description]]) => [id, {label, description}]));
  const option = (value, names) => { const item = own(names, value); return typeof item === 'object' ? {value, ...item} : {value, label: item || value}; };
  const choose = (id, label, ids, names, section, count = 1, description) => ({id: `creation_${id}`, label, count, options: ids.map(value => option(value, names)), section, ...(description ? {description} : {})});
  const picked = (c, id, allowed) => unique(values(c[`creation_${id}`]).filter(value => allowed.includes(value)));
  const one = (c, id, allowed) => picked(c, id, allowed)[0] || null;

  // --- Selections shared by choices, validation and derivation -------------------------------------------------
  const orderOf = c => own(ORDERS, c.class) ? one(c, 'order', Object.keys(ORDERS[c.class])) : null;
  const styleOf = c => c.class === 'fighter' ? one(c, 'style', Object.keys(STYLES)) : null;
  const invocationOf = c => c.class === 'warlock' ? one(c, 'invocation', Object.keys(INVOCATIONS)) : null;
  function castingOf(c) {
    const data = own(CASTING, c.class);
    if (!data) return null;
    const [ability, cantrips, prepared, always = []] = data;
    return {ability, cantripCount: cantrips + (['thaumaturge', 'magician'].includes(orderOf(c)) ? 1 : 0), preparedCount: prepared, always};
  }
  function masteryRule(c) {
    const melee = weapon => !has(weapon, 'ranged'), counts = {barbarian: 2, fighter: 3, paladin: 2, ranger: 2, rogue: 2};
    if (!own(counts, c.class)) return null;
    const allowed = c.class === 'barbarian' ? melee : c.class === 'rogue' ? weapon => weapon.group === 'simple' || has(weapon, 'finesse') || has(weapon, 'light') : () => true;
    return {count: counts[c.class], options: Object.values(WEAPONS).filter(allowed).map(weapon => weapon.id)};
  }
  const pactWeapons = () => Object.values(WEAPONS).filter(weapon => !has(weapon, 'ranged')).map(weapon => weapon.id);
  // The species grants these outright; the player only picks their ability (or a replacement for the high elf).
  function speciesSpells(c) {
    const ability = one(c, 'racial_spell_ability', MENTAL), result = [];
    const add = (id, by = ability, usage = 'Заговор') => result.push({id, label: SPELL_NAMES[id], level: SPELLS[id].level, ability: by, usage, source: 'Вид'});
    if (c.race === 'aasimar') add('light', 'charisma');
    if (c.race === 'elf') {
      if (c.race_sub === 'drow') add('dancing-lights');
      if (c.race_sub === 'wood_elf') add('druidcraft');
      if (c.race_sub === 'high_elf') { const id = one(c, 'high_elf_cantrip', spellList('wizard', 0)); if (id) add(id, ability, 'Заговор; можно заменить после долгого отдыха'); }
    }
    if (c.race === 'gnome' && c.race_sub === 'forest-gnome') { add('minor-illusion'); add('speak-with-animals', ability, 'Всегда подготовлено; без ячейки — столько раз за долгий отдых, каков бонус мастерства'); }
    if (c.race === 'gnome' && c.race_sub === 'rock-gnome') { add('mending'); add('prestidigitation'); }
    if (c.race === 'tiefling') { add('thaumaturgy'); const id = {abyssal: 'poison-spray', chthonic: 'chill-touch', infernal: 'fire-bolt'}[c.race_sub]; if (id) add(id); }
    return result;
  }
  // Level 3 of the character: one more spell of an elf lineage or a tiefling legacy, and the aasimar revelation.
  const SPECIES_SPELLS = {elf: {drow: 'faerie-fire', high_elf: 'detect-magic', wood_elf: 'longstrider'}, tiefling: {abyssal: 'ray-of-sickness', chthonic: 'false-life', infernal: 'hellish-rebuke'}};
  // Level 5: the second spell of the same lineages, the dragonborn wings and the goliath Large Form.
  const SPECIES_SPELLS_5 = {elf: {drow: 'darkness', high_elf: 'misty-step', wood_elf: 'pass-without-trace'}, tiefling: {abyssal: 'hold-person', chthonic: 'ray-of-enfeeblement', infernal: 'darkness'}};
  function speciesProgress(c = {}, context = {}, level = 1) {
    const result = {features: [], resources: [], spells: []};
    if (!(level >= 3)) return result;
    if (c.race === 'aasimar') {
      const pb = rules.proficiencyBonus(level), dc = 8 + pb + mod((context.abilities || c.abilities || {}).charisma);
      result.features.push({name: 'Небесное откровение', description: `Бонусным действием преобразитесь на 1 минуту, выбирая вариант при каждом применении; раз в каждый ваш ход одна цель вашей атаки или заклинания получает ещё ${pb} урона. Небесные крылья: скорость полёта равна вашей скорости, урон излучением. Сияющая душа: яркий свет на 10 футов и тусклый ещё на 10, в конце вашего хода существа в пределах 10 футов получают ${pb} урона излучением; добавочный урон — излучением. Саван смерти: при преобразовании существа в пределах 10 футов, кроме союзников, совершают спасбросок Харизмы (Сл ${dc}) или испуганы до конца вашего следующего хода; добавочный урон — некротический.`});
      result.resources.push({name: 'Небесное откровение', max: 1, rest: 'long-rest'});
    }
    if (level >= 5 && c.race === 'dragonborn') {
      result.features.push({name: 'Драконий полёт', description: 'Бонусным действием вырастите призрачные крылья на 10 минут (или пока не уберёте их и не станете недееспособны): скорость полёта равна вашей скорости. 1 / долгий отдых.'});
      result.resources.push({name: 'Драконий полёт', max: 1, rest: 'long-rest'});
    }
    if (level >= 5 && c.race === 'goliath') {
      result.features.push({name: 'Большая форма', description: 'Бонусным действием, если хватает места, станьте Большим на 10 минут: преимущество на проверки Силы и скорость +10 футов. 1 / долгий отдых.'});
      result.resources.push({name: 'Большая форма', max: 1, rest: 'long-rest'});
    }
    for (const id of [SPECIES_SPELLS, level >= 5 ? SPECIES_SPELLS_5 : {}].map(table => own(own(table, c.race) || {}, c.race_sub)).filter(Boolean)) {
      const label = SPELL_NAMES[id], usage = 'Всегда подготовлено; раз за долгий отдых без ячейки, а также за счёт ваших ячеек';
      result.features.push({name: `${c.race === 'elf' ? 'Эльфийское наследие' : 'Наследие исчадий'}: «${label}»`, description: `Заклинание «${label}» всегда подготовлено: раз за долгий отдых его можно сотворить без ячейки, а также за счёт подходящих ячеек.`});
      result.resources.push({name: `«${label}» без ячейки`, max: 1, rest: 'long-rest'});
      result.spells.push({id, label, level: SPELLS[id].level, ability: one(c, 'racial_spell_ability', MENTAL), usage, source: 'Вид', status: 'racial', limitExempt: true});
    }
    return result;
  }
  // Origin feats: one from the background, one more for a human. Each owner has its own field ids, so the same feat can be taken twice where the rules allow it.
  function originFeats(c) {
    const background = own(rules.BACKGROUNDS, c.background), result = [];
    if (background) result.push({owner: 'background', id: background.feat, list: background.featList || null, source: 'Предыстория'});
    if (c.race === 'human') { const id = one(c, 'human_feat', humanFeats(c)); if (id) result.push({owner: 'human', id, list: null, source: 'Человек'}); }
    const taken = {};
    levelFeatIds(c).forEach((id, i) => {
      const n = taken[id] = (taken[id] || 0) + 1, level = values(c.creation_level_feat_levels)[i] || 4;
      result.push({owner: `level_${id.replaceAll('-', '_')}${n > 1 ? `_${n}` : ''}`, id, list: null, source: `${level}-й уровень`, level});
    });
    for (const id of lessonIds(c)) result.push({owner: `lesson_${id.replaceAll('-', '_')}`, id, list: null, source: 'Уроки древних'});
    return result.map(feat => feat.id === 'magic-initiate' && !feat.list ? {...feat, list: one(c, `${feat.owner}_magic_list`, magicLists(c, feat.owner))} : feat);
  }
  const lessonIds = c => picked(c, 'lesson_feats', Object.keys(FEATS));
  // Feats of class levels, in the order they were taken; a repeatable one may stand twice.
  const levelFeatIds = c => values(c.creation_level_feats).filter(id => Object.keys(FEATS).includes(id));
  const isLesson = owner => !!owner?.startsWith('lesson_');
  const isLevel = owner => !!owner?.startsWith('level_');
  const ownerSuffix = (owner, level) => isLesson(owner) ? 'уроки древних' : isLevel(owner) ? `черта ${level || 4}-го уровня` : owner === 'human' ? 'черта человека' : 'черта предыстории';
  const humanFeats = c => Object.keys(FEATS).filter(id => id !== own(rules.BACKGROUNDS, c.background)?.feat || ['skilled', 'magic-initiate'].includes(id));
  // A repeated Magic Initiate needs another list: a lesson also has to avoid the list the human feat took.
  const magicLists = (c, owner) => ['cleric', 'druid', 'wizard'].filter(id => id !== own(rules.BACKGROUNDS, c.background)?.featList
    && !((isLesson(owner) || isLevel(owner)) && c.race === 'human' && one(c, 'human_feat', humanFeats(c)) === 'magic-initiate' && id === c.creation_human_magic_list)
    && !(isLesson(owner) && levelFeatIds(c).includes('magic-initiate') && [c.creation_level_magic_initiate_magic_list, c.creation_level_magic_initiate_2_magic_list, c.creation_level_magic_initiate_3_magic_list].includes(id))
    && !(isLevel(owner) && lessonIds(c).includes('magic-initiate') && id === c.creation_lesson_magic_initiate_magic_list)
    && !(/^level_magic_initiate_[23]$/.test(owner) && id === c.creation_level_magic_initiate_magic_list)
    && !(owner === 'level_magic_initiate_3' && id === c.creation_level_magic_initiate_2_magic_list));
  // Skilled is repeatable and so is Magic Initiate with another list; everything else can be held once.
  function lessonFeats(c = {}) {
    const lessons = lessonIds(c), held = originFeats(c).map(feat => feat.id);
    return Object.keys(FEATS).filter(id => !lessons.includes(id) && (id === 'skilled' || (id === 'magic-initiate' ? magicLists(c, 'lesson_magic_initiate').length > 0 : !held.includes(id))));
  }
  /* One pass over every spell pick. Cantrips known from an earlier source leave the later lists: species → class → feats → Pact of the Tome. */
  function spellPicks(c, {omitClass = false, taken: known = []} = {}) {
    const species = speciesSpells(c), taken = new Set([...species.map(spell => spell.id), ...known]), casting = omitClass ? null : castingOf(c), groups = [];
    const group = (id, label, options, count, extra = {}) => { const item = {id, label, options, count, selected: picked(c, id, options).slice(0, count), ...extra}; groups.push(item); return item; };
    const free = list => list.filter(id => !taken.has(id));
    const keep = item => { item.selected.forEach(id => taken.add(id)); return item; };
    if (casting) {
      casting.always.forEach(id => taken.add(id));
      if (casting.cantripCount) keep(group('cantrips', 'Заговоры класса', free(spellList(c.class, 0)), casting.cantripCount));
      if (c.class === 'wizard') {
        const book = group('spellbook', 'Книга волшебника: шесть заклинаний 1-го круга', spellList('wizard', 1), 6);
        group('prepared', 'Подготовленные заклинания из книги', book.selected, casting.preparedCount);
      } else group('prepared', 'Подготовленные заклинания 1-го круга', free(spellList(c.class, 1)), casting.preparedCount);
    }
    for (const feat of originFeats(c)) if (feat.id === 'magic-initiate' && feat.list) {
      const suffix = ownerSuffix(feat.owner, feat.level);
      keep(group(`${feat.owner}_magic_cantrips`, `Посвящённый в магию (${suffix}): заговоры`, free(spellList(feat.list, 0)), 2, {feat}));
      group(`${feat.owner}_magic_spell`, `Посвящённый в магию (${suffix}): заклинание 1-го круга`, spellList(feat.list, 1), 1, {feat});
    }
    if (!omitClass && invocationOf(c) === 'pact-of-the-tome') {
      const ready = groups.filter(item => item.id === 'prepared' || item.id.endsWith('_magic_spell')).flatMap(item => item.selected);
      group('tome_cantrips', 'Книга теней: три заговора из любых списков', free(spellsOfLevel(0).map(spell => spell.id)), 3);
      group('tome_rituals', 'Книга теней: два ритуала 1-го круга из любых списков', free(spellsOfLevel(1).filter(spell => spell.ritual && !ready.includes(spell.id)).map(spell => spell.id)), 2);
    }
    return {species, casting, groups, selected: id => groups.find(item => item.id === id)?.selected || []};
  }

  // --- Equipment ---------------------------------------------------------------------------------------------
  const letters = ['a', 'b', 'c'];
  function selectedKits(c) {
    const classKits = own(CLASS_KITS, c.class) || [], letter = one(c, 'equipment', letters.slice(0, classKits.length)), result = [];
    if (letter) result.push(classKits[letters.indexOf(letter)]);
    const background = own(BACKGROUND_KITS, c.background), choice = one(c, 'background_equipment', ['a', 'b']);
    if (background && choice) result.push(choice === 'a' ? background : pack('', BACKGROUND_GOLD));
    return result;
  }
  function resolveItem(c, id) {
    const chosen = (value, allowed) => allowed.includes(value) ? value : id;
    if (id === 'background-tool') return chosen(c.proficiencyChoices?.[`background:${c.background}:0:0`], rules.BACKGROUNDS[c.background].choices[0]?.options || []);
    if (id === 'class-tool') return chosen(c.proficiencyChoices?.['class:monk:1:0'], rules.CLASSES.monk.toolChoices[0].options);
    if (id === 'chosen-instrument') return one(c, 'instrument', rules.INSTRUMENTS) || id;
    if (id === 'chosen-gaming-set') return one(c, 'gaming_set', rules.GAMING_SETS) || id;
    return id;
  }
  function getEquipment(c) {
    const merged = new Map();
    for (const {items} of selectedKits(c)) for (const [raw, quantity] of items) { const id = resolveItem(c, raw); merged.set(id, (merged.get(id) || 0) + quantity); }
    return [...merged].map(([id, quantity]) => ({id, label: ITEMS[id] || id, quantity}));
  }
  const kitText = ({items, gold}) => items.length ? [...items.map(([id, quantity]) => `${ITEMS[id]}${quantity > 1 ? ` × ${quantity}` : ''}`), `${gold} зм`].join(', ') : `${gold} зм на покупку снаряжения`;
  const kitOptions = kits => Object.fromEntries(kits.map((item, index) => [letters[index], {label: item.items.length ? `Набор ${'АБВ'[index]}` : `Только монеты: ${item.gold} зм`, description: kitText(item)}]));

  // --- Choices -----------------------------------------------------------------------------------------------
  function classOnlyChoices(c) {
    const result = [], add = (...args) => result.push(choose(...args)), order = own(ORDERS, c.class), mastery = masteryRule(c);
    if (order) add('order', c.class === 'cleric' ? 'Божественный орден' : 'Природный орден', Object.keys(order), named(order), 'class');
    if (c.class === 'fighter') add('style', 'Боевой стиль', Object.keys(STYLES), named(STYLES), 'class');
    if (c.class === 'warlock') add('invocation', 'Таинственное воззвание', Object.keys(INVOCATIONS), named(INVOCATIONS), 'class', 1, 'Показаны воззвания, доступные на 1-м уровне.');
    if (invocationOf(c) === 'pact-of-the-blade') add('pact_weapon', 'Оружие договора', pactWeapons(), WEAPON_CHOICES, 'class', 1, 'Облик можно менять: бонусным действием создайте другое оружие.');
    if (mastery) add('weapon_mastery', 'Оружейное мастерство', mastery.options, WEAPON_CHOICES, 'class', mastery.count, 'Вы используете приёмы выбранных видов оружия. После долгого отдыха выбор можно изменить.');
    return result;
  }
  const WEAPON_CHOICES = Object.fromEntries(Object.values(WEAPONS).map(weapon => [weapon.id, {label: weapon.label, description: `${weapon.damage.replace('d', 'к')} · приём «${MASTERIES[weapon.mastery][0]}»: ${MASTERIES[weapon.mastery][1]}`}]));
  function speciesChoices(c) {
    const result = [], add = (...args) => result.push(choose(...args)), species = own(rules.RACES, c.race);
    if (species?.sizeChoice) add('size', 'Размер персонажа', ['medium', 'small'], {medium: 'Средний', small: 'Маленький'}, 'race');
    if (c.race === 'dragonborn') add('dragonborn_ancestry', 'Наследие драконов', Object.keys(DRAGONS), Object.fromEntries(Object.entries(DRAGONS).map(([id, [label, type]]) => [id, {label, description: `Оружие дыхания и сопротивление: урон ${DAMAGE_TEXT[type]}`}])), 'race');
    if (c.race === 'elf' && c.race_sub === 'high_elf') add('high_elf_cantrip', 'Заговор высшего эльфа', spellList('wizard', 0), SPELL_NAMES, 'race', 1, 'По умолчанию это «Фокусы». После каждого долгого отдыха заговор можно заменить другим из списка волшебника, поэтому выбрать можно любой.');
    if (['elf', 'gnome', 'tiefling'].includes(c.race)) add('racial_spell_ability', 'Характеристика заклинаний вида', MENTAL, ABILITIES, 'race');
    return result;
  }
  function featChoices(c) {
    const result = [], add = (...args) => result.push(choose(...args));
    if (c.race === 'human') add('human_feat', 'Гибкий: черта происхождения человека', humanFeats(c), named(FEATS), 'feat', 1, 'Ещё одна черта дана предысторией. Повторно можно взять только «Одарённого» и «Посвящённого в магию» с другим списком.');
    for (const feat of originFeats(c)) if (feat.id === 'magic-initiate') {
      const suffix = ownerSuffix(feat.owner, feat.level);
      if (feat.owner !== 'background') add(`${feat.owner}_magic_list`, `Посвящённый в магию (${suffix}): список заклинаний`, magicLists(c, feat.owner), CLASSES, 'feat');
      add(`${feat.owner}_magic_ability`, `Посвящённый в магию (${suffix}): базовая характеристика`, MENTAL, ABILITIES, 'feat');
    }
    return result;
  }
  function equipmentChoices(c) {
    const result = [], add = (...args) => result.push(choose(...args)), kits = own(CLASS_KITS, c.class), background = own(BACKGROUND_KITS, c.background);
    if (kits) add('equipment', 'Снаряжение класса', letters.slice(0, kits.length), kitOptions(kits), 'equipment');
    if (background) add('background_equipment', 'Снаряжение предыстории', ['a', 'b'], kitOptions([background, pack('', BACKGROUND_GOLD)]), 'equipment');
    const raw = selectedKits(c).flatMap(item => item.items.map(([id]) => id));
    if (raw.includes('chosen-instrument')) add('instrument', 'Музыкальный инструмент из набора', rules.INSTRUMENTS, rules.TOOLS, 'equipment');
    if (raw.includes('chosen-gaming-set')) add('gaming_set', 'Игровой набор из снаряжения предыстории', rules.GAMING_SETS, rules.TOOLS, 'equipment');
    const armor = raw.filter(id => own(ARMOR, id));
    if (armor.length) add('worn_armor', 'Надетый доспех', ['none', ...armor], Object.fromEntries(Object.entries(ARMOR).map(([id, item]) => [id, item.label])), 'equipment');
    if (raw.includes('shield')) add('shield_equipped', 'Использовать щит', ['yes', 'no'], {yes: 'Щит надет (+2 КД, занимает руку)', no: 'Щит убран'}, 'equipment');
    return result;
  }
  const spellChoices = c => spellPicks(c).groups.map(group => choose(group.id, group.label, group.options, SPELL_NAMES, 'spells', group.count));
  const getChoices = (c = {}) => [...classOnlyChoices(c), ...speciesChoices(c), ...featChoices(c), ...equipmentChoices(c), ...spellChoices(c)];

  function validate(c = {}) {
    return getChoices(c).flatMap(group => {
      const selection = values(c[group.id]);
      if (selection.length === group.count && unique(selection).length === selection.length && selection.every(id => group.options.some(item => item.value === id))) return [];
      return [{id: group.id, field: group.id, message: `${group.label}: выберите ${group.count} ${group.count === 1 ? 'вариант' : rules.ruPlural(group.count, ['различный вариант', 'различных варианта', 'различных вариантов'])}.`}];
    });
  }

  // --- Attack rows ------------------------------------------------------------------------------------------
  const ABILITY_KEYS = {strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha'};
  // Cantrips and the Dragonborn breath gain a die at character levels 5, 11 and 17.
  const diceAt = level => level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
  const dieAverage = die => { const [count, sides] = String(die).split('d').map(Number); return sides ? count * (sides + 1) / 2 : count || 0; };
  /* Rows for carried weapons, the pact weapon, the unarmed strike and damaging cantrips. Also used for levelled characters, so it takes plain values. */
  function buildAttacks(input = {}) {
    const a = input.abilities || {}, m = id => mod(a[id]), pb = input.proficiencyBonus || 2, result = [];
    const styles = input.styles || [], mastered = input.mastered || [], feats = input.feats || [], grants = input.weapons || [], bound = input.boundCantrips || {};
    const unarmored = !input.armor && !input.shield, martialArts = !!input.martialArts && unarmored;
    // Martial Arts die of the Monk level and the cantrip dice of the character level.
    const martial = `1d${input.martialDie || 6}`, cantripDice = diceAt(input.level || 1);
    const dice = (damage, bonus) => `${damage}${bonus ? signed(bonus) : '+0'}`;
    const row = (weapon, {id = weapon.id, label = weapon.label, ability, proficient, thrown = false, notes: extraNotes = []}) => {
      const ranged = has(weapon, 'ranged'), twoHanded = has(weapon, 'two-handed'), notes = [...extraNotes], bonus = m(ability);
      const attackBonus = bonus + (proficient ? pb : 0) + (styles.includes('archery') && ranged ? 2 : 0);
      let damageBonus = bonus;
      const flat = weapon.damage === '1' ? '1' : weapon.damage, monkWeapon = isMonkWeapon(weapon), damage = monkWeapon && dieAverage(flat) < dieAverage(martial) ? martial : flat;
      if (styles.includes('dueling') && !ranged && !thrown && !twoHanded) { damageBonus += 2; notes.push('Учтён стиль «Дуэлянт»: +2 к урону, пока в другой руке нет оружия (щит допустим).'); }
      if (styles.includes('thrown_weapon') && has(weapon, 'thrown') && (ranged || thrown)) { damageBonus += 2; notes.push('Учтён стиль «Сражение метательным оружием»: +2 к урону при метании.'); }
      if (styles.includes('great_weapon') && !ranged && (twoHanded || weapon.versatile)) notes.push('Двумя руками выпавшие на костях урона 1 и 2 считаются за 3.');
      if (weapon.versatile && !thrown) notes.push(`Двумя руками: ${weapon.versatile}.`);
      if (has(weapon, 'heavy') && Number(a[ranged ? 'dexterity' : 'strength'] || 0) < 13) notes.push(`Тяжёлое оружие: ${ranged ? 'Ловкость' : 'Сила'} ниже 13, атаки с помехой.`);
      if (input.shield && twoHanded) notes.push('Перед атакой нужно снять щит.');
      if (!proficient) notes.push('Нет владения: бонус мастерства не добавлен.');
      if (mastered.includes(weapon.id)) notes.push(`Приём «${MASTERIES[weapon.mastery][0]}»: ${MASTERIES[weapon.mastery][1]}${weapon.mastery === 'topple' ? ` Сл ${8 + pb + bonus}.` : ''}`);
      result.push({...weapon, id, label, damage: dice(damage, damageBonus), ability, proficient, attackBonus, damageBonus, notes, ...(thrown ? {thrownVariant: true} : {})});
    };
    function isMonkWeapon(weapon) { return martialArts && !has(weapon, 'ranged') && (weapon.group === 'simple' || has(weapon, 'light')); }
    for (const {id} of input.equipment || []) {
      const weapon = own(WEAPONS, id) || WEAPONS[id];
      if (!weapon) continue;
      const ability = has(weapon, 'finesse') || isMonkWeapon(weapon) ? (m('dexterity') > m('strength') ? 'dexterity' : 'strength') : has(weapon, 'ranged') ? 'dexterity' : 'strength';
      const proficient = grants.includes(weapon.group) || grants.includes(id.replaceAll('-', '_'));
      row(weapon, {ability, proficient});
      if (styles.includes('thrown_weapon') && has(weapon, 'thrown') && !has(weapon, 'ranged')) row(weapon, {id: `${id}-thrown`, label: `${weapon.label} (метание)`, ability, proficient, thrown: true});
    }
    const pactWeapon = own(WEAPONS, input.pactWeapon) ? input.pactWeapon : null;
    // The pact lets Charisma replace Strength or Dexterity; the weapon's own options stay available.
    const pactAbility = pactWeapon && ['charisma', 'strength', ...(has(WEAPONS[pactWeapon], 'finesse') ? ['dexterity'] : [])].reduce((best, id) => m(id) > m(best) ? id : best);
    if (pactWeapon) row(WEAPONS[pactWeapon], {id: `pact-${pactWeapon}`, label: `Оружие договора: ${WEAPONS[pactWeapon].label.toLocaleLowerCase('ru')}`, ability: pactAbility, proficient: true, notes: ['Урон обычного типа, некротический, психический или излучением — на выбор.']});
    let unarmedAbility = martialArts && m('dexterity') > m('strength') ? 'dexterity' : 'strength', unarmedDie = martialArts ? martial : styles.includes('unarmed') ? '1d6' : feats.includes('tavern-brawler') ? '1d4' : '1';
    // Class features (another die with its own ability) replace the strike as a whole. Only Martial Arts lets Dexterity set the grapple DC.
    const gripAbility = unarmedAbility;
    for (const extra of input.unarmed || []) {
      const die = extra.die || unarmedDie, ability = extra.ability || unarmedAbility;
      if (dieAverage(die) + m(ability) > dieAverage(unarmedDie) + m(unarmedAbility)) { unarmedDie = die; unarmedAbility = ability; }
    }
    result.push({id: 'unarmed', label: 'Безоружный удар', type: 'bludgeoning', group: 'unarmed', properties: [], ability: unarmedAbility, proficient: true, attackBonus: pb + m(unarmedAbility), damageBonus: m(unarmedAbility), damage: unarmedDie === '1' ? String(Math.max(0, 1 + m(unarmedAbility))) : dice(unarmedDie, m(unarmedAbility)),
      notes: [...(styles.includes('unarmed') ? ['Без оружия и щита в руках кость урона становится к8.'] : []), `Вместо урона — захват или толчок: спасбросок Силы или Ловкости, Сл ${8 + pb + m(gripAbility)}.`, ...(input.unarmed || []).map(extra => extra.note).filter(Boolean)]});
    let rows = (input.spells || []).filter(spell => own(CANTRIP_ATTACKS, spell.id) && spell.ability);
    if (input.distinct) rows = rows.filter((spell, index) => rows.findIndex(other => other.id === spell.id && other.ability === spell.ability) === index);
    for (const spell of rows) {
      const [kind, one, type, note] = CANTRIP_ATTACKS[spell.id], modifier = m(spell.ability);
      // Eldritch Blast gains beams instead of dice.
      const beams = spell.id === 'eldritch-blast' && cantripDice > 1, damage = spell.id === 'eldritch-blast' ? one : one.replace(/^1d/, `${cantripDice}d`);
      const split = input.distinct && rows.some(other => other.id === spell.id && other.ability !== spell.ability);
      const base = {id: `cantrip-${spell.id}${split ? `-${ABILITY_KEYS[spell.ability]}` : ''}`, label: split ? `${spell.label} (${ABILITIES[spell.ability]})` : spell.label, type, damageTypeText: DAMAGE_TEXT[type], group: 'spell', ability: spell.ability, proficient: true, cantrip: true, cantripId: spell.id, damageBonus: 0, damage, notes: [spell.id === 'toll-the-dead' && cantripDice > 1 ? note.replace('1к12', `${cantripDice}к12`) : note]};
      if (beams) base.notes.push(`${cantripDice} луча: у каждого свой бросок атаки и свой урон.`);
      // Invocations bound to a cantrip change the Warlock's (Charisma) casting of it only.
      if (spell.ability === 'charisma') {
        if (bound.agonizing?.includes(spell.id) && modifier) Object.assign(base, {damage: `${damage}${signed(modifier)}`, damageBonus: modifier});
        if (bound.repelling?.includes(spell.id)) base.notes.push('Отталкивающий заряд: при попадании по существу не больше Большого можете оттолкнуть его прямо от себя на расстояние до 10 футов.');
        if (bound.spear?.includes(spell.id)) base.notes.push(input.warlockLevel ? `Мистическое копьё: дистанция увеличена на ${30 * input.warlockLevel} футов.` : 'Мистическое копьё: дистанция увеличена на 30 футов за каждый уровень колдуна.');
      }
      if (kind === 'r' || kind === 'm') result.push({...base, properties: [kind === 'r' ? 'ranged' : 'melee'], attackBonus: pb + modifier});
      else result.push({...base, properties: [], save: {ability: kind, short: SHORT[kind], dc: 8 + pb + modifier}});
    }
    return result;
  }

  // --- Derived data ------------------------------------------------------------------------------------------
  function derive(c = {}, context = {}) {
    // context.level = the total character level: species and feat numbers that grow with it.
    const omitClass = !!context.omitClass, a = context.abilities || c.abilities || {}, m = id => mod(a[id]), total = context.level || 1, pb = rules.proficiencyBonus(total), money = {cp: 0, sp: 0, ep: 0, gp: selectedKits(c).reduce((sum, item) => sum + item.gold, 0), pp: 0};
    const result = {edition: '2024', abilityBonuses: {}, fixedProficiencies: [], proficiencySlots: [], savingThrowProficiencies: [], hpBonus: 0, acBonus: 0, initiativeProficiency: false, skillBonuses: [], features: [], notes: [], equipment: getEquipment(c), money, attacks: [], spellcasting: null, spells: [], resources: []};
    const grant = (type, id, source) => result.fixedProficiencies.push({type, id, source});
    const slot = (id, type, options, label, count = 1, extra = {}) => { for (let index = 0; index < count; index++) result.proficiencySlots.push({id: `creation:${id}:${index}`, type, options, label: count > 1 ? `${label} ${index + 1}` : label, ...extra}); };
    const feature = (name, description) => result.features.push({name, description});
    const resource = (name, max, rest = 'long-rest', recovery) => result.resources.push({name, max, rest, ...(recovery ? {recovery} : {})});
    const ONE_SHORT = 'одно применение восстанавливается после короткого отдыха, все — после долгого отдыха';

    if (c.class || c.race || c.background) { grant('language', 'common', 'Происхождение'); slot('language', 'language', rules.STANDARD_LANGUAGES, 'Язык персонажа', 2, {source: 'Происхождение'}); }
    speciesExtras();
    featExtras();
    if (!omitClass) classFeatures();
    const armorId = result.equipment.some(item => item.id === c.creation_worn_armor) && c.creation_worn_armor !== 'none' ? c.creation_worn_armor : null, worn = own(ARMOR, armorId);
    result.armor = worn ? {id: armorId, label: worn.label, type: worn.type, base: worn.base, strength: worn.strength, dexterity: worn.type !== 'heavy', dexterityCap: Number.isFinite(worn.dex) ? worn.dex : undefined, stealthDisadvantage: !!worn.stealthDisadvantage} : null;
    result.shield = c.creation_shield_equipped === 'yes' && result.equipment.some(item => item.id === 'shield');
    if (worn && !omitClass && styleOf(c) === 'defense') result.acBonus += 1;
    if (worn?.strength && Number(a.strength || 0) < worn.strength) result.notes.push(`Сила ниже ${worn.strength}: в этом доспехе скорость снижена на 10 футов.`);
    if (worn?.stealthDisadvantage) result.notes.push('Доспех даёт помеху на проверки Ловкости (Скрытность).');
    if (result.shield) result.notes.push('Щит занимает руку: перед атакой двуручным оружием его нужно снять действием «Использование». КД указан с надетым щитом.');
    spellExtras();
    if (!omitClass) {
      const mastery = masteryRule(c), pactWeapon = invocationOf(c) === 'pact-of-the-blade' ? one(c, 'pact_weapon', pactWeapons()) : null;
      result.attacks = buildAttacks({abilities: a, proficiencyBonus: pb, equipment: result.equipment, armor: result.armor, shield: result.shield, weapons: context.proficiencies?.weapons || rules.resolveProficiencies(c, result).weapons,
        styles: styleOf(c) ? [styleOf(c)] : [], mastered: mastery ? picked(c, 'weapon_mastery', mastery.options) : [], martialArts: c.class === 'monk', feats: originFeats(c).map(feat => feat.id), pactWeapon, spells: result.spells});
      result.notes.push(...result.features.map(item => `${item.name}: ${item.description}`));
    }
    return result;

    function speciesExtras() {
      if (c.race === 'aasimar') resource(`Исцеляющие руки (${pb}к4)`, 1);
      const dragon = own(DRAGONS, c.creation_dragonborn_ancestry);
      if (c.race === 'dragonborn') {
        if (dragon) { feature('Наследие драконов', `${dragon[0]}; сопротивление урону ${DAMAGE_TEXT[dragon[1]]}.`); feature('Оружие дыхания: урон', `${diceAt(total)}к10 урона ${DAMAGE_TEXT[dragon[1]]}; спасбросок Ловкости, Сл ${8 + pb + m('constitution')}, при успехе половина.`); }
        resource('Оружие дыхания', pb);
      }
      if (c.race === 'dwarf') resource('Знание камня', pb);
      if (c.race === 'goliath' && own(rules.RACES.goliath.subraces, c.race_sub)) resource({cloud: 'Прыжок облака', fire: 'Ожог огня', frost: 'Озноб мороза', hill: 'Низвержение холма', stone: 'Стойкость камня', storm: 'Гром бури'}[c.race_sub], pb);
      if (c.race === 'orc') { resource('Выброс адреналина', pb, 'short-rest'); resource('Непоколебимая стойкость', 1); }
      if (c.race === 'gnome' && c.race_sub === 'forest-gnome') resource('Разговор с животными без ячейки', pb);
    }
    function featExtras() {
      for (const feat of originFeats(c)) {
        const [label, description] = FEATS[feat.id];
        feature(`Черта: ${label}`, `${description} (${feat.source})`);
        if (feat.id === 'alert') result.initiativeProficiency = true;
        if (feat.id === 'tough') result.hpBonus += 2;
        if (feat.id === 'lucky') resource('Очки удачи', pb);
        if (feat.id === 'tavern-brawler') grant('weapon', 'improvised', `Черта: ${label}`);
        const source = {source: `Черта: ${label}`}, tag = isLesson(feat.owner) ? ' (уроки древних)' : isLevel(feat.owner) ? ` (${feat.level}-й уровень)` : '';
        if (feat.id === 'skilled') slot(`${feat.owner}-skilled`, 'skillOrTool', [...Object.keys(rules.SKILLS), ...Object.keys(rules.TOOLS)], `Одарённый${tag}: навык или инструмент`, 3, source);
        if (feat.id === 'crafter') slot(`${feat.owner}-crafter`, 'tool', FAST_CRAFTING, `Мастеровой${tag}: инструменты`, 3, source);
        if (feat.id === 'musician') slot(`${feat.owner}-musician`, 'tool', rules.INSTRUMENTS, `Музыкант${tag}: инструмент`, 3, source);
      }
    }
    function classFeatures() {
      const level = 1, order = orderOf(c), style = styleOf(c), invocation = invocationOf(c), mastery = masteryRule(c);
      if (c.class === 'barbarian') {
        feature('Ярость', 'Бонусным действием, без тяжёлого доспеха: преимущество на проверки и спасброски Силы, +2 к урону атак от Силы, сопротивление дробящему, колющему и рубящему урону. Нельзя сотворять заклинания и держать концентрацию. Длится до конца вашего следующего хода; продлевается атакой по врагу, вынужденным спасброском врага или бонусным действием, до 10 минут.');
        feature('Защита без доспехов', 'Без доспеха КД равен 10 + ЛОВ + ТЕЛ; щит разрешён.');
        resource('Ярость', 2, 'long-rest', ONE_SHORT);
      }
      if (c.class === 'bard') { feature('Бардовское вдохновение', 'Бонусным действием дайте кость к6 другому существу в пределах 60 футов: в течение часа оно может добавить её к проваленной проверке к20.'); resource('Бардовское вдохновение (к6)', Math.max(1, m('charisma'))); }
      if (order) {
        const [label, description] = ORDERS[c.class][order], source = c.class === 'cleric' ? 'Божественный орден' : 'Природный орден';
        feature(`${source}: ${label}`, description);
        if (order === 'protector' || order === 'warden') { grant('weapon', 'martial', source); grant('armor', order === 'protector' ? 'heavy' : 'medium', source); }
        else for (const skill of ['arcana', c.class === 'cleric' ? 'religion' : 'nature']) result.skillBonuses.push({skill, label, value: Math.max(1, m('wisdom'))});
      }
      if (c.class === 'druid') feature('Друидический язык', 'Вы знаете тайный язык друидов и умеете оставлять на нём скрытые послания. «Разговор с животными» всегда подготовлен.');
      if (c.class === 'fighter') { feature('Второе дыхание', `Бонусным действием восстановите 1к10 + ${level} хитов.`); resource('Второе дыхание', 2, 'long-rest', ONE_SHORT); }
      if (style) feature(`Боевой стиль: ${STYLES[style][0]}`, STYLES[style][1]);
      if (c.class === 'monk') { feature('Боевые искусства', 'Без доспеха и щита, безоружно или с оружием монаха: кость урона к6 вместо обычной, если она выше, Ловкость вместо Силы, в том числе для захвата и толчка, и безоружный удар бонусным действием.'); feature('Защита без доспехов', 'Без доспеха и щита КД равен 10 + ЛОВ + МДР.'); }
      if (c.class === 'paladin') { feature('Возложение рук', 'Бонусным действием касанием восстановите хиты из запаса; 5 хитов запаса снимают состояние «Отравленный».'); resource('Возложение рук (хиты)', 5 * level); }
      if (c.class === 'ranger') { feature('Избранный враг', '«Метка охотника» всегда подготовлена; её можно сотворять без ячейки.'); resource('Метка охотника без ячейки', 2); }
      if (c.class === 'rogue') {
        feature('Коварная атака', 'Раз в ход +1к6 урона при попадании фехтовальным или дальнобойным оружием с преимуществом либо если рядом с целью ваш дееспособный союзник, а помехи нет.');
        feature('Воровской жаргон', 'Вы знаете воровской жаргон и ещё один язык.');
        slot('rogue-language', 'language', [...rules.STANDARD_LANGUAGES, ...rules.RARE_LANGUAGES].filter(id => id !== 'thieves_cant'), 'Воровской жаргон: ещё один язык', 1, {source: 'Класс'});
      }
      if (c.class === 'sorcerer') { feature('Врождённое чародейство', 'Бонусным действием на 1 минуту: Сл заклинаний чародея +1 и преимущество на их броски атаки.'); resource('Врождённое чародейство', 2); }
      if (invocation) feature(`Воззвание: ${INVOCATIONS[invocation][0]}`, INVOCATIONS[invocation][1]);
      if (c.class === 'warlock') feature('Магия договора', 'Ячейка 1-го круга восстанавливается после короткого или долгого отдыха.');
      if (c.class === 'wizard') { feature('Знаток ритуалов', 'Ритуалы из книги можно сотворять без подготовки, если книга при вас.'); feature('Магическое восстановление', 'После короткого отдыха восстановите одну израсходованную ячейку 1-го круга.'); resource('Магическое восстановление', 1); }
      if (mastery) { const list = picked(c, 'weapon_mastery', mastery.options); if (list.length) feature('Оружейное мастерство', list.map(id => `${WEAPONS[id].label} — ${MASTERIES[WEAPONS[id].mastery][0]}`).join('; ') + '. После долгого отдыха выбор можно изменить.'); }
    }
    function spellExtras() {
      const picks = spellPicks(c, {omitClass}), {casting} = picks, push = (id, data) => result.spells.push({id, label: SPELL_NAMES[id], level: SPELLS[id].level, ...data});
      if (casting) {
        const {ability} = casting, source = CLASSES[c.class], pact = c.class === 'warlock', prepared = unique([...picks.selected('prepared'), ...casting.always]), book = picks.selected('spellbook');
        result.spellcasting = {ability, attackBonus: pb + m(ability), saveDC: 8 + pb + m(ability), slots: pact ? 1 : 2, slotLevel: 1, slotRecovery: pact ? 'short-rest' : 'long-rest', ...(pact ? {pactSlots: {level: 1, count: 1}} : {slotTiers: {1: 2}}),
          mode: c.class === 'wizard' ? 'book' : 'prepared', cantrips: picks.selected('cantrips'), known: [], spellbook: book, prepared, alwaysPrepared: casting.always, cantripCount: casting.cantripCount, preparedCount: casting.preparedCount};
        picks.selected('cantrips').forEach(id => push(id, {ability, source, status: 'cantrip'}));
        prepared.forEach(id => push(id, {ability, source, status: 'prepared', ...(casting.always.includes(id) ? {limitExempt: true, usage: 'Всегда подготовлено'} : {})}));
        book.filter(id => !prepared.includes(id)).forEach(id => push(id, {ability, source, status: 'spellbook'}));
      }
      result.spells.push(...picks.species.map(spell => ({...spell, status: 'racial', limitExempt: true})));
      for (const group of picks.groups.filter(item => item.feat)) {
        const {owner} = group.feat, ability = one(c, `${owner}_magic_ability`, MENTAL), source = 'Посвящённый в магию';
        for (const id of group.selected) push(id, SPELLS[id].level ? {ability, source, status: 'feat', usage: 'Без ячейки 1 раз / долгий отдых', limitExempt: true} : {ability, source, status: 'cantrip', limitExempt: true});
      }
      const invocation = omitClass ? null : invocationOf(c), free = {'armor-of-shadows': ['mage-armor', 'Без ячейки, только на себя'], 'pact-of-the-chain': ['find-familiar', 'Без ячейки, действием «Магия»']}[invocation];
      if (free) push(free[0], {ability: 'charisma', source: `Воззвание: ${INVOCATIONS[invocation][0]}`, status: 'invocation', usage: free[1], limitExempt: true, slotless: true});
      for (const id of [...picks.selected('tome_cantrips'), ...picks.selected('tome_rituals')]) push(id, {ability: 'charisma', source: 'Книга теней', status: 'invocation', limitExempt: true});
    }
  }

  // A secondary class brings its own features and spells, but no species, background, starting kit or second set of languages.
  const alone = c => ({...c, race: undefined, race_sub: undefined, background: undefined, creation_lesson_feats: undefined});
  const classChoices = (c = {}) => [...classOnlyChoices(c), ...spellChoices(alone(c))];
  // Only the questions the lesson feats ask; `taken` are cantrips the character already knows from other classes.
  function lessonChoices(c = {}, {taken = [], prefix = 'creation_lesson_'} = {}) {
    const lesson = group => group.id.startsWith(prefix), spells = spellPicks(c, {taken}).groups.map(group => choose(group.id, group.label, group.options, SPELL_NAMES, 'spells', group.count));
    return [...featChoices(c), ...spells].filter(lesson);
  }
  const namedOrders = Object.fromEntries(Object.entries(ORDERS).map(([id, list]) => [id, named(list)]));
  function classExtras(c = {}, context = {}) {
    const result = derive({...alone(c), creation_equipment: undefined}, context);
    return {...result, fixedProficiencies: result.fixedProficiencies.filter(grant => grant.source !== 'Происхождение'), proficiencySlots: result.proficiencySlots.filter(slot => slot.source !== 'Происхождение'), equipment: [], money: {}, attacks: [], armor: null, shield: false};
  }
  return {getChoices, validate, derive, classChoices, classExtras, buildAttacks, lessonChoices, lessonFeats, speciesProgress, masteryRule, INVOCATIONS: named(INVOCATIONS), ORDERS: namedOrders, CLASS_LABELS: CLASSES, weaponChoices: WEAPON_CHOICES, getEquipment, raceSpells: speciesSpells, spellList, originFeats, FEATS: named(FEATS), STYLES, MASTERIES, SPELL_NAMES, LISTS, WEAPONS, ARMOR, CASTING, CLASS_KITS, BACKGROUND_KITS};
});
