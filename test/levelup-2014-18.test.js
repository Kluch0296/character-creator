// Level 18 of the 2014 edition: the limit, grown numbers, new features, the new picks and multiclass. Old ledgers and speed are in levelup-2014-18-ledger.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context,mixed}=require('./fixtures/level-9');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const up=(c,sub,pins)=>L.commit(c,draft(c,pins),context(c));
const text=(c,name)=>feature(c,name)?.description||'';
const CLASSES=[['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']];

test('every class reaches level 18 with +6 and the limit is 18',()=>{
 assert.equal(L.maxLevel,18);
 for(const [cls,sub] of CLASSES){
  const c=at(cls,sub,18);clean(c);assert.equal(c.level,18,cls);assert.equal(stats(c).proficiencyBonus,6,cls);
  assert.throws(()=>L.begin(c,context(c)),/18-й уровень/,cls);
 }
});

test('the numbers of the class tables at 18',()=>{
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']]){
  const tiers=extras(at(cls,sub,18)).spellcasting.slotTiers;assert.deepEqual([tiers[5],tiers[6],tiers[7],tiers[8],tiers[9]],[3,1,1,1,1],cls);
 }
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','alchemist']])assert.equal(extras(at(cls,sub,18)).spellcasting.slotTiers[5],1,cls);
 assert.equal(resources(at('monk','open-hand',18)).ki,18);
 assert.equal(resources(at('sorcerer','draconic',18))['sorcery-points'],18);
 assert.equal(resources(at('paladin','devotion',18))['lay-on-hands'],90);
 assert.equal(resources(at('cleric','life',18))['channel-divinity'],3);
 assert.equal(resources(at('barbarian','zealot',18)).rage,6);
 for(const [cls,sub,known] of [['bard','lore',22],['sorcerer','draconic',15],['warlock','fiend',14],['ranger','hunter',10]])assert.equal(extras(at(cls,sub,18)).spellcasting.knownCount,known,cls);
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']])assert.equal(extras(at(cls,sub,18)).spellcasting.knownCount,11,sub);
 assert.deepEqual(extras(at('warlock','fiend',18)).spellcasting.pactSlots,{level:5,count:4});
 assert.equal(state(at('warlock','fiend',18)).invocations.length,8);
 const artificer=state(at('artificer','alchemist',18));
 assert.equal(artificer.infusions.length,12);
});

test('features that level 18 brings and old texts it changes',()=>{
 const barbarian=at('barbarian','zealot',18);
 assert.match(text(barbarian,'Неукротимая мощь'),/Значение вашей Силы — \d+\./);
 const druid=at('druid','moon',18);
 assert.ok(feature(druid,'Заклинания зверя'));assert.ok(feature(druid,'Безвременное тело'));
 assert.match(text(druid,'Безвременное тело'),/10 лет/);
 const monk=at('monk','open-hand',18);
 assert.match(text(monk,'Пустое тело'),/4 ци/);assert.match(text(monk,'Пустое тело'),/8 ци/);
 assert.ok(extras(monk).spells.some(s=>s.id==='astral-projection'));
 assert.match(text(monk,'Ци'),/\+30 футов/);
 assert.ok(feature(at('ranger','hunter',18),'Дикие чувства'));
 assert.ok(feature(at('rogue','thief',18),'Неуловимость'));
 assert.ok(feature(at('artificer','alchemist',18),'Мастер в обращении с магическими предметами'));
 assert.match(text(at('cleric','life',18),'Божественный канал: Изгнание нежити')+JSON.stringify(extras(at('cleric','life',18)).features),/Три применения между/);
 assert.doesNotMatch(JSON.stringify(extras(at('cleric','life',6)).features),/Одно применение между/);
});

test('every paladin aura reaches 30 feet, only at paladin level 18',()=>{
 const names={devotion:'Аура преданности',ancients:'Аура опеки',oathbreaker:'Аура ненависти',conquest:'Аура покорения',redemption:'Аура защитника',watchers:'Аура стража'};
 for(const [sub,name] of Object.entries(names)){
  const c=at('paladin',sub,18);
  for(const aura of ['Аура защиты','Аура отваги',name]){assert.match(text(c,aura),/30 футах|30 футов/,sub+' '+aura);assert.doesNotMatch(text(c,aura),/ 10 фут/,sub+' '+aura);}
 }
 assert.match(text(at('paladin','glory',18),'Аура рвения'),/в 10 футах/);
 const multi=mixed('paladin','devotion',17,[['rogue','thief',1]]);clean(multi);
 assert.equal(multi.level,18);assert.match(text(multi,'Аура отваги'),/10 футов/);
});

