'use client';
import {useState,type FormEvent} from 'react';
import {validatePermitForm,reportPermitForm} from '../lib/permit-form-validation';
import {SavedPermitContext,savedField,savedChecked,useSavedField,type SavedApplication} from './saved-permit-fields';
import {ArrowRight,FileText} from 'lucide-react';
import './occupancy-permit-form.css';
import './permit-paper.css';
import './mobile-permit-forms.css';

type Props={submitLabel?:string;draft?:SavedApplication;onDraftChange?:(draft:SavedApplication)=>void;application?:SavedApplication;readOnly?:boolean;profile:Record<string,any>;busy:boolean;onSubmit:(event:FormEvent<HTMLFormElement>)=>Promise<void>;onCancel:()=>void};
type InputProps={label:string;name:string;required?:boolean;type?:string;value?:string;min?:number;step?:string};
function LineInput({label,name,required=false,type='text',value,min,step}:InputProps){const savedValue=useSavedField(name,value);return <label className="oc-field oc-inline-field"><span>{label}{required&&<b aria-hidden="true"> *</b>}</span><input name={name} type={type} required={required} defaultValue={savedValue} min={min} step={step} maxLength={type==='text'?500:undefined}/></label>;}

export default function OccupancyPermitForm({busy,onSubmit,onCancel,application:savedApplication,draft,onDraftChange,readOnly=false,submitLabel}:Props){
 const application=savedApplication??draft;
 const [submittedName,setSubmittedName]=useState<string|null>(()=>savedField(application,'applicant.submitted_by_name')||null);
 const [firstName,setFirstName]=useState(savedField(application,'applicant.first_name'));
 const [lastName,setLastName]=useState(savedField(application,'applicant.last_name'));
 const [middleName,setMiddleName]=useState(savedField(application,'applicant.middle_name'));
 const [location,setLocation]=useState({lot:savedField(application,'property.lot_number'),block:savedField(application,'property.block_number'),street:savedField(application,'property.street'),barangay:savedField(application,'property.barangay'),municipality:savedField(application,'property.municipality')});
 const fullName=readOnly&&application?savedField(application,'applicant.full_name'):[firstName,middleName,lastName].map(part=>part.trim()).filter(Boolean).join(' ');
 const address=[location.lot&&`Lot ${location.lot}`,location.block&&`Block ${location.block}`,location.street,location.barangay,location.municipality].filter(Boolean).join(', ');
 return <SavedPermitContext.Provider value={application}><div className={`occupancy-permit ${readOnly?'saved-permit':''}`}>
  <form onSubmit={event=>{event.preventDefault();if(!readOnly&&!validatePermitForm(event.currentTarget)){reportPermitForm(event.currentTarget);return;}void onSubmit(event);}} className="oc-form" noValidate autoComplete="off" onChange={event=>{
    if(readOnly||!onDraftChange)return;
    const next:SavedApplication={};
    for(const [name,value] of new FormData(event.currentTarget)){
     const [group,key]=name.split('.');
     if(group&&key&&typeof value==='string'){
      next[group]??={};next[group][key]=value;
     }
    }
    onDraftChange(next);
   }}>
   <fieldset disabled={readOnly} className="oc-paper oc-input-paper">
    <header className="oc-header"><img src="/assets/magallanes-logo.png" alt="Municipality of Magallanes logo" width={65} height={65}/><div><p>Republic of the Philippines</p><p>City/Municipality of Magallanes</p><p>Province of Agusan del Norte</p><strong>OFFICE OF THE BUILDING OFFICIAL</strong></div><span aria-hidden="true"/></header>
    <h2>APPLICATION FOR CERTIFICATE OF OCCUPANCY</h2>
     <fieldset className="oc-coverage"><legend className="oc-visually-hidden">Occupancy coverage</legend>{['Full','Partial'].map(type=><label key={type}><input type="radio" name="project.occupancy_coverage" value={type} defaultChecked={savedChecked(application,'project.occupancy_coverage',type)}/>{type.toUpperCase()}</label>)}</fieldset>
    <div className="oc-permit-reference"><LineInput label="Building Permit No." name="project.building_permit_number"/><LineInput label="Date Issued" name="project.building_permit_issue_date" type="date"/><LineInput label="Date" name="project.occupancy_application_date" type="date"/></div>
    <section className="oc-owner"><input type="hidden" name="applicant.full_name" value={fullName}/><div className="oc-name-line"><span>Name of Owner/Applicant:</span><div className="oc-name-grid"><label className="oc-field oc-caption-field"><input name="applicant.last_name" required value={lastName} onChange={e=>setLastName(e.target.value)} autoComplete="family-name"/><span>(Last Name) <b aria-hidden="true">*</b></span></label><label className="oc-field oc-caption-field"><input name="applicant.first_name" required value={firstName} onChange={e=>setFirstName(e.target.value)} autoComplete="given-name"/><span>(Given Name) <b aria-hidden="true">*</b></span></label><label className="oc-field oc-caption-field"><input name="applicant.middle_name" value={middleName} onChange={e=>setMiddleName(e.target.value)} autoComplete="additional-name"/><span>(Middle Initial)</span></label></div></div>
     <LineInput label="Address of Owner / Applicant" name="applicant.address" required/>
      <div className="oc-two-columns"><LineInput label="ZIP Code:" name="applicant.zip_code"/><LineInput label="Tel. No.:" name="applicant.contact_number" type="tel"/></div>
    </section>
    <fieldset className="oc-requirements"><legend>Requirements submitted:</legend><div className="oc-requirement-list"><div className="oc-requirement-left"><label><input type="checkbox" name="project.requirement_as_built" value="Yes" defaultChecked={savedChecked(application,'project.requirement_as_built','Yes')}/><span>As-Built Plans and Specifications, duly signed and sealed by the respective professional discipline.</span></label><label><input type="checkbox" name="project.requirement_logbook" value="Yes" defaultChecked={savedChecked(application,'project.requirement_logbook','Yes')}/><span>Daily Construction Works Logbook</span></label><label><input type="checkbox" name="project.requirement_completion" value="Yes" defaultChecked={savedChecked(application,'project.requirement_completion','Yes')}/><span>Certificate of Completion, duly notarized</span></label></div><div className="oc-other-requirement"><label><input type="checkbox" name="project.requirement_other" value="Yes" defaultChecked={savedChecked(application,'project.requirement_other','Yes')}/><span>Others:</span></label><LineInput label="Specify" name="project.other_requirement_details"/></div></div></fieldset>
    <section className="oc-project">{readOnly?<LineInput label="Name of Project:" name="project.project_name"/>:<p className="oc-project-name-note">Project name will be completed by the Engineering Office.</p>}<div className="oc-location-line"><span>Location:</span><div className="oc-location-grid">{([{key:'lot',label:'Lot No.',name:'property.lot_number'},{key:'block',label:'Blk. No.',name:'property.block_number'},{key:'street',label:'Street',name:'property.street'},{key:'barangay',label:'Barangay',name:'property.barangay'},{key:'municipality',label:'City/Municipality',name:'property.municipality'}] as const).map(field=><label key={field.key} className="oc-field oc-caption-field"><input name={field.name} value={location[field.key]} onChange={e=>setLocation(current=>({...current,[field.key]:e.target.value}))}/><span>({field.label})</span></label>)}</div></div>{readOnly&&<><LineInput label="Saved project location:" name="project.project_location"/><LineInput label="Saved property address:" name="property.address"/><LineInput label="Applicant full name:" name="applicant.full_name"/></>}<input type="hidden" name="project.project_location" value={address}/><input type="hidden" name="property.address" value={address}/>
      <div className="oc-building-details"><LineInput label="Use/Character of Occupancy:" name="project.occupancy_type"/><LineInput label="No. of Storeys:" name="project.floors" type="number" min={1} step="1"/><LineInput label="No. of Units:" name="project.units" type="number" min={1} step="1"/><LineInput label="Total Floor Area (Square Meters):" name="project.floor_area" type="number" min={0.01} step="any"/><LineInput label="Date of Completion:" name="project.completion_date" type="date"/></div>
    </section>
    <section className="oc-submitted"><p>Submitted by:</p><div className="oc-signature-row"><strong>OWNER/APPLICANT</strong><label className="oc-signature oc-field"><input className="oc-printed-name" name="applicant.submitted_by_name" aria-label="Owner or applicant printed name" value={submittedName??fullName} onChange={event=>setSubmittedName(event.target.value)} maxLength={500}/><span>(Signature over Printed Name)</span></label></div><div className="oc-ctc"><LineInput label="Community Tax Certificate No.:" name="applicant.ctc_number"/><LineInput label="Date Issued:" name="applicant.ctc_issue_date" type="date"/><LineInput label="Place Issued:" name="applicant.ctc_issue_place"/></div></section>
   </fieldset>
   <div hidden={readOnly} className="oc-upload-note"><FileText size={18}/><p>{submitLabel==='Next'?'Continue to Documents to select your signed application and supporting document pictures.':'Upload the signed application and supporting document pictures to send your application to Engineering.'} Signatures and professional seals must be present on the actual uploaded documents.</p></div>
   <div hidden={readOnly} className="oc-actions"><button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel</button><button type="submit" className="btn primary" disabled={busy}>{busy?'Saving application…':submitLabel||'Save & continue to documents'}<ArrowRight size={15}/></button></div>
  </form>
 </div></SavedPermitContext.Provider>;
}
