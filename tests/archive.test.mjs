import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync, strToU8} from 'fflate';
import {packTar} from 'modern-tar';
import {openArchive, preview} from '../src/archive.ts';
const text = strToU8('hello');
const zip = (name, bytes=text) => zipSync({[name]:bytes});
test('ZIP and TAR read only safe UTF8, with generated parents', async()=>{
  const tar = await packTar([{header:{name:'a/b.txt',size:5},body:text}]);
  for(const bytes of [tar,zip('a/b.txt')]) {
    const entries = await openArchive(bytes);
    assert.equal(entries[0].path,'/a');
    assert.equal(preview(entries[1]),'hello');
  }
  assert.equal(preview((await openArchive(zip('binary',new Uint8Array([0,5]))))[0]),null);
});
test('reject traversal, ambiguous names, oversized and falsified headers',async()=>{
  for(const name of ['../x','/x','a\\b','C:/x','x//y','x/./y','CON.txt','x.','a/../b']) await assert.rejects(openArchive(zip(name)));
  const bomb=zip('large',new Uint8Array(3*1024*1024));
  await assert.rejects(openArchive(bomb));
  const view=new DataView(bomb.buffer,bomb.byteOffset,bomb.length);
  view.setUint32(22,1,true);view.setUint32(bomb.length-22-46-5+24,1,true);
  await assert.rejects(openArchive(bomb));
  const corrupt=zip('x'); corrupt[30]=89; await assert.rejects(openArchive(corrupt));
  const tar=await packTar([{header:{name:'../x',size:5},body:text}]); await assert.rejects(openArchive(tar));
});
