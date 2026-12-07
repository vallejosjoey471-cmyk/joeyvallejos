'use client';
import {useRef,useState,type FormEvent} from 'react';
import {ArrowRight,Award,Building2,Check,FileText,X} from 'lucide-react';
import UnifiedBuildingPermitForm from './unified-building-permit-form';
import OccupancyPermitForm from './occupancy-permit-form';
import PreApplicationRequirements from './pre-application-requirements';
import type {SavedApplication} from './saved-permit-fields';
import {buildingRequirements,occupancyRequirements,additionalBuildingRequirements} from '../lib/permit-requirements';

type PermitType='Building Permit'|'Occupancy Permit';
type Props={profile:Record<string,any>;busy:boolean;buildingDraft?:SavedApplication;occupancyDraft?:SavedApplication;onDraftChange:(type:PermitType,draft:SavedApplication)=>void;files:Record<string,File[]>;onFileChange:(kind:string,files:File[])=>void;missingRequired:(type:PermitType)=>number;onSubmit:(formData:FormData)=>Promise<void>;onCancel:()=>void};
const steps=['Permit Details','Application Details','Documents','Review & Submit'];

export default function ClientApplicationWizard({profile,busy,buildingDraft,occupancyDraft,onDraftChange,files,onFileChange,missingRequired,onSubmit,onCancel}:Props){
 const [step,setStep]=useState(0);
 const [permitType,setPermitType]=useState<PermitType|null>(null);
 const [error,setError]=useState('');
 const [requirementsType,setRequirementsType]=useState<PermitType>('Building Permit');
 const requirementsDialog=useRef<HTMLDialogElement>(null);
 const captured=useRef<FormData|null>(null);
 const section=useRef<HTMLDivElement>(null);
 function go(next:number){setError('');setStep(next);requestAnimationFrame(()=>section.current?.scrollIntoView({block:'start',behavior:'smooth'}));}
 function choose(type:PermitType){if(type!==permitType)captured.current=null;setPermitType(type);setError('');}
 async function capture(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!permitType)return;
  const data=new FormData(event.currentTarget);data.set('project.permit_type',permitType);captured.current=data;
  const draft:SavedApplication={};for(const [name,value] of data){if(typeof value!=='string')continue;const [group,key]=name.split('.');if(group&&key){draft[group]??={};draft[group][key]=value;}}
  onDraftChange(permitType,draft);go(2);
 }
 async function submit(){
  if(!permitType||!captured.current||busy)return;
  if(missingRequired(permitType)>0){setError('Add the remaining required documents before submitting.');return;}
  const data=new FormData();for(const [name,value] of captured.current)data.append(name,value);data.set('project.permit_type',permitType);
  try{await onSubmit(data);}catch(reason){setError(reason instanceof Error?reason.message:'Unable to submit your application. Please try again.');}
 }
 const saved=(name:string)=>String(captured.current?.get(name)||'');
 const applicableKinds=new Set((permitType==='Occupancy Permit'?occupancyRequirements:[...buildingRequirements,...additionalBuildingRequirements]).flatMap(item=>item.kind?[item.kind]:[]));
 const chosenFiles=Object.entries(files).filter(([kind,items])=>applicableKinds.has(kind)&&items.length>0);
 return <div className="client-application-wizard" ref={section}>
  <section className="panel"><div className="panel-head"><div><h2>New Application</h2><p>Complete your permit details, project information, and supporting documents.</p></div></div><div className="panel-body"><ol className="steps" aria-label="Application steps" style={{listStyle:'none',padding:0,margin:0}}>{steps.map((label,index)=><li className="step" key={label} aria-current={step===index?'step':undefined}><div className="step-icon" style={index===step?{background:'var(--green)',color:'#fff'}:undefined}>{index<step?<Check size={15}/>:index+1}</div><strong>{label}</strong></li>)}</ol></div></section>
  {error&&<div className="notice error" role="alert">{error}</div>}
  {step===0&&<section className="panel"><div className="panel-head"><div><h2>Permit Category</h2><p>Select the permit you would like to apply for.</p></div></div><div className="panel-body permit-options">{(['Building Permit','Occupancy Permit'] as const).map(type=><div className="permit-choice-group" key={type}><button type="button" className="permit-choice" aria-pressed={permitType===type} disabled={busy} style={permitType===type?{borderColor:'var(--green)',boxShadow:'0 0 0 1px var(--green)'}:undefined} onClick={()=>choose(type)}><img className="permit-choice-image" src={type==='Building Permit'?'/assets/building-permit-card.png':'/assets/occupancy-permit-card.png'} alt={type==='Building Permit'?'House under construction':'Completed home ready for occupancy'} width={1536} height={1024}/><span className="permit-choice-icon" aria-hidden="true">{type==='Building Permit'?<Building2 size={28}/>:<Award size={28}/>}</span><span className="permit-choice-copy"><strong>{type}</strong><span>{type==='Building Permit'?'Apply for your construction or renovation project.':'Apply for a certificate of occupancy for your building.'}</span></span><span className="permit-choice-continue">{permitType===type?<><Check size={16}/>Selected</>:<>Select permit <ArrowRight size={16}/></>}</span></button><button type="button" className="btn permit-view-requirements" disabled={busy} aria-label={"View requirements for "+type} onClick={()=>{setRequirementsType(type);requirementsDialog.current?.showModal();}}><FileText size={16}/>View Requirements</button></div>)}</div><div className="panel-body"><div className="form-actions"><button type="button" className="btn" disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="btn primary" disabled={busy||!permitType} onClick={()=>go(1)}>Next <ArrowRight size={15}/></button></div></div></section>}
  <dialog ref={requirementsDialog} className="modal permit-requirements-dialog" aria-labelledby="permit-requirements-title"><div className="permit-requirements-header"><h2 id="permit-requirements-title">{requirementsType} Requirements</h2><button type="button" className="icon-button" aria-label="Close requirements" onClick={()=>requirementsDialog.current?.close()}><X size={22}/></button></div><p>Prepare these requirements before completing your application.</p><ul className="permit-requirements-list">{(requirementsType==='Occupancy Permit'?occupancyRequirements:buildingRequirements).map(item=><li key={item.label}><strong>{item.label}</strong><span>{item.copies}</span></li>)}</ul>{requirementsType==='Building Permit'&&<><h3>Additional requirements, where applicable</h3><ul className="permit-requirements-list">{additionalBuildingRequirements.map(item=><li key={item.label}><strong>{item.label}</strong><span>{item.copies}</span></li>)}</ul></>}<p>Upload clear JPG, PNG or WebP pictures in the Documents step. Bring required physical copies to the office.</p></dialog>
  {step===1&&permitType&&<section className="panel"><div className="panel-head"><div><h2>Application Details</h2><p>{permitType} application form</p></div><button type="button" className="btn" disabled={busy} onClick={()=>go(0)}>Back</button></div><div className="panel-body">{permitType==='Building Permit'?<UnifiedBuildingPermitForm draft={buildingDraft} onDraftChange={draft=>onDraftChange(permitType,draft)} profile={profile} busy={busy} onSubmit={capture} onCancel={onCancel} submitLabel="Next"/>:<OccupancyPermitForm draft={occupancyDraft} onDraftChange={draft=>onDraftChange(permitType,draft)} profile={profile} busy={busy} onSubmit={capture} onCancel={onCancel} submitLabel="Next"/>}</div></section>}
  {step===2&&permitType&&<section className="panel"><div className="panel-head"><div><h2>Documents</h2><p>Select the supporting document pictures for your {permitType.toLowerCase()} application.</p></div></div><div className="panel-body"><PreApplicationRequirements permitType={permitType} files={files} onFileChange={onFileChange}/><div className="form-actions"><button type="button" className="btn" disabled={busy} onClick={()=>go(1)}>Back</button><button type="button" className="btn primary" disabled={busy||missingRequired(permitType)>0} onClick={()=>go(3)}>Next <ArrowRight size={15}/></button></div></div></section>}
  {step===3&&permitType&&<section className="panel"><div className="panel-head"><div><h2>Review & Submit</h2><p>Check your application and selected files before sending them for office review.</p></div></div><div className="panel-body"><div className="detail-facts"><div className="fact"><small>Permit category</small><strong>{permitType}</strong></div><div className="fact"><small>Applicant</small><strong>{saved('applicant.full_name')||profile.full_name||'Applicant'}</strong></div><div className="fact"><small>Location of construction</small><strong>{saved('project.project_location')||saved('property.address')||'Not provided'}</strong></div></div><h3 className="form-section" style={{marginTop:24}}>Supporting documents</h3>{chosenFiles.length?chosenFiles.map(([kind,items])=><div className="document" key={kind}><FileText/><div><strong>{kind}</strong>{items.map((file,index)=><small key={`${file.name}-${index}`}>{file.name}</small>)}</div></div>):<p>No document pictures selected.</p>}<div className="form-actions"><button type="button" className="btn" disabled={busy} onClick={()=>go(2)}>Back</button><button type="button" className="btn primary" disabled={busy||missingRequired(permitType)>0} onClick={()=>void submit()}>{busy?'Submitting application…':'Submit Application'}<ArrowRight size={15}/></button></div></div></section>}
 </div>;
}