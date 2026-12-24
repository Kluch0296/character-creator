// One hero per subclass of the catalogue, taken through the levels from 6 to the limit. Split over several files to keep each one short.
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,advance,extras,stats}=require('./characters');
const L=require('../../levelup-rules'),D=require('../../levelup-data');
const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const at=(cls,sub,to)=>{let c=create(cls,sub,BOUND[cls]?{[BOUND[cls]]:sub}:{});for(let level=2;level<=to;level++)c=advance(c,sub);return c;};
const feature=(c,name)=>extras(c).features.find(f=>f.name===name);
const clean=c=>{const result=L.inspect(c,context(c));assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);};
// One feature that must be present at 6 for every subclass that gets one. Fighters only get an ability score improvement.
const FEATURE={
 barbarian:{berserker:'Бездумная ярость','totem-warrior':'Аспект зверя',battlerager:'Полное безрассудство','ancestral-guardian':'Щит предков','storm-herald':'Душа бури',zealot:'Концентрация фанатика',beast:'Звериная душа','wild-magic':'Поддерживающая магия',giant:'Стихийный тесак'},
 bard:{lore:'Дополнительные секреты магии',valor:'Дополнительная атака',glamour:'Мантия величия',swords:'Дополнительная атака',whispers:'Мантия шёпотов',creation:'Оживляющее выступление',eloquence:'Неисчерпаемое вдохновение',spirits:'Спиритический сеанс'},
 cleric:{knowledge:'Божественный канал: чтение мыслей',life:'Благословенный целитель',light:'Улучшенная вспышка',nature:'Сдерживание стихий',tempest:'Удар грома',trickery:'Божественный канал: плащ теней',war:'Божественный канал: благословение бога войны',death:'Неизбежное разрушение',arcana:'Разрушитель заклинаний',forge:'Душа кузницы',grave:'Страж на пороге смерти',order:'Воплощение закона',peace:'Защитная связь',twilight:'Шаги ночи'},
 druid:{land:'Тропами земли',moon:'Природный удар',dreams:'Очаг лунного света и тени',shepherd:'Могущественный призыватель',spores:'Грибковая инфекция',stars:'Космическое знамение',wildfire:'Усиленная связь'},
 monk:{shadow:'Шаг тени','four-elements':'Энергетические удары','open-hand':'Исцеление тела','long-death':'Час жатвы','drunken-master':'Пьяная походка',kensei:'Единство с клинком','sun-soul':'Удар пылающей дуги',mercy:'Прикосновение целителя','astral-self':'Лик астрального тела','ascendant-dragon':'Расправленные крылья'},
 paladin:{devotion:'Аура защиты',ancients:'Аура защиты',vengeance:'Аура защиты',oathbreaker:'Аура защиты',crown:'Аура защиты',conquest:'Аура защиты',redemption:'Аура защиты',glory:'Аура защиты',watchers:'Аура защиты'},
 ranger:Object.fromEntries(D.subclasses.filter(s=>s.class==='ranger').map(s=>[s.id,'Ещё один избранный враг'])),
 rogue:Object.fromEntries(D.subclasses.filter(s=>s.class==='rogue').map(s=>[s.id,'Компетентность'])),
 sorcerer:{draconic:'Родство со стихией',wild:'Подчинение удачи','divine-soul':'Усиленное лечение',shadow:'Гончая дурного знамения',storm:'Сердце шторма','aberrant-mind':'Псионическое чародейство','clockwork-soul':'Бастион закона',lunar:'Лунные дары'},
 warlock:{archfey:'Туманное исчезновение',fiend:'Удача Темнейшего','great-old-one':'Энтропическая опека',undying:'Отринув смерть',celestial:'Сияющая душа',hexblade:'Проклятый спектр',fathomless:'Океаническая душа',genie:'Стихийный дар',undead:'Затронутый могилой'},
 wizard:{abjuration:'Проекция защиты',conjuration:'Безопасное перемещение',divination:'Эксперт прорицания',enchantment:'Инстинктивное очарование',evocation:'Мощный заговор',illusion:'Пластичные иллюзии',necromancy:'Неживые рабы',transmutation:'Камень преобразования',war:'Всплеск мощи',chronurgy:'Кратковременный стазис',graviturgy:'Гравитационный колодец',bladesinging:'Дополнительная атака',scribes:'Пробуждение разума'},
 artificer:Object.fromEntries(D.subclasses.filter(s=>s.class==='artificer').map(s=>[s.id,'Компетентность во владении инструментами'])),
 fighter:{}
};

