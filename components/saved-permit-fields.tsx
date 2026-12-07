'use client';
import {createContext,useContext} from 'react';

export type SavedApplication = Record<string, any>;
export const SavedPermitContext=createContext<SavedApplication|undefined>(undefined);
export function savedField(application:SavedApplication|undefined,name:string){
 const [group,key]=name.split('.');
 const value=application?.[group]?.[key];
 return value===null||value===undefined?'':String(value);
}
export function useSavedField(name:string,fallback?:string){
 const application=useContext(SavedPermitContext);
 return application?savedField(application,name):fallback;
}
export function savedChecked(application:SavedApplication|undefined,name:string,value:string){
 if(!application)return undefined;
 const saved=savedField(application,name);
 return saved.toLowerCase()===value.toLowerCase()||(value==='Yes'&&['true','1'].includes(saved));
}
