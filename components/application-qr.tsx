'use client';
import {useEffect,useState} from 'react';
import QRCode from 'qrcode';
import {trackingQrUrl,referenceQrImage} from '../lib/tracking-qr';

type Props={token?:string;reference:string;compact?:boolean};
type QrState={token?:string;reference?:string;url:string;image:string;error:string};
export default function ApplicationQr({token,reference,compact=false}:Props){
 const [generated,setGenerated]=useState<QrState>({url:'',image:'',error:''});
 const current=generated.token===token&&generated.reference===reference?generated:{url:'',image:'',error:''};
 const {url,image,error}=current;
 useEffect(()=>{
  let active=true;setGenerated({token,reference,url:'',image:'',error:''});
  if(!token)return;
  try{
   const base=process.env.NEXT_PUBLIC_TRACKING_BASE_URL || window.location.origin;
   const link=trackingQrUrl(token,window.location.origin,base);
   setGenerated({token,reference,url:link,image:'',error:''});
   const qrCanvas=document.createElement('canvas');
   QRCode.toCanvas(qrCanvas,link,{width:440,margin:4,errorCorrectionLevel:'M'}).then(()=>referenceQrImage(qrCanvas,reference,document.createElement('canvas'))).then(value=>{if(active)setGenerated({token,reference,url:link,image:value,error:''});}).catch(()=>{if(active)setGenerated({token,reference,url:link,image:'',error:'Unable to generate the QR code. You can still open the tracking page below.'});});
  }catch{setGenerated({token,reference,url:'',image:'',error:'Tracking is temporarily unavailable. Please try again later.'});}
  return()=>{active=false;};
 },[token,reference]);
 if(!token)return <div className="notice">The tracking QR code for this application is not available yet. Please check again later or contact the municipal office for assistance.</div>;
 return <section className={`application-qr${compact?' application-qr-compact':''}`} aria-label="Application tracking QR code"><div>{image&&<img src={image} width={220} height={254} alt={`Scan to track ${reference}`}/>}</div><div>{!compact&&<><h2>Your tracking QR code</h2><p>Scan this QR code to see the latest status and responsible office. The same QR works for every update.</p><p>Keep this link private. Scan using a device that can access this website.</p></>}{error&&<p role="alert">{error}</p>}{!image&&!error&&<p role="status">Preparing your tracking QR code…</p>}<div className="qr-actions">{url&&<a className="btn" href={url} target="_blank" rel="noopener noreferrer">Open tracking page</a>}{image&&<a className="btn primary" href={image} download={`${reference}-tracking.png`}>Download QR image</a>}</div></div></section>;
}