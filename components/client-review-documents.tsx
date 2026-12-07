'use client';
import type {ReactNode} from 'react';
import SupportingDocumentChecklist from './supporting-document-checklist';
import {buildingRequirements,occupancyRequirements,additionalBuildingRequirements} from '../lib/permit-requirements';

type Row=Record<string,any>;
type Props={revisionOnly?:boolean;permitType?:string;documents:Row[];records:Row[];revisions:Row[];evaluations:Row[];busy:boolean;canUpload:boolean;onPreview:(id:string)=>void;renderUpload:(kind:string)=>ReactNode};
export default function ClientReviewDocuments({revisionOnly=false,permitType,documents,records,revisions,evaluations,busy,canUpload,onPreview,renderUpload}:Props){
 const listedKinds=new Set((permitType==='Occupancy Permit'?occupancyRequirements:[...buildingRequirements,...additionalBuildingRequirements]).map(item=>item.kind));
 const otherDocuments=new Map<string,Row[]>();
 for(const item of documents){if(!listedKinds.has(item.kind)){const kind=String(item.kind);otherDocuments.set(kind,[...(otherDocuments.get(kind)||[]),item]);}}
 const concerns=revisions.filter(item=>!item.resolved_at).sort((a,b)=>Number(b.office==='engineering')-Number(a.office==='engineering'));
 const remarks=records.filter(item=>item.remarks&&!['permit','payment_proof'].includes(item.kind));
 const engineering=evaluations.filter(item=>item.office==='engineering').sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];
 if(revisionOnly){
  const requirements=permitType==='Occupancy Permit'?occupancyRequirements:[...buildingRequirements,...additionalBuildingRequirements];
  const text=concerns.map(item=>String(item.instructions||'').toLowerCase()).join('\n');
  const named=requirements.filter(item=>item.kind&&text.includes(item.kind.toLowerCase()));
  const kinds=named.length?named.map(item=>String(item.kind)):Array.from(new Set(documents.map(item=>String(item.kind))));
  return <section className="panel client-review-documents"><div className="panel-head"><div><h2>Documents to revise</h2><p>Review the reason below and bring your application to the requesting office for confirmation. Online re-upload and resubmission are unavailable.</p></div></div><div className="panel-body">{concerns.map(item=><article key={item.id} className="notice error"><strong>{item.office==='engineering'?'Engineering Office':'MPDC'} - Revision requested</strong><p style={{whiteSpace:'pre-wrap'}}>{item.instructions}</p></article>)}{kinds.map(kind=><section key={kind} style={{marginBottom:20}}>{documents.filter(item=>item.kind===kind&&!concerns.some(revision=>revision.id===item.revision_id)).map(item=><div className="document" key={item.id}><div><strong>Previously submitted document</strong><small>{item.file_name}</small></div><button type="button" className="btn small" disabled={busy} onClick={()=>onPreview(item.id)}>View document</button></div>)}{canUpload&&renderUpload(kind)}</section>)}{!kinds.length&&<><p>Upload the corrected document requested above.</p>{canUpload&&renderUpload('Supporting Document')}</>}</div></section>;
 }
 return <section className="panel client-review-documents" aria-label="Uploaded documents and office concerns">
  <div className="panel-head"><div><h2>Documents and review concerns</h2><p>Review office instructions and preview the documents you uploaded.</p></div></div>
  <div className="panel-body">
   {concerns.length>0&&<section className="client-review-concerns" aria-label="Outstanding revision requests"><h3>Needs your attention</h3>{concerns.map(item=><article key={item.id} className="notice"><strong>{item.office==='engineering'?'Engineering Office':'MPDC'} - Revision requested</strong><p style={{whiteSpace:'pre-wrap'}}>{item.instructions}</p><small>{new Date(item.created_at).toLocaleDateString('en-PH')}</small></article>)}<p>Follow these instructions when correcting your documents. Use Resubmit for review below after uploading your corrections.</p></section>}
   {engineering?.comments&&<article className="notification"><div><strong>Latest Engineering review: {engineering.status}</strong><p style={{whiteSpace:'pre-wrap'}}>{engineering.comments}</p></div></article>}
   {remarks.map(item=>{const version=documents.filter(version=>version.document_id===item.id||(!version.document_id&&version.kind===item.kind)).sort((a,b)=>Number(b.version||0)-Number(a.version||0))[0];return <article className="notification" key={item.id}><div><strong>{item.kind}</strong><p style={{whiteSpace:'pre-wrap'}}>{item.remarks}</p><small>{item.verified?'Verified by Engineering':'Pending verification'}</small>{version&&<button type="button" className="btn small" disabled={busy} onClick={()=>onPreview(version.id)}>View document</button>}</div></article>;})}
   {!concerns.length&&!remarks.length&&!engineering?.comments&&<p>No review concerns have been recorded for this application.</p>}
   <SupportingDocumentChecklist permitType={permitType} documents={documents} busy={busy} canUpload={canUpload} onPreview={onPreview} renderUpload={renderUpload}/>
   {otherDocuments.size>0&&<section aria-label="Other uploaded documents"><h3>Other uploaded documents</h3>{Array.from(otherDocuments,([kind,files])=><details key={kind} className="client-document-group"><summary><strong>{kind}</strong> <span>{files.length} uploaded</span></summary>{files.sort((a,b)=>Number(b.version||0)-Number(a.version||0)).map(item=><div className="document" key={item.id}><div><small>{item.file_name} - Version {item.version}</small></div><button type="button" className="btn small" disabled={busy} onClick={()=>onPreview(item.id)}>Preview</button></div>)}</details>)}</section>}
  </div>
 </section>;
}