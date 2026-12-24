// Level 17 of the 2014 edition: the limit, circle 9, proficiency +6, grown numbers, the new picks and multiclass. Old ledgers and speed are in levelup-2014-17-ledger.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context,mixed}=require('./fixtures/level-9');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const up=(c,sub,pins)=>L.commit(c,draft(c,pins),context(c));
const text=(c,name)=>feature(c,name).description;
const attack=(c,id)=>extras(c).attacks.find(a=>a.id===id);
const CLASSES=[['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']];

test('every class reaches level 17 with +6 and the limit is 17',()=>{
 assert.equal(L.maxLevel,17);
 assert.equal(Math.max(...Object.values(D.spells).map(s=>s.level)),9);
 for(const [cls,sub] of CLASSES){
  const c=at(cls,sub,17);clean(c);assert.equal(c.level,17,cls);assert.equal(stats(c).proficiencyBonus,6,cls);
  assert.throws(()=>L.begin(c,context(c)),/17-й уровень/,cls);
 }
});

test('the ninth circle opens to the full casters only',()=>{
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']]){
  const sixteen=at(cls,sub,16),seventeen=advance(sixteen,sub);
  assert.equal(extras(sixteen).spellcasting.slotTiers[9],undefined,cls);
  assert.equal(extras(seventeen).spellcasting.slotTiers[9],1,cls);
 }
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','alchemist']]){
  assert.equal(extras(at(cls,sub,17)).spellcasting.slotTiers[5],1,cls);
  assert.equal(extras(at(cls,sub,16)).spellcasting.slotTiers[5],undefined,cls);
 }
 const low=at('bard','lore',16);
 assert.ok(!group(low,'learn')||values(group(low,'learn')).length);
 assert.ok(values(group(at('bard','lore',16),'learn')).some(id=>D.spells[id].level===9),'circle 9 offered on the step to 17');
 assert.ok(!values(group(at('cleric','life',15),'prepared')).some(id=>D.spells[id].level===9),'not on the step to 16');
 const wizard=at('wizard','evocation',16);
 assert.ok(values(group(wizard,'book_add')).includes('wish'));
 assert.ok(!values(group(wizard,'prepared')).some(id=>D.spells[id].level>9));
});

test('dunamancy of circle 9 is offered to a chronurgy wizard alone',()=>{
 assert.ok(values(group(at('wizard','chronurgy',16),'book_add')).includes('time-ravage'));
 assert.ok(!values(group(at('wizard','evocation',16),'book_add')).includes('time-ravage'));
});

test('table numbers of class level 17',()=>{
 assert.equal(resources(at('barbarian','zealot',17)).rage,6);
 assert.equal(resources(at('monk','open-hand',17)).ki,17);
 assert.equal(resources(at('sorcerer','draconic',17))['sorcery-points'],17);
 assert.equal(resources(at('paladin','devotion',17))['lay-on-hands'],85);
 for(const [cls,sub,known] of [['bard','lore',20],['sorcerer','draconic',15],['warlock','fiend',14],['ranger','hunter',10]])assert.equal(extras(at(cls,sub,17)).spellcasting.knownCount,known,cls);
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']])assert.equal(extras(at(cls,sub,17)).spellcasting.knownCount,11,sub);
 assert.deepEqual(extras(at('warlock','fiend',17)).spellcasting.pactSlots,{level:5,count:4});
 assert.match(text(at('rogue','thief',17),'Скрытая атака'),/\+9к6/);
});

test('fighter: two Action Surges and three uses of Indomitable, with one feature each',()=>{
 const c=at('fighter','champion',17);
 assert.equal(resources(c)['action-surge'],2);assert.equal(resources(c).indomitable,3);
 assert.match(text(c,'Всплеск действий'),/два применения/);assert.match(text(c,'Упорный'),/Три применения/);
 for(const name of ['Всплеск действий','Упорный'])assert.equal(extras(c).features.filter(f=>f.name===name).length,1,name);
 assert.equal(resources(at('fighter','champion',16))['action-surge'],1);
});

test('barbarian, bard and cleric: grown texts replace the older ones',()=>{
 assert.match(text(at('barbarian','zealot',17),'Сильный критический удар'),/три дополнительные кости/);
 const bard=extras(at('bard','lore',17)).features.map(f=>f.name);
 assert.ok(bard.includes('Песнь отдыха (к12)'));assert.ok(!bard.includes('Песнь отдыха (к10)'));
 assert.match(text(at('cleric','life',17),'Уничтожение нежити'),/опасности 4 и ниже/);
 assert.match(text(at('cleric','forge',17),'Душа кузницы'),/Иммунитет к огню/);
 assert.match(text(at('cleric','peace',17),'Защитная связь'),/в 60 футах/);
 assert.match(text(at('cleric','arcana',17),'Божественный канал: Магическое ограждение'),/ПО 4 и ниже/);
});

