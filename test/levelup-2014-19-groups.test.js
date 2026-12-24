// Every subclass at the step to 19: no required group may be empty. Its own file: it walks all subclasses.
const test=require('node:test');
const assert=require('node:assert/strict');
const {D,at,draft,groups}=require('./fixtures/level-9');

test('every required group of level 19 offers something',()=>{
 for(const sub of D.subclasses){
  const c=at(sub.class,sub.id,18),p=draft(c);
  for(const g of groups(c,p))if(g.required!==false&&g.count!==0)assert.ok(g.options.length>0,sub.class+':'+sub.id+': '+g.id);
 }
});
