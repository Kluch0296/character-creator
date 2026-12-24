// Level 19 of the 2014 edition: the limit, the increase of every class, grown table numbers, feats and hit points. Pairs of classes are in levelup-2014-19-pairs-*.test.js,
// old ledgers and speed in levelup-2014-19-ledger.test.js, LSS in levelup-2014-19-lss.test.js.
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,values,resources,feature,clean,state,context,mixed}=require('./fixtures/level-9');
const R=require('../rules');

const group=(c,id,pins)=>groups(c,draft(c,pins)).find(g=>g.id===id);
const up=(c,sub,pins)=>L.commit(c,draft(c,pins),context(c));
const text=(c,name)=>feature(c,name)?.description||'';
const CLASSES=[['barbarian','zealot'],['bard','lore'],['cleric','life'],['druid','land'],['fighter','champion'],['monk','open-hand'],['paladin','devotion'],['ranger','hunter'],['rogue','thief'],['sorcerer','draconic'],['warlock','fiend'],['wizard','evocation'],['artificer','alchemist']];

test('every class reaches level 19 with an increase, no new feature, and the limit is 19',()=>{
 assert.equal(L.maxLevel,19);
 for(const [cls,sub] of CLASSES){
  const eighteen=at(cls,sub,18),c=advance(eighteen,sub);clean(c);assert.equal(c.level,19,cls);assert.equal(stats(c).proficiencyBonus,6,cls);
  assert.ok(c.advancement.entries.at(-1).choices.asi_mode,cls+': ability score improvement');
  const names=x=>extras(x).features.map(f=>f.name);
  assert.deepEqual(names(c).filter(n=>!names(eighteen).includes(n)),[],cls);
  assert.throws(()=>L.begin(c,context(c)),/19-й уровень/,cls);
  assert.equal(D.features.filter(f=>f.class===cls&&f.level===19&&!f.subclass&&f.id==='ability-score-improvement').length,1,cls);
 }
 assert.deepEqual(D.features.filter(f=>f.level===19&&f.id!=='ability-score-improvement'),[],'level 19 has nothing else');
 assert.equal(D.features.filter(f=>f.level>19).length,0);
});

test('table numbers of class level 19',()=>{
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']]){
  const tiers=extras(at(cls,sub,19)).spellcasting.slotTiers;assert.deepEqual([tiers[5],tiers[6],tiers[7],tiers[8],tiers[9]],[3,2,1,1,1],cls);
 }
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','alchemist']]){
  assert.deepEqual(extras(at(cls,sub,19)).spellcasting.slotTiers,{1:4,2:3,3:3,4:3,5:2},cls);
 }
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']]){
  const casting=extras(at(cls,sub,19)).spellcasting;
  assert.deepEqual(casting.slotTiers,{1:4,2:3,3:3,4:1},sub);assert.equal(casting.knownCount,12,sub);
 }
 for(const [cls,sub,known] of [['bard','lore',22],['sorcerer','draconic',15],['warlock','fiend',15],['ranger','hunter',11]])assert.equal(extras(at(cls,sub,19)).spellcasting.knownCount,known,cls);
 assert.deepEqual(extras(at('warlock','fiend',19)).spellcasting.pactSlots,{level:5,count:4});
 assert.equal(state(at('warlock','fiend',19)).invocations.length,8);
 assert.equal(resources(at('monk','open-hand',19)).ki,19);
 assert.equal(resources(at('sorcerer','draconic',19))['sorcery-points'],19);
 assert.equal(resources(at('paladin','devotion',19))['lay-on-hands'],95);
 assert.equal(resources(at('barbarian','zealot',19)).rage,6);
 assert.match(text(at('rogue','thief',19),'Скрытая атака'),/10к6/);
 const artificer=at('artificer','alchemist',19);
 assert.equal(state(artificer).infusions.length,12);
 assert.equal(resources(at('cleric','life',19))['channel-divinity'],3);
 assert.match(text(at('cleric','life',19),'Божественное вмешательство'),/19%/);
});

test('the eldritch knight and the arcane trickster may learn a circle-4 spell of their two schools at 19, not earlier',()=>{
 for(const [cls,sub,schools] of [['fighter','eldritch-knight',['A','V']],['rogue','arcane-trickster',['E','I']]]){
  const eighteen=at(cls,sub,18),g=group(eighteen,'learn');
  const fourth=values(g).filter(id=>D.spells[id].level===4);
  assert.ok(fourth.length,sub);assert.ok(fourth.every(id=>schools.includes(D.spells[id].school)),sub);
  const c=up(eighteen,sub,{learn:fourth[0]});clean(c);
  assert.ok(extras(c).spells.some(s=>s.id===fourth[0]),sub);
 }
});

