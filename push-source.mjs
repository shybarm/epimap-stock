import { merge } from './merge.mjs';
import { read } from './state.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
const cwd=process.env.EPI_DEST || 'cache/incoming';
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:5e6,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}}).trim();
assert.equal(git('remote','get-url','origin'),'git@github.com:shybarm/epimap-stock.git');
const source=process.env.EPI_ONLY;
const state=read();
for(let attempt=0;attempt<3;attempt++){
  git('fetch','origin','refs/heads/incoming');
  const parent=git('rev-parse','FETCH_HEAD');
  const previous=JSON.parse(git('show',parent+':data.json'));
  const {data,changed}=merge(previous,state,source);
  console.log(source,{changed,missing:Object.values(data.areas).filter(a=>a.missing.length).length});
  if(!changed) break;
  fs.writeFileSync('cache/candidate.json',JSON.stringify(data));
  const idx=process.env.GIT_INDEX_FILE;
  process.env.GIT_INDEX_FILE=fs.realpathSync('cache')+'/candidate.index';
  git('read-tree',parent);
  const blob=git('hash-object','-w',fs.realpathSync('cache/candidate.json'));
  git('update-index','--add','--cacheinfo','100644,'+blob+',data.json');
  const commit=git('commit-tree',git('write-tree'),'-p',parent,'-m','Refresh '+source+' branch reports');
  if(idx) process.env.GIT_INDEX_FILE=idx;else delete process.env.GIT_INDEX_FILE;
  try {git('push','origin',commit+':refs/heads/incoming');console.log(commit);break;}
  catch(e){if(attempt===2)throw e;await wait(4000);}
}
