export type ReviewingOffice='engineering'|'mpdc';
// Existing checklist categories are unchanged. Match SQL document_review_office.
export const zoningDocumentKinds=[
 'Barangay Clearance Certificate','Land Title','Tax Declaration or Deed of Sale',
 'Lot Sketch Plan','Notarized Contract of Lease or Affidavit of Consent',
 'Issued Locational Clearance',
] as const;
const zoningKinds=new Set<string>(zoningDocumentKinds.map(kind=>kind.toLowerCase()));
export function documentReviewOffice(kind:string):ReviewingOffice|null{
 const normalized=String(kind||'').trim().toLowerCase();
 if(!normalized||['permit','payment_proof'].includes(normalized))return null;
 return zoningKinds.has(normalized)?'mpdc':'engineering';
}
export function canViewDocumentKind(role:string,kind:string):boolean{
 if(role==='admin'||role==='client')return true;
 return (role==='engineering'||role==='mpdc')&&documentReviewOffice(kind)===role;
}
