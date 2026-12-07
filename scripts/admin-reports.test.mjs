import test from 'node:test';import assert from 'node:assert/strict';
import {adminReportNames,reportPermitType,reportPeriodRange} from '../lib/admin-reports.ts';
test('each dashboard report has the correct permit scope',()=>{
 assert.equal(adminReportNames.length,5);
 assert.equal(reportPermitType('Building Permit Report'),'Building Permit');
 assert.equal(reportPermitType('Occupancy Permit Report'),'Occupancy Permit');
 for(const name of ['Permit Application Summary','Application Status Report','Monthly / Annual Report'])assert.equal(reportPermitType(name),'');
});
test('monthly and annual ranges include the full selected period',()=>{
 assert.deepEqual(reportPeriodRange('2026-11'),{from:'2026-11-01',to:'2026-11-30'});
 assert.deepEqual(reportPeriodRange('2028-02'),{from:'2028-02-01',to:'2028-02-29'});
 assert.deepEqual(reportPeriodRange('2026',true),{from:'2026-01-01',to:'2026-12-31'});
 for(const value of ['','2026-00','2026-13','20','2026-1'])assert.deepEqual(reportPeriodRange(value),{from:'',to:''});
 assert.deepEqual(reportPeriodRange('2',true),{from:'',to:''});
});
