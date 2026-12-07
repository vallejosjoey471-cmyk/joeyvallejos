'use client';
import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {MoreVertical} from 'lucide-react';
import './document-actions.css';

export default function DocumentActions({label,children,busy}:{label:string;children:ReactNode;busy:boolean}){
 const id=useId();
 const trigger=useRef<HTMLButtonElement>(null);
 const panel=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState<{top:number;left:number}|null>(null);
 const close=(focus=false)=>{setPosition(null);if(focus)trigger.current?.focus();};
 useEffect(()=>{
  if(!position)return;
  const frame=requestAnimationFrame(()=>panel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus());
  const outside=(event:PointerEvent)=>{if(!panel.current?.contains(event.target as Node)&&!trigger.current?.contains(event.target as Node))close();};
  const key=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);}
   if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&panel.current?.contains(document.activeElement)){
    event.preventDefault();const items=Array.from(panel.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const index=items.indexOf(document.activeElement as HTMLButtonElement);
    const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
    items[next]?.focus();
   }
  };
  const moved=(event:Event)=>{if(!panel.current?.contains(event.target as Node))close();};
  const focusOut=(event:FocusEvent)=>{if(!panel.current?.contains(event.target as Node)&&event.target!==trigger.current)close();};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key,true);document.addEventListener('focusin',focusOut);
  window.addEventListener('resize',moved);window.addEventListener('scroll',moved,true);
  return()=>{cancelAnimationFrame(frame);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key,true);document.removeEventListener('focusin',focusOut);window.removeEventListener('resize',moved);window.removeEventListener('scroll',moved,true);};
 },[position]);
 return <span className="document-actions"><button type="button" ref={trigger} className="btn small document-actions-trigger" disabled={busy} aria-label={`Actions for ${label}`} aria-expanded={Boolean(position)} aria-controls={position?id:undefined} onClick={()=>{
  if(position){close();return;}
  const rect=trigger.current!.getBoundingClientRect();
  setPosition({top:rect.bottom+130>innerHeight?Math.max(8,rect.top-126):rect.bottom+6,left:Math.max(8,Math.min(rect.right-170,innerWidth-178))});
 }}><MoreVertical size={18}/></button>{position&&createPortal(<div id={id} ref={panel} className="document-actions-menu" role="group" aria-label={`Document actions for ${label}`} style={position} onClick={event=>{if((event.target as HTMLElement).closest('button:not(:disabled)'))close(true);}}>{children}</div>,trigger.current?.closest('[role="dialog"]') || document.body)}</span>;
}
