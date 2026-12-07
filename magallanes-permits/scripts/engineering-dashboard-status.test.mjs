import test from 'node:test';import assert from 'node:assert/strict';
import {engineeringDashboardStatus as status} from '../lib/engineering-dashboard-status.ts';
test('completed evaluations and released applications have separate categories',()=>{
 assert.equal(status({status:'Pending MPDC Evaluation'},{status:'Passed'}),'Completed');
 assert.equal(status({status:'Ready for Release'},{status:'Passed'}),'Completed');
 for(const value of ['Paper Released','Released'])assert.equal(status({status:value},{status:'Passed'}),'Released');
});
test('keeps pending, under review and revision categories',()=>{
 assert.equal(status({status:'Pending Engineering Review'}),'Pending');
 assert.equal(status({status:'Under Engineering Evaluation'},{status:'Under Review'}),'Under Review');
 assert.equal(status({status:'For Revision'},{status:'For Revision'}),'For Revision');
});
