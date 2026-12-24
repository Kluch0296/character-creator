// Level 20 of the 2014 edition: the last feature of every class, numbers that grow or stop being counted, and the limit.
// Subclasses are walked in levelup-2014-walk-*.test.js, pairs of classes in levelup-2014-19-pairs-*.test.js,
// old ledgers in levelup-2014-20-ledger.test.js, LSS in levelup-2014-20-lss.test.js.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,D,extras,stats,at,advance,draft,groups,feature,clean,context,state,mixed}=require('./fixtures/level-9');

const text=(c,name)=>feature(c,name)?.description||'';
const resource=(c,id)=>extras(c).resources.find(r=>r.id===id);
const pair=(cls,sub)=>{const before=at(cls,sub,19),after=advance(before,sub);clean(after);assert.equal(after.level,20,cls);return [before,after];};

test('the limit is 20 and nothing lies above it',()=>{
 assert.equal(L.maxLevel,20);
 assert.equal(D.features.filter(f=>f.level>20).length,0);
 const [,c]=pair('fighter','champion');
 assert.throws(()=>L.begin(c,context(c)),/20-й уровень/);
 const forged=JSON.parse(JSON.stringify(c));forged.level=21;forged.advancement.entries.push(forged.advancement.entries.at(-1));
 assert.ok(L.inspect(forged,context(forged)).errors.length,'a twenty-first level is refused');
});

test('barbarian: Strength and Constitution grow by 4 above 20, rages are not counted and hit points follow',()=>{
 const [before,c]=pair('barbarian','zealot'),a=stats(before),b=stats(c);
 assert.equal(b.abilities.strength,a.abilities.strength+4);assert.equal(b.abilities.constitution,a.abilities.constitution+4);
 assert.ok(b.abilities.constitution>20&&b.abilities.strength>20);
 // One level of average d12 hit points plus the new Constitution modifier for all twenty levels.
 const mod=n=>Math.floor((n-10)/2);
 assert.equal(b.hp,a.hp+7+mod(a.abilities.constitution)+20*(mod(b.abilities.constitution)-mod(a.abilities.constitution)));
 assert.equal(resource(c,'rage'),undefined);assert.ok(resource(before,'rage'));
 assert.match(text(c,'Ярость'),/не ограничено/);
});

test('barbarian of the storm herald: the aura grows',()=>{
 const [before,c]=pair('barbarian','storm-herald');
 assert.notEqual(text(c,'Аура бури'),text(before,'Аура бури'));
});

test('druid: wild shapes are not counted',()=>{
 const [before,c]=pair('druid','moon');
 assert.ok(resource(before,'wild-shape'));assert.equal(resource(c,'wild-shape'),undefined);
 assert.match(text(c,'Дикий облик'),/не ограничено/);
 assert.ok(feature(c,'Архидруид'));
});

test('fighter, warlock, rogue and paladin: an attack and counters of their own',()=>{
 assert.match(text(pair('fighter','battle-master')[1],'Дополнительная атака'),/четыре атаки/);
 assert.equal(resource(pair('warlock','fiend')[1],'eldritch-master').max,1);
 assert.equal(resource(pair('rogue','thief')[1],'stroke-of-luck').max,1);
 const [,paladin]=pair('paladin','devotion');
 assert.equal(resource(paladin,'holy-nimbus').max,1);
 assert.equal(stats(paladin).abilities.strength<=20,true);
});

test('wizard chooses two signature spells of circle 3: prepared, outside the limit, one free cast each',()=>{
 const before=at('wizard','evocation',19),plan=draft(before);
 const group=groups(before,plan).find(g=>g.id==='signature_spells');
 assert.equal(group.count,2);assert.ok(group.options.every(o=>o.value));
 assert.ok(!groups(before,plan).find(g=>g.id==='prepared')?.options.some(o=>plan.choices.signature_spells.includes(o.value)),'a signature spell is not asked twice');
 const c=L.commit(before,plan,context(before));clean(c);
 const sheet=extras(c),picks=c.advancement.entries.at(-1).choices.signature_spells;
 assert.equal(picks.length,2);
 for(const id of picks){
  const spell=sheet.spells.filter(s=>s.id===id);
  assert.equal(spell.length,1,id);assert.equal(spell[0].level,3);assert.equal(spell[0].status,'prepared');assert.ok(spell[0].limitExempt);
  assert.ok(sheet.spellcasting.alwaysPrepared.includes(id));
  assert.equal(sheet.resources.find(r=>r.id==='signature-spell-'+id).max,1);
 }
 assert.ok(feature(c,'Фирменное заклинание'));
 assert.equal(state(before).choices.signature_spells,undefined);
});

test('a hero of two classes gets no capstone of either',()=>{
 const c=mixed('barbarian','zealot',16,[['fighter','champion',4]]);
 assert.equal(c.level,20);clean(c);
 assert.equal(stats(c).abilities.strength<=20,true);
 assert.ok(!feature(c,'Дикий чемпион'));assert.ok(resource(c,'rage'));
 assert.throws(()=>L.begin(c,context(c)),/20-й уровень/);
});

test('eldritch knight and arcane trickster learn a spell of any school at level 20',()=>{
 for(const [cls,sub,schools] of [['fighter','eldritch-knight',['A','V']],['rogue','arcane-trickster',['E','I']]]){
  const before=at(cls,sub,19),asked=groups(before,draft(before)).find(g=>g.id==='learn');
  assert.ok(asked.options.some(o=>!schools.includes(D.spells[o.value].school)),sub);
 }
});

test('druid: Beast Spells does not contradict Archdruid',()=>{
 assert.match(text(pair('druid','land')[1],'Заклинания зверя'),/не нужны/);
});
