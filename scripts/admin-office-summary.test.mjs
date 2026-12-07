import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesDashboardCard} from '../lib/dashboard-filter.ts';
const matches=(label,application)=>matchesDashboardCard('admin',label,application);
test('office summaries use current routing rather than historical assignments',()=>{
 const app={status:'Pending MPDC Evaluation',current_office:'MPDC',engineering_routed:true};
 assert.equal(matches('MPDC Office',app),true);
 assert.equal(matches('Engineering Office',app),false);
 assert.equal(matches("Mayor's Office",{status:'For Mayor Review',current_office:"Mayor's Office"}),true);
 assert.equal(matches('Engineering Office',{status:'Resubmitted',current_office:'Engineering Office / MPDC'}),true);
});
test('completed and revision are separated from active office counts',()=>{
 for(const status of ['Paper Released','Released']){
 const app={status,current_office:'Engineering Office'};
 assert.equal(matches('Completed',app),true);assert.equal(matches('Engineering Office',app),false);
 }
 const revision={status:'For Revision',current_office:'MPDC'};
 assert.equal(matches('Revision',revision),true);assert.equal(matches('MPDC Office',revision),false);
 assert.equal(matches('Completed',{status:'Ready for Release'}),false);
});