test('every subclass with a level-17 feature shows it',()=>{
 const NEW={cleric:{knowledge:'Видения прошлого',life:'Высшее исцеление',light:'Корона света',nature:'Мастер природы',tempest:'Рождённый бурей',trickery:'Улучшенная двуличность',war:'Воплощение битвы',arcana:'Мастерство магии',death:'Улучшенный жнец',forge:'Святой кузницы и огня',grave:'Хранитель душ',order:'Гнев порядка',peace:'Расширенная связь',twilight:'Сумеречная пелена'},
  monk:{'open-hand':'Дрожащая ладонь',shadow:'Оппортунист','long-death':'Касание долгой смерти',kensei:'Безошибочная точность','drunken-master':'Опьяняющая ярость','sun-soul':'Солнечный щит','astral-self':'Пробуждение астрального тела',mercy:'Рука абсолютного милосердия','ascendant-dragon':'Аспект восхождения'},
  rogue:{thief:'Воровские рефлексы',assassin:'Смертельный удар','arcane-trickster':'Вор заклинаний',swashbuckler:'Мастер дуэлянт',mastermind:'Душа обмана',scout:'Внезапный удар',inquisitive:'Взгляд на слабость',phantom:'Друг смерти',soulknife:'Раздирание разума'}};
 for(const [cls,subs] of Object.entries(NEW)){
  for(const [sub,name] of Object.entries(subs)){
   const c=at(cls,sub,17);assert.ok(feature(c,name),sub+': '+name);
   assert.ok(!feature(at(cls,sub,16),name),sub+' 16');
  }
  assert.deepEqual(D.features.filter(f=>f.class===cls&&f.level===17&&f.subclass&&!subs[f.subclass]).map(f=>f.id).filter(id=>id!=='extra-elemental-discipline'),[],cls+': every subclass is listed');
 }
});

test('abilities that are limited appear as resources',()=>{
 for(const [cls,sub,id] of [['cleric','knowledge','visions-of-the-past'],['monk','mercy','hand-of-ultimate-mercy'],['rogue','arcane-trickster','spell-thief'],['rogue','soulknife','rend-mind'],['rogue','swashbuckler','master-duelist']]){
  assert.equal(resources(at(cls,sub,17))[id],1,id);
  assert.equal(resources(at(cls,sub,16))[id],undefined,id);
 }
});

test('psionic dice are d12 and the martial arts die d10',()=>{
 for(const [cls,sub] of [['fighter','psi-warrior'],['rogue','soulknife']]){
  const c=at(cls,sub,17),sheet=extras(c);
  assert.equal(resources(c)['psionic-dice'],12,sub);
  assert.ok(sheet.resources.some(r=>r.name==='Псионические кости (к12)'),sub);
  assert.ok(!sheet.features.some(f=>/псионическ/i.test(f.name+f.description)&&/к10/.test(f.description)),sub);
 }
 const monk=at('monk','sun-soul',17);
 assert.match(attack(monk,'radiant-sun-bolt').damage,/^1d10/);
 assert.match(text(monk,'Луч солнечного света'),/1к10/);
 assert.match(attack(monk,'unarmed').damage,/^1d10/);
 const astral=at('monk','astral-self',17);
 assert.match(text(astral,'Руки астрального Я'),/2к10/);assert.match(text(at('monk','astral-self',11),'Руки астрального Я'),/2к8/);
 assert.match(text(at('monk','four-elements',17),'Предел ци на заклинание'),/не больше 6 ци/);
});

test('cantrips gain their fourth die and fourth beam at character level 17',()=>{
 const lock=n=>attack(at('warlock','fiend',n,{},{creation_cantrips:['eldritch-blast','chill-touch']}),'cantrip-eldritch-blast');
 assert.equal(lock(16).beams,3);assert.equal(lock(17).beams,4);assert.match(lock(17).notes.join(' '),/четыре луча/);
 const wizard=n=>at('wizard','evocation',n,{},{creation_cantrips:['fire-bolt','booming-blade','green-flame-blade']});
 assert.equal(attack(wizard(16),'cantrip-fire-bolt').damage,'3d10');assert.equal(attack(wizard(17),'cantrip-fire-bolt').damage,'4d10');
 assert.equal(attack(wizard(17),'cantrip-booming-blade').damage,'4d8');assert.match(attack(wizard(17),'cantrip-booming-blade').notes.join(' '),/3к8 урона звуком/);
 assert.equal(attack(wizard(17),'cantrip-green-flame-blade').damage,'3d8+3');
 const toll=at('cleric','life',17,{},{creation_cantrips:['toll-the-dead','guidance','thaumaturgy']});
 assert.match(attack(toll,'cantrip-toll-the-dead').notes.join(' '),/4к12/);
});

