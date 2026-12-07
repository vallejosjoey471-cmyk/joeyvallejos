"use client";
import {useCallback,useEffect,useState,type SetStateAction} from 'react';
export function useSuccessMessage(autoDismiss=true){
 const [message,setMessage]=useState({text:''});
 const setSuccess=useCallback((next:SetStateAction<string>)=>{
  setMessage(previous=>({text:typeof next==='function'?next(previous.text):next}));
 },[]);
 useEffect(()=>{
  if(!autoDismiss||!message.text)return;
  const timer=window.setTimeout(()=>setMessage(previous=>previous===message?{text:''}:previous),5000);
  return()=>window.clearTimeout(timer);
 },[message,autoDismiss]);
 return [message.text,setSuccess] as const;
}
