import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyticsPolicy} from '../src/lib/analytics-policy.ts';
test('US default is enabled, unknown and outside US require explicit choice',()=>{assert.equal(analyticsPolicy('unset',true,false),'granted');assert.equal(analyticsPolicy('unset',false,false),'unset');assert.equal(analyticsPolicy('invalid',false,false),'unset');});
test('a saved rejection is never replaced by a regional default',()=>{assert.equal(analyticsPolicy('denied',true,false),'denied');assert.equal(analyticsPolicy('denied',false,false),'denied');});
test('express permission works in every region unless a browser privacy signal overrides it',()=>{assert.equal(analyticsPolicy('granted',false,false),'granted');assert.equal(analyticsPolicy('granted',true,true),'denied');assert.equal(analyticsPolicy('unset',true,true),'denied');});
