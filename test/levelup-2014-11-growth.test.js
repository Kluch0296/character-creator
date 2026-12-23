// Numbers that grow at level 11, also in older features.
const test=require('node:test');
const assert=require('node:assert/strict');
const {extras,stats,at,advance,draft,groups,resources,feature,clean,state,low}=require('./fixtures/level-9');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);

test('monk, fighter, cleric, paladin, artificer, psionic dice and dragonborn breath grow',()=>{
 const monk=at('monk','open-hand',11,{},{abilities:{...low,dexterity:16}});
 assert.match(extras(monk).attacks.find(a=>a.id==='unarmed').damage,/^1d8/);assert.equal(resources(monk).ki,11);
 assert.match(extras(at('monk','sun-soul',11)).attacks.find(a=>a.id==='radiant-sun-bolt').damage,/^1d8/);
 const paladin=at('paladin','devotion',11);
 assert.ok(extras(paladin).attacks.filter(a=>a.group==='simple'||a.group==='martial').filter(a=>!a.properties?.includes('ranged')).every(a=>a.notes.some(n=>n.startsWith('Улучшенная божественная кара'))));
 assert.ok(!extras(at('paladin','devotion',10)).attacks.some(a=>a.notes?.some(n=>n.startsWith('Улучшенная'))));
 assert.equal(resources(at('artificer','alchemist',11))['spell-storing-item'],Math.max(2,2*stats(at('artificer','alchemist',11)).modifiers.intelligence));
 assert.ok(extras(at('rogue','soulknife',11)).resources.some(r=>r.name==='Псионические кости (к10)'));
 const fey=at('ranger','fey-wanderer',11);assert.ok(extras(fey).spells.some(s=>s.id==='summon-fey'&&s.limitExempt));
 const dragon=at('fighter','champion',11,{},{race:'dragonborn',race_sub:undefined});
 assert.match(extras(dragon).features.find(f=>f.name==='Оружие дыхания')?.description||extras(dragon).notes.join(' '),/4к6/);
});

test('older subclass features take their level-11 numbers and the kensei learns a third weapon',()=>{
 const text=(cls,sub,name)=>feature(at(cls,sub,11),name).description;
 assert.match(text('ranger','horizon-walker','Планарный воин'),/2к8/);
 assert.match(text('ranger','fey-wanderer','Ужасающие удары'),/1к6/);
 assert.match(text('monk','ascendant-dragon','Дыхание дракона'),/3 кости/);
 const ten=at('monk','kensei',10),g=group(ten,'kensei_weapon_11'),held=['kensei_melee','kensei_ranged','kensei_weapon'].flatMap(k=>[state(ten).choices[k]].flat());
 assert.ok(g.options.length&&held.every(id=>!g.options.some(o=>o.value===id)));
 const eleven=advance(ten,'kensei');clean(eleven);assert.equal(state(eleven).choices.kensei_weapon.length,2);
 const hunter=extras(at('ranger','hunter',11)).features.filter(f=>f.name.startsWith('Мультиатака'));assert.equal(hunter.length,1);
});

test('the acid spit of a simic hybrid grows with the total level',()=>{
 const simic=to=>at('fighter','champion',to,{5:{simic_enhancement:'acid'}},{race:'simic-hybrid',race_sub:undefined});
 const text=c=>extras(c).features.find(f=>f.name==='Животное улучшение 5-го уровня').description;
 assert.match(text(simic(10)),/2к10/);assert.match(text(simic(11)),/3к10/);
});

test('a fey wanderer who already knew Summon Fey gets that known-spell place back',()=>{
 const known=c=>state(c).known;
 const learned=advance(at('ranger','fey-wanderer',8),'fey-wanderer',{learn:['summon-fey']}),ten=advance(learned,'fey-wanderer');
 assert.ok(known(ten).includes('summon-fey'));assert.equal(group(ten,'learn').count,2);
 assert.ok(!group(ten,'spell_remove').options.some(o=>o.value==='summon-fey'));
 const eleven=advance(ten,'fey-wanderer');clean(eleven);
 assert.equal(known(eleven).length,7);assert.ok(!known(eleven).includes('summon-fey'));
 assert.equal(extras(eleven).spells.filter(s=>s.id==='summon-fey').length,1);
});

test('slot recovery never offers a slot of circle 6',()=>{
 for(const [cls,sub,name] of [['wizard','evocation','Магическое восстановление'],['druid','land','Естественное восстановление']])assert.match(feature(at(cls,sub,11),name).description,/не выше 5-го круга/);
});