// What level 7 brings: a named feature where the subclass or class has one, 4th-circle slots for full casters.
const SEVENTH={
 barbarian:()=>'Дикий инстинкт',monk:()=>'Увёртливость',rogue:()=>'Увёртливость',artificer:()=>'Проблеск гениальности',
 paladin:id=>({devotion:'Аура преданности',ancients:'Аура опеки',vengeance:'Неумолимый мститель',oathbreaker:'Аура ненависти',crown:'Божественная преданность',conquest:'Аура покорения',redemption:'Аура защитника',glory:'Аура рвения',watchers:'Аура стража'})[id],
 ranger:id=>({drakewarden:'Единство клыков и чешуи','beast-master':'Исключительная дрессировка',hunter:'Оборонительная тактика','fey-wanderer':'Заманивающий трюк',swarmkeeper:'Извивающаяся волна','gloom-stalker':'Железный разум','horizon-walker':'Эфирный шаг','monster-slayer':'Сверхъестественная защита'})[id],
 fighter:id=>({'echo-knight':'Аватар эха','battle-master':'Познай своего врага',champion:'Выдающийся атлет','eldritch-knight':'Боевая магия',banneret:'Королевский посланник','psi-warrior':'Адепт телекинеза','rune-knight':'Рунический щит','arcane-archer':'Странствующая стрела',cavalier:'Защитный манёвр',samurai:'Элегантный придворный'})[id]
};

// What level 8 brings: cleric domains their strike or spellcasting bonus; everyone an ability score improvement.
const STRIKE=['death','life','nature','tempest','trickery','war','order','twilight','forge'];

