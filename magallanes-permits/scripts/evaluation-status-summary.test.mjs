import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluationStatusSummary} from '../lib/engineering-report.ts';
import {engineeringDashboardStatus} from '../lib/engineering-dashboard-status.ts';
import {mpdcDashboardStatus} from '../lib/mpdc-workflow.ts';
const app=(id,status,type='Building Permit')=>({id,status,project:{permit_type:type}});
const review=(id,status,office,date='2026-11-01T00:00:00Z')=>({id:id+date,application_id:id,status,office,created_at:date});
test('Engineering summary matches dashboard categories with released counted once',()=>{
 const apps=[app('a','Pending Engineering Review'),app('b','Under Engineering Evaluation'),app('c','For Revision'),app('d','Pending MPDC Evaluation'),app('e','Paper Released','Occupancy Permit')];
 const reviews=[review('b','Under Review','engineering'),review('c','For Revision','engineering'),review('d','Passed','engineering'),review('e','Passed','engineering')];
 const result=evaluationStatusSummary(apps,reviews,'engineering','',engineeringDashboardStatus);
 assert.deepEqual(result.statuses,['Pending','Under Review','For Revision','Completed','Released']);
 assert.deepEqual(result.rows[0].counts,{Pending:1,'Under Review':1,'For Revision':1,Completed:1,Released:0});
 assert.equal(result.rows[1].counts.Released,1);assert.equal(result.rows[1].counts.Completed,0);
 assert.equal(evaluationStatusSummary(apps,reviews,'engineering','Occupancy Permit',engineeringDashboardStatus).rows.length,1);
});
test('MPDC uses latest review across all dates and only dashboard categories',()=>{
 const apps=[app('a','Pending MPDC Evaluation'),app('b','For Mayor Review'),app('c','Resubmitted'),app('d','Under MPDC Evaluation'),app('e','Rejected')];
 const reviews=[review('b','Compliant','mpdc'),review('b','For Revision','mpdc','2026-10-01T00:00:00Z'),review('c','For Revision','mpdc'),review('d','Under Review','mpdc'),review('e','Not Compliant','mpdc'),review('a','Passed','engineering')];
 const result=evaluationStatusSummary(apps,reviews,'mpdc','',mpdcDashboardStatus);
 assert.deepEqual(result.statuses,['Pending','Under Review','For Revision','Completed']);
 assert.deepEqual(result.rows[0].counts,{Pending:2,'Under Review':1,'For Revision':0,Completed:1});
 assert.deepEqual(evaluationStatusSummary([],[],'mpdc','',mpdcDashboardStatus).rows,[]);
});
