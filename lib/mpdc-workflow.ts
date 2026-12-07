type Row = Record<string, any>;
export function mpdcReviews(evaluations: Row[]) {
  const latest = new Map<string, Row>();
  for (const review of evaluations) {
    if (review.office && review.office !== 'mpdc') continue;
    const previous = latest.get(review.application_id);
    if (!previous || new Date(review.created_at || 0).getTime() > new Date(previous.created_at || 0).getTime()) latest.set(review.application_id, review);
  }
  return latest;
}
export function mpdcStatus(application: Row, review?: Row): string {
  if (application.status === 'Resubmitted' && review?.status === 'For Revision') return 'Pending';
  return review?.status || 'Pending';
}
export function mpdcQueue(page: string, application: Row, review?: Row): boolean {
  const result = mpdcStatus(application, review);
  const active = ['Submitted', 'Pending Engineering Review', 'Under Engineering Evaluation', 'Pending MPDC Evaluation', 'Under MPDC Evaluation', 'Resubmitted', 'For Assessment'].includes(application.status);
  if (page === 'Zoning & Land Use Evaluation') return active && ['Pending', 'Under Review'].includes(result);
  if (page === 'Reviewed Applications') return !!review && !['Pending', 'Under Review', 'For Revision'].includes(result);
  if (page === 'Approved Permits') return ['Approved', 'Released', 'Ready for Release', 'Paper Released'].includes(application.status);
  if (page === 'Revision Requests') return application.status === 'For Revision' && review?.status === 'For Revision';
  return true;
}


// Visibility granted by past routing does not mean the application is still assigned here.
export function isCurrentMpdcAssignment(application: Row): boolean {
  return application.current_office === 'MPDC'
    && ['Pending MPDC Evaluation', 'Under MPDC Evaluation', 'Resubmitted'].includes(application.status);
}
export function mpdcDashboardStatus(application:Row,review?:Row):string{
 const status=mpdcStatus(application,review);
 return status==='Compliant'?'Completed':status;
}