// What level 9 brings: a named feature where the subclass or class has one, 3rd or 5th circle slots and a fifth invocation otherwise.
const NINTH={
 barbarian:()=>'Сильный критический удар',bard:()=>'Песнь отдыха (к8)',monk:()=>'Движение по стенам и воде',
 rogue:id=>({'arcane-trickster':'Магическая засада',assassin:'Мастерство проникновения',thief:'Высшая скрытность',inquisitive:'Пристальный взгляд',mastermind:'Проницательный манипулятор',scout:'Превосходная мобильность',swashbuckler:'Щегольство',phantom:'Знаки ушедших',soulknife:'Клинки души'})[id],
 artificer:id=>({alchemist:'Восстанавливающие реагенты',armorer:'Модификации доспеха',artillerist:'Взрывная пушка','battle-smith':'Магический разряд'})[id]
};
// What level 10 brings; rogues take an ability score improvement, sorcerers a metamagic option.
const TENTH={
 barbarian:id=>({berserker:'Пугающее присутствие','totem-warrior':'Гуляющий с духами',battlerager:'Налёт бушующего в бою','ancestral-guardian':'Совет предков','storm-herald':'Ограждающая буря',zealot:'Фанатичное присутствие',beast:'Заразная ярость','wild-magic':'Нестабильная отдача',giant:'Пробуждение мощи'})[id],
 bard:()=>'Тайны магии',cleric:()=>'Божественное вмешательство',monk:()=>'Чистота тела',paladin:()=>'Аура отваги',ranger:()=>'Маскировка на виду',artificer:()=>'Эксперт в обращении с магическими предметами',
 druid:id=>({land:'Покровительство природы',moon:'Стихийный дикий облик',dreams:'Скрытые пути',shepherd:'Дух защитник',spores:'Распространение спор',stars:'Мерцающие созвездия',wildfire:'Прижигающее пламя'})[id],
 fighter:id=>({champion:'Дополнительный боевой стиль','eldritch-knight':'Мистический удар',banneret:'Вдохновляющий всплеск',cavalier:'Держать строй',samurai:'Неутомимая душа','echo-knight':'Эхо-мученик','psi-warrior':'Защищённый разум','rune-knight':'Великий рост'})[id],
 warlock:id=>({archfey:'Чарующая защита',fiend:'Устойчивость исчадия','great-old-one':'Ментальный щит',undying:'Бессмертная природа',celestial:'Небесное сопротивление',hexblade:'Проклятый доспех',fathomless:'Опутывающие щупальца',genie:'Спасительный сосуд',undead:'Омертвевшая оболочка'})[id],
 wizard:id=>({abjuration:'Улучшенное ограждение',conjuration:'Фокусированный вызов',divination:'Третий глаз',enchantment:'Усиленное очарование',evocation:'Усиленное воплощение',illusion:'Собственная иллюзорность',necromancy:'Единение с не-жизнью',transmutation:'Перевёртыш',war:'Стойкая магия',chronurgy:'Сжатие магии',graviturgy:'Агрессивное притяжение',bladesinging:'Песнь защиты',scribes:'Мастер скриптория'})[id]
};
// What level 11 brings: a named feature where the class or subclass has one.
const ELEVENTH={
 barbarian:()=>'Непреклонная ярость',paladin:()=>'Улучшенная божественная кара',rogue:()=>'Надёжный талант',artificer:()=>'Хранящий заклинания предмет',warlock:()=>'Таинственный арканум (6-й круг)',
 monk:id=>({'ascendant-dragon':'Аспект вирма','four-elements':null,'open-hand':'Умиротворение',shadow:'Плащ теней','long-death':'Мастерство смерти','astral-self':'Торс астрального тела',mercy:'Шквал исцеления и повреждения','drunken-master':'Удача пьяницы',kensei:'Заостренный клинок','sun-soul':'Пылающий солнечный взрыв'})[id],
 ranger:id=>({drakewarden:'Дыхание дрейка','beast-master':'Звериная ярость',hunter:'Мультиатака охотника','fey-wanderer':'Подкрепление фей',swarmkeeper:'Могущественный рой','gloom-stalker':'Охотничья ярость','horizon-walker':'Далёкий удар','monster-slayer':'Враг заклинателя'})[id]
};
// What level 13 brings to the rogue archetypes.
const THIRTEENTH={'arcane-trickster':'Многогранный ловкач',assassin:'Самозванец',thief:'Использование магических предметов',inquisitive:'Безошибочный взгляд',mastermind:'Подмена',scout:'Мастер засад',swashbuckler:'Элегантный манёвр',phantom:'Призрачная походка',soulknife:'Психическая завеса'};
// What level 14 brings: a named feature where the class or subclass has one; fighters take an ability score improvement and the eldritch knight a spell of any school.
const FOURTEENTH={
 barbarian:id=>({berserker:'Ответный удар','totem-warrior':'Гармония тотема',battlerager:'Шипованная расплата','ancestral-guardian':'Мстительные предки','storm-herald':'Неистовство бури',zealot:'Ярость превыше смерти',beast:'Зов охоты','wild-magic':'Контролируемый всплеск',giant:'Демиург-колосс'})[id],
 bard:id=>({lore:'Непревзойдённый навык',valor:'Боевая магия',glamour:'Несокрушимое величие',swords:'Мастерский росчерк',whispers:'Знание тени',creation:'Крещендо созидания',eloquence:'Заразительное вдохновение',spirits:'Мистическая связь'})[id],
 druid:id=>({land:'Природная благодать',moon:'Тысяча лиц',dreams:'Странник во снах',shepherd:'Верные призванные',spores:'Грибное тело',stars:'Состоящий из звёзд',wildfire:'Огненное возрождение'})[id],
 monk:()=>'Алмазная душа',paladin:()=>'Очищающее касание',ranger:()=>'Исчезновение',rogue:()=>'Слепое зрение',artificer:()=>'Учёный по магическим предметам',
 sorcerer:id=>({draconic:'Крылья дракона',wild:'Контролируемый хаос','divine-soul':'Крылья из другого мира',shadow:'Хождение по теням',storm:'Ярость шторма','aberrant-mind':'Откровение во плоти','clockwork-soul':'Медитация порядка',lunar:'Лунное усиление'})[id],
 warlock:id=>({archfey:'Тёмное исступление',fiend:'Бросок сквозь ад','great-old-one':'Создать раба',undying:'Нерушимая жизнь',celestial:'Жгучее возмездие',hexblade:'Мастер проклятий',fathomless:'Бездонное погружение',genie:'Ограниченное желание',undead:'Духовная проекция'})[id],
 wizard:id=>({abjuration:'Сопротивление заклинаниям',conjuration:'Надёжный призыв',divination:'Великое знамение',enchantment:'Ложные воспоминания',evocation:'Перегрузка',illusion:'Иллюзорная реальность',necromancy:'Управление нежитью',transmutation:'Гений преобразования',war:'Отражающий покров',chronurgy:'Вероятное будущее',graviturgy:'Горизонт событий',bladesinging:'Песнь победы',scribes:'Единство со словом'})[id]
};
// What level 15 brings; full casters gain nothing but numbers and spells, so their sheet is checked through the eighth circle.
const FIFTEENTH={
 barbarian:()=>'Непрерывная ярость',bard:()=>'Вдохновение барда: к12',monk:()=>'Безвременное тело',rogue:()=>'Скользкий ум',
 fighter:id=>({'battle-master':'Неослабевающий',champion:'Превосходные критические попадания','eldritch-knight':'Волшебный рывок',banneret:'Оплот','arcane-archer':'Выстрел всегда наготове',cavalier:'Свирепый натиск',samurai:'Стремительный удар','echo-knight':'Поглотить потенциал','psi-warrior':'Оплот силы','rune-knight':'Мастер рун'})[id],
 paladin:id=>({devotion:'Чистота духа',ancients:'Бессмертный страж',vengeance:'Душа мести',oathbreaker:'Сверхъестественное сопротивление',crown:'Непоколебимый дух',conquest:'Презрительное возмездие',redemption:'Дух защитник',glory:'Блестящая оборона',watchers:'Бдительное возмездие'})[id],
 ranger:id=>({'beast-master':'Общие заклинания',hunter:'Улучшенная защита охотника','gloom-stalker':'Теневое уклонение','horizon-walker':'Спектральная защита','monster-slayer':'Контратака убийцы','fey-wanderer':'Туманный странник',swarmkeeper:'Растворение в рое',drakewarden:'Превосходная связь'})[id],
 artificer:id=>({alchemist:'Химическое мастерство',armorer:'Идеальная броня',artillerist:'Укреплённая позиция','battle-smith':'Улучшенный защитник'})[id],
 warlock:()=>'Таинственный арканум (8-й круг)'
};
// Level-17 subclass features of the three classes that get one; everyone else grows a number or opens a circle.
const SEVENTEENTH={
 cleric:id=>({knowledge:'Видения прошлого',life:'Высшее исцеление',light:'Корона света',nature:'Мастер природы',tempest:'Рождённый бурей',trickery:'Улучшенная двуличность',war:'Воплощение битвы',arcana:'Мастерство магии',death:'Улучшенный жнец',forge:'Святой кузницы и огня',grave:'Хранитель душ',order:'Гнев порядка',peace:'Расширенная связь',twilight:'Сумеречная пелена'})[id],
 monk:id=>({'open-hand':'Дрожащая ладонь',shadow:'Оппортунист','long-death':'Касание долгой смерти',kensei:'Безошибочная точность','drunken-master':'Опьяняющая ярость','sun-soul':'Солнечный щит','astral-self':'Пробуждение астрального тела',mercy:'Рука абсолютного милосердия','ascendant-dragon':'Аспект восхождения','four-elements':'Предел ци на заклинание'})[id],
 rogue:id=>({thief:'Воровские рефлексы',assassin:'Смертельный удар','arcane-trickster':'Вор заклинаний',swashbuckler:'Мастер дуэлянт',mastermind:'Душа обмана',scout:'Внезапный удар',inquisitive:'Взгляд на слабость',phantom:'Друг смерти',soulknife:'Раздирание разума'})[id]
};
// What level 18 brings: a named feature where the class or subclass has one; the rest is checked by numbers and choices.
const EIGHTEENTH={
 barbarian:()=>'Неукротимая мощь',druid:()=>'Заклинания зверя',monk:()=>'Пустое тело',ranger:()=>'Дикие чувства',rogue:()=>'Неуловимость',wizard:()=>'Мастерство заклинателя',artificer:()=>'Мастер в обращении с магическими предметами',
 fighter:id=>({champion:'Уцелевший','eldritch-knight':'Улучшенная боевая магия',cavalier:'Бдительный защитник',samurai:'Стойкость перед смертью','echo-knight':'Легион единого','psi-warrior':'Мастер телекинеза','rune-knight':'Рунический джаггернаут'})[id],
 sorcerer:id=>({draconic:'Образ дракона',wild:'Разрушительные заклинания','divine-soul':'Неземное восстановление',shadow:'Мрачная форма',storm:'Душа ветра','aberrant-mind':'Искажающий взрыв','clockwork-soul':'Заводная кавалькада',lunar:'Лунный феномен'})[id]
};
// What level 20 brings: the last class feature; a paladin takes that of the oath, a fighter a fourth attack and a cleric a sure intervention.
const OATH={devotion:'Святой нимб',ancients:'Древний чемпион',vengeance:'Мстящий ангел',oathbreaker:'Жуткий лорд',crown:'Возвышенный чемпион',glory:'Живая легенда',watchers:'Оплот смертных',conquest:'Непобедимый покоритель',redemption:'Эмиссар искупления'};
const TWENTIETH={
 barbarian:()=>'Дикий чемпион',bard:()=>'Превосходное вдохновение',druid:()=>'Архидруид',monk:()=>'Совершенство',paladin:id=>OATH[id],ranger:()=>'Убийца врагов',
 rogue:()=>'Удача',sorcerer:()=>'Чародейское восстановление',warlock:()=>'Таинственный мастер',wizard:()=>'Фирменное заклинание',artificer:()=>'Душа изобретения'
};
// The levelling walk ends at the limit of the engine; a higher limit needs its own expectations here.
module.exports=classes=>test('every subclass of '+classes.join(', ')+' reaches levels 6 to '+L.maxLevel+' with their features and a clean journal',()=>{
 assert.equal(L.maxLevel,20);
 for(const sub of D.subclasses.filter(x=>classes.includes(x.class))){
  const five=at(sub.class,sub.id,5),name=FEATURE[sub.class][sub.id];
  const c=advance(five,sub.id);clean(c);
  assert.equal(c.level,6,sub.class+':'+sub.id);assert.equal(stats(c).proficiencyBonus,3);
  const seven=advance(c,sub.id),label=sub.class+':'+sub.id;clean(seven);assert.equal(seven.level,7,label);
  if(SEVENTH[sub.class]){const gained=SEVENTH[sub.class](sub.id);assert.ok(gained,'no level-7 expectation for '+label);assert.ok(feature(seven,gained),label+': '+gained);assert.ok(!feature(c,gained),label+': '+gained+' appeared before level 7');}
  else if(sub.class==='warlock')assert.equal(L.inspect(seven,context(seven)).state.invocations.length,4,label);
  else assert.equal(extras(seven).spellcasting.slotTiers[4],1,label);
  const eight=advance(seven,sub.id);clean(eight);assert.equal(eight.level,8,label);assert.equal(stats(eight).proficiencyBonus,3,label);
  assert.ok(eight.advancement.entries.at(-1).choices.asi_mode,label+': ability score improvement');
  if(sub.class==='cleric'){const gained=STRIKE.includes(sub.id)?'Божественный удар':'Мощное колдовство';assert.ok(feature(eight,gained),label+': '+gained);assert.ok(!feature(seven,gained),label+': '+gained+' appeared before level 8');}
  if(sub.class==='ranger')assert.ok(feature(eight,'Тропами земли')&&!feature(seven,'Тропами земли'),label);
  if(sub.class==='druid')assert.ok(feature(eight,'Дикий облик').description.includes('плавание и полёт доступны'),label);
  const nine=advance(eight,sub.id);clean(nine);assert.equal(nine.level,9,label);assert.equal(stats(nine).proficiencyBonus,4,label);
  const sheet=extras(nine),five9=sheet.spells.filter(s=>s.level===5);
  if(NINTH[sub.class]){const gained=NINTH[sub.class](sub.id);assert.ok(gained,'no level-9 expectation for '+label);assert.ok(feature(nine,gained),label+': '+gained);assert.ok(!feature(eight,gained),label+': '+gained+' appeared before level 9');}
  else if(sub.class==='fighter'){assert.ok(sheet.resources.some(r=>r.id==='indomitable'),label);assert.ok(!extras(eight).resources.some(r=>r.id==='indomitable'),label);}
  else if(['paladin','ranger'].includes(sub.class))assert.equal(sheet.spellcasting.slotTiers[3],2,label);
  else if(sub.class==='warlock'){assert.equal(L.inspect(nine,context(nine)).state.invocations.length,5,label);assert.deepEqual(sheet.spellcasting.pactSlots,{level:5,count:2},label);}
  else assert.equal(sheet.spellcasting.slotTiers[5],1,label);
  if(sub.class==='cleric')assert.ok(five9.filter(s=>s.source===nine.creation_domain||s.limitExempt).length>=2,label+': two domain spells of circle 5');
  const ten=advance(nine,sub.id);clean(ten);assert.equal(ten.level,10,label);assert.equal(stats(ten).proficiencyBonus,4,label);
  const top=extras(ten);
  const grown={'battle-master':['maneuvers',7],'arcane-archer':['arcane_shots',4]}[sub.id];
  if(grown)assert.equal(L.inspect(ten,context(ten)).state.choices[grown[0]].length,grown[1],label);
  else if(TENTH[sub.class]){const gained=TENTH[sub.class](sub.id);assert.ok(gained,'no level-10 expectation for '+label);assert.ok(feature(ten,gained),label+': '+gained);assert.ok(!feature(nine,gained),label+': '+gained+' appeared before level 10');}
  else if(sub.class==='rogue')assert.ok(ten.advancement.entries.at(-1).choices.asi_mode,label+': ability score improvement');
  else if(sub.class==='sorcerer')assert.equal(L.inspect(ten,context(ten)).state.choices.metamagic.length,3,label);
  if(['bard','cleric','druid','sorcerer','warlock','wizard','artificer'].includes(sub.class)||['eldritch-knight','arcane-trickster'].includes(sub.id))assert.equal(ten.advancement.entries.at(-1).choices.new_cantrip!==undefined,true,label+': cantrip');
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(top.spellcasting.slotTiers[5],2,label);
  const eleven=advance(ten,sub.id);clean(eleven);assert.equal(eleven.level,11,label);assert.equal(stats(eleven).proficiencyBonus,4,label);
  const last=extras(eleven);
  if(sub.id==='four-elements')assert.equal(L.inspect(eleven,context(eleven)).state.choices.discipline.length,3,label);
  else if(ELEVENTH[sub.class]){const gained=ELEVENTH[sub.class](sub.id);assert.ok(gained,'no level-11 expectation for '+label);assert.ok(feature(eleven,gained),label+': '+gained);assert.ok(!feature(ten,gained),label+': '+gained+' appeared before level 11');}
  else if(sub.class==='fighter'){assert.match(feature(eleven,'Дополнительная атака').description,/три атаки/,label);assert.doesNotMatch(feature(ten,'Дополнительная атака').description,/три атаки/,label);}
  else if(sub.class==='cleric'){assert.match(feature(eleven,'Уничтожение нежити').description,/опасности 2 и ниже/,label);assert.match(feature(ten,'Уничтожение нежити').description,/опасности 1 и ниже/,label);}
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(last.spellcasting.slotTiers[6],1,label);
  if(sub.class==='warlock'){assert.deepEqual(last.spellcasting.pactSlots,{level:5,count:3},label);assert.equal(last.spells.filter(x=>x.level===6).length,1,label);}
  // Level 12 gives every class an ability score improvement; the barbarian also a fifth rage, the warlock a sixth invocation.
  const twelve=advance(eleven,sub.id);clean(twelve);assert.equal(twelve.level,12,label);assert.equal(stats(twelve).proficiencyBonus,4,label);
  assert.ok(twelve.advancement.entries.at(-1).choices.asi_mode,label+': ability score improvement');
  if(sub.class==='barbarian'){const rages=x=>extras(x).resources.find(r=>r.id==='rage').max;assert.deepEqual([rages(eleven),rages(twelve)],[4,5],label);}
  if(sub.class==='warlock'){assert.equal(L.inspect(twelve,context(twelve)).state.invocations.length,6,label);assert.deepEqual(extras(twelve).spellcasting.pactSlots,{level:5,count:3},label);}
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(extras(twelve).spellcasting.slotTiers[6],1,label);
  const thirteen=advance(twelve,sub.id);clean(thirteen);assert.equal(thirteen.level,13,label);assert.equal(stats(thirteen).proficiencyBonus,5,label);
  const high=extras(thirteen);
  if(sub.class==='rogue'||sub.class==='monk'){const gained=sub.class==='monk'?'Язык солнца и луны':THIRTEENTH[sub.id];assert.ok(gained,'no level-13 expectation for '+label);assert.ok(feature(thirteen,gained),label+': '+gained);assert.ok(!feature(twelve,gained),label+': '+gained+' appeared before level 13');}
  if(sub.class==='barbarian')assert.match(feature(thirteen,'Сильный критический удар').description,/две дополнительные/,label);
  if(sub.class==='bard')assert.ok(feature(thirteen,'Песнь отдыха (к10)')&&!feature(thirteen,'Песнь отдыха (к8)'),label);
  if(sub.class==='fighter')assert.equal(high.resources.find(r=>r.id==='indomitable').max,2,label);
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(high.spellcasting.slotTiers[7],1,label);
  if(['paladin','ranger','artificer'].includes(sub.class))assert.equal(high.spellcasting.slotTiers[4],1,label);
  if(['eldritch-knight','arcane-trickster'].includes(sub.id))assert.equal(high.spellcasting.slotTiers[3],2,label);
  if(sub.class==='paladin')assert.ok(high.spells.filter(x=>x.level===4&&x.limitExempt).length>=2,label+': two oath spells of circle 4');
  if(sub.class==='warlock'){assert.equal(high.spells.filter(x=>x.level===7).length,1,label);assert.ok(high.resources.some(r=>r.id==='mystic-arcanum-7'),label);assert.deepEqual(high.spellcasting.pactSlots,{level:5,count:3},label);}
  const fourteen=advance(thirteen,sub.id);clean(fourteen);assert.equal(fourteen.level,14,label);assert.equal(stats(fourteen).proficiencyBonus,5,label);
  const fifteen=advance(fourteen,sub.id);clean(fifteen);assert.equal(fifteen.level,15,label);assert.equal(stats(fifteen).proficiencyBonus,5,label);
  // Level 16 gives every class an ability score improvement and no subclass feature.
  const sixteen=advance(fifteen,sub.id);clean(sixteen);assert.equal(sixteen.level,16,label);assert.equal(stats(sixteen).proficiencyBonus,5,label);
  assert.ok(sixteen.advancement.entries.at(-1).choices.asi_mode,label+': ability score improvement');
  const seventeen=advance(sixteen,sub.id);clean(seventeen);assert.equal(seventeen.level,17,label);assert.equal(stats(seventeen).proficiencyBonus,6,label);
  const eighteen=advance(seventeen,sub.id);clean(eighteen);assert.equal(eighteen.level,18,label);assert.equal(stats(eighteen).proficiencyBonus,6,label);
  // Level 19 gives every class an ability score improvement and no new feature.
  const nineteen=advance(eighteen,sub.id);clean(nineteen);assert.equal(nineteen.level,19,label);assert.equal(stats(nineteen).proficiencyBonus,6,label);
  assert.ok(nineteen.advancement.entries.at(-1).choices.asi_mode,label+': ability score improvement');
  assert.deepEqual(extras(nineteen).features.map(f=>f.name).filter(n=>!extras(eighteen).features.some(f=>f.name===n)),[],label+': no new feature at level 19');
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(extras(nineteen).spellcasting.slotTiers[6],2,label);
  if(['paladin','ranger','artificer'].includes(sub.class))assert.equal(extras(nineteen).spellcasting.slotTiers[5],2,label);
  if(['eldritch-knight','arcane-trickster'].includes(sub.id))assert.equal(extras(nineteen).spellcasting.slotTiers[4],1,label);
  const twenty=advance(nineteen,sub.id);clean(twenty);assert.equal(twenty.level,20,label);assert.equal(stats(twenty).proficiencyBonus,6,label);
  assert.ok(!twenty.advancement.entries.at(-1).choices.asi_mode,label+': no ability score improvement at level 20');
  assert.throws(()=>L.begin(twenty,context(twenty)),/20-й уровень/,label);
  const capstone=TWENTIETH[sub.class]?.(sub.id);
  if(capstone){assert.ok(feature(twenty,capstone),label+': '+capstone);assert.ok(!feature(nineteen,capstone),label+': '+capstone+' appeared before level 20');}
  else if(sub.class==='fighter'){assert.match(feature(twenty,'Дополнительная атака').description,/четыре атаки/,label);assert.doesNotMatch(feature(nineteen,'Дополнительная атака').description,/четыре атаки/,label);}
  else if(sub.class==='cleric'){assert.match(feature(twenty,'Божественное вмешательство').description,/бросок не нужен/,label);assert.doesNotMatch(feature(nineteen,'Божественное вмешательство').description,/бросок не нужен/,label);}
  else assert.fail('no level-20 expectation for '+label);
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(extras(twenty).spellcasting.slotTiers[7],2,label);
  if(sub.class==='wizard')assert.equal(twenty.advancement.entries.at(-1).choices.signature_spells.length,2,label);
  if(sub.class==='barbarian'){const a=stats(nineteen).abilities,b=stats(twenty).abilities;assert.deepEqual([b.strength-a.strength,b.constitution-a.constitution],[4,4],label);assert.ok(!extras(twenty).resources.some(r=>r.id==='rage'),label);}
  const crown=extras(eighteen),taken=eighteen.advancement.entries.at(-1).choices;
  const eighteenth=EIGHTEENTH[sub.class]?.(sub.id);
  if(eighteenth){assert.ok(feature(eighteen,eighteenth),label+': '+eighteenth);assert.ok(!feature(seventeen,eighteenth),label+': '+eighteenth+' appeared before level 18');}
  else if(sub.class==='bard')assert.equal(taken.secrets_18.length,2,label);
  else if(sub.class==='cleric')assert.equal(crown.resources.find(r=>r.id==='channel-divinity').max,3,label);
  else if(sub.class==='paladin')assert.match(feature(eighteen,'Аура отваги').description,/30 футов/,label);
  else if(sub.class==='warlock')assert.equal(L.inspect(eighteen,context(eighteen)).state.invocations.length,8,label);
  else if(sub.id==='arcane-archer'){assert.ok(taken.arcane_shot_18,label);assert.equal(L.inspect(eighteen,context(eighteen)).state.choices.arcane_shots.length,6,label);}
  else if(sub.id==='battle-master')assert.match(feature(eighteen,'Боевое превосходство').description,/к12/,label);
  else if(sub.id==='banneret')assert.match(feature(eighteen,'Вдохновляющий всплеск').description,/двух союзников/,label);
  else assert.fail('no level-18 expectation for '+label);
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(crown.spellcasting.slotTiers[5],3,label);
  const peak=extras(seventeen);
  if(SEVENTEENTH[sub.class]){const gained=SEVENTEENTH[sub.class](sub.id);assert.ok(gained,'no level-17 expectation for '+label);assert.ok(feature(seventeen,gained),label+': '+gained);if(sub.id!=='four-elements')assert.ok(!feature(sixteen,gained),label+': '+gained+' appeared before level 17');}
  if(sub.class==='barbarian')assert.match(feature(seventeen,'Сильный критический удар').description,/три дополнительные/,label);
  if(sub.class==='bard')assert.ok(feature(seventeen,'Песнь отдыха (к12)')&&!feature(seventeen,'Песнь отдыха (к10)'),label);
  if(sub.class==='fighter')assert.deepEqual(['action-surge','indomitable'].map(id=>peak.resources.find(r=>r.id===id).max),[2,3],label);
  if(['bard','cleric','druid','sorcerer','wizard'].includes(sub.class))assert.equal(peak.spellcasting.slotTiers[9],1,label);
  if(['paladin','ranger','artificer'].includes(sub.class))assert.equal(peak.spellcasting.slotTiers[5],1,label);
  if(sub.class==='warlock'){assert.deepEqual(peak.spellcasting.pactSlots,{level:5,count:4},label);assert.equal(peak.spells.filter(x=>x.level===9).length,1,label);}
  if(sub.class==='barbarian')assert.match(feature(sixteen,'Ярость').description,/\+4 к урону/,label);
  if(FIFTEENTH[sub.class]){const gained=FIFTEENTH[sub.class](sub.id);assert.ok(gained,'no level-15 expectation for '+label);assert.ok(feature(fifteen,gained),label+': '+gained);assert.ok(!feature(fourteen,gained),label+': '+gained+' appeared before level 15');}
  else{assert.equal(extras(fifteen).spellcasting.slotTiers[8],1,label);assert.ok(!extras(fourteen).spellcasting.slotTiers[8],label);}
  if(sub.class==='warlock')assert.equal(L.inspect(fifteen,context(fifteen)).state.invocations.length,7,label);
  if(FOURTEENTH[sub.class]){const gained=FOURTEENTH[sub.class](sub.id);assert.ok(gained,'no level-14 expectation for '+label);assert.ok(feature(fourteen,gained),label+': '+gained);if(!(sub.class==='bard'&&sub.id==='valor'))assert.ok(!feature(thirteen,gained),label+': '+gained+' appeared before level 14');}
  else if(sub.class==='cleric'){assert.match(feature(fourteen,'Уничтожение нежити').description,/опасности 3 и ниже/,label);if(STRIKE.includes(sub.id))assert.match(feature(fourteen,'Божественный удар').description,/2к8/,label);}
  else if(sub.class==='fighter')assert.ok(fourteen.advancement.entries.at(-1).choices.asi_mode,label+': ability score improvement');
  if(sub.class==='bard'||sub.class==='artificer')assert.equal(fourteen.advancement.entries.at(-1).choices['bard'===sub.class?'secrets_14':'new_cantrip']!==undefined,true,label);
  if(sub.class==='fighter'){assert.ok(c.advancement.entries.at(-1).choices.asi_mode,sub.id);continue;}
  assert.ok(name,'no expectation for '+sub.class+':'+sub.id);
  assert.ok(feature(c,name),sub.class+':'+sub.id+': '+name);
  // Extra attack and Expertise exist earlier elsewhere, so only the others are checked to be new.
  if(!['Дополнительная атака','Компетентность'].includes(name))assert.ok(!feature(five,name),sub.class+':'+sub.id+': '+name+' appeared before level 6');
 }
});
module.exports.FEATURE=FEATURE;
