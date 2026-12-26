import {test} from 'node:test';
import assert from 'node:assert/strict';
import {labels,localeOf} from '../src/labels.ts';
test('12 host languages have all controls, including Chinese variants',()=>{
  const langs=['en','zh-Hant','zh-Hans','ja','ko','de','es','fr','pt','vi','th','id'];
  for(const lang of langs){
    assert.equal(localeOf(lang),lang);
    assert.deepEqual(Object.keys(labels(lang)),Object.keys(labels('en')));
    assert.ok(Object.values(labels(lang)).every(Boolean));
  }
  assert.equal(localeOf('zh-HK'),'zh-Hant');assert.equal(localeOf('zh-CN'),'zh-Hans');assert.equal(localeOf('pt-BR'),'pt');
});
