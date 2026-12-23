// Beguiling Influence gives two skills: one already chosen elsewhere must be replaceable where the invocation is picked.
const test=require('node:test'),assert=require('node:assert/strict');
const {create,advance,enter,context,extras}=require('./fixtures/characters');
const R=require('../rules'),O=require('../creation-options'),L=require('../levelup-rules');

function warlockWithDeception(o={}){
 const extra={creation_patron:'fiend',...o},probe=create('warlock',undefined,extra);
 const slot=R.resolveProficiencies(probe,O.derive(probe,context(probe))).slots.find(s=>s.id.startsWith('class:')&&s.options.includes('deception'));
 return {c:create('warlock',undefined,{...extra,proficiencyChoices:{...probe.proficiencyChoices,[slot.id]:'deception'}}),slot:'proficiency:'+slot.id};
}
const skills=c=>R.resolveProficiencies(c,extras(c)).skills;
// Answers every group, the replacement with its first option, without touching the given picks.
function step(c,pins){
 const p=L.begin(c,context(c));Object.assign(p.choices,pins);
 for(let pass=0;pass<8;pass++)for(const g of L.getChoices(c,p,context(c))){const has=[].concat(p.choices[g.id]??[]);if(has.length!==g.count||has.some(v=>!g.options.some(o=>o.value===v)))p.choices[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(o=>o.value);}
 return p;
}

test('2014 Beguiling Influence over a chosen skill asks for a replacement at once',()=>{
 const {c,slot}=warlockWithDeception(),p=step(c,{invocations:['beguiling-influence','armor-of-shadows']});
 const group=L.getChoices(c,p,context(c)).find(g=>g.id===slot);
 assert.ok(group,'no replacement group');assert.match(group.label,/замен/i);assert.ok(!group.options.some(o=>['deception','persuasion'].includes(o.value)));
 assert.deepEqual(L.transition(c,p,context(c)).errors,[]);
 const next=L.commit(c,p,context(c));assert.deepEqual(L.inspect(next,context(next)).errors,[]);
 for(const id of ['deception','persuasion',p.choices[slot]])assert.ok(skills(next).includes(id),id);
});

test('2014 Beguiling Influence taken later as a replacement or third invocation does the same',()=>{
 for(const [level,key] of [[3,'invocation_add'],[5,'invocation_new']]){
  let {c,slot}=warlockWithDeception();
  while(c.level<level-1)c=advance(c,undefined,c.level===1?{invocations:['armor-of-shadows','devils-sight']}:{});
  const p=step(c,key==='invocation_add'?{invocation_remove:'devils-sight',invocation_add:'beguiling-influence'}:{invocation_new:'beguiling-influence'});
  assert.ok(p.choices[slot],key+': no replacement group');assert.deepEqual(L.transition(c,p,context(c)).errors,[],key);
 }
});

test('2014 Beguiling Influence of a warlock taken as a second class does the same',()=>{
 const abilities=Object.fromEntries(R.ABILITIES.map(id=>[id,16]));
 const probe=create('bard',undefined,{abilities});
 const slot=R.resolveProficiencies(probe,O.derive(probe,context(probe))).slots.find(s=>s.id.startsWith('class:bard')&&s.options.includes('deception'));
 let c=create('bard',undefined,{abilities,proficiencyChoices:{...probe.proficiencyChoices,[slot.id]:'deception'}});
 c=enter(c,'warlock');
 let p=L.selectClass(c,L.begin(c,context(c)),'warlock',context(c));p.choices.invocations=['beguiling-influence','armor-of-shadows'];
 for(let pass=0;pass<8;pass++)for(const g of L.getChoices(c,p,context(c)))if(![].concat(p.choices[g.id]??[]).length)p.choices[g.id]=g.count===1?g.options[0].value:g.options.slice(0,g.count).map(o=>o.value);
 assert.ok(p.choices['proficiency:'+slot.id],'no replacement group');assert.deepEqual(L.transition(c,p,context(c)).errors,[]);
});

test('2014 giving Beguiling Influence up returns the skill chosen at creation',()=>{
 let {c}=warlockWithDeception();
 c=L.commit(c,step(c,{invocations:['beguiling-influence','armor-of-shadows']}),context(c));
 c=L.commit(c,step(c,{invocation_remove:'beguiling-influence',invocation_add:'devils-sight'}),context(c));
 assert.deepEqual(L.inspect(c,context(c)).errors,[]);
 assert.ok(skills(c).includes('deception'));assert.ok(!skills(c).includes('persuasion'));
});
