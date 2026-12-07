import test from 'node:test';
import assert from 'node:assert/strict';
import {needsEngineeringEvaluation} from '../lib/engineering-queue.ts';
const app={engineering_routed:true,current_office:'Engineering Office',status:'Pending Engineering Review'};
test('includes active Engineering reviews and returned submissions',()=>{
 for(const status of ['Submitted','Pending Engineering Review','Under Engineering Evaluation','Resubmitted'])assert.equal(needsEngineeringEvaluation({...app,status},{status:status==='Resubmitted'?'For Revision':'Under Review'}),true);
 assert.equal(needsEngineeringEvaluation({...app,status:'Resubmitted',current_office:'Engineering Office / MPDC'}),true);
});
test('excludes other offices, completed reviews, revisions and release work',()=>{
 assert.equal(needsEngineeringEvaluation({...app,current_office:'MPDC'}),false);
 assert.equal(needsEngineeringEvaluation({...app,engineering_routed:false}),false);
 for(const status of ['Passed','Pass to MPDC','Compliant'])assert.equal(needsEngineeringEvaluation(app,{status}),false);
 for(const status of ['Draft','For Revision','Pending MPDC Evaluation','For Mayor Review','Ready for Release','Paper Released','Approved','Released','Rejected'])assert.equal(needsEngineeringEvaluation({...app,status}),false);
});
