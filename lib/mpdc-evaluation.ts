type Rpc=(name:string,args:Record<string,unknown>)=>Promise<unknown>;
// pass_to_mayor saves the Compliant result and changes offices in one transaction.
export async function submitMpdcEvaluation(applicationId:string,status:string,comments:string,rpc:Rpc):Promise<boolean>{
 const remarks=comments.trim();
 if(status==="Pass to Mayor's Office"||status==='Compliant'){
  if(status==='Compliant'&&remarks.length<5)throw new Error('Provide MPDC review remarks with at least 5 characters.');
  await rpc('pass_to_mayor',{app_id:applicationId,remarks:status==="Pass to Mayor's Office"?"MPDC review passed. Forwarded to the Mayor's Office for review and signing.":remarks||"MPDC review passed. Forwarded to the Mayor's Office for review and signing."});
  return true;
 }
 if(status==='Revision'||status==='For Compliance'){
  if(remarks.length<5)throw new Error('Enter revision comments with at least 5 characters.');
  await rpc('workflow_action',{app_id:applicationId,action:'request_revision',payload:{instructions:remarks}});
  return false;
 }
 if(!['Pending','Under Review','Not Compliant'].includes(status))throw new Error('Select a valid MPDC evaluation result.');
 await rpc('workflow_action',{app_id:applicationId,action:'evaluate',payload:{status,comments:remarks}});
 return false;
}