test('the new picks of level 17',()=>{
 const sorcerer=at('sorcerer','draconic',16),before=state(sorcerer).choices.metamagic;
 const next=advance(sorcerer,'draconic');clean(next);
 assert.equal(state(next).choices.metamagic.length,4);
 for(const id of before)assert.ok(!values(group(sorcerer,'metamagic_17')).includes(id));
 const kensei=at('monk','kensei',16),held=[...state(kensei).choices.kensei_weapon];
 assert.ok(!values(group(kensei,'kensei_weapon_17')).some(id=>held.includes(id)));
 assert.equal(state(advance(kensei,'kensei')).choices.kensei_weapon.length,held.length+1);
 const four=at('monk','four-elements',16),known=state(four).choices.discipline;
 assert.ok(values(group(four,'discipline_17')).includes('wave-of-rolling-earth'));
 assert.ok(!values(group(at('monk','four-elements',10),'discipline_11')).includes('wave-of-rolling-earth'));
 assert.equal(state(advance(four,'four-elements')).choices.discipline.length,known.length+1);
 const swapped=up(four,'four-elements',{discipline_remove:known[0]});clean(swapped);
 assert.ok(!state(swapped).choices.discipline.includes(known[0]));
});

test('arcane mastery adds one wizard spell of circles 6 to 9 to the domain',()=>{
 const sixteen=at('cleric','arcana',16);
 for(const circle of [6,7,8,9]){
  const offered=values(group(sixteen,'arcane_mastery_'+circle));
  assert.ok(offered.length,String(circle));
  assert.ok(offered.every(id=>D.spells[id].level===circle&&D.spells[id].classes.includes('wizard')),String(circle));
 }
 const c=up(sixteen,'arcana',{arcane_mastery_9:'wish'});clean(c);
 const picks=[6,7,8,9].map(n=>[c.advancement.entries.at(-1).choices['arcane_mastery_'+n]].flat()[0]),sheet=extras(c);
 for(const id of picks){
  const row=sheet.spells.find(s=>s.id===id);assert.ok(row,id);assert.equal(row.status,'prepared');assert.ok(row.limitExempt,id);
 }
 assert.equal(sheet.spellcasting.preparedCount,extras(c).spellcasting.prepared.filter(id=>!picks.includes(id)&&!sheet.spellcasting.alwaysPrepared.includes(id)).length);
 assert.match(text(c,'Заклинания Мастерства магии'),/Исполнение желаний/);
 const stray=draft(sixteen,{arcane_mastery_9:'mass-heal'});
 assert.ok(L.transition(sixteen,stray,context(sixteen)).errors.length,'not a wizard spell');
});

test('the fourth arcanum keeps all four on the sheet',()=>{
 const c=at('warlock','fiend',17);
 const arcana=state(c).choices;
 for(const circle of [6,7,8,9]){
  assert.equal(D.spells[[arcana['arcanum_'+circle]].flat()[0]].level,circle);
  assert.equal(resources(c)['mystic-arcanum-'+circle],1,String(circle));
  assert.ok(feature(c,'Таинственный арканум ('+circle+'-й круг)'));
 }
 assert.ok(values(group(at('warlock','genie',16),'arcanum_9')).includes('wish'),'the genie list');
 assert.ok(!values(group(at('warlock','fiend',16),'arcanum_9')).includes('wish'));
});

test('a multiclass hero reaches 17: class features by class level, bonus and cantrips by the total',()=>{
 const c=mixed('wizard','evocation',13,[['cleric','life',4]]);clean(c);
 assert.equal(c.level,17);assert.equal(stats(c).proficiencyBonus,6);
 assert.equal(extras(c).spellcasting.slotTiers[9],1,'combined slots of a caster of 17');
 assert.ok(!extras(c).spells.some(s=>s.level>7),'class level 13 opens circle 7 at most');
 assert.throws(()=>L.begin(c,context(c)),/17-й уровень/);
 const paladin=mixed('paladin','devotion',16,[['rogue','thief',1]]);clean(paladin);
 assert.equal(resources(paladin)['lay-on-hands'],80);
 const fighter=mixed('fighter','champion',16,[['barbarian','zealot',1]]);clean(fighter);
 assert.equal(resources(fighter)['action-surge'],1,'fighter level 16');
});

test('texts that follow the inspiration die and the proficiency bonus',()=>{
 const tales=text(at('bard','spirits',17),'Истории из-за пределов');
 assert.doesNotMatch(tales,/[0-9]?к6/);assert.match(tales,/Кость к12\./);assert.match(tales,/2к12 \+ ХАР силового/);
 assert.match(text(at('bard','spirits',3),'Истории из-за пределов'),/2к6 \+ ХАР силового/);
 assert.match(text(at('bard','spirits',5),'Истории из-за пределов'),/2к8 \+ ХАР силового/);
 const kender=at('fighter','champion',17,{},{race:'kender',creation_kender_ability:'charisma'});
 assert.match(text(kender,'Насмешка'),/ 6 \/ долгий отдых\./);
 assert.match(text(at('fighter','champion',4,{},{race:'kender',creation_kender_ability:'charisma'}),'Насмешка'),/ 2 \/ долгий отдых\./);
});
