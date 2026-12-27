import test from 'node:test';
import assert from 'node:assert/strict';
import {cities, snapshot, ttl} from './state.mjs';
import {merge} from './merge.mjs';
import {catalog} from './collect.mjs';
const now=Date.now(),city=Object.keys(cities)[0];
function report(k,when){
 const time=new Date(when).toISOString();
 return {time,rows:[{id:k==='super'?'sp:mock':'cl:12',products:[{item:catalog[k][0],time}]}]};
}
test('source isolation, branch identity, expiry, replay and out of order arrivals',()=>{
 const a=snapshot({[city]:{cl1:report('cl1',now-6000),cl2:report('cl2',now-5000),super:report('super',now-4000)}},now);
 const local={[city]:{super:report('super',now),cl1:report('cl1',now)}};
 const b=merge(a,local,'super',now);
 assert.equal(b.changed,1);
 assert.equal(b.data.areas[city].rows.length,2);
 assert.deepEqual(b.data.areas[city].rows[0],a.areas[city].rows[0]);
 assert.equal(merge(b.data,local,'super',now).changed,0);
 const remote={[city]:{cl1:report('cl1',now-7000),cl2:report('cl2',now)}};
 const c=merge(b.data,remote,'clalit',now);
 assert.equal(c.changed,1);
 assert.equal(c.data.areas[city].rows[0].products.length,2);
 assert.equal(c.data.areas[city].rows[0].products[0].time,a.areas[city].rows[0].products[0].time);
 assert.equal(c.data.areas[city].rows[1].products[0].time,local[city].super.time);
 const expired=merge(c.data,{},'clalit',now+ttl);
 assert.equal(expired.data.areas[city].rows.length,0);
 assert.equal(expired.data.areas[city].missing.length,3);
});
test('groups not yet scanned stay unchanged and unflagged',()=>{
 const before=snapshot({[city]:{cl1:report('cl1',now-9000)}},now);
 const {data}=merge(before,{[city]:{cl2:report('cl2',now)}},'clalit',now);
 assert.deepEqual(data.areas[city].failed,[]);
 assert.deepEqual(data.areas[city].missing,['super']);
});

test('publish a failed refresh once without changing the observed stock time', () => {
  const last = report('cl1', now - 6000);
  const before = snapshot({[city]: {cl1: last}}, now);
  const local = {[city]: {cl1: {...last, failed: true}}};
  const after = merge(before, local, 'clalit', now);
  assert.equal(after.changed, 1);
  assert.deepEqual(after.data.areas[city].failed, ['cl1']);
  assert.deepEqual(after.data.areas[city].rows, before.areas[city].rows);
  assert.equal(merge(after.data, local, 'clalit', now).changed, 0);
  const newer = merge(after.data, {[city]: {cl1: report('cl1', now)}}, 'clalit', now);
  assert.deepEqual(merge(newer.data, local, 'clalit', now).data.areas[city].failed, []);
});
