import assert from 'node:assert';import fs from 'node:fs';import {pickQuestion,swapCost} from './rule.mjs';
const f=JSON.parse(fs.readFileSync(new URL('../fixtures/fest.json',import.meta.url))).clips.map(c=>({id:c.id,title:c.title,activity:c.confirmed_tags[0],meaning_known:c.id!=='C01'}));
const cut=['C03','C05','C06','C08','C10'];
assert.equal(pickQuestion(f,cut).id,'C01');
assert.equal(pickQuestion(f.map(c=>({...c,meaning_known:true})),cut),null);
assert.equal(pickQuestion(f.map(c=>c.id==='C02'?{...c,meaning_known:false}:c),['C01','C03','C05','C08','C10']),null);
assert.deepEqual(swapCost(f,cut,'C06','C01'),{cut:['C01','C03','C05','C08','C10'],lostShot:'Dance close',lostActivity:null});
assert.deepEqual(swapCost(f,cut,'C08','C01'),{cut:['C01','C03','C05','C06','C10'],lostShot:'Applause',lostActivity:'reaction'});
console.log('5 checks pass');
