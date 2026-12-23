// Aura of Protection reaches the saving throws of an LSS sheet as a native `save.all` bonus, in both editions.
const test=require('node:test');
const assert=require('node:assert/strict');
const F=require('./fixtures/level-9'),G=require('./fixtures/level-2024'),R=require('../rules'),R24=require('../rules-2024'),X=require('../lss-export');

const clone=x=>JSON.parse(JSON.stringify(x));
const SHORT={strength:'str',dexterity:'dex',constitution:'con',intelligence:'int',wisdom:'wis',charisma:'cha'};
const old=c=>{const e=F.extras(c),stats=F.stats(c);return {stats,out:X.buildLssExport(c,{class:'Паладин'},stats,{...e,labels:R.LABELS})};};
const now=c=>{const s=G.state(c);return {stats:s.stats,out:X.buildLssExport(c,{class:'Паладин'},s.stats,{...s.extras,labels:R24.LABELS,edition:'2024'})};};
const hero24=(path,charisma=14)=>{let c=G.create({class:path[0],abilities:{strength:15,dexterity:13,constitution:12,intelligence:10,wisdom:13,charisma}});for(const cls of path.slice(1))c=G.levelUp(c,cls);return c;};
const abilities=charisma=>({abilities:{...Object.fromEntries(R.ABILITIES.map(a=>[a,14])),charisma}});
const paladins=n=>Array(n).fill('paladin');
const data=out=>JSON.parse(out[0].data),aura=d=>d.bonuses.filter(b=>b.id==='bonus-creator-save');
const lines=d=>['prof','traits','attacks'].flatMap(key=>d.text[key].value.data.content.map(p=>(p.content||[]).map(n=>n.text).join('')));
// The total LSS shows: ability modifier, proficiency and every bonus to all saves.
const shown=(d,id)=>Math.floor((d.stats[SHORT[id]].score-10)/2)+(d.saves[SHORT[id]].isProf?d.proficiency:0)+d.bonuses.filter(b=>b.target==='save.all').reduce((n,b)=>n+Number(b.expr),0);

const HEROES=[
 ['2014 paladin 6',()=>old(F.at('paladin','devotion',6))],['2014 paladin 10',()=>old(F.at('paladin','devotion',10))],
 ['2014 Charisma 8',()=>old(F.at('paladin','devotion',6,{},abilities(8)))],['2014 paladin 6 / sorcerer 4',()=>old(F.mixed('paladin','devotion',6,[['sorcerer','draconic',4]]))],
 ['2024 paladin 6',()=>now(hero24(paladins(6)))],['2024 paladin 10',()=>now(hero24(paladins(10)))],
 ['2024 Charisma 8',()=>now(hero24(paladins(6),8))],['2024 paladin 6 / warlock 4',()=>now(hero24([...paladins(6),'warlock','warlock','warlock','warlock']))]
];

test('LSS shows the same saving throws as the creator for every paladin with the aura',()=>{
 for(const [name,make] of HEROES){
  const {stats,out}=make(),d=data(out);
  assert.equal(aura(d).length,1,name);assert.equal(aura(d)[0].target,'save.all');assert.ok(Number(aura(d)[0].expr)>=1,name);
  for(const id of R.ABILITIES)assert.equal(shown(d,id),stats.saves[id],name+' '+id);
 }
});

test('no bonus before paladin level 6, whatever the total level is',()=>{
 for(const {out} of [old(F.at('paladin','devotion',5)),old(F.mixed('paladin','devotion',5,[['sorcerer','draconic',5]])),now(hero24(paladins(5))),now(hero24([...paladins(5),'warlock','warlock','warlock']))])assert.deepEqual(aura(data(out)),[]);
});

test('a sheet of an earlier version gets the bonus once and keeps no old aura line',()=>{
 for(const {out} of [old(F.at('paladin','devotion',7)),now(hero24(paladins(7)))]){
  const d=data(out);d.bonuses=d.bonuses.filter(b=>b.id!=='bonus-creator-save');
  for(const p of d.text.traits.value.data.content)for(const n of p.content||[])n.text=n.text.replace('В числах мастера и в спасбросках LSS бонус уже учтён.','В числах мастера бонус учтён, в спасбросках LSS прибавляйте его сами.');
  assert.ok(lines(d).some(l=>l.includes('прибавляйте его сами')));
  const merged=X.mergeLssExport(clone(out),{...clone(out[0]),data:d}),once=data(merged);
  assert.equal(aura(once).length,1);assert.equal(lines(once).filter(l=>l.startsWith('Аура защиты')).length,1);
  assert.ok(!lines(once).some(l=>l.includes('прибавляйте его сами')));assert.ok(!lines(once).includes(X.MERGE_MARKER));
  assert.deepEqual(data(X.mergeLssExport(clone(out),{...merged[0],data:clone(once)})).bonuses,once.bonuses);
 }
});

test('a bonus the player added by hand for the aura is not doubled, other save bonuses stay beside ours',()=>{
 const own=(label,target,expr)=>({id:'user-'+target,label,target,expr,source:{kind:'user'}});
 for(const {out} of [old(F.at('paladin','devotion',7)),now(hero24(paladins(7)))]){
  const merge=bonus=>{const d=data(out);d.bonuses=[...d.bonuses.filter(b=>b.id!=='bonus-creator-save'),bonus];return data(X.mergeLssExport(clone(out),{...clone(out[0]),data:d})).bonuses.filter(b=>b.target.startsWith('save.'));};
  const byHand=own('Аура паладина','save.all','2'),cloak=own('Плащ защиты','save.all','1');
  assert.deepEqual(merge(byHand),[byHand]);
  assert.deepEqual(merge(cloak).map(b=>b.id),['user-save.all','bonus-creator-save']);
 }
});
