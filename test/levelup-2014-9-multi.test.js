// Level 9 of the 2014 edition: invocations, multiclass, journals of the earlier levels and the new limit.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,context,advance,extras,stats,at,draft,groups,resources,clean,state,mixed}=require('./fixtures/level-9');

test('the warlock takes a fifth invocation and the level-9 ones are offered and named',()=>{
 const eight=at('warlock','fiend',8,{3:{pact:'tome'}}),p=draft(eight),extra=groups(eight,p).find(g=>g.id==='invocation_new');
 assert.ok(extra);
 const labels=Object.fromEntries(extra.options.map(o=>[o.value,o.label]));
 for(const [id,name] of [['ascendant-step','Восходящий шаг'],['otherworldly-leap','Потусторонний прыжок'],['whispers-of-the-grave','Могильный шёпот'],['minions-of-chaos','Слуги хаоса'],['gift-of-the-protectors','Дар защитников']]){
  assert.equal(labels[id],name,id);assert.ok(extra.options.find(o=>o.value===id).description,id);
  const nine=advance(eight,'fiend',{invocation_new:id});clean(nine);assert.equal(state(nine).invocations.length,5,id);
 }
 const gift=advance(eight,'fiend',{invocation_new:'gift-of-the-protectors'});assert.equal(resources(gift)['gift-of-the-protectors'],1);
 const chaos=advance(eight,'fiend',{invocation_new:'minions-of-chaos'});
 assert.match(extras(chaos).spells.find(s=>s.id==='conjure-elemental').usage,/долгий отдых/);
 const before=at('warlock','fiend',7,{3:{pact:'tome'}});assert.ok(!groups(before,draft(before)).some(g=>g.options.some(o=>o.value==='ascendant-step')));
});

test('multiclass up to nine levels: bonus, combined slots and the limit',()=>{
 const pairs=[mixed('wizard','evocation',5,[['cleric','life',4]]),mixed('paladin','devotion',5,[['sorcerer','draconic',4]]),mixed('fighter','champion',5,[['rogue','thief',4]]),mixed('warlock','fiend',5,[['bard','lore',4]])];
 for(const c of pairs){
  clean(c);assert.equal(c.level,9);assert.equal(stats(c).proficiencyBonus,4);
  const top=advance(advance(advance(advance(advance(advance(c))))));assert.equal(top.level,15);const last=advance(advance(advance(advance(top))));assert.equal(last.level,19);assert.throws(()=>L.begin(last,context(last)),/19-й уровень/);
  for(const casting of extras(c).spellcastingByClass||[])assert.equal(casting.saveDC,12+stats(c).modifiers[casting.ability],c.class);
 }
 assert.deepEqual(extras(pairs[0]).spellcasting.slotTiers,{1:4,2:3,3:3,4:3,5:1});
 assert.deepEqual(extras(pairs[1]).spellcasting.slotTiers,{1:4,2:3,3:3});
});

test('journals of levels 1 to 8 read unchanged and no mandatory group is empty',()=>{
 for(const [cls,sub] of [['barbarian','berserker'],['warlock','fiend'],['artificer','alchemist'],['fighter','battle-master']]){
  const eight=at(cls,sub,8),saved=JSON.stringify(eight.advancement);clean(eight);
  const nine=advance(eight,sub);assert.equal(JSON.stringify({...nine.advancement,entries:nine.advancement.entries.slice(0,7)}),saved,cls);
  for(const g of groups(eight,draft(eight)))if(!g.optional)assert.ok(g.options.length>=g.count&&g.count>0,cls+' '+g.id);
 }
});

test('a level-8 draft rises to level 9 and cannot skip to level 10',()=>{
 const eight=at('rogue','thief',8),p=draft(eight);assert.equal(p.to,9);
 assert.ok(L.transition(eight,{...p,from:9,to:10},context(eight)).errors.length);
});
