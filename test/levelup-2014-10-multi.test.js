// Level 10 of the 2014 edition: multiclass heroes of total level 10 and journals of the earlier levels.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,context,advance,extras,stats,at,draft,groups,clean,mixed}=require('./fixtures/level-9');

test('multiclass up to ten levels: bonus, combined slots, class improvements and the limit',()=>{
 const pairs=[mixed('wizard','evocation',5,[['cleric','life',5]]),mixed('paladin','devotion',5,[['sorcerer','draconic',5]]),mixed('fighter','champion',6,[['rogue','thief',4]])];
 for(const c of pairs){
  clean(c);assert.equal(c.level,10);assert.equal(stats(c).proficiencyBonus,4);
  const top=advance(advance(advance(advance(advance(c)))));assert.equal(top.level,15);const last=advance(advance(advance(advance(top))));assert.equal(last.level,19);assert.throws(()=>L.begin(last,context(last)),/19-й уровень/);
  for(const casting of extras(c).spellcastingByClass||[])assert.equal(casting.saveDC,12+stats(c).modifiers[casting.ability],c.class);
 }
 assert.deepEqual(extras(pairs[0]).spellcasting.slotTiers,{1:4,2:3,3:3,4:3,5:2});
 assert.deepEqual(extras(pairs[1]).spellcasting.slotTiers,{1:4,2:3,3:3,4:1});
 // Fighter 6 has two improvements (4 and 6), rogue 4 one: class levels, not the total.
 assert.equal(pairs[2].advancement.entries.filter(e=>e.choices.asi_mode).length,3);
 // Level-10 picks belong to the class level: a fighter 5 / bard 5 gets none of them.
 const five=mixed('bard','lore',5,[['fighter','champion',5]]);
 assert.ok(!five.advancement.entries.some(e=>e.choices.secrets_10||e.choices.style_10));
 assert.ok(!extras(five).features.some(f=>f.name==='Тайны магии'));
});

test('three classes reach level 10 and no mandatory group is empty',()=>{
 const c=mixed('wizard','evocation',4,[['cleric','life',3],['fighter','champion',3]]);
 clean(c);assert.equal(c.level,10);
});

test('journals of levels 1 to 9 read unchanged and no mandatory group is empty',()=>{
 for(const [cls,sub] of [['barbarian','berserker'],['bard','lore'],['sorcerer','draconic'],['fighter','battle-master'],['fighter','champion'],['ranger','hunter'],['artificer','alchemist'],['wizard','transmutation']]){
  const nine=at(cls,sub,9),saved=JSON.stringify(nine.advancement);clean(nine);
  const ten=advance(nine,sub);clean(ten);
  assert.equal(JSON.stringify({...ten.advancement,entries:ten.advancement.entries.slice(0,8)}),saved,cls);
  for(const g of groups(nine,draft(nine)))if(!g.optional)assert.ok(g.options.length>=g.count&&g.count>0,cls+' '+g.id);
 }
});

test('a level-9 draft rises to level 10 and cannot pass it',()=>{
 const nine=at('rogue','thief',9),p=draft(nine);assert.equal(p.to,10);
 assert.equal(L.transition(nine,p,context(nine)).errors.length,0);
 assert.ok(L.transition(nine,{...p,from:10,to:11},context(nine)).errors.length);
});
