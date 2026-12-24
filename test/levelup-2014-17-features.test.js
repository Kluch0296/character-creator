// Level 17: a later note must add to a feature, never replace its mechanics with the save DC.
const test=require('node:test');
const assert=require('node:assert/strict');
const {D,at,extras}=require('./fixtures/level-9');

test('no feature of a subclass shrinks to its save DC at level 17',()=>{
 // A monk sheet has several entries of one name, so entries are compared by name as a whole.
 const byName=c=>extras(c).features.reduce((all,f)=>all.set(f.name,(all.get(f.name)||'')+f.description+' '),new Map());
 for(const sub of D.subclasses){
  const before=byName(at(sub.class,sub.id,16));
  for(const [name,description] of byName(at(sub.class,sub.id,17))){
   const label=sub.class+':'+sub.id+': '+name+' — '+description,old=before.get(name);
   if(old===undefined)assert.ok(description.split(/(?<=\.)\s+/).filter(sentence=>!/Сл /.test(sentence)).join(' ').trim().length>=20,label);
   else assert.ok(description.length>=old.length*0.7,label);
  }
 }
});
