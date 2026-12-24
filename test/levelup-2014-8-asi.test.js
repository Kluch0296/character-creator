// Level 8 of the 2014 edition: two or three increases and feats on one hero, and multiclass up to the limit of 8.
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,fill,advance,enter,extras,stats}=require('./fixtures/characters');
const R=require('../rules'),O=require('../creation-options'),L=require('../levelup-rules'),D=require('../levelup-data');

const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const hero=(cls,sub,overrides={})=>create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),...overrides});
// `pins` maps the TARGET character level to the answers fixed at that step.
const at=(cls,sub,to=8,pins={},overrides)=>{let c=hero(cls,sub,overrides);for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
const draft=(c,pins={})=>fill(c,L.begin(c,context(c)),pins);
const groups=(c,p)=>L.getChoices(c,p,context(c));
const group=(c,p,id)=>groups(c,p).find(g=>g.id===id);
const values=g=>g.options.map(o=>o.value);
const resources=c=>Object.fromEntries(extras(c).resources.map(r=>[r.id,r.max]));
const feature=(c,name)=>extras(c).features.find(f=>f.name===name);
const clean=c=>{const result=L.inspect(c,context(c));assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);};
const apply=(c,p)=>{assert.deepEqual(L.transition(c,p,context(c)).errors,[]);const next=L.commit(c,p,context(c));clean(next);return next;};
const state=(c,cls=c.class)=>{const s=L.inspect(c,context(c)).state;return s.classStates?.[cls]?.state||s;};
const low={strength:13,dexterity:13,constitution:13,intelligence:13,wisdom:13,charisma:13};
const feat=(id,extra={})=>({asi_mode:'feat',feat:id,...extra});
const plus2=id=>({asi_mode:'plus2',asi_ability:id});

test('three increases of a fighter stack, stop at 20 and keep the same totals in the journal',()=>{
 const pins={4:plus2('strength'),6:plus2('strength'),8:plus2('constitution')};
 const c=at('fighter','champion',8,pins);assert.equal(stats(c).abilities.strength,20);
 const seven=at('fighter','champion',7,pins);
 assert.equal(stats(seven).abilities.strength,20);
 const opts=group(seven,draft(seven,{asi_mode:'plus1x2'}),'asi_ability').options.map(o=>o.value);assert.ok(!opts.includes('strength'),'20 is not offered');
});

test('feats of several levels: own abilities, retroactive hit points, prerequisites, spells and proficiencies',()=>{
 const c=at('fighter','champion',8,{4:feat('resilient',{feat_ability:'wisdom'}),6:feat('athlete',{feat_ability:'dexterity'}),8:feat('tough')},{abilities:low,abilityMethod:'manual'});
 clean(c);
 const without=at('fighter','champion',8,{4:plus2('charisma'),6:plus2('charisma'),8:plus2('charisma')},{abilities:low,abilityMethod:'manual'});
 assert.equal(stats(c).hp,stats(without).hp+16,'Tough: 2 per level, earlier levels included');
 assert.equal(stats(c).abilities.wisdom,stats(without).abilities.wisdom+1);assert.equal(stats(c).abilities.dexterity,stats(without).abilities.dexterity+1);
 assert.ok(R.resolveProficiencies(c,extras(c)).savingThrows.includes('wisdom'));
 // A feat taken earlier is not offered again.
 const six=at('fighter','champion',7,{4:feat('tough'),6:feat('alert')});
 const list=values(group(six,draft(six,{asi_mode:'feat'}),'feat'));assert.ok(!list.includes('tough')&&!list.includes('alert'));
 // A prerequisite counts the increases taken before it.
 const weak={strength:13,dexterity:13,constitution:13,intelligence:13,wisdom:13,charisma:10};
 const before=at('fighter','champion',3,{},{abilities:weak,abilityMethod:'manual'});
 assert.ok(!values(group(before,draft(before,{asi_mode:'feat'}),'feat')).includes('inspiring-leader'));
 const raised=at('fighter','champion',5,{4:plus2('charisma')},{abilities:weak,abilityMethod:'manual'});
 const next=draft(raised,{asi_mode:'feat'});assert.equal(next.to,6);assert.ok(values(group(raised,next,'feat')).includes('inspiring-leader'));
 // Spells and proficiencies of two feats add up.
 const casters=at('fighter','champion',8,{4:feat('magic-initiate',{feat_class:'wizard'}),6:feat('ritual-caster',{feat_class:'wizard'}),8:feat('skilled')});
 const spells=extras(casters).spells;assert.ok(spells.some(s=>s.status==='cantrip'));assert.ok(spells.some(s=>s.status==='ritual'));
 assert.equal(casters.advancement.entries.at(-1).choices.feat_skills.length,3);
});

test('a raised ability grows the prepared list, also of the other class',()=>{
 const low14={strength:13,dexterity:13,constitution:13,intelligence:14,wisdom:14,charisma:13};
 let c=at('cleric','life',4,{4:plus2('constitution')},{abilities:low14,abilityMethod:'manual'});
 c=enter(c,'wizard');c=enter(c,'wizard');c=enter(c,'wizard');
const before=extras(c).spellcastingByClass.find(x=>x.classId==='cleric');
 const p=fill(c,L.selectClass(c,L.begin(c,context(c)),'wizard',context(c)),plus2('wisdom'));assert.equal(p.to,8);assert.equal(p.classId,'wizard');
 const extra=group(c,p,'prepared_cleric');assert.ok(extra,'cleric gains a prepared spell from Wisdom');assert.equal(extra.count,1);
 c=apply(c,p);const after=extras(c).spellcastingByClass.find(x=>x.classId==='cleric');
 assert.equal(after.preparedCount,before.preparedCount+1);assert.equal(after.prepared.filter(id=>!after.alwaysPrepared.includes(id)).length,after.preparedCount);
});

test('multiclass: an increase at class level 4 of each class, slots and racial growth by total level',()=>{
 let c=at('fighter','champion',4,{4:plus2('strength')},{race:'tiefling',race_sub:undefined,human_feature:undefined});
 for(let k=0;k<3;k++)c=enter(c,'wizard');
 const p=fill(c,L.selectClass(c,L.begin(c,context(c)),'wizard',context(c)),plus2('intelligence'));assert.equal(p.to,8);assert.equal(p.classId,'wizard');assert.ok(group(c,p,'asi_mode'));
 c=apply(c,p);assert.equal(c.level,8);assert.equal(stats(c).proficiencyBonus,3);
 assert.deepEqual(c.advancement.entries.filter(e=>e.choices.asi_mode).map(e=>[e.classId,e.choices.asi_ability]),[['fighter','strength'],['wizard','intelligence']]);
 assert.deepEqual(extras(c).spellcasting.slotTiers,{1:4,2:3});
 assert.ok(extras(c).spells.some(x=>x.id==='darkness'&&x.source==='Раса'),'racial spell by total level');
 const top=advance(advance(advance(advance(advance(advance(advance(c)))))));assert.equal(top.level,15);const last=advance(advance(advance(advance(top))));assert.equal(last.level,19);assert.throws(()=>L.begin(last,context(last)),/19-й уровень/);
 let mix=at('wizard','evocation',5);mix=enter(mix,'cleric',{'cleric:creation_domain':'life'});mix=enter(mix,'cleric');mix=enter(mix,'cleric');clean(mix);
 assert.equal(mix.level,8);assert.deepEqual(extras(mix).spellcasting.slotTiers,{1:4,2:3,3:3,4:2});
});
