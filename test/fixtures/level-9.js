// Shared helpers of the levelup-2014-9*.test.js files.
const test=require('node:test');
const assert=require('node:assert/strict');
const {context,create,fill,advance,enter,extras,stats}=require('./characters');
const L=require('../../levelup-rules'),D=require('../../levelup-data');

const BOUND={cleric:'creation_domain',sorcerer:'creation_origin',warlock:'creation_patron'};
const hero=(cls,sub,overrides={})=>create(cls,sub,{...(BOUND[cls]?{[BOUND[cls]]:sub}:{}),...overrides});
const at=(cls,sub,to=9,pins={},overrides)=>{let c=hero(cls,sub,overrides);for(let level=2;level<=to;level++)c=advance(c,sub,pins[level]||{});return c;};
const draft=(c,pins={})=>fill(c,L.begin(c,context(c)),pins);
const groups=(c,p)=>L.getChoices(c,p,context(c));
const values=g=>g.options.map(o=>o.value);
const resources=c=>Object.fromEntries(extras(c).resources.map(r=>[r.id,r.max]));
const feature=(c,name)=>extras(c).features.find(f=>f.name===name);
const clean=c=>{const result=L.inspect(c,context(c));assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);};
const state=(c,cls=c.class)=>{const s=L.inspect(c,context(c)).state;return s.classStates?.[cls]?.state||s;};
const low={strength:13,dexterity:13,constitution:13,intelligence:13,wisdom:13,charisma:13};
// Heroes of two or three classes: `steps` lists [class, subclass, levels].
function mixed(first,sub,levels,others){
 let c=at(first,sub,levels);
 for(const [cls,other,count] of others){c=enter(c,cls);for(let n=1;n<count;n++){let p=L.selectClass(c,L.begin(c,context(c)),cls,context(c));fill(c,p,L.getChoices(c,p,context(c)).some(g=>g.id==='subclass')?{subclass:other}:{});c=L.commit(c,p,context(c));}}
 return c;
}
// The limit seen from a hero of level 19: one more level is offered, the hero takes it and there is nothing beyond.
function limit20(c,label){const p=fill(c,L.begin(c,context(c)));assert.equal(p.to,20,label);const top=L.commit(c,p,context(c));clean(top);assert.throws(()=>L.begin(top,context(top)),/20-й уровень/,label);}
module.exports={L,D,context,create,fill,advance,enter,extras,stats,hero,at,draft,groups,values,resources,feature,clean,state,low,mixed,limit20};
