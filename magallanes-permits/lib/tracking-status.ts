export function trackingStatus(status:string) {
 return status==='For Revision' ? 'For Compliance' : status;
}
export function trackingSummary(status:string){
 if(status==='Submitted'||status==='Pending Engineering Review')return 'Your application has been submitted successfully and is awaiting review.';
 if(status==='Under Engineering Evaluation')return 'Your application is currently being processed by the Engineering Office.';
 if(status==='For Revision')return 'Your application needs corrections. Sign in to view the requirements and submit the corrected documents.';
 if(status==='Pending MPDC Evaluation')return 'Your application has been forwarded to MPDC for evaluation.';
 if(status==='Under MPDC Evaluation')return 'Your application is being reviewed by MPDC.';
 if(status==='For Mayor Review')return 'Your papers have been forwarded to the Mayor\'s Office for review and signing.';
 if(status==='Ready for Release')return 'Your signed papers are ready for release at the Engineering Office.';
 if(status==='Paper Released'||status==='Released')return 'Your application has been released.';
 if(status==='Approved')return 'Your application has been approved. Please wait for release instructions.';
 return 'Check the latest office and remarks below for your application update.';
}
