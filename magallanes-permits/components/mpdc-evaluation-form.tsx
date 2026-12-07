'use client';
import {useState} from 'react';
import {Check} from 'lucide-react';
export default function MpdcEvaluationForm({busy,onSave,revisionDraft}:{busy:boolean;revisionDraft?:string;onSave:(form:FormData)=>void}){
 const [selection,setResult]=useState(revisionDraft?'Revision':'');
 const locked=Boolean(revisionDraft);
 const result=locked?'Revision':selection;
 return <form className={'mpdc-evaluation-form'+(result==='Revision'?' revision-mode':'')} onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);if(locked)form.set('status','Revision');onSave(form);}}>{locked&&<input type="hidden" name="status" value="Revision"/>}<div className="form-grid"><label className="field"><span>Evaluation result <span className="required-marker">*</span></span><select name="status" required value={result} disabled={busy||locked} onChange={event=>setResult(event.target.value)}><option value="">Select an option</option><option>Pass to Mayor's Office</option><option>Revision</option></select>{locked&&<small>Revision is set by the document revision request.</small>}</label>{result==='Revision'&&<label className="field"><span>Revision comments <span className="required-marker">*</span></span><textarea name="comments" defaultValue={revisionDraft} required minLength={5} disabled={busy} placeholder="Describe the corrections the client needs to make."/></label>}</div><div className="mpdc-evaluation-footer"><p className="notice">{result==='Revision'?'Enter the corrections needed. The client will be notified to revise and resubmit.':"Saving Pass to Mayor's Office forwards the application for review and signing. No comment is required."}</p><button className="btn primary" disabled={busy}><Check/>Save evaluation</button></div></form>;
}
