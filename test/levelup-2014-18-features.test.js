// Level 18: a later note must add to a feature, never replace its mechanics with a number or a save DC.
const test=require('node:test');
const assert=require('node:assert/strict');
const {D,at,advance,extras}=require('./fixtures/level-9');

test('no feature of a subclass shrinks at level 18',()=>{
 // A monk sheet has several entries of one name, so entries are compared by name as a whole.
 const byName=c=>extras(c).features.reduce((all,f)=>all.set(f.name,(all.get(f.name)||'')+f.description+' '),new Map());
 // At 18 the attunement limit moves to the new feature of the artificer, so the two older texts lose their first clause.
 const MOVED=['Эксперт в обращении с магическими предметами','Учёный по магическим предметам'];
 for(const sub of D.subclasses){
  const seventeen=at(sub.class,sub.id,17),before=byName(seventeen);
  for(const [name,description] of byName(advance(seventeen,sub.id))){
   const label=sub.class+':'+sub.id+': '+name+' — '+description,old=before.get(name);
   if(old===undefined)assert.ok(description.split(/(?<=\.)\s+/).filter(sentence=>!/Сл /.test(sentence)).join(' ').trim().length>=20,label);
   else if(!MOVED.includes(name))assert.ok(description.length>=old.length*0.7,label);
   else assert.ok(description.length>=40&&!/настроит|Настройка на/i.test(description.split(';')[0]),label);
  }
 }
});
