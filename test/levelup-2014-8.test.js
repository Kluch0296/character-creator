// Level 8 of the 2014 edition: cleric strikes, wild shape, third casters, older journals.
// One hero per subclass is walked in levelup-2014-walk-*.test.js; the sheet is in lss-level-8.test.js.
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

test('class tables at level 8: slots, known spells, resources and dice',()=>{
 assert.equal(L.maxLevel,20);
 for(const [cls,sub] of [['bard','lore'],['cleric','life'],['druid','land'],['sorcerer','draconic'],['wizard','evocation']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:4,2:3,3:3,4:2},cls);
 for(const [cls,sub] of [['paladin','devotion'],['ranger','hunter'],['artificer','alchemist']])assert.deepEqual(extras(at(cls,sub)).spellcasting.slotTiers,{1:4,2:3},cls);
 for(const [cls,sub] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']]){const casting=extras(at(cls,sub)).spellcasting;assert.deepEqual(casting.slotTiers,{1:4,2:2},sub);assert.equal(casting.knownCount,6,sub);}
 assert.deepEqual(extras(at('warlock','fiend')).spellcasting.pactSlots,{level:4,count:2});
 for(const [cls,sub,known] of [['bard','lore',11],['sorcerer','draconic',9],['warlock','fiend',9],['ranger','hunter',5]])assert.equal(extras(at(cls,sub)).spellcasting.knownCount,known,cls);
 assert.equal(resources(at('barbarian','berserker')).rage,4);
 assert.equal(resources(at('monk','open-hand')).ki,8);
 assert.equal(resources(at('sorcerer','draconic'))['sorcery-points'],8);
 assert.equal(resources(at('paladin','devotion'))['lay-on-hands'],40);
 assert.equal(resources(at('cleric','life'))['channel-divinity'],2);
 assert.ok(feature(at('rogue','thief'),'Скрытая атака').description.startsWith('+4к6'));
});

test('every class asks for an ability score improvement at class level 8 and only there for fighters after 4 and 6',()=>{
 for(const cls of Object.keys(R.CLASSES)){
  const sub=L.subclasses(cls)[0].id,seven=at(cls,sub,7),p=draft(seven),ids=groups(seven,p).map(g=>g.id);
  assert.ok(ids.includes('asi_mode'),cls);assert.equal(p.to,8);
 }
 const fighter=at('fighter','champion');
 assert.deepEqual(fighter.advancement.entries.filter(e=>e.choices.asi_mode).map(e=>e.to),[4,6,8]);
});

const STRIKE={death:'некротического',life:'излучением',nature:'холодом, огнём или электричеством',tempest:'звуком',trickery:'ядом',war:'того же вида',order:'психического',twilight:'излучением',forge:'огнём'};
const POTENT=['knowledge','light','arcana','grave','peace'];

test('each cleric domain has its own level-8 strike or spellcasting bonus',()=>{
 assert.deepEqual([...Object.keys(STRIKE),...POTENT].sort(),D.subclasses.filter(s=>s.class==='cleric').map(s=>s.id).sort());
 for(const sub of [...Object.keys(STRIKE),...POTENT]){
  const seven=at('cleric',sub,7),c=advance(seven,sub),e=extras(c);clean(c);
  assert.ok(feature(c,'Уничтожение нежити').description.includes('1 и ниже'),sub);
  assert.equal(e.features.filter(f=>f.name==='Уничтожение нежити').length,1,sub);
  const weapon=e.attacks.filter(a=>a.group!=='spell');
  if(STRIKE[sub]){
   assert.ok(feature(c,'Божественный удар').description.includes(STRIKE[sub]),sub);assert.ok(!feature(c,'Мощное колдовство'),sub);assert.ok(!feature(seven,'Божественный удар'),sub);
   for(const attack of weapon)assert.ok(attack.notes.some(n=>n.startsWith('Божественный удар')&&n.includes(STRIKE[sub])),sub+' '+attack.id);
  }else{
   assert.ok(feature(c,'Мощное колдовство'),sub);assert.ok(!feature(c,'Божественный удар'),sub);
   for(const attack of weapon)assert.ok(!(attack.notes||[]).some(n=>n.startsWith('Божественный удар')),sub);
  }
 }
});

test('TCE Blessed Strikes replaces the domain feature of every domain and only when taken',()=>{
 for(const sub of ['life','light']){
  const c=at('cleric',sub,8,{8:{'variant_blessed-strikes':'yes'}}),e=extras(c);clean(c);
  assert.ok(feature(c,'Благословенные удары'),sub);assert.ok(!feature(c,'Божественный удар')&&!feature(c,'Мощное колдовство'),sub);
  for(const attack of e.attacks.filter(a=>a.group!=='spell'||a.cantrip))assert.ok(attack.notes.some(n=>n.startsWith('Благословенные удары')),sub+' '+attack.id);
  const plain=at('cleric',sub,8,{8:{'variant_blessed-strikes':'no'}});assert.ok(!feature(plain,'Благословенные удары'),sub);
 }
 assert.ok(!group(at('cleric','life',6),draft(at('cleric','life',6)),'variant_blessed-strikes'),'not before level 8');
});

test('Potent Spellcasting adds Wisdom to the cleric cantrips only, also in a multiclass',()=>{
 const pick={creation_cantrips:['sacred-flame','toll-the-dead','guidance']};
 const seven=at('cleric','light',7,{},pick),eight=advance(seven,'light'),row=c=>extras(c).attacks.find(a=>a.cantripId==='sacred-flame');
 const wis=stats(eight).modifiers.wisdom;
 assert.equal(row(seven).damage,'2d8');assert.equal(row(eight).damage,'2d8+'+stats(eight).modifiers.wisdom);assert.equal(row(eight).damageBonus,wis);
 assert.equal(row(at('cleric','life',8,{},pick)).damage,'2d8','a strike domain adds nothing to cantrips');
 let multi=at('cleric','grave',7,{},pick);multi=enter(multi,'wizard',{'wizard:creation_cantrips':['fire-bolt','ray-of-frost','acid-splash']});
 const attacks=extras(multi).attacks;assert.ok(!attacks.find(a=>a.cantripId==='fire-bolt').damage.includes('+'),'wizard cantrip is untouched');
 assert.ok(!feature(multi,'Мощное колдовство'),'cleric level 7');
});

test('Potent Spellcasting is noted on the blade cantrips of an Arcana cleric',()=>{
 const c=at('cleric','arcana',8,{},{creation_domain_cantrips:['booming-blade','green-flame-blade']});
 const rows=extras(c).attacks.filter(a=>a.weaponRider);assert.ok(rows.length);for(const row of rows)assert.ok(row.notes.some(n=>n.startsWith('Мощное колдовство')),row.cantripId);
});

test('druid wild shape at 8: CR 1 with flight, the Moon circle keeps its own limit',()=>{
 for(const [sub,limit] of [['land','1'],['moon','2']]){
  const c=at('druid',sub),text=feature(c,'Дикий облик').description;
  assert.ok(text.includes('до ПО '+limit+', плавание и полёт доступны'),sub);assert.ok(text.includes('4 час'),sub);
  assert.ok(feature(c,'Улучшенный дикий облик').description.includes('ПО до 1'),sub);
  assert.ok(!feature(at('druid',sub,7),'Дикий облик').description.includes('полёт доступны'),sub);
 }
 assert.ok(feature(at('druid','moon'),'Формы круга').description.includes('полёта'));
 assert.ok(feature(at('ranger','hunter'),'Тропами земли'));assert.ok(!feature(at('ranger','hunter',7),'Тропами земли'));
});

test('third casters learn their level-8 spell from any school and may replace it freely',()=>{
 for(const [cls,sub,schools] of [['fighter','eldritch-knight',['A','V']],['rogue','arcane-trickster',['E','I']]]){
  const seven=at(cls,sub,7),p=draft(seven),offered=values(group(seven,p,'learn'));
  assert.ok(offered.some(id=>!schools.includes(D.spells[id].school)),sub);
  const free=offered.find(id=>!schools.includes(D.spells[id].school)&&D.spells[id].level===2);
  const eight=apply(seven,draft(seven,{learn:free,spell_remove:'none'}));
  assert.equal(state(eight).freeSpell8,free,sub);
  // The same step still swaps an older restricted spell only inside the two schools.
  const old=state(seven).known.find(id=>id!==state(seven).freeSpell);
  const q=draft(seven,{spell_remove:old});for(const id of values(group(seven,q,'spell_add')))assert.ok(schools.includes(D.spells[id].school),sub+': '+id);
  const q2=draft(seven,{spell_remove:state(seven).freeSpell});assert.ok(values(group(seven,q2,'spell_add')).some(id=>!schools.includes(D.spells[id].school)),sub);
 }
});

test('journals of levels 1–7 read as before: no new groups, no level-8 features',()=>{
 for(const [cls,sub,name] of [['cleric','life','Божественный удар'],['cleric','light','Мощное колдовство'],['druid','moon','Тропами земли'],['ranger','hunter','Тропами земли'],['fighter','eldritch-knight',null],['fighter','battle-master',null]]){
  const c=at(cls,sub,7);
  for(const e of c.advancement.entries)assert.ok(!Object.hasOwn(e.choices,'variant_blessed-strikes'));
  const old=JSON.parse(JSON.stringify(c));clean(old);
  if(name&&cls!=='druid')assert.ok(!feature(old,name),cls+': '+name);
  assert.ok(!L.inspect(old,context(old)).state.freeSpell8);
  const eight=advance(old,sub);clean(eight);
  assert.deepEqual(eight.advancement.entries.slice(0,old.advancement.entries.length),old.advancement.entries,cls+': the old journal is kept');
  const pending=JSON.parse(JSON.stringify(c));assert.equal(L.begin(pending,context(pending)).to,8);
 }
});

test('every level-8 entry of the catalogue has a text or is a container',()=>{
 const containers=new Set(['divine-domain-feature','ability-score-improvement']);
 for(const f of D.features.filter(f=>f.level===8&&!containers.has(f.id)))assert.ok(/[А-Яа-яЁё]/.test(L.label(f.id)),f.class+':'+f.subclass+': '+f.id);
});
