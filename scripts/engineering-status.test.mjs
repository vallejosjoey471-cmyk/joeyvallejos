import test from 'node:test';import assert from 'node:assert/strict';import {engineeringStatusAction} from '../lib/engineering-status.ts';
test('Pass to MPDC retains chosen remarks and routes as Passed',()=>{assert.deepEqual(engineeringStatusAction('Pass to MPDC','  Plans reviewed successfully.  '),{action:'evaluate',payload:{status:'Passed',comments:'Plans reviewed successfully.'}});});
test('Revision sends only typed comments without preset remarks',()=>{assert.deepEqual(engineeringStatusAction('Revision','Please revise the plans.','  Correct the floor area on sheet A2.  '),{action:'request_revision',payload:{instructions:'Correct the floor area on sheet A2.'}});});
test('Revision requires a typed comment even when preset remarks exist',()=>{for(const value of ['', '  ', 'fix'])assert.throws(()=>engineeringStatusAction('Revision','Please revise the plans.',value),/revision comments/);});

test('Revision can submit with no Remarks field',()=>{assert.deepEqual(engineeringStatusAction('Revision','','Upload the missing signed page.'),{action:'request_revision',payload:{instructions:'Upload the missing signed page.'}});});

test('Pass to MPDC needs no remarks and retains an audit description',()=>{
 for(const status of ['Pass to MPDC','Forwarded to MPDC'])assert.deepEqual(engineeringStatusAction(status,''),{action:'evaluate',payload:{status:'Passed',comments:'Engineering review completed. Forwarded to MPDC for zoning and land-use evaluation.'}});
});
