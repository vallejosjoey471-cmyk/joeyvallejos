'use client';
import {useId,useRef} from 'react';
import {MoreHorizontal} from 'lucide-react';
export default function ApplicationActions({reference,busy,onView,onComplete}:{reference:string;busy:boolean;onView:()=>void;onComplete?:()=>void}){
 const id=useId();
 const popup=useRef<HTMLDivElement>(null);
 return <><button type="button" className="ew-action-trigger" aria-label={`Actions for ${reference}`} popoverTarget={id} disabled={busy} onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();if(popup.current){popup.current.style.left=`${Math.max(8,Math.min(rect.right-170,window.innerWidth-178))}px`;popup.current.style.top=`${rect.bottom+(onComplete?100:56)>window.innerHeight?Math.max(8,rect.top-(onComplete?98:54)):rect.bottom+6}px`;}}}><MoreHorizontal size={20}/></button><div id={id} ref={popup} popover="auto" className="ew-action-popup"><button type="button" disabled={busy} onClick={()=>{popup.current?.hidePopover();onView();}}>View Application</button>{onComplete&&<button type="button" disabled={busy} onClick={()=>{popup.current?.hidePopover();onComplete();}}>Mark as Completed</button>}</div></>;
}