test('fighter and sorcerer subclasses at 18',()=>{
 assert.equal(resources(at('fighter','samurai',18))['strength-before-death'],1);
 assert.equal(resources(at('fighter','psi-warrior',18))['telekinetic-master'],1);
 assert.ok(extras(at('fighter','psi-warrior',18)).spells.some(s=>s.id==='telekinesis'));
 assert.match(text(at('fighter','rune-knight',18),'Мощь великана'),/1к10/);
 assert.match(text(at('fighter','rune-knight',18),'Мощь великана'),/Огромный/);
 assert.match(text(at('fighter','battle-master',18),'Боевые приёмы'),/к12/);
 assert.match(text(at('sorcerer','storm',18),'Сердце шторма'),/Иммунитет/);
 assert.equal(resources(at('sorcerer','divine-soul',18))['unearthly-recovery'],1);
 assert.equal(resources(at('sorcerer','aberrant-mind',18))['warping-implosion'],1);
 assert.equal(resources(at('sorcerer','clockwork-soul',18))['clockwork-cavalcade'],1);
 const lunar=resources(at('sorcerer','lunar',18));
 for(const phase of ['full','new','crescent'])assert.equal(lunar['lunar-phenomenon-'+phase],1,phase);
});

test('bard secrets of level 18 add two spells of any class that stay on the sheet',()=>{
 const seventeen=at('bard','lore',17),g=group(seventeen,'secrets_18');
 assert.equal(g.count,2);
 const held=extras(seventeen).spells.map(s=>s.id);
 assert.ok(g.options.length);assert.ok(!values(g).some(id=>held.includes(id)),'nothing already known is offered');
 const eighteen=advance(seventeen,'lore');clean(eighteen);
 const taken=eighteen.advancement.entries.at(-1).choices.secrets_18;
 assert.equal(taken.length,2);
 for(const id of taken)assert.ok(extras(eighteen).spells.some(s=>s.id===id),id);
 assert.equal(state(eighteen).known.filter(id=>taken.includes(id)).length,2);
});

test('the arcane archer learns a sixth shot and it is never a held one',()=>{
 const seventeen=at('fighter','arcane-archer',17),held=[...state(seventeen).choices.arcane_shots],g=group(seventeen,'arcane_shot_18');
 assert.ok(g.options.length);assert.ok(!values(g).some(id=>held.includes(id)));
 const eighteen=advance(seventeen,'arcane-archer');clean(eighteen);
 assert.equal(state(eighteen).choices.arcane_shots.length,6);
});

test('spell mastery: one book spell of circle 1 and one of circle 2, with the book of this very level',()=>{
 const seventeen=at('wizard','evocation',17);
 for(const circle of [1,2]){
  const g=group(seventeen,'spell_mastery_'+circle);
  assert.ok(g.options.length,String(circle));assert.ok(values(g).every(id=>D.spells[id].level===circle),String(circle));
  assert.ok(values(g).every(id=>extras(seventeen).spellcasting.spellbook.includes(id)||(draft(seventeen).choices.book_add||[]).includes(id)),String(circle));
 }
 const c=up(seventeen,'evocation',{spell_mastery_1:'shield',spell_mastery_2:'misty-step',book_add:['shield','misty-step']});
 clean(c);
 {
  const sheet=extras(c);
  assert.match(text(c,'Мастерство заклинателя'),/Щит/);assert.match(text(c,'Мастерство заклинателя'),/Туманный шаг/);
  for(const id of ['shield','misty-step']){const row=sheet.spells.find(s=>s.id===id);assert.ok(row,id);assert.ok(!row.slotless,id+' is not slotless');}
 }
 const stray=draft(seventeen,{spell_mastery_1:'misty-step'});
 assert.ok(L.transition(seventeen,stray,context(seventeen)).errors.length,'circle 2 is not circle 1');
});

test('the warlock takes one more invocation at 18',()=>{
 const seventeen=at('warlock','genie',17);
 const g=group(seventeen,'invocation_new');assert.ok(g&&g.options.length);
 assert.ok(!values(g).some(id=>state(seventeen).invocations.includes(id)));
});

test('a multiclass hero reaches 18: class features by class level only',()=>{
 const c=mixed('wizard','evocation',13,[['cleric','life',5]]);clean(c);
 assert.equal(c.level,18);assert.equal(stats(c).proficiencyBonus,6);
 assert.equal(feature(c,'Мастерство заклинателя'),undefined);
 assert.throws(()=>L.begin(c,context(c)),/18-й уровень/);
 const fighter=mixed('fighter','champion',17,[['barbarian','zealot',1]]);clean(fighter);
 assert.equal(feature(fighter,'Уцелевший'),undefined);
 const bard=mixed('bard','lore',17,[['rogue','thief',1]]);clean(bard);
 assert.ok(!bard.advancement.entries.some(e=>e.choices.secrets_18));
});

test('every required group of level 18 offers something',()=>{
 for(const sub of D.subclasses){
  const c=at(sub.class,sub.id,17),p=draft(c);
  for(const g of groups(c,p))if(g.required!==false&&g.count!==0)assert.ok(g.options.length>0,sub.class+':'+sub.id+': '+g.id);
 }
});
