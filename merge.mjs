import { catalog } from "./collect.mjs";
import { cities, keys, snapshot, ttl } from "./state.mjs";
import assert from "node:assert/strict";

export function merge(previous, fresh, source, now = Date.now()) {
  assert(["super","clalit"].includes(source));
  assert.deepEqual(previous.cities,cities);
  const state = {};
  let changed = 0;
  for (const city of Object.keys(cities)) {
    const area = previous.areas[city];
    const groups = state[city] = {};
    for(const k of keys){
      const rows=area.rows.map(row=>({...row,products:row.products.filter(p=>catalog[k].includes(p.item))})).filter(row=>row.products.length);
      const times=new Set(rows.flatMap(r=>r.products.map(p=>p.time)));
      assert(times.size<=1);
      const time=[...times][0];
      if(time && now-Date.parse(time)<ttl) groups[k]={time,rows,failed:area.failed.includes(k),branch:k==="super"?area.branch:undefined};
      if((k==="super")!==(source==="super")) continue;
      const g=fresh[city]?.[k];
      if(g && Date.parse(g.time)>(Date.parse(time)||0) && now-Date.parse(g.time)<ttl && Date.parse(g.time)<=now+60000){
        groups[k]=g;
        changed++;
      } else if (groups[k] && g?.failed && g.time === time && !groups[k].failed) {
        groups[k].failed = true;
        changed++;
      }
    }
  }
  const data=snapshot(state,now);
  for(const a of Object.values(data.areas)) a.items=keys.flatMap(k=>catalog[k]);
  return {data,changed};
}