test('the increase of level 19 keeps the limit of 20, feats are not repeated and a required feat is refused',()=>{
 // The fixture hero is a human with +1 to every score: 19 here is 20 on the sheet.
 const full={strength:19,dexterity:19,constitution:19,intelligence:19,wisdom:19,charisma:19};
 const keep=Object.fromEntries([4,6,8,12,14,16].map(n=>[n,{asi_mode:'feat'}]));
 const c=at('fighter','champion',18,keep,{abilities:full});
 assert.deepEqual(values(group(c,'asi_mode')),['feat'],'only a feat is left when every score is 20');
 const offered=values(group(c,'feat',{asi_mode:'feat'}));assert.ok(offered.length);
 const held=c.advancement.entries.flatMap(e=>[e.choices.feat||[]].flat()).filter(id=>id!=='elemental-adept');
 assert.equal(held.length>=5,true);
 for(const id of held)assert.ok(!offered.includes(id),id+' is not offered twice');
 const nineteen=at('fighter','champion',18,keep,{abilities:{...full,strength:17}});
 const raised=up(nineteen,'champion',{asi_mode:'plus2',asi_ability:'strength'});clean(raised);
 assert.equal(stats(raised).abilities.strength,20);
 assert.ok(!values(group(nineteen,'asi_ability',{asi_mode:'plus2'})).includes('dexterity'),'a score of 20 is not raised');
 const weak={strength:11,dexterity:12,constitution:13,intelligence:13,wisdom:13,charisma:10};
 const plus=Object.fromEntries([4,6,8].map(n=>[n,{asi_mode:'plus2',asi_ability:'constitution'}]));
 const poor=at('fighter','champion',18,{...plus,12:{asi_mode:'feat',feat:'alert'},14:{asi_mode:'feat',feat:'lucky'},16:{asi_mode:'feat',feat:'mobile'}},{abilities:weak,abilityMethod:'manual'});
 const list=values(group(poor,'feat',{asi_mode:'feat'}));
 assert.ok(!list.includes('grappler'),'Strength 13 is required, 12 is not enough');assert.ok(!list.includes('inspiring-leader'),'Charisma 13 is required');
 const bad=draft(poor,{asi_mode:'feat'});bad.choices.feat='inspiring-leader';
 assert.ok(L.transition(poor,bad,context(poor)).errors.length);
});

test('a feat may be repeated only as Elemental Adept, with another element, and nested picks are asked',()=>{
 const pins={4:{asi_mode:'feat',feat:'elemental-adept',feat_element:'fire'}};
 const c=at('sorcerer','draconic',18,pins);
 assert.ok(values(group(c,'feat',{asi_mode:'feat'})).includes('elemental-adept'));
 const elements=values(group(c,'feat_element',{asi_mode:'feat',feat:'elemental-adept'}));
 assert.ok(elements.length&&!elements.includes('fire'));
 const next=up(c,'draconic',{asi_mode:'feat',feat:'elemental-adept',feat_element:elements[0]});clean(next);
 const two=up(c,'draconic',{asi_mode:'feat',feat:'magic-initiate',feat_class:'cleric'});clean(two);
 const entry=two.advancement.entries.at(-1).choices;assert.equal(entry.feat_cantrips.length,2);assert.ok([entry.feat_spells].flat().length);
 const resilient=up(c,'draconic',{asi_mode:'feat',feat:'resilient',feat_ability:'wisdom'});clean(resilient);
 assert.ok(R.resolveProficiencies(resilient,extras(resilient)).savingThrows.includes('wisdom'));
});

test('Constitution raised at 19 adds hit points for all nineteen levels; Tough adds 38',()=>{
 const odd={strength:13,dexterity:13,constitution:12,intelligence:13,wisdom:13,charisma:13};
 // Feats at the earlier increases leave the scores as they started.
 const feats=Object.fromEntries([4,8,12,16].map(n=>[n,{asi_mode:'feat'}]));
 const c=at('barbarian','zealot',18,feats,{abilities:odd,abilityMethod:'manual'});
 const base=stats(c),pinned=['intelligence','wisdom'];
 const flat=up(c,'zealot',{asi_mode:'plus1x2',asi_ability:pinned});
 const con=stats(c).abilities.constitution;assert.equal(con%2,1,'the next point changes the modifier');
 const grown=up(c,'zealot',{asi_mode:'plus1x2',asi_ability:['constitution','intelligence']});clean(grown);
 assert.equal(stats(grown).hp,stats(flat).hp+19);
 const tough=up(c,'zealot',{asi_mode:'feat',feat:'tough'});clean(tough);
 assert.equal(stats(tough).hp,stats(flat).hp+38);
 assert.ok(stats(flat).hp>base.hp);
});

test('TCE replacements are offered on the increase of level 19 and the circle-9 arcanum can be swapped',()=>{
 const c=at('warlock','fiend',18),old=state(c).choices.arcanum_9;
 const pins={versatility:'arcanum',versatility_remove:old};
 const spell=values(group(c,'versatility_add',pins)).find(id=>id!==old&&D.spells[id].level===9);
 assert.ok(spell);
 const next=up(c,'fiend',{...pins,versatility_add:spell});clean(next);
 assert.equal(state(next).choices.arcanum_9,spell);
 for(const [cls,sub] of [['fighter','champion'],['bard','lore'],['cleric','life'],['sorcerer','draconic'],['ranger','hunter'],['paladin','devotion']])assert.ok(group(at(cls,sub,18),'versatility'),cls);
});

test('multiclass to 19: features by class level, bonus and slots by the total',()=>{
 const c=mixed('barbarian','zealot',18,[['fighter','champion',1]]);clean(c);
 assert.equal(c.level,19);assert.match(text(c,'Ярость'),/\+4 к урону рукопашных/);
 assert.throws(()=>L.begin(c,context(c)),/19-й уровень/);
 const full=mixed('wizard','evocation',14,[['cleric','life',5]]);clean(full);
 assert.equal(extras(full).spellcasting.slotTiers[6],2,'19 caster levels');
 const paladin=mixed('paladin','devotion',18,[['rogue','thief',1]]);clean(paladin);
 assert.equal(resources(paladin)['lay-on-hands'],90);
});
