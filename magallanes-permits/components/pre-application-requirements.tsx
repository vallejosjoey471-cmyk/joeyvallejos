'use client';
import {buildingRequirements,occupancyRequirements,additionalBuildingRequirements,type Requirement} from '../lib/permit-requirements';
import {imageUploadAccept} from '../lib/upload-format';
import {mergeRequirementFiles} from '../lib/document-copy-limit';
import {useEffect,useState} from 'react';
import {X} from 'lucide-react';
import './pre-application-requirements.css';

const requirementGuides:Record<string,string>={
 'Building Plans (Architectural/Civil)':'If uploading separate sheets, use this order: floor/site plan, front elevation, left-side elevation, right-side elevation, then rear elevation or section/detail. Keep dimensions, labels, and seals readable.',
 'Electrical Diagram/Plans':'Show the electrical layout, service entrance, panel/load schedule, and plan legend or notes. Keep the professional seal and signature visible.',
 'Bill of Materials - Building':'Show the building-material list, quantities, unit costs, and total estimate. Include the complete page and any signature or seal.',
 'Bill of Materials - Electrical':'Show the electrical-material list, quantities, unit costs, and total estimate. Include the complete page and any signature or seal.',
 'Notarized Building Application Form':'Photograph every form page in order. Include all filled fields, applicant signatures, and notarial details.',
 'Plumbing/Sanitary Plan':'Show the plumbing layout, water supply, drainage/septic details, and legend. Keep dimensions, professional seal, and signature readable.',
 'Barangay Clearance Certificate':'Capture the complete clearance, including the applicant/property details, date, issuing signatures, and barangay seal.',
 'Occupancy Permit Application Form':'Photograph every completed form page in order, including applicant signatures and dates.',
 'Certificate of Completion':'Capture the complete certificate with project details, completion date, signatures, and notarial details.',
 'Certificate of Final Electrical Inspection':'Capture the full certificate, inspection result, date, and authorized inspector signatures or stamps.',
 'Approved Building Plans/Drawings':'Show each approved drawing sheet clearly, including the approval marks, signatures, sheet title, and dimensions.',
 'As-Built Plans':'Show the updated plan sheets and changes from the approved plans. Keep the owner signature and professional seals readable.',
 'Professional PRC ID and PTR':'Capture the professional name and license details clearly. Include both sides of an ID or receipt when they contain relevant information.',
 'Approved Building Permit':'Capture the complete permit and any applicable ancillary permits, including permit numbers, approval marks, and dates.',
 'Issued Locational Clearance':'Capture the complete clearance, including location/project details, conditions, issuing authority, and date.',
 'Completed Structure Pictures':'Upload clear exterior views: front, left-side angle, and right-side angle. Include the rear area in a side-angle photo when possible; bring a separate rear photo with the physical set if needed.',
 'Fire Safety Inspection Certificate (FSIC)':'Capture the complete certificate, including building details, inspection result, validity dates, and BFP signatures or stamps.',
 'Structural Analysis':'Show the analysis pages and structural details clearly, including calculations, project information, professional signature, and seal.',
 'Electrical Analysis':'Show the electrical calculations and supporting schedules clearly, including project information, professional signature, and seal.',
 'Land Title':'Capture the title details and relevant technical-description pages. Keep the registered owner, title number, and official marks readable.',
 'Tax Declaration or Deed of Sale':'Capture the complete document pages with the property/owner details, signatures, dates, and notarial marks where applicable.',
 'Lot Sketch Plan':'Show the complete lot outline, dimensions, boundaries, north arrow, and access road or nearby landmarks.',
 'Notarized Contract of Lease or Affidavit of Consent':'Capture every signed page, the parties’ details, dates, and complete notarial acknowledgment.'
};

const viewInstructions:Record<string,string[]>={
 'Building Plans (Architectural/Civil)':['Floor plan / site plan','Front elevation','Left-side elevation','Right-side elevation','Rear elevation / section detail'],
 'Completed Structure Pictures':['Front view','Left-side angle','Right-side angle; include the rear area if possible']
};

function fileInstruction(kind:string,index:number){
 const views=viewInstructions[kind];
 return views?.[index]||requirementGuides[kind]||'Capture the full document straight-on, in good light, with all text and official marks readable.';
}

