import {engineeringDashboardStatus} from '../lib/engineering-dashboard-status';
import { ArrowRight, Check, ClipboardList, Files, MapPin } from 'lucide-react';

type Application = Record<string, any>;
type Props = { onStatClick: (label: string) => void; applications: Application[]; evaluations: Application[]; busy: boolean; onNavigate: (page: string) => void; onOpen: (application: Application) => void };

const statusColors: Record<string, string> = { Pending: '#2185ed', 'Under Review': '#8c42e9', 'For Revision': '#dc2626', Completed: '#10b981', Released: '#f59e0b' };

export default function EngineeringDashboard({ applications, evaluations, busy, onNavigate, onOpen, onStatClick }: Props) {
  const latest = new Map<string, Application>();
  evaluations.forEach(review => { if (!latest.has(review.application_id)) latest.set(review.application_id, review); });
  const counts: Record<string, number> = { Pending: 0, 'Under Review': 0, 'For Revision': 0, Completed: 0, Released: 0 };
  applications.forEach(application => { const status = engineeringDashboardStatus(application,latest.get(application.id)); if(status in counts)counts[status]++; });
  const evaluationTotal=Object.values(counts).reduce((sum,count)=>sum+count,0);
  let offset = 0;
  const segments = Object.entries(counts).map(([status, count]) => {
    const start = offset; offset += evaluationTotal ? count / evaluationTotal * 100 : 0;
    return `${statusColors[status]} ${start}% ${offset}%`;
  });
  const donutBackground = evaluationTotal ? `conic-gradient(${segments.join(',')})` : 'conic-gradient(#e7edf5 0% 100%)';
  return <div className="engineering-dashboard">
    <section className="eng-banner" aria-label="Municipality of Magallanes building permit management">
      <div className="eng-banner-image" aria-hidden="true" />
      <div className="eng-banner-copy"><span className="eng-banner-eyebrow">ENGINEERING OFFICE</span><h1>Municipality of Magallanes</h1><p>Building Permit Management System</p><div><MapPin size={14} />Magallanes, Agusan del Norte</div></div>
    </section>
    <div className="eng-dashboard-grid">
      <section className="eng-card eng-evaluation"><div className="eng-card-heading"><h2>Evaluation Status</h2><span>Technical review</span></div>
        <div className="eng-evaluation-body"><div className="eng-donut" style={{ background: donutBackground }} role="img" aria-label={`Evaluation status: ${Object.entries(counts).map(([label, count]) => `${count} ${label}`).join(', ')}`}><div><strong>{evaluationTotal}</strong><span>Total applications</span></div></div>
          <ul className="eng-legend">{Object.entries(counts).map(([status, count]) => <li key={status}><span className="eng-legend-dot" style={{ background: statusColors[status] }} /><span>{status}</span><strong>{count}</strong></li>)}</ul>
        </div>
        <div className="eng-completed"><span><span className="eng-completed-icon"><Check size={15} /></span>Completed Evaluations</span><strong>{counts.Completed+counts.Released}</strong></div>
      </section>
      <section className="eng-card eng-recent"><div className="eng-card-heading"><h2>Recent Applications</h2><button className="eng-view-all" onClick={() => onNavigate('Assigned Applications')}>View all <ArrowRight size={14} /></button></div>
        {applications.length ? <div className="eng-table-wrap"><table className="eng-table"><thead><tr><th>Application No.</th><th>Project Name</th><th>Status</th><th><span className="eng-sr-only">Open application</span></th></tr></thead><tbody>{applications.slice(0, 5).map(application => {
          const status = engineeringDashboardStatus(application,latest.get(application.id));
          const tone = /Released/i.test(status) ? 'released' : status === 'Completed' || status === 'Approved' || status === 'Released' ? 'passed' : status === 'For Revision' ? 'revision' : status === 'Not Compliant' || status === 'Rejected' ? 'noncompliant' : 'review';
          return <tr key={application.id}><td><button className="eng-reference" disabled={busy} onClick={() => onOpen(application)}>{application.reference_number}</button></td><td><span className="eng-project-name">{application.project?.project_name || 'Untitled project'}</span></td><td><span className={`eng-status ${tone}`}>{status}</span></td><td><button className="eng-open" aria-label={`Open application ${application.reference_number}`} disabled={busy} onClick={() => onOpen(application)}><ArrowRight size={14} /></button></td></tr>;
        })}</tbody></table></div> : <div className="eng-empty"><span><Files size={25} /></span><h3>No applications yet</h3><p>New client submissions appear here automatically.<br />You will be notified when an application arrives.</p></div>}
        <div className="eng-recent-footer"><span><span className="eng-live-dot" />Automatically received from online submissions</span><span>{applications.length} total</span></div>
      </section>
    </div>
    <section className="eng-workflow-note"><span><ClipboardList size={22} /></span><div><h2>Your technical review workspace</h2><p>Review uploaded plans, record findings, and keep applicants informed at every step.</p></div><button onClick={() => onNavigate('Technical Evaluation')}>Go to evaluations <ArrowRight size={15} /></button></section>
  </div>;
}
