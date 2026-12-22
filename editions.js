/* Registry of the rules editions the wizard can run. The interface asks the active edition for its rules, creation options, spell cards and wording.
   To support a new feature for one edition (for example levelling for 2024), extend its record here instead of testing edition ids in the interface. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node
    ? {CharacterRules: require('./rules.js'), CreationOptions: require('./creation-options.js'), SpellInfo: require('./spell-info.js'), CharacterRules2024: require('./rules-2024.js'), CreationOptions2024: require('./creation-2024.js'), SpellInfo2024: require('./spells-2024.js')}
    : root);
  if (node) module.exports = api;
  else root.Editions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (modules) {
  'use strict';
  const DEFAULT = '2014';
  const EDITIONS = {
    2014: {
      id: '2014', label: 'Редакция 2014', hint: 'Книга игрока 2014 и дополнения. Создание и прокачка до 3-го уровня.',
      configFile: 'config.json', storageKey: 'dnd-character-draft-v2',
      rules: modules.CharacterRules, creation: modules.CreationOptions, spells: modules.SpellInfo,
      advancement: true, lssImport: true, bonusSource: 'race', classTips: {},
      scope: {text: 'Создание и прокачка до 3-го уровня, правила 2014 года. Доступность книг и дополнительных вариантов согласуйте с Мастером. Справка: ', link: 'https://5e14.dnd.su/newbie/character-creation/', linkLabel: 'правилам 5e14'},
      terms: {
        race: 'Раса', subrace: 'Подраса', races: 'Расы', chooseRace: 'Выберите расу', chooseSubrace: 'Выберите подрасу.', subraceLink: 'Подробнее о подрасе ↗', selectedRace: 'Выбранная раса',
        raceTraits: 'Особенности расы', raceChoices: 'Выборы расы', raceSearch: 'Найти расу или черту', raceSearchLabel: 'Поиск по расам', raceFilters: 'Фильтры рас',
        raceHint: 'Здесь появятся бонусы, подраса, особенности и обязательные дополнительные выборы.', raceSpell: 'от расы', nothingChosen: 'Класс и раса ещё не выбраны',
        bonusTitle: 'Бонусы расы', bonusFallback: 'раса', bonusFootnote: 'Итог и модификатор учитывают бонусы расы и выбранной черты.',
        proficiencyHelp: 'Навыки класса выбираются из списка класса. При совпадении выданных навыков или инструментов появляется отдельный выбор замены того же типа. Владение не складывается само с собой.'
      }
    },
    2024: {
      id: '2024', label: 'Редакция 2024', hint: 'Книга игрока 2024. Пока только создание персонажа 1-го уровня.',
      configFile: 'config-2024.json', storageKey: 'dnd-character-draft-2024',
      rules: modules.CharacterRules2024, creation: modules.CreationOptions2024, spells: modules.SpellInfo2024,
      advancement: false, lssImport: false, bonusSource: 'background',
      classTips: {ranger: 'Следопыт стреляет и фехтует Ловкостью, а заклинания уже с 1-го уровня использует через Мудрость. Телосложение даёт хиты.', paladin: 'Паладин бьёт Силой, а Харизма отвечает за заклинания, доступные уже с 1-го уровня. Телосложение даёт хиты.'},
      scope: {text: 'Создание персонажа 1-го уровня по Книге игрока 2024 года. Повышение уровня для этой редакции пока не поддерживается. Справка: ', link: 'https://next.dnd.su/', linkLabel: 'next.dnd.su'},
      terms: {
        race: 'Вид', subrace: 'Наследие', races: 'Виды', chooseRace: 'Выберите вид', chooseSubrace: 'Выберите наследие.', subraceLink: 'Подробнее о наследии ↗', selectedRace: 'Выбранный вид',
        raceTraits: 'Особенности вида', raceChoices: 'Выборы вида', raceSearch: 'Найти вид или особенность', raceSearchLabel: 'Поиск по видам', raceFilters: 'Фильтры видов',
        raceHint: 'Здесь появятся наследие, особенности и дополнительные выборы.', raceSpell: 'от вида', nothingChosen: 'Класс и вид ещё не выбраны',
        bonusTitle: 'Бонусы предыстории', bonusFallback: 'предыстория', bonusFootnote: 'Итог и модификатор учитывают прибавки предыстории.',
        proficiencyHelp: 'Навыки класса выбираются из списка класса. Если навык уже дан предысторией или видом, выберите в списке другой: владение не складывается само с собой.'
      }
    }
  };
  let currentId = DEFAULT;
  const get = id => Object.hasOwn(EDITIONS, String(id)) ? EDITIONS[id] : null;
  return {
    DEFAULT, list: Object.values(EDITIONS), get,
    current: () => EDITIONS[currentId],
    // An unknown id (an old or damaged setting) falls back to the default edition.
    select(id) { currentId = get(id) ? String(id) : DEFAULT; return EDITIONS[currentId]; }
  };
});
