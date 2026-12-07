export function engineeringStatusAction(status:string,remarks:string,revisionComments:string=''){
 if(status==='Revision'){
  const instructions=revisionComments.trim();
  if(instructions.length<5)throw new Error('Enter revision comments with at least 5 characters.');
  return {action:'request_revision',payload:{instructions}};
 }
 if(status==='Pass to MPDC'||status==='Forwarded to MPDC')return {action:'evaluate',payload:{status:'Passed',comments:remarks.trim()||'Engineering review completed. Forwarded to MPDC for zoning and land-use evaluation.'}};
 const comments=remarks.trim();
 if(comments.length<5)throw new Error('Enter review remarks with at least 5 characters.');
 if(status==='Under Review')return {action:'evaluate',payload:{status:'Under Review',comments}};
 if(status==='For Compliance')return {action:'request_revision',payload:{instructions:comments}};
 throw new Error('This status cannot be set by Engineering.');
}
