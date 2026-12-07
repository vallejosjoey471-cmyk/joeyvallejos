import type {Metadata} from 'next';
import {connection} from 'next/server';
import PublicTracking from '../../../components/public-tracking';
import {loadPublicTracking} from '../../../lib/public-tracking';
export const metadata:Metadata={title:'Track application | Magallanes',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function TrackingPage({params}:{params:Promise<{token:string}>}){
 await connection();
 const {token}=await params;
 const result=await loadPublicTracking(token);
 return <PublicTracking token={token} initialRecord={result.application} initialError={result.error} initialChecked={new Date().toISOString()}/>;
}
