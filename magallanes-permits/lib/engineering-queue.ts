type Row=Record<string,any>;
export function needsEngineeringEvaluation(application:Row,review?:Row):boolean{
 const assigned=String(application.current_office||'').split(' / ').includes('Engineering Office');
 const active=['Submitted','Pending Engineering Review','Under Engineering Evaluation','Resubmitted'].includes(application.status);
 return Boolean(application.engineering_routed)&&assigned&&active&&!['Passed','Pass to MPDC','Compliant'].includes(review?.status);
}
