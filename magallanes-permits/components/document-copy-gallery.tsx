'use client';
import {useEffect,useState} from 'react';
import {FileText,LoaderCircle} from 'lucide-react';
import {documentPreviewUrl} from '../lib/document-preview-url';
import {isImageDocumentUrl} from '../lib/document-preview';
import {documentSealScanLabel} from '../lib/document-seal-scan-label';
import './document-copy-gallery.css';

type File={id:string;file_name?:string;seal_scan_status?:string;seal_scan_summary?:string};
function CopyThumbnail({file,index,total,busy,onOpen}:{file:File;index:number;total:number;busy:boolean;onOpen:(id:string)=>void}){
 const [url,setUrl]=useState('');
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let active=true;
  setUrl('');setError('');
  documentPreviewUrl(file.id).then(value=>{if(active)setUrl(value);}).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Unable to load preview.');});
  return()=>{active=false;};
 },[file.id,attempt]);
 return <article className="document-copy-card"><button type="button" className="document-copy-thumbnail" disabled={busy||!url} aria-label={`Open copy ${index+1} of ${total}: ${file.file_name||'document'}`} onClick={()=>onOpen(file.id)}>{url?(isImageDocumentUrl(url)?<img src={url} alt={file.file_name||`Copy ${index+1}`} loading="lazy" onError={()=>{setUrl('');setError('Unable to display this picture.');}}/>:<><iframe src={`${url}#toolbar=0&navpanes=0`} title={`Copy ${index+1} preview`} tabIndex={-1}/><span className="document-copy-pdf-label">Open document</span></>):<span className="document-copy-placeholder">{error?<FileText size={30}/>:<LoaderCircle className="spin" size={26}/>}<span>{error?'Preview unavailable':'Loading preview…'}</span></span>}</button><strong>Copy {index+1} of {total}</strong><small>{file.file_name}</small><small className="document-copy-scan-status">{documentSealScanLabel(file.seal_scan_status)}{file.seal_scan_summary?`: ${file.seal_scan_summary}`:''}</small>{error&&<><p role="alert">{error}</p><button type="button" className="btn small" onClick={()=>setAttempt(value=>value+1)}>Retry preview</button><button type="button" className="btn small" disabled={busy} onClick={()=>onOpen(file.id)}>Open preview</button></>}</article>;
}
export default function DocumentCopyGallery({files,busy,onOpen}:{files:File[];busy:boolean;onOpen:(id:string)=>void}){
 return <div className="document-copy-gallery">{files.map((file,index)=><CopyThumbnail key={file.id} file={file} index={index} total={files.length} busy={busy} onOpen={onOpen}/>)}</div>;
}
