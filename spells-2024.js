/* PHB 2024 cantrips and level 1 spells: class lists and short original reminders. Same get()/KINDS interface as spell-info.js.
   Mechanics and lists were checked against the 5etools XPHB data; Russian names follow next.dnd.su. */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./spell-info.js') : root.SpellInfo);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SpellInfo2024 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (base) {
  'use strict';
  const {SCHOOLS, KINDS} = base;
  const words = value => value ? value.split(' ') : [];
  const TIMES = {A: '1 действие', B: 'бонусное действие', R: 'реакция', M: '1 минута', H: '1 час'};
  // [level, name, school, purpose, casting time, range, reminder, flags: C — concentration, R — ritual]
  const RAW = {
    'acid-splash': [0, 'Брызги кислоты', 'evo', 'damage', 'A', '60 фт', 'Сфера радиусом 5 фт: спасбросок Ловкости или 1к6 урона кислотой.'],
    'blade-ward': [0, 'Защита от оружия', 'abj', 'support', 'A', 'на себя', 'До 1 минуты каждый бросок атаки по вам уменьшается на 1к4.', 'C'],
    'chill-touch': [0, 'Леденящее прикосновение', 'nec', 'damage', 'A', 'касание', 'Рукопашная атака: 1к10 некротического урона, цель не восстанавливает хиты до конца вашего следующего хода.'],
    'dancing-lights': [0, 'Пляшущие огоньки', 'ill', 'utility', 'A', '120 фт', 'До четырёх парящих огоньков дают тусклый свет; их можно перемещать бонусным действием.', 'C'],
    druidcraft: [0, 'Искусство друидов', 'tra', 'utility', 'A', '30 фт', 'Мелкие природные чудеса: прогноз погоды, распустившийся цветок, безвредные эффекты.'],
    'eldritch-blast': [0, 'Мистический заряд', 'evo', 'damage', 'A', '120 фт', 'Дальнобойная атака: 1к10 урона силовым полем.'],
    elementalism: [0, 'Элементализм', 'tra', 'utility', 'A', '30 фт', 'Малое управление воздухом, землёй, огнём или водой.'],
    'fire-bolt': [0, 'Огненный снаряд', 'evo', 'damage', 'A', '120 фт', 'Дальнобойная атака: 1к10 урона огнём, поджигает горючие предметы.'],
    friends: [0, 'Дружба', 'enc', 'control', 'A', '10 фт', 'Спасбросок Мудрости, иначе гуманоид очарован до 1 минуты; по окончании узнаёт о чарах.', 'C'],
    guidance: [0, 'Наставление', 'div', 'support', 'A', 'касание', 'Выберите навык: до 1 минуты цель добавляет 1к4 к проверкам с ним.', 'C'],
    light: [0, 'Свет', 'evo', 'utility', 'A', 'касание', 'Предмет час светится: 20 фт яркого и ещё 20 фт тусклого света.'],
    'mage-hand': [0, 'Волшебная рука', 'con', 'utility', 'A', '30 фт', 'Призрачная рука переносит предметы до 10 фунтов и открывает двери.'],
    mending: [0, 'Починка', 'tra', 'utility', 'M', 'касание', 'Восстанавливает один разрыв или разлом предмета.'],
    message: [0, 'Сообщение', 'tra', 'utility', 'A', '120 фт', 'Шёпотом передаёте сообщение существу, и оно может ответить.'],
    'mind-sliver': [0, 'Расщепление разума', 'enc', 'damage', 'A', '60 фт', 'Спасбросок Интеллекта или 1к6 психического урона и −1к4 к следующему спасброску.'],
    'minor-illusion': [0, 'Малая иллюзия', 'ill', 'utility', 'A', '30 фт', 'На минуту создаёт звук или неподвижный образ в кубе 5 фт.'],
    'poison-spray': [0, 'Ядовитые брызги', 'nec', 'damage', 'A', '30 фт', 'Дальнобойная атака: 1к12 урона ядом.'],
    prestidigitation: [0, 'Фокусы', 'tra', 'utility', 'A', '10 фт', 'Мелкие трюки: искры, запахи, чистка, нагрев, знак на предмете.'],
    'produce-flame': [0, 'Сотворение пламени', 'con', 'damage', 'B', 'на себя', 'Огонёк в руке светит 10 минут; действием «Магия» бросьте его на 60 фт: атака, 1к8 урона огнём.'],
    'ray-of-frost': [0, 'Луч холода', 'evo', 'damage', 'A', '60 фт', 'Дальнобойная атака: 1к8 урона холодом, скорость цели −10 фт до начала вашего следующего хода.'],
    resistance: [0, 'Сопротивление', 'abj', 'support', 'A', 'касание', 'Выберите тип урона: до 1 минуты раз в ход цель уменьшает такой урон на 1к4.', 'C'],
    'sacred-flame': [0, 'Священное пламя', 'evo', 'damage', 'A', '60 фт', 'Спасбросок Ловкости без бонуса укрытия или 1к8 урона излучением.'],
    shillelagh: [0, 'Шилейла', 'tra', 'support', 'B', 'на себя', 'Дубинка или боевой посох на минуту: кость урона к8, атака базовой характеристикой, обычный урон или силовое поле.'],
    'shocking-grasp': [0, 'Электрошок', 'evo', 'damage', 'A', 'касание', 'Рукопашная атака: 1к8 урона электричеством, цель не совершает провоцированные атаки до начала своего хода.'],
    'sorcerous-burst': [0, 'Чародейский выброс', 'evo', 'damage', 'A', '120 фт', 'Дальнобойная атака: 1к8 урона выбранного типа; за каждую 8 бросается ещё к8, но не больше модификатора базовой характеристики.'],
    'spare-the-dying': [0, 'Уход за умирающим', 'nec', 'support', 'A', '15 фт', 'Существо с 0 хитов становится стабильным.'],
    'starry-wisp': [0, 'Звёздный светлячок', 'evo', 'damage', 'A', '60 фт', 'Дальнобойная атака: 1к8 урона излучением; цель светится и не может быть невидимой до конца вашего следующего хода.'],
    thaumaturgy: [0, 'Чудотворство', 'tra', 'utility', 'A', '30 фт', 'Знаки сверхъестественной силы: громкий голос, дрожь земли, мерцание огня.'],
    'thorn-whip': [0, 'Терновый кнут', 'tra', 'damage', 'A', '30 фт', 'Рукопашная атака: 1к6 колющего урона, цель не больше Большого размера подтягивается до 10 фт.'],
    thunderclap: [0, 'Раскат грома', 'evo', 'damage', 'A', '5 фт', 'Каждое существо рядом: спасбросок Телосложения или 1к6 урона звуком.'],
    'toll-the-dead': [0, 'Погребальный звон', 'nec', 'damage', 'A', '60 фт', 'Спасбросок Мудрости или 1к8 некротического урона (1к12, если цель ранена).'],
    'true-strike': [0, 'Меткий удар', 'div', 'damage', 'A', 'на себя', 'Атака оружием с базовой характеристикой заклинаний; урон обычный или излучением.'],
    'vicious-mockery': [0, 'Злая насмешка', 'enc', 'damage', 'A', '60 фт', 'Спасбросок Мудрости или 1к6 психического урона и помеха на следующую атаку.'],
    'word-of-radiance': [0, 'Слово сияния', 'evo', 'damage', 'A', '5 фт', 'Выбранные существа рядом: спасбросок Телосложения или 1к6 урона излучением.'],

    alarm: [1, 'Сигнал тревоги', 'abj', 'utility', 'M', '30 фт', 'На 8 часов предупреждает о вторжении в охраняемую область.', 'R'],
    'animal-friendship': [1, 'Дружба с животными', 'enc', 'control', 'A', '30 фт', 'Спасбросок Мудрости, иначе зверь очарован на 24 часа.'],
    'armor-of-agathys': [1, 'Доспех Агатиса', 'abj', 'support', 'B', 'на себя', '5 временных хитов; пока они есть, попавший по вам в ближнем бою получает 5 урона холодом.'],
    'arms-of-hadar': [1, 'Руки Хадара', 'con', 'damage', 'A', '10 фт', 'Существа рядом: спасбросок Силы или 2к6 некротического урона и нет реакций; при успехе половина урона.'],
    bane: [1, 'Порча', 'enc', 'control', 'A', '30 фт', 'До трёх существ при провале спасброска Харизмы вычитают 1к4 из атак и спасбросков.', 'C'],
    bless: [1, 'Благословение', 'enc', 'support', 'A', '30 фт', 'До трёх существ добавляют 1к4 к атакам и спасброскам.', 'C'],
    'burning-hands': [1, 'Огненные ладони', 'evo', 'damage', 'A', 'конус 15 фт', 'Спасбросок Ловкости: 3к6 урона огнём или половина.'],
    'charm-person': [1, 'Очарование личности', 'enc', 'control', 'A', '30 фт', 'Спасбросок Мудрости, иначе гуманоид очарован на час.'],
    'chromatic-orb': [1, 'Хроматический шар', 'evo', 'damage', 'A', '90 фт', 'Дальнобойная атака: 3к8 урона выбранной стихией; при одинаковых костях перескакивает на новую цель.'],
    'color-spray': [1, 'Сверкающие брызги', 'ill', 'control', 'A', 'конус 15 фт', 'Спасбросок Телосложения, иначе существа ослеплены до конца вашего следующего хода.'],
    command: [1, 'Приказ', 'enc', 'control', 'A', '60 фт', 'Спасбросок Мудрости, иначе цель выполняет приказ из одного слова в свой следующий ход.'],
    'compelled-duel': [1, 'Вызов на дуэль', 'enc', 'control', 'B', '30 фт', 'Спасбросок Мудрости, иначе цель атакует остальных с помехой и не может далеко от вас отойти.', 'C'],
    'comprehend-languages': [1, 'Понимание языков', 'div', 'utility', 'A', 'на себя', 'Час понимаете устную речь и письменный текст, которого касаетесь.', 'R'],
    'create-or-destroy-water': [1, 'Сотворение или уничтожение воды', 'tra', 'utility', 'A', '30 фт', 'Создаёт до 10 галлонов воды или дождь либо уничтожает воду или туман.'],
    'cure-wounds': [1, 'Лечение ран', 'abj', 'support', 'A', 'касание', 'Восстанавливает 2к8 + модификатор базовой характеристики хитов.'],
    'detect-evil-and-good': [1, 'Обнаружение добра и зла', 'div', 'utility', 'A', 'на себя', 'До 10 минут чувствуете аберраций, небожителей, фей, исчадий, нежить и элементалей в 30 фт.', 'C'],
    'detect-magic': [1, 'Обнаружение магии', 'div', 'utility', 'A', 'на себя', 'До 10 минут чувствуете магию в 30 фт и её школу.', 'CR'],
    'detect-poison-and-disease': [1, 'Обнаружение болезней и ядов', 'div', 'utility', 'A', 'на себя', 'До 10 минут чувствуете яды, ядовитых существ и магические инфекции в 30 фт.', 'CR'],
    'disguise-self': [1, 'Маскировка', 'ill', 'utility', 'A', 'на себя', 'На час меняете облик, одежду и снаряжение иллюзией.'],
    'dissonant-whispers': [1, 'Диссонирующий шёпот', 'enc', 'damage', 'A', '60 фт', 'Спасбросок Мудрости: 3к6 психического урона и бегство реакцией или половина урона.'],
    'divine-favor': [1, 'Божественное благоволение', 'tra', 'support', 'B', 'на себя', 'Минуту атаки оружием наносят дополнительно 1к4 урона излучением.'],
    'divine-smite': [1, 'Божественная кара', 'evo', 'damage', 'B', 'на себя', 'Сразу после попадания в ближнем бою: +2к8 урона излучением, ещё +1к8 исчадию или нежити.'],
    'ensnaring-strike': [1, 'Опутывающий удар', 'con', 'control', 'B', 'на себя', 'Сразу после попадания оружием: спасбросок Силы, иначе цель опутана и получает 1к6 урона в начале хода.', 'C'],
    entangle: [1, 'Опутывание', 'con', 'control', 'A', '90 фт', 'Квадрат 20 фт зарастает: спасбросок Силы, иначе существа опутаны.', 'C'],
    'expeditious-retreat': [1, 'Поспешное отступление', 'tra', 'utility', 'B', 'на себя', 'Рывок сразу и бонусным действием каждый ход до 10 минут.', 'C'],
    'faerie-fire': [1, 'Огонь фей', 'evo', 'support', 'A', '60 фт', 'Куб 20 фт: спасбросок Ловкости, иначе атаки по существам идут с преимуществом.', 'C'],
    'false-life': [1, 'Псевдожизнь', 'nec', 'support', 'A', 'на себя', 'Даёт 2к4 + 4 временных хита.'],
    'feather-fall': [1, 'Падение пёрышком', 'tra', 'support', 'R', '60 фт', 'До пяти падающих существ снижаются медленно и не получают урона.'],
    'find-familiar': [1, 'Обретение фамильяра', 'con', 'utility', 'H', '10 фт', 'Призывает духа-помощника в облике животного.', 'R'],
    'fog-cloud': [1, 'Туманное облако', 'con', 'control', 'A', '120 фт', 'Сфера тумана радиусом 20 фт сильно заслоняет обзор до часа.', 'C'],
    goodberry: [1, 'Добряника', 'con', 'support', 'A', 'на себя', '10 ягод на 24 часа: съеденная бонусным действием ягода восстанавливает 1 хит и насыщает на день.'],
    grease: [1, 'Намасливание', 'con', 'control', 'A', '60 фт', 'Скользкий квадрат 10 фт: спасбросок Ловкости, иначе падение.'],
    'guiding-bolt': [1, 'Направляющий снаряд', 'evo', 'damage', 'A', '120 фт', 'Дальнобойная атака: 4к6 урона излучением, следующая атака по цели с преимуществом.'],
    'hail-of-thorns': [1, 'Град шипов', 'con', 'damage', 'B', 'на себя', 'Сразу после попадания дальнобойным оружием: цель и соседи получают 1к10 колющего урона (Ловкость — половина).'],
    'healing-word': [1, 'Лечащее слово', 'abj', 'support', 'B', '60 фт', 'Восстанавливает 2к4 + модификатор базовой характеристики хитов.'],
    'hellish-rebuke': [1, 'Адское возмездие', 'evo', 'damage', 'R', '60 фт', 'В ответ на урон: спасбросок Ловкости, 2к10 урона огнём или половина.'],
    heroism: [1, 'Героизм', 'enc', 'support', 'A', 'касание', 'Цель не боится и в начале каждого хода получает временные хиты, равные модификатору базовой характеристики.', 'C'],
    hex: [1, 'Сглаз', 'enc', 'damage', 'B', '90 фт', 'Ваши попадания по цели наносят ещё 1к6 некротического урона; помеха на проверки выбранной характеристики.', 'C'],
    'hunters-mark': [1, 'Метка охотника', 'div', 'damage', 'B', '90 фт', 'Ваши попадания по цели наносят ещё 1к6 урона силовым полем; её легче выслеживать.', 'C'],
    'ice-knife': [1, 'Ледяной кинжал', 'con', 'damage', 'A', '60 фт', 'Дальнобойная атака: 1к10 колющего; затем взрыв в 5 фт, 2к6 урона холодом (спасбросок Ловкости).'],
    identify: [1, 'Опознание', 'div', 'utility', 'M', 'касание', 'Раскрывает свойства магического предмета или действующие заклинания.', 'R'],
    'illusory-script': [1, 'Иллюзорные письмена', 'ill', 'utility', 'M', 'касание', 'Тайное послание на 10 дней, понятное только выбранным читателям.', 'R'],
    'inflict-wounds': [1, 'Нанесение ран', 'nec', 'damage', 'A', 'касание', 'Спасбросок Телосложения: 2к10 некротического урона или половина.'],
    jump: [1, 'Прыжок', 'tra', 'utility', 'B', 'касание', 'Минуту раз в ход цель может прыгнуть до 30 фт, потратив 10 фт перемещения.'],
    longstrider: [1, 'Скороход', 'tra', 'support', 'A', 'касание', 'Скорость цели +10 фт на час.'],
    'mage-armor': [1, 'Доспехи мага', 'abj', 'support', 'A', 'касание', 'На 8 часов базовый КД цели без доспеха — 13 + Ловкость.'],
    'magic-missile': [1, 'Волшебная стрела', 'evo', 'damage', 'A', '120 фт', 'Три дротика без промаха, каждый наносит 1к4 + 1 урона силовым полем.'],
    'protection-from-evil-and-good': [1, 'Защита от добра и зла', 'abj', 'support', 'A', 'касание', 'Аберрации, исчадия, нежить и другие атакуют цель с помехой, не могут её очаровать или испугать.', 'C'],
    'purify-food-and-drink': [1, 'Очищение пищи и питья', 'tra', 'utility', 'A', '10 фт', 'Очищает еду и питьё в сфере 5 фт от яда и гнили.', 'R'],
    'ray-of-sickness': [1, 'Луч болезни', 'nec', 'damage', 'A', '60 фт', 'Дальнобойная атака: 2к8 урона ядом, цель отравлена до конца вашего следующего хода.'],
    sanctuary: [1, 'Убежище', 'abj', 'support', 'B', '30 фт', 'Чтобы атаковать защищённого, враг должен преуспеть в спасброске Мудрости.'],
    'searing-smite': [1, 'Палящая кара', 'evo', 'damage', 'B', 'на себя', 'Сразу после попадания: +1к6 урона огнём и ещё 1к6 в начале каждого хода цели до успеха спасброска Телосложения.'],
    shield: [1, 'Щит', 'abj', 'support', 'R', 'на себя', 'Реакция: +5 к КД до начала вашего следующего хода и защита от «Волшебной стрелы».'],
    'shield-of-faith': [1, 'Щит веры', 'abj', 'support', 'B', '60 фт', 'Цель получает +2 к КД на срок до 10 минут.', 'C'],
    'silent-image': [1, 'Безмолвный образ', 'ill', 'utility', 'A', '60 фт', 'Беззвучная подвижная иллюзия размером до куба 15 фт.', 'C'],
    sleep: [1, 'Усыпление', 'enc', 'control', 'A', '60 фт', 'Сфера 5 фт: спасбросок Мудрости, иначе недееспособность, а после второго провала — сон.', 'C'],
    'speak-with-animals': [1, 'Разговор с животными', 'div', 'utility', 'A', 'на себя', '10 минут понимаете зверей и можете с ними говорить.', 'R'],
    'tashas-hideous-laughter': [1, 'Жуткий смех Таши', 'enc', 'control', 'A', '30 фт', 'Спасбросок Мудрости, иначе цель падает от хохота и недееспособна.', 'C'],
    'tensers-floating-disk': [1, 'Парящий диск Тензера', 'con', 'utility', 'A', '30 фт', 'Парящий диск час везёт за вами до 500 фунтов груза.', 'R'],
    'thunderous-smite': [1, 'Громовая кара', 'evo', 'damage', 'B', 'на себя', 'Сразу после попадания: +2к6 урона звуком; спасбросок Силы, иначе отталкивание на 10 фт и падение.'],
    thunderwave: [1, 'Волна грома', 'evo', 'damage', 'A', 'куб 15 фт', 'Спасбросок Телосложения: 2к8 урона звуком и отталкивание на 10 фт или половина урона.'],
    'unseen-servant': [1, 'Невидимый слуга', 'con', 'utility', 'A', '60 фт', 'Невидимый слуга час выполняет простые поручения.', 'R'],
    'witch-bolt': [1, 'Ведьмин снаряд', 'evo', 'damage', 'A', '60 фт', 'Дальнобойная атака: 2к12 урона электричеством, затем бонусным действием ещё 1к12 каждый ход.', 'C'],
    'wrathful-smite': [1, 'Гневная кара', 'nec', 'damage', 'B', 'на себя', 'Сразу после попадания: +1к6 некротического урона; спасбросок Мудрости, иначе цель испугана.']
  };
  const LISTS = {
    bard: ['blade-ward dancing-lights friends light mage-hand mending message minor-illusion prestidigitation starry-wisp thunderclap true-strike vicious-mockery', 'animal-friendship bane charm-person color-spray command comprehend-languages cure-wounds detect-magic disguise-self dissonant-whispers faerie-fire feather-fall healing-word heroism identify illusory-script longstrider silent-image sleep speak-with-animals tashas-hideous-laughter thunderwave unseen-servant'],
    cleric: ['guidance light mending resistance sacred-flame spare-the-dying thaumaturgy toll-the-dead word-of-radiance', 'bane bless command create-or-destroy-water cure-wounds detect-evil-and-good detect-magic detect-poison-and-disease guiding-bolt healing-word inflict-wounds protection-from-evil-and-good purify-food-and-drink sanctuary shield-of-faith'],
    druid: ['druidcraft elementalism guidance mending message poison-spray produce-flame resistance shillelagh spare-the-dying starry-wisp thorn-whip thunderclap', 'animal-friendship charm-person create-or-destroy-water cure-wounds detect-magic detect-poison-and-disease entangle faerie-fire fog-cloud goodberry healing-word ice-knife jump longstrider protection-from-evil-and-good purify-food-and-drink speak-with-animals thunderwave'],
    paladin: ['', 'bless command compelled-duel cure-wounds detect-evil-and-good detect-magic detect-poison-and-disease divine-favor divine-smite heroism protection-from-evil-and-good purify-food-and-drink searing-smite shield-of-faith thunderous-smite wrathful-smite'],
    ranger: ['', 'alarm animal-friendship cure-wounds detect-magic detect-poison-and-disease ensnaring-strike entangle fog-cloud goodberry hail-of-thorns hunters-mark jump longstrider speak-with-animals'],
    sorcerer: ['acid-splash blade-ward chill-touch dancing-lights elementalism fire-bolt friends light mage-hand mending message mind-sliver minor-illusion poison-spray prestidigitation ray-of-frost shocking-grasp sorcerous-burst thunderclap true-strike', 'burning-hands charm-person chromatic-orb color-spray comprehend-languages detect-magic disguise-self expeditious-retreat false-life feather-fall fog-cloud grease ice-knife jump mage-armor magic-missile ray-of-sickness shield silent-image sleep thunderwave witch-bolt'],
    warlock: ['blade-ward chill-touch eldritch-blast friends mage-hand mind-sliver minor-illusion poison-spray prestidigitation thunderclap toll-the-dead true-strike', 'armor-of-agathys arms-of-hadar bane charm-person comprehend-languages detect-magic expeditious-retreat hellish-rebuke hex illusory-script protection-from-evil-and-good speak-with-animals tashas-hideous-laughter unseen-servant witch-bolt'],
    wizard: ['acid-splash blade-ward chill-touch dancing-lights elementalism fire-bolt friends light mage-hand mending message mind-sliver minor-illusion poison-spray prestidigitation ray-of-frost shocking-grasp thunderclap toll-the-dead true-strike', 'alarm burning-hands charm-person chromatic-orb color-spray comprehend-languages detect-magic disguise-self expeditious-retreat false-life feather-fall find-familiar fog-cloud grease ice-knife identify illusory-script jump longstrider mage-armor magic-missile protection-from-evil-and-good ray-of-sickness shield silent-image sleep tashas-hideous-laughter tensers-floating-disk thunderwave unseen-servant witch-bolt']
  };
  for (const id of Object.keys(LISTS)) LISTS[id] = LISTS[id].map(words);
  const SPELLS = Object.fromEntries(Object.entries(RAW).map(([id, [level, label, school, kind, time, range, text, flags = '']]) => [id, {
    id, level, label, source: 'PH24', school, schoolLabel: SCHOOLS[school], kind, kindLabel: KINDS[kind], time: TIMES[time], range, text, concentration: flags.includes('C'), ritual: flags.includes('R')
  }]));
  const get = id => Object.hasOwn(SPELLS, id) ? SPELLS[id] : null;
  return {SCHOOLS, KINDS, SPELLS, LISTS, get};
});
