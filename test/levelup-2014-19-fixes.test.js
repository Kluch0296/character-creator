// Flaws of earlier levels fixed together with level 19: stale critical hit line, doubled Extra Attack, the attunement limit of artificers 14-17 and the empty prepared list.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,at,advance,draft,groups,values,state,clean,context,mixed}=require('./fixtures/level-9');
const R=require('../rules'),O=require('../creation-options'),X=require('../lss-export'),I=require('../lss-import'),config=require('../config.json');

const deps={config,rules:R,creation:O,levelup:L,spellIds:X.SPELL_IDS},clone=x=>JSON.parse(JSON.stringify(x));
function sheet(c){
 const ctx=I.advancementContext(c,deps),derived=L.derive(c,ctx,ctx.baseExtras),page=id=>config.pages.find(p=>p.id===id);
 const labels={class:page('class').elements[0].options.find(o=>o.value===c.class)?.label,race:page('race').options.find(o=>o.value===c.race)?.label,background:page('background').options.find(o=>o.value===c.background)?.label,subclass:derived.subclass?.label};
 return clone(X.buildLssExport(c,labels,R.derivedStats(c,derived),derived)[0]);
}
const lines=(wrapper,key)=>(JSON.parse(wrapper.data).text[key]?.value.data.content||[]).map(p=>(p.content||[]).map(t=>t.text).join(''));
const merge=(to,from)=>X.mergeLssExport([sheet(to)],{...from,data:JSON.parse(from.data)})[0];

test('merging a champion of 3-14 into a sheet of 15+ replaces the improved critical line',()=>{
 let c=at('fighter','champion',6);const six=sheet(c);
 assert.ok(lines(six,'traits').some(line=>line.startsWith('Улучшенный критический удар:')));
 while(c.level<19)c=advance(c,'champion');
 for(const level of [15,19]){
  const target=level===19?c:at('fighter','champion',level),merged=merge(target,six),traits=lines(merged,'traits');
  assert.ok(!traits.some(line=>line.startsWith('Улучшенный критический удар:')),level+': '+traits.filter(l=>/критич/i.test(l)).join(' | '));
  assert.ok(!traits.includes(X.MERGE_MARKER),level+': nothing is left as the player’s text');
  assert.ok(traits.some(line=>line.startsWith('Превосходные критические попадания:')));
 }
});

test('a line of the player about critical hits stays through that merge',()=>{
 const six=sheet(at('fighter','champion',6)),data=JSON.parse(six.data),note='Критический удар: помнить про метательные топоры';
 data.text.traits.value.data.content.push({type:'paragraph',content:[{type:'text',text:note}]});six.data=JSON.stringify(data);
 assert.ok(lines(merge(at('fighter','champion',15),six),'traits').includes(note));
});

const extraAttack=c=>extras(c).features.filter(f=>f.name==='Дополнительная атака');
test('two classes with Extra Attack show it once, with the larger number of attacks',()=>{
 for(const [first,sub,levels,other,attacks,cantrip] of [['fighter','champion',5,['barbarian','zealot',5],'две',false],['fighter','champion',11,['ranger','hunter',5],'три',false],['monk','open-hand',5,['paladin','devotion',5],'две',false],['wizard','bladesinging',6,['fighter','champion',5],'две',true],['fighter','champion',11,['wizard','bladesinging',6],'три',true],['bard','valor',6,['ranger','hunter',5],'две',false]]){
  const c=mixed(first,sub,levels,[other]),label=first+'+'+other[0],found=extraAttack(c);clean(c);
  assert.equal(found.length,1,label);
  assert.ok(found[0].description.includes(attacks+' атаки'),label+': '+found[0].description);
  assert.equal(/заговор/.test(found[0].description),cantrip,label+': '+found[0].description);
  const traits=lines(sheet(c),'traits').filter(line=>line.startsWith('Дополнительная атака:'));
  assert.equal(traits.length,1,label);
 }
});

test('the attunement limit of an artificer is stated once, by the highest feature',()=>{
 const limit=c=>extras(c).features.filter(f=>/настро[а-я]+ на [а-я]+|Настройка на [а-я]+/i.test(f.description)).map(f=>f.description.match(/(настроиться|Настройка) на ([а-я]+)/i)[2]);
 let c=at('artificer','alchemist',10);assert.deepEqual(limit(c),['четыре']);
 while(c.level<14)c=advance(c,'alchemist');
 for(;;){
  assert.deepEqual(limit(c),[c.level>=18?'шесть':'пять'],'level '+c.level);
  if(c.level===L.maxLevel)break;c=advance(c,'alchemist');
 }
 const multi=mixed('artificer','alchemist',14,[['wizard','evocation',4]]);assert.deepEqual(limit(multi),['пять']);
});

test('the prepared list of a level-up starts from what the hero already prepared',()=>{
 for(const [cls,sub] of [['cleric','life'],['druid','land'],['paladin','devotion'],['artificer','alchemist'],['wizard','evocation']]){
  for(const level of [2,4,8,18]){
   const c=at(cls,sub,level),held=state(c).prepared,p=L.begin(c,context(c));
   if(L.subclasses(cls).find(x=>x.level===p.to))p.choices.subclass=sub;
   const g=groups(c,p).find(x=>x.id==='prepared');
   if(!held.length){assert.ok(!g||g.default===undefined,cls+' '+level);continue;}
   const expected=held.filter(id=>values(g).includes(id)).slice(0,g.count);
   assert.deepEqual(g.default,expected,cls+' '+level);
   assert.ok(expected.length>0,cls+' '+level);
  }
 }
});

test('the prepared list of another class of a multiclass hero is offered back too',()=>{
 const c=mixed('cleric','life',5,[['wizard','evocation',3]]);
 for(const cls of ['cleric','wizard']){
  const p=L.selectClass(c,L.begin(c,context(c)),cls,context(c)),g=groups(c,p).find(x=>x.id==='prepared'),held=state(c,cls).prepared;
  assert.deepEqual(g.default,held.filter(id=>values(g).includes(id)).slice(0,g.count),cls);
 }
});
