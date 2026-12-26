/** @module workarchive/smoke — packaged browser UI with an in-memory SDK host. */
import {preview} from 'vite';
import {chromium} from 'playwright-core';
import {packTar} from 'modern-tar';
import {gzipSync,unzipSync,strFromU8} from 'fflate';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const bundle=unzipSync(readFileSync('dist/app.mentalokapp'));
assert.ok(bundle['icon.png'] && bundle['dist/THIRD-PARTY-NOTICES.txt']);
const data=Buffer.from(gzipSync(await packTar(['one','two'].map(name=>({header:{name:name+'.txt',size:3},body:name}))))).toString('base64');
const browser=await chromium.launch({channel:'chrome'});
const server=await preview({preview:{host:'127.0.0.1',port:5197}});
try {
  const page=await browser.newPage({locale:'en-US'});
  page.setDefaultTimeout(4000);
  await page.addInitScript(data=>{
    let state;
    window.agent=(operation,input='')=>{
      const reply=window.run({operation,input,state,runId:crypto.randomUUID()});
      state=reply.state;
      return reply.output;
    };
    window.snapshot=()=>state;
    window.saved=[];
    window.mentalokWeb={onOpen:fn=>{window.load=()=>fn({name:'test.tar.gz',handle:'src'});return ()=>{}},onLifecycle:()=>()=>{},
      invoke:async(m,a)=>{
        switch(m){
          case 'files.readChunk':return {done:true,data:a.handle==='src'?data:btoa('doc')};
          case 'files.pickOpen':return {name:'doc.txt',handle:'doc'};
          case 'files.pickSave':return {handle:a.name,name:a.name};
          case 'files.writeChunk':window.saved.push(a);return;
          case 'files.beginWrite':case 'files.commitWrite':case 'files.close':return true;
          case 'workflow.state':return state;
          case 'workflow.run':return window.agent(a.operation,a.input);
          default:throw Error(m);
        }
      }};
  },data);
  await page.goto(server.resolvedUrls.local[0]);
  await page.addScriptTag({url:'/automation.js'});
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.evaluate(()=>window.load());
  await page.getByText('one.txt',{exact:true}).first().click();
  await click('Extract selected'); await click('Confirm');
  await page.getByText('Saved: 1/1').waitFor();
  await click('Extract all');await click('Confirm');await page.getByText('Saved: 2/2').waitFor();
  await click('+ Add file');await click('Create ZIP (1)');await click('Confirm');
  await page.getByText('Saved: 1/1').waitFor();
  const writes=await page.evaluate(()=>window.saved);
  assert.deepEqual(writes.map(w=>w.handle),['one.txt','one.txt','two.txt','archive.zip']);
  assert.equal(strFromU8(unzipSync(Buffer.from(writes[3].data,'base64'))['doc.txt']),'doc');
  await click('Share with Agent · 60s');await page.getByText('Stop sharing').waitFor();
  await page.evaluate(()=>window.agent('archive_info',JSON.stringify({token:window.agent('list').token})));
  await page.waitForFunction(()=>{
    const state=window.snapshot();
    return state.response?.output.format==='TAR.GZ' && state.response.output.files===2;
  });
  await page.waitForFunction(()=>!window.snapshot().response);
  await page.evaluate(()=>window.agent('create_zip',JSON.stringify({token:window.agent('list').token,all:true})));
  await page.getByText(/Agent · Create ZIP/).waitFor();
  assert.equal(await page.evaluate(()=>window.saved.length),4);
  await click('Confirm');await page.waitForFunction(()=>window.saved.length===5);
  await click('Stop sharing');
  assert.equal(await page.evaluate(()=>window.agent('list').status),'disabled');
  console.log('Chrome: TGZ, selected/all extraction, ZIP roundtrip, active-view consent and packaged notices OK');
} finally {await browser.close();server.httpServer.close();}
