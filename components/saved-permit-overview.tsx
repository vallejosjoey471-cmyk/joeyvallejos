'use client';
import {useRef,useState,type FormEvent} from 'react';
import {Printer,Download} from 'lucide-react';
import {printPermitForm} from '../lib/print-permit-form';
import UnifiedBuildingPermitForm from './unified-building-permit-form';
import OccupancyPermitForm from './occupancy-permit-form';
import type {SavedApplication} from './saved-permit-fields';
import './saved-permit-overview.css';
import './mobile-permit-forms.css';

export default function SavedPermitOverview({application,onBack,canEdit=false,busy=false,onSave}:{application:SavedApplication;onBack?:()=>void;canEdit?:boolean;busy?:boolean;onSave?:(form:FormData)=>Promise<void>}){
 const formRef=useRef<HTMLDivElement>(null);
 const [printing,setPrinting]=useState(false),[printError,setPrintError]=useState('');
 async function print(download=false){if(!formRef.current)return;setPrinting(true);setPrintError('');try{await printPermitForm(formRef.current,download?String(application.application_number||application.reference_number||'application'):undefined);}catch{setPrintError('Unable to prepare the application file. Please try again.');}finally{setPrinting(false);}}
 const Form=application.project?.permit_type==='Occupancy Permit'||String(application.reference_number||'').startsWith('OP-')?OccupancyPermitForm:UnifiedBuildingPermitForm;
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!onSave)return;await onSave(new FormData(event.currentTarget));}
 return <section className="saved-permit-overview" aria-label="Completed application form"><div className="saved-permit-print-actions"><button type="button" className="btn" disabled={printing||busy} onClick={()=>void print()}><Printer size={16}/>{printing?'Preparing print…':'Print application'}</button><button type="button" className="btn primary" disabled={printing||busy} onClick={()=>void print(true)}><Download size={16}/>Download PDF</button>{printError&&<p role="alert">{printError}</p>}</div><div ref={formRef}><Form key={`${application.id}:${application.updated_at??''}:${canEdit}`} application={application} onBack={onBack} profile={application.applicant??{}} readOnly={!canEdit} busy={busy} onSubmit={submit} onCancel={()=>{}}/></div></section>;
}
