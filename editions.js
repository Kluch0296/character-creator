/* Registry of the rules editions the wizard can run. The interface asks the active edition for its rules, creation options, spell cards and wording.
   To support a new feature for one edition (for example levelling for 2024), extend its record here instead of testing edition ids in the interface. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node
    ? {CharacterRules: require('./rules.js'), LevelUpData: require('./levelup-data.js'), LevelUpRules: require('./levelup-rules.js'), CreationOptions: require('./creation-options.js'), SpellInfo: require('./spell-info.js'), CharacterRules2024: require('./rules-2024.js'), CreationOptions2024: require('./creation-2024.js'), SpellInfo2024: require('./spells-2024.js'), LevelUpRules2024: require('./advancement-2024.js')}
    : root);
  if (node) module.exports = api;
  else root.Editions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (modules) {
  'use strict';
  const DEFAULT = '2014';
  const EDITIONS = {
    2014: {
      id: '2014', label: 'Редакция 2014', hint: 'Книга игрока 2014 и дополнения. Создание и прокачка до 19-го уровня.',
      configFile: 'config.json', storageKey: 'dnd-character-draft-v2',
      rules: modules.CharacterRules, creation: modules.CreationOptions, spells: modules.SpellInfo, levelup: modules.LevelUpRules,
      advancement: true, lssImport: true, bonusSource: 'race', classTips: {},
      // Drafts written by older releases of this edition are migrated when they are loaded.
      legacyMigrations: true,
      classUrl: id => `https://5e14.dnd.su/class/${modules.LevelUpData.references[id]}/`,
      multiclassNote: 'Продолжите текущий класс или возьмите первый уровень другого. Мультиклассирование — опциональное правило, согласуйте его с Мастером.',
      // Reminder on the level-up review about forms that are chosen at the table rather than saved on the sheet.
      formsNote: extra => (extra.classes || []).some(x => x.id === 'druid' && x.level >= 2) || (extra.subclasses || []).some(s => ['stars', 'armorer', 'artillerist', 'drakewarden', 'lunar', 'beast'].includes(s.id)) || (extra.features || []).some(f => f.name === 'Предмет договора' && /^(Клинок|Цепь):/.test(f.description || ''))
        ? 'Формы Дикого облика, звёздные формы, облик зверя (укус, когти или хвост), модель доспеха, пушка, эссенция дракончика, формы оружия/фамильяра и лунная фаза выбираются при применении или отдыхе по своим правилам.' : '',
      scope: {text: 'Создание и прокачка до 19-го уровня, правила 2014 года. Доступность книг и дополнительных вариантов согласуйте с Мастером. Справка: ', link: 'https://5e14.dnd.su/newbie/character-creation/', linkLabel: 'правилам 5e14'},
      terms: {
        race: 'Раса', subrace: 'Подраса', races: 'Расы', chooseRace: 'Выберите расу', chooseSubrace: 'Выберите подрасу.', subraceLink: 'Подробнее о подрасе ↗', selectedRace: 'Выбранная раса',
        raceTraits: 'Особенности расы', raceChoices: 'Выборы расы', raceSearch: 'Найти расу или черту', raceSearchLabel: 'Поиск по расам', raceFilters: 'Фильтры рас',
        raceHint: 'Здесь появятся бонусы, подраса, особенности и обязательные дополнительные выборы.', raceSpell: 'от расы', nothingChosen: 'Класс и раса ещё не выбраны',
        bonusTitle: 'Бонусы расы', bonusFallback: 'раса', bonusFootnote: 'Итог и модификатор учитывают бонусы расы и выбранной черты.',
        proficiencyHelp: 'Навыки класса выбираются из списка класса. При совпадении выданных навыков или инструментов появляется отдельный выбор замены того же типа. Владение не складывается само с собой.'
      }
    },
    2024: {
      id: '2024', label: 'Редакция 2024', hint: 'Книга игрока 2024. Создание и прокачка до 18-го уровня.',
      configFile: 'config-2024.json', storageKey: 'dnd-character-draft-2024',
      rules: modules.CharacterRules2024, creation: modules.CreationOptions2024, spells: modules.SpellInfo2024, levelup: modules.LevelUpRules2024,
      advancement: true, lssImport: true, bonusSource: 'background',
      classUrl: id => `https://next.dnd.su/class/${id}/`,
      multiclassNote: 'Продолжите текущий класс или возьмите первый уровень другого: мультиклассирование — обычное правило Книги игрока 2024 года.',
      formsNote: extra => (extra.classes || []).some(x => x.id === 'druid' && x.level >= 2) || (extra.features || []).some(f => /^Воззвание: Договор (клинка|цепи)/.test(f.name || ''))
        ? 'Формы Дикого облика, звёздные формы, облик фамильяра и оружия договора выбираются при применении или отдыхе по своим правилам.' : '',
      // «Не заменять» (value 'none') stays visible under any picker filter and does not stop a spell list from being drawn as spell cards.
      pinKeepOption: true,
      showSubclasses: true,
      lssCardsNote: 'Мастер подставляет карточки заклинаний из каталога LSS 2024 года и обновляет их при выгрузке; карточки, которые вы добавили в лист сами, сохраняются.',
      lssTextNote: 'Карточек нет ни у одного заклинания героя, поэтому на сайте вкладка заклинаний откроется в текстовом режиме: в нём видны круги и ячейки. После добавления карточек переключите режим в настройках заклинаний листа.',
      classTips: {ranger: 'Следопыт стреляет и фехтует Ловкостью, а заклинания уже с 1-го уровня использует через Мудрость. Телосложение даёт хиты.', paladin: 'Паладин бьёт Силой, а Харизма отвечает за заклинания, доступные уже с 1-го уровня. Телосложение даёт хиты.'},
      scope: {text: 'Создание и прокачка до 18-го уровня по Книге игрока 2024 года. Справка: ', link: 'https://next.dnd.su/', linkLabel: 'next.dnd.su'},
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
