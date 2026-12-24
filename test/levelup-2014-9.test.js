// Level 9 of the 2014 edition: class tables, circle 5 and the spell lists of subclasses. The bonus and features are in
// levelup-2014-9-bonus.test.js, multiclass and journals in levelup-2014-9-multi.test.js, the sheet in lss-circle-5.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,at,draft,groups,values,resources,feature}=require('./fixtures/level-9');

test('class tables at level 9: slots, circle 5, known spells, resources and dice',()=>{
 assert.equal(L.maxLevel,18);
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:4,2:3,3:3,4:3,5:1},cls);
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','alchemist']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:4,2:3,3:2},cls);
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']]){const casting=extras(at(cls,sub)).spellcasting;assert.deepEqual(casting.slotTiers,{1:4,2:2},sub);assert.equal(casting.knownCount,6,sub);}
 assert.deepEqual(extras(at('warlock','fiend')).spellcasting.pactSlots,{level:5,count:2});
 for(const [cls,sub,known] of [['bard','lore',12],['sorcerer','draconic',10],['warlock','fiend',10],['ranger','hunter',6]])assert.equal(extras(at(cls,sub)).spellcasting.knownCount,known,cls);
 assert.equal(resources(at('barbarian','berserker')).rage,4);
 assert.equal(resources(at('monk','open-hand')).ki,9);
 assert.equal(resources(at('sorcerer','draconic'))['sorcery-points'],9);
 assert.equal(resources(at('paladin','devotion'))['lay-on-hands'],45);
 assert.equal(resources(at('cleric','life'))['channel-divinity'],2);
 assert.ok(feature(at('rogue','thief'),'Скрытая атака').description.startsWith('+5к6'));
});

test('circle 5 opens at level 9 in the lists of full casters and the warlock only',()=>{
 for(const cls of ['bard','cleric','druid','sorcerer','warlock','wizard']){
  const eight=at(cls,L.subclasses(cls)[0].id,8),p=draft(eight),offered=groups(eight,p).flatMap(g=>values(g)).filter(id=>D.spells[id]?.level===5);
  if(['cleric','druid'].includes(cls))assert.ok(L.spellList(cls,5,eight).some(id=>D.spells[id].level===5),cls);
  else assert.ok(offered.length,cls+': no circle 5 offered');
 }
 for(const cls of ['paladin','ranger','artificer']){
  const eight=at(cls,L.subclasses(cls)[0].id,8),p=draft(eight);
  assert.ok(!groups(eight,p).flatMap(g=>values(g)).some(id=>D.spells[id]?.level>3),cls);
 }
});

test('domain, oath, circle, patron, origin and specialist lists bring their level-9 spells',()=>{
 const granted=(cls,sub,level)=>extras(at(cls,sub)).spells.filter(s=>s.level===level&&s.limitExempt).map(s=>s.id);
 for(const [cls,sub,level,ids] of [
  ['cleric','life',5,['mass-cure-wounds','raise-dead']],['cleric','arcana',5,['planar-binding','teleportation-circle']],
  ['paladin','devotion',3,['beacon-of-hope','dispel-magic']],['artificer','alchemist',3,['gaseous-form','mass-healing-word']],
  ['sorcerer','clockwork-soul',5,['greater-restoration','wall-of-force']]
 ])assert.deepEqual(granted(cls,sub,level).sort(),ids,sub);
 const land=extras(at('druid','land',9,{3:{land:'arctic'}})).spells.filter(s=>s.level===5&&s.limitExempt).map(s=>s.id);
 assert.deepEqual(land.sort(),['commune-with-nature','cone-of-cold']);
 const warlock=at('warlock','fiend',8),p=draft(warlock);
 assert.ok(groups(warlock,p).find(g=>g.id==='learn').options.some(o=>o.value==='flame-strike'),'fiend expanded list at circle 5');
});
