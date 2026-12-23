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
