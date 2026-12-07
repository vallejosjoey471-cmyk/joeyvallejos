'use client';
import {useEffect,useRef,useState} from 'react';
import {Bell,X} from 'lucide-react';
import './notification-popover.css';
type Note={id:string;title:string;message:string;created_at:string;read_at?:string|null;application_id?:string};
export default function NotificationPopover({notifications,busy,onOpen,onSeeAll,onMarkAllRead}:{notifications:Note[];busy:boolean;onOpen:(note:Note)=>void;onSeeAll:()=>void;onMarkAllRead:()=>void}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const unread=notifications.filter(note=>!note.read_at).length;
 const latest=[...notifications].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,5);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 return <div className="notification-popover" ref={root}><button type="button" ref={trigger} className={`icon-button${unread>0?' has-unread':''}`} aria-label={`Notifications, ${unread} unread`} aria-expanded={open} aria-controls="dashboard-notification-popup" onClick={()=>setOpen(value=>!value)}><Bell size={18}/>{unread>0&&<span className="notification-popover-count">{unread>99?'99+':unread}</span>}</button>{open&&<section id="dashboard-notification-popup" className="notification-popup" aria-label="Recent notifications"><header><div><h2>Notifications</h2><p>Latest 5 updates</p></div><div className="notification-popup-header-actions">{unread>0&&<button type="button" className="notification-popup-mark-read" disabled={busy} onClick={onMarkAllRead}>Mark all as read</button>}<button type="button" className="icon-button" aria-label="Close notifications" onClick={()=>{setOpen(false);trigger.current?.focus();}}><X size={18}/></button></div></header><div className="notification-popup-list">{latest.length?latest.map(note=><button type="button" key={note.id} className={`notification-popup-item${!note.read_at?' unread':''}`} disabled={busy} onClick={()=>{setOpen(false);onOpen(note);}}><span className="notification-popup-icon"><Bell size={18}/></span><span className="notification-popup-copy"><strong>{note.title}</strong><span>{note.message}</span><time dateTime={note.created_at}>{new Date(note.created_at).toLocaleString('en-PH',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time></span>{!note.read_at&&<span className="notification-popup-unread" aria-label="Unread"/>}</button>):<p className="notification-popup-empty">No notifications yet.</p>}</div><footer><button type="button" onClick={()=>{setOpen(false);onSeeAll();}}>See all notifications</button></footer></section>}</div>;
}
