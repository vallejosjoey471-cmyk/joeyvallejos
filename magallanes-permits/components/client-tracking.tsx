import { useEffect, useState } from 'react';
import { ArrowRight, QrCode } from 'lucide-react';
import ApplicationQr from './application-qr';
import './client-tracking.css';
type Row = Record<string, any>;
type Props = { applications: Row[]; onNewApplication: () => void };
export default function ClientTracking({ applications, onNewApplication }: Props) {
  const submitted = applications.filter(application => application.status !== 'Draft' && application.submitted_at).sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());
  const [selectedId, setSelectedId] = useState('');
  const selected = submitted.find(application => application.id === selectedId) || submitted[0];
  const effectiveId = selected?.id || '';
  useEffect(() => { setSelectedId(effectiveId); }, [effectiveId]);
  return <section className="panel client-tracking" aria-labelledby="client-tracking-title"><div className="panel-head"><div><h2 id="client-tracking-title">Track Application</h2><p>Select an application to view its current status and tracking QR code.</p></div><QrCode size={23} aria-hidden="true"/></div>
    {selected ? <div className="panel-body"><label className="field client-tracking-select"><span>Application</span><select value={effectiveId} onChange={event => setSelectedId(event.target.value)}>{submitted.map(application => <option key={application.id} value={application.id}>{application.reference_number}</option>)}</select></label>
      <dl className="client-tracking-summary"><div><dt>Reference No.</dt><dd>{selected.reference_number}</dd></div><div><dt>Permit Type</dt><dd>{selected.project?.permit_type || 'Not specified'}</dd></div><div><dt>Current Status</dt><dd>{selected.status}</dd></div><div><dt>Responsible Office</dt><dd>{selected.current_office || 'Not assigned'}</dd></div></dl>
      <ApplicationQr key={`${selected.id}:${selected.tracking_token || ''}`} token={selected.tracking_token} reference={selected.reference_number}/>
    </div> : <div className="empty"><div className="empty-icon"><QrCode size={24}/></div><h3>No submitted applications yet</h3><p>Your tracking QR code will appear here after you submit an application.</p><button type="button" className="btn primary" onClick={onNewApplication}>New Application<ArrowRight size={15}/></button></div>}
  </section>;
}