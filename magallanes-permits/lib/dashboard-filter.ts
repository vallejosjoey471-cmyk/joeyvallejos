type Row = Record<string, any>;

export function matchesDashboardCard(role: string, label: string, application: Row, review?: Row): boolean {
 if(role==='admin'){
  const completed=['Paper Released','Released'].includes(application.status);
  if(label==='Completed')return completed;
  if(label==='Revision')return application.status==='For Revision';
  const office=({'Engineering Office':'Engineering Office','MPDC Office':'MPDC',"Mayor's Office":"Mayor's Office"} as Record<string,string>)[label];
  if(office)return !completed&&!['Draft','Rejected','For Revision'].includes(application.status)&&String(application.current_office||'').split(' / ').includes(office);
 }
 if (/Total|Applications Assigned/.test(label)||label==='Applications') return true;
 if(label==='Building Permits')return application.project?.permit_type==='Building Permit';
 if(label==='Occupancy Permits')return application.project?.permit_type==='Occupancy Permit';
 if(label==='For Review')return /Pending|Submitted|Under|Resubmitted|For Mayor Review|For Final Approval/.test(application.status);
 if(label==='Disapproved')return application.status==='Rejected';
 if (role === 'engineering' || role === 'mpdc') {
  const unreviewed = !review && !['Draft', 'Rejected'].includes(application.status);
  if (/New Applications|Applications for MPDC/.test(label)) return unreviewed;
  if (/Pending/.test(label)) return unreviewed || review?.status === 'Pending';
  if (label === 'Under Review') return review?.status === 'Under Review';
  if (label === 'For Revision') return review?.status === 'For Revision';
  if (label === 'Completed Evaluations' || label === 'Completed Applications') return ['Passed', 'Compliant'].includes(review?.status);
 }
 if (/Pending/.test(label)) return /Pending|Submitted|Draft/.test(application.status);
 if (label === 'Under Review') return /Under/.test(application.status);
 if (label === 'For Revision') return /Revision/.test(application.status);
 if (/Approved/.test(label)) return /Approved|Released/.test(application.status);
 if (/Rejected/.test(label)) return /Rejected/.test(application.status);
 return false;
}
