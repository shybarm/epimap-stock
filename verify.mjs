import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>JSON.parse(fs.readFileSync(f));
const data=read('incoming/data.json');
const previous=read('published/data.json');
assert.deepEqual(data.cities,read('cities.json'));
assert.deepEqual(Object.keys(data.areas),Object.keys(data.cities));
assert.equal(Object.keys(data.cities).length,23);
let newer=0;
for(const [city,a] of Object.entries(data.areas)){
  assert.equal(a.city,city);
  assert(Array.isArray(a.missing));
  assert(a.missing.every(k=>['cl1','cl2','super'].includes(k)));
  assert(a.rows.length || a.missing.length===3);
  assert.equal(new Set(a.rows.map(r=>r.id)).size,a.rows.length);
  assert.deepEqual(a.items,previous.areas[city].items);
  const times=(area,item)=>Math.max(0,...area.rows.flatMap(r=>r.products.filter(p=>p.item===item).map(p=>Date.parse(p.time))));
  for(const item of a.items){
    const before=times(previous.areas[city],item),after=times(a,item);
    if(after && after>before)newer++;
    assert(!after || after>=before);
  }
  for(const r of a.rows){
    assert(['כללית','סופר־פארם'].includes(r.network));
    assert.equal(new Set(r.products.map(x=>x.item)).size,r.products.length);
    for(const p of r.products){
      const age=Date.now()-Date.parse(p.time);
      assert(age>=-60000 && age<7200000);
      assert(a.items.includes(p.item) && [0,1,2].includes(p.state));
    }
  }
}
assert(newer>0);
console.log('Verified 23 areas. Updated city/product pairs:',newer);
fs.copyFileSync('incoming/data.json','published/data.json');
