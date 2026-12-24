// Level 10 of the 2014 edition: the numbers of the class tables.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,extras,stats,at,advance,resources,feature,state}=require('./fixtures/level-9');

test('class tables at level 10: slots, cantrips, known spells, pools and dice',()=>{
 assert.equal(L.maxLevel,19);
 for(const [cls,sub,cantrips] of [['bard','lore',4],['cleric','life',5],['druid','land',4],['sorcerer','draconic',6],['wizard','evocation',5],['warlock','fiend',4],['artificer','alchemist',3]]){
  const nine=at(cls,sub,9),ten=advance(nine,sub);
  assert.equal(state(ten).cantrips.length,state(nine).cantrips.length+1,cls+': one more cantrip');
  if(cls!=='artificer'&&cls!=='warlock')assert.deepEqual(extras(ten).spellcasting.slotTiers,{1:4,2:3,3:3,4:3,5:2},cls);
  assert.ok(state(ten).cantrips.length>=cantrips,cls);
 }
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']]){const c=at(cls,sub,10),casting=extras(c).spellcasting;assert.deepEqual(casting.slotTiers,{1:4,2:3},sub);assert.equal(casting.knownCount,7,sub);assert.equal(state(c).cantrips.length,3-(sub==='arcane-trickster'?1:0)+(sub==='arcane-trickster'?1:0),sub);}
 assert.deepEqual(extras(at('warlock','fiend',10)).spellcasting.pactSlots,{level:5,count:2});
 for(const [cls,sub,known] of [['bard','valor',14],['sorcerer','draconic',11],['warlock','fiend',10],['ranger','hunter',6]])assert.equal(extras(at(cls,sub,10)).spellcasting.knownCount,known,cls);
 assert.equal(state(at('bard','valor',10)).known.length,14);
 assert.equal(resources(at('monk','open-hand',10)).ki,10);
 assert.equal(stats(at('monk','open-hand',10)).speed,stats(at('monk','open-hand',9)).speed+5);
 assert.equal(resources(at('sorcerer','draconic',10))['sorcery-points'],10);
 assert.equal(resources(at('paladin','devotion',10))['lay-on-hands'],50);
 assert.equal(resources(at('barbarian','berserker',10)).rage,4);
 assert.equal(resources(at('cleric','life',10))['divine-intervention'],1);
 assert.match(feature(at('cleric','life',10),'Божественное вмешательство').description,/\(10%\)/);
 assert.ok(feature(at('rogue','thief',10),'Скрытая атака').description.startsWith('+5к6'));
 assert.equal(stats(at('wizard','war',10)).proficiencyBonus,4);
});

test('every item an artificer may replicate has a Russian name',()=>{
 const {replicaItems,replicaItemsByLevel}=require('../levelup-data'),L=require('../levelup-rules');
 const ids=[replicaItems,Object.values(replicaItemsByLevel||{})].flat(3).map(x=>x?.id||x);assert.ok(ids.length>60);
 for(const id of ids)assert.match(L.label(id),/[а-яё]/i,id);
});
