'use client';
import {useEffect,useRef,useState} from 'react';
import {imageUploadAccept} from '../lib/upload-format';
export default function PictureFileInput(){
 const input=useRef<HTMLInputElement>(null);
 const [name,setName]=useState('');
 useEffect(()=>{const form=input.current?.form;const reset=()=>setName('');form?.addEventListener('reset',reset);return()=>form?.removeEventListener('reset',reset);},[]);
 return <span className="picture-picker"><input ref={input} className="picture-picker-input" type="file" name="file" required accept={imageUploadAccept} aria-label="Choose picture" onChange={event=>setName(event.currentTarget.files?.[0]?.name||'')}/>{!name&&<span className="picture-picker-button" aria-hidden="true">Choose picture</span>}<span className="picture-picker-name" aria-hidden="true">{name}</span></span>;
}
