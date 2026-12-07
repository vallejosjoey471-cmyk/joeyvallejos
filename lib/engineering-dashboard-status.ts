type Row=Record<string,any>;
export function engineeringDashboardStatus(application:Row,review?:Row):string{
 if(['Paper Released','Released'].includes(application.status))return 'Released';
 const status=review?.status||application.status;
 if(['Passed','Pass to MPDC','Compliant'].includes(status))return 'Completed';
 if(['Under Review','Under Engineering Evaluation'].includes(status))return 'Under Review';
 if(status==='For Revision')return 'For Revision';
 if(!review||['Pending','Resubmitted'].includes(status))return 'Pending';
 return status;
}
