// Errors an independent review found in the 2014 engine at levels 4–5.
const test=require('node:test'),assert=require('node:assert/strict');
const {create,advance,enter,extras,stats}=require('./fixtures/characters');
const hero=(cls,o={})=>create(cls,undefined,o);
const up=(c,sub,to,pins={})=>{for(let level=(c.level||1)+1;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
const L=require('../levelup-rules'),O=require('../creation-options');
const {context}=require('./fixtures/characters');
const feature=(c,name)=>extras(c).features.find(f=>f.name===name);
const DEX={strength:10,dexterity:16,constitution:14,intelligence:12,wisdom:16,charisma:10};
const row=(id,damage,group,properties=[],ability='strength')=>({id,label:id,group,properties,ability,proficient:true,attackBonus:2,damageBonus:0,damage:damage+'+0'});
const attacks=c=>Object.fromEntries(extras(c).attacks.map(a=>[a.id,a]));
// A whip is in no starting kit: its row is added to the creation data, which then counts as already advanced.
function rows(c,added){const ctx=context(c),base={...ctx.baseExtras,advanced:true,attacks:[...ctx.baseExtras.attacks,...added]};return Object.fromEntries(L.derive(c,{...ctx,baseExtras:base},base).attacks.map(a=>[a.id,a]));}
const monk=(sub,pins,o={})=>up(hero('monk',{abilities:DEX,...o}),sub,5,pins);

test('the Steel Defender keeps AC 15 at every level',()=>{
 const c=up(hero('artificer'),'battle-smith',5);assert.match(feature(c,'Стальной защитник').description,/КД 15 \(природный доспех\)/);
});

test('kensei weapons are monk weapons',()=>{
 const c=monk('kensei',{3:{kensei_melee:'whip',kensei_ranged:'sling'}},{creation_weapon:'sling'});
 assert.match(attacks(c).sling.damage,/^1d6/);
 const whip=rows(c,[row('whip','1d4','martial',['finesse','reach'])]).whip;
 assert.equal(whip.damage,'1d6+3');assert.equal(whip.ability,'dexterity');
});

test('a dedicated sling or dart gets the Martial Arts die in its own row',()=>{
 for(const weapon of ['dart','sling']){
  const all=attacks(monk('open-hand',{2:{'variant_dedicated-weapon':'yes'}},{creation_weapon:weapon}));
  assert.match(all[weapon].damage,/^1d4/,weapon);assert.match(all[weapon+'-dedicated']?.damage||'',/^1d6/,weapon);
 }
});

test('a monk of level 5 raises monk weapons only, natural weapons included',()=>{
 for(const weapon of ['dart','sling']){
  const all=attacks(monk('open-hand',{},{race:'tabaxi',creation_weapon:weapon}));
  assert.match(all[weapon].damage,/^1d4/,weapon);assert.match(all['racial-natural-weapon'].damage,/^1d6/);assert.match(all.unarmed.damage,/^1d6/);
 }
 const c=monk('open-hand');
 assert.ok(!extras(c).features.some(f=>f.description.includes('Боевые искусства: к4')));
 assert.ok(extras(c).features.some(f=>f.description.includes('Боевые искусства: к6')));
});

test('the Circle of the Moon may swim from druid level 4',()=>{
 const c=up(hero('druid'),'moon',5),text=feature(c,'Формы круга').description;assert.doesNotMatch(text,/плавание и полёт/);assert.match(text,/полёт пока недоступен/);
 assert.match(feature(up(hero('druid'),'moon',3),'Формы круга').description,/плавание и полёт пока недоступны/);
});

test('Channel Divinity uses of two classes are not added together',()=>{
 let c=up(hero('paladin'),'devotion',3);c=enter(enter(c,'cleric'),'cleric');
 const found=extras(c).resources.filter(r=>/channel-divinity/.test(r.id));
 assert.equal(found.length,1,JSON.stringify(found));assert.equal(found[0].id,'channel-divinity');assert.equal(found[0].max,1);
});

test('Eldritch Versatility keeps the cantrip an invocation depends on',()=>{
 let c=hero('warlock',{creation_cantrips:['eldritch-blast','mage-hand']});c=up(c,'fiend',3,{2:{invocations:['agonizing-blast','repelling-blast']}});
 const p=L.begin(c,context(c));p.choices={versatility:'cantrip'};
 const offered=()=>L.getChoices(c,p,context(c)).find(g=>g.id==='versatility_remove').options.map(o=>o.value);
 assert.ok(!offered().includes('eldritch-blast'),offered().join());assert.ok(offered().includes('mage-hand'));
});

test('the Zealot keeps the rule text next to the chosen damage type',()=>{
 const c=up(hero('barbarian'),'zealot',5);
 assert.match(feature(c,'Божественная ярость').description,/1к6/);
});

test('the armor feats describe themselves',()=>{
 for(const id of ['lightly-armored','moderately-armored','heavily-armored'])assert.match(O.featEffects(id).features[0][1]||'',/доспех/,id);
});
