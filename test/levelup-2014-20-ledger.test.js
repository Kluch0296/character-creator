// Ledgers saved by the level-19 build (fixture taken before level 20): read unchanged and go up to 20.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {L,extras,stats,advance,clean,context}=require('./fixtures/level-9');
const saved=require('./fixtures/ledger-2014-level19.json');
const DOUBLED=['Дополнительная атака','Увёртливость','Божественный канал','Тропами земли','Псионическая сила'];
// Level 20 came with fixes of doubled features of two classes and took the fighter's War Magic away from the war wizard.
const once=(names,hero)=>names.filter((name,i)=>!(name==='Боевая магия'&&(hero.startsWith('wizard war')||hero==='wizard16 artificer3'))&&(!DOUBLED.includes(name)||names.indexOf(name)===i));

test('level-19 ledgers read unchanged and go up to 20',()=>{
 for(const [name,{character,hp,features,spells}] of Object.entries(saved)){
  clean(character);
  const sheet=extras(character);
  assert.equal(stats(character).hp,hp,name);
  assert.deepEqual(sheet.features.map(f=>f.name),once(features,name),name);
  assert.deepEqual(sheet.spells.map(s=>s.id).sort(),spells,name);
  const next=advance(character,sheet.subclass?.id);clean(next);
  assert.equal(next.level,20,name);assert.equal(stats(next).proficiencyBonus,6,name);
  assert.deepEqual(next.advancement.entries.slice(0,18),character.advancement.entries,name+': earlier choices stay');
  assert.throws(()=>L.begin(next,context(next)),/20-й уровень/,name);
 }
});
