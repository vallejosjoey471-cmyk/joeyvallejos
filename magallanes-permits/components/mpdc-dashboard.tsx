import { isCurrentMpdcAssignment, mpdcReviews, mpdcDashboardStatus } from '../lib/mpdc-workflow';
import { ArrowRight, Check, ClipboardCheck, Files, MapPin } from 'lucide-react';

type Row = Record<string, any>;
type Props = { applications: Row[]; evaluations: Row[]; busy: boolean; onNavigate: (page: string) => void; onOpen: (application: Row) => void };
const colors: Record<string, string> = { Pending: '#9650e8', 'Under Review': '#2685ed', 'For Revision': '#dc2626', Completed: '#09b983' };

export default function MpdcDashboard({ applications, evaluations, busy, onNavigate, onOpen }: Props) {
  const latest = mpdcReviews(evaluations);
  const recentApplications = applications.filter(isCurrentMpdcAssignment);
  const counts: Record<string, number> = { Pending: 0, 'Under Review': 0, 'For Revision': 0, Completed: 0 };
  const statusFor = (application: Row) => mpdcDashboardStatus(application,latest.get(application.id));
  applications.forEach(application => {const status=statusFor(application);if(status in counts)counts[status]++;});
  const evaluationTotal=Object.values(counts).reduce((sum,count)=>sum+count,0);
  let offset = 0;
  const segments = Object.entries(counts).map(([status, count]) => { const start = offset; offset += evaluationTotal ? count / evaluationTotal * 100 : 0; return `${colors[status]} ${start}% ${offset}%`; });
  const pie = evaluationTotal ? `conic-gradient(${segments.join(',')})` : '#e7edf5';
  return <div className="mpdc-dashboard">
    <section className="eng-banner mpdc-banner" aria-label="Municipality of Magallanes building permit management">
      <div className="eng-banner-image" aria-hidden="true" />
      <div className="eng-banner-copy"><span className="eng-banner-eyebrow">MUNICIPAL PLANNING & DEVELOPMENT</span><h1>Municipality of Magallanes</h1><p>Building Permit Management System</p><div><MapPin size={14} />Magallanes, Agusan del Norte</div></div>
    </section>

    <div className="eng-dashboard-grid mpdc-dashboard-grid">
      <section className="eng-card"><div className="eng-card-heading"><h2>Zoning & Land-Use Evaluation Overview</h2></div>
        <div className="eng-evaluation-body mpdc-evaluation-body"><div className="mpdc-pie" style={{ background: pie }} role="img" aria-label={`MPDC evaluation overview: ${Object.entries(counts).map(([status, count]) => `${count} ${status}`).join(', ')}`}>{!evaluationTotal && <span>No evaluations yet</span>}</div>
          <ul className="eng-legend">{Object.entries(counts).map(([status, count]) => <li key={status}><span className="eng-legend-dot" style={{ background: colors[status] }} /><span>{status}</span><strong>{count}</strong></li>)}</ul>
        </div>
        <div className="eng-completed"><span><span className="eng-completed-icon"><Check size={15} /></span>Completed Evaluations</span><strong>{counts.Completed}</strong></div>
      </section>
      <section className="eng-card eng-recent"><div className="eng-card-heading"><h2>Recent Applications</h2><button className="eng-view-all" onClick={() => onNavigate('Zoning & Land Use Evaluation')}>View all <ArrowRight size={14} /></button></div>
        {recentApplications.length ? <div className="eng-table-wrap"><table className="eng-table"><thead><tr><th>Application No.</th><th>Applicant</th><th>Permit Type</th><th>Status</th><th><span className="eng-sr-only">Open application</span></th></tr></thead><tbody>{[...recentApplications].sort((a,b) => new Date(b.submitted_at || b.created_at || 0).getTime() - new Date(a.submitted_at || a.created_at || 0).getTime()).slice(0, 5).map(application => { const status = statusFor(application); const tone = status === 'Completed' ? 'passed' : status === 'For Revision' ? 'revision' : status === 'Not Compliant' ? 'noncompliant' : 'review'; return <tr key={application.id}><td><button className="eng-reference" disabled={busy} onClick={() => onOpen(application)}>{application.reference_number}</button></td><td><span className="eng-project-name">{application.applicant?.full_name || 'Applicant not provided'}</span></td><td>{application.project?.permit_type || 'Not specified'}</td><td><span className={`eng-status ${tone}`}>{status}</span></td><td><button className="eng-open" disabled={busy} aria-label={`Open application ${application.reference_number}`} onClick={() => onOpen(application)}><ArrowRight size={14} /></button></td></tr>; })}</tbody></table></div> : <div className="eng-empty"><span><Files size={25} /></span><h3>No assigned applications yet</h3><p>Applications appear here when routed to MPDC.<br />You will be notified when a zoning review is assigned.</p></div>}
        <div className="eng-recent-footer"><span><span className="eng-live-dot" />Assigned for zoning and land-use review</span><span>{recentApplications.length} assigned</span></div>
      </section>
    </div>
    <section className="eng-workflow-note"><span><ClipboardCheck size={22} /></span><div><h2>Your zoning and land-use review workspace</h2><p>Verify project locations, record compliance findings, and send clear revision instructions.</p></div><button onClick={() => onNavigate('Zoning & Land Use Evaluation')}>Go to evaluations <ArrowRight size={15} /></button></section>
  </div>;
}