export function RequirementFilePicker({kind,label,files,maxFiles,onFileChange}:{kind:string;label:string;files:File[];maxFiles:number;onFileChange:(kind:string,files:File[],added?:File[])=>void|Promise<void>}){
 const [previews,setPreviews]=useState<string[]>([]);
 const [error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const full=files.length>=maxFiles;
 useEffect(()=>{setError('');},[files]);
 useEffect(()=>{const urls=files.map(file=>URL.createObjectURL(file));setPreviews(urls);return()=>urls.forEach(url=>URL.revokeObjectURL(url));},[files]);
 async function saveFiles(next:File[]){setSaving(true);setError('');try{await onFileChange(kind,next);}catch(reason){setError(reason instanceof Error?reason.message:'Unable to save pictures.');}finally{setSaving(false);}}
 function addFiles(selected:File[]){try{const combined=mergeRequirementFiles(files,selected,maxFiles);void saveFilesWithAdded(combined,selected);}catch(reason){setError(reason instanceof Error?reason.message:'Unable to select pictures.');}}
 async function saveFilesWithAdded(next:File[],added:File[]){setSaving(true);setError('');try{await onFileChange(kind,next,added);}catch(reason){setError(reason instanceof Error?reason.message:'Unable to check pictures.');}finally{setSaving(false);}}
 return <div className="pre-requirement-upload">{files.length>0&&<div className="pre-requirement-previews">{files.map((file,index)=><div className="pre-requirement-preview" key={`${file.name}-${file.lastModified}-${index}`}>{previews[index]&&<img src={previews[index]} alt={`${label}, image ${index+1}`}/>}<small className="pre-requirement-image-instruction">Image {index+1}: {fileInstruction(kind,index)}</small><button type="button" className="pre-requirement-remove-image" disabled={saving} aria-label={`Remove image ${index+1} for ${label}`} title="Remove image" onClick={()=>void saveFiles(files.filter((_,fileIndex)=>fileIndex!==index))}><X size={16}/></button></div>)}</div>}<div className="pre-requirement-upload-actions"><label className={`pre-requirement-change${full?' is-full':''}`}>{saving?'Checking picture...':full?'Limit reached':'Choose Pictures'}<input disabled={full||saving} key={files.map(file=>`${file.name}-${file.lastModified}`).join('|')} aria-label={`Choose images for ${label}`} type="file" multiple accept={imageUploadAccept} onChange={event=>{const selected=Array.from(event.currentTarget.files||[]);event.currentTarget.value="";addFiles(selected);}}/></label><span aria-live="polite">{files.length} of {maxFiles} images selected</span></div>{error&&<p className="notice error pre-requirement-scan-error" role="alert">{error}</p>}{full&&<p className="requirements-note">Maximum {maxFiles} pictures selected. Remove an image to choose a replacement.</p>}</div>;
}

export default function PreApplicationRequirements({permitType,files,onFileChange}:{permitType:'Building Permit'|'Occupancy Permit';files:Record<string,File[]>;onFileChange:(kind:string,files:File[])=>void|Promise<void>}){
 const occupancy=permitType==='Occupancy Permit';
 const required=occupancy?occupancyRequirements:buildingRequirements;
 const missing=required.reduce((total,item)=>item.kind&&!item.optional?total+Math.max(0,(Number(item.copies.match(/^\d+/)?.[0])||1)-(files[item.kind]?.length||0)):total,0);
 function list(items:Requirement[]){return <ul>{items.map(item=>{const maxFiles=Number(item.copies.match(/^\d+/)?.[0])||1;const description=item.kind?requirementGuides[item.kind]||'Capture the complete document straight-on, in good light, with all text and official marks readable.':'Bring two long brown envelopes to the office; this physical item does not need a picture upload.';return <li key={item.label}><div><strong>{item.label}</strong><div className="pre-requirement-meta"><small className="pre-requirement-description"><strong>Description:</strong> {description}</small></div>{item.kind?<RequirementFilePicker kind={item.kind} label={item.label} files={files[item.kind]||[]} maxFiles={maxFiles} onFileChange={onFileChange}/>:null}</div></li>;})}</ul>;}
 return <section className="supporting-checklist"><header><div>{!occupancy&&<h3>Building Permit supporting requirements</h3>}<p>Based on the checklist supplied by the Office of the Building Official, Magallanes.</p></div></header>{list(required)}{!occupancy&&<><h4>Additional requirements, where applicable</h4>{list(additionalBuildingRequirements)}<p className="requirements-note">For lot ownership documents: photocopies only; bring originals for authentication. Prepare the documents that apply to your ownership arrangement.</p></>}{missing>0&&<p className="pre-requirement-pending" role="status">Choose the remaining {missing} required document picture{missing===1?'':'s'} to continue.</p>}<p className="requirements-note">Each uploaded requirement now shows photo guidance, with additional view labels on building plans and completed-structure pictures. Building Plans (Architectural/Civil) are checked to confirm the image contains an architectural/civil plan drawing; pictures that do not match or are unclear will not be added. Accepted pictures are checked again before upload. Physical copies, signatures, notarization and actual inspection remain as described in the office checklist.</p></section>;
}
