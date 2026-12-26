import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {query} from '../src/archive.ts';

function host() {
  let now=1000,state=null;
  const run=vm.runInNewContext(readFileSync('public/automation.js','utf8')+';run',{Date:{now:()=>now}});
  return {get state(){return state},advance(ms){now+=ms},call(operation,input='') {
    const reply=run({operation,input,state,runId:crypto.randomUUID()});
    state=reply.state;
    return reply.output;
  }};
}
const token=crypto.randomUUID(), other=crypto.randomUUID();
const args=(fields={})=>JSON.stringify({token,...fields});
test('active view: a second view cannot replace, leave or answer for the owner',()=>{
  const h=host();
  assert.equal(h.call('list').status,'disabled');
  assert.equal(h.call('register',{token}).status,'ok');
  assert.equal(h.state.views.length,1);
  assert.equal(h.call('register',{token:other}).status,'busy');
  for(const op of ['list','search','preview','result']) {
    assert.equal(h.call(op).token,token);
    for(const bad of ['{','{}',args({token:other})]) assert.notEqual(h.call(op,bad).status,'pending');
    assert.ok(!h.state.request);
  }
  const {awaitEditor}=h.call('list',args());
  assert.equal(awaitEditor,h.state.request.ticket);
  assert.equal(h.call('leave',{token:other}).status,'expired');
  assert.equal(h.call('finish',{token:other,ticket:awaitEditor,result:{}}).status,'expired');
  assert.equal(h.call('list',args()).status,'busy');
  h.call('finish',{token,ticket:awaitEditor,result:{total:1}});
  assert.equal(h.state.response.id,awaitEditor);
  assert.equal(h.state.response.output.total,1);
  h.call('leave',{token});
  assert.ok(!h.state?.response);
  h.call('register',{token:other});
  assert.equal(h.call('list').token,other);
  assert.equal(h.call('list',args()).status,'expired');
  h.state.views.push({token,until:90000});
  assert.equal(h.call('list').status,'disabled');
});
test('manual result requires token, is single-use and expires with its view',()=>{
  const h=host(); h.call('register',{token});
  const {ticket}=h.call('search',args({query:'doc',async:true}));
  assert.equal(h.call('result',args({ticket})).status,'pending');
  h.call('finish',{token,ticket,result:{total:3}});
  assert.equal(h.call('result',args({token:other,ticket})).status,'expired');
  assert.equal(h.call('result',args({ticket})).total,3);
  assert.equal(h.call('result',args({ticket})).status,'expired');
  const next=h.call('list',args({async:true})).ticket;
  h.advance(11000);
  assert.equal(h.call('finish',{token,ticket:next,result:{}}).status,'expired');
  h.advance(49001);
  assert.equal(h.call('list').status,'disabled');
});
test('action requests are token-bound and never accept destination paths',()=>{
  for(const operation of ['archive_info','extract','create_zip']) {
    const h=host();h.call('register',{token});
    assert.equal(h.call(operation).token,token);
    assert.equal(h.call(operation,args({token:other,all:true})).status,'expired');
    assert.equal(h.call(operation,args({all:true,path:'/tmp/bad'})).status,'invalid');
    assert.ok(h.call(operation,args(operation==='archive_info'?{}:{all:true})).awaitEditor);
  }
});
test('bounded fresh queries do not include other file bodies',()=>{
  const h=host(); h.call('register',{token});
  const entries=Array.from({length:20},(_,i)=>({id:`${token}:${i}`,path:`/demo${i}`,isDirectory:false,size:1000,bytes:new Uint8Array(1000).fill(120)}));
  function ask(op,fields) {
    const {ticket}=h.call(op,args({...fields,async:true}));
    const result=query(entries,h.state.request);
    h.call('finish',{token,ticket,result});
    return h.call('result',args({ticket}));
  }
  const page=ask('list',{offset:10});
  assert.equal(page.items.length,10);
  assert.ok(!JSON.stringify(page).includes('xxx'));
  const {id}=ask('search',{query:'DEMO10'}).items[0];
  assert.equal(id,page.items[0].id);
  assert.equal(ask('preview',{id}).text.length,512);
  entries[10].bytes=new TextEncoder().encode('new');
  assert.equal(ask('preview',{id}).text,'new');
  assert.ok(ask('preview',{id:`${other}:0`}).error);
});
