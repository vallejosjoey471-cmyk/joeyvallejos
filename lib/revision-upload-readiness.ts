import {buildingRequirements,occupancyRequirements,additionalBuildingRequirements} from './permit-requirements';
import {documentCopyLimit} from './document-copy-limit';
type Row=Record<string,any>;
export function revisionUploadsComplete(revisions:Row[],documents:Row[],permitType?:string):boolean{
 const open=revisions.filter(item=>!item.resolved_at);if(!open.length)return false;
 const requirements=permitType==='Occupancy Permit'?occupancyRequirements:[...buildingRequirements,...additionalBuildingRequirements];
 return open.every(revision=>{const files=documents.filter(item=>item.revision_id===revision.id&&(!revision.created_at||String(item.created_at)>=String(revision.created_at)));const text=String(revision.instructions||'').toLowerCase();const named=requirements.filter(item=>item.kind&&text.includes(item.kind.toLowerCase())).map(item=>String(item.kind));const kinds=named.length?named:[...new Set(files.map(item=>String(item.kind)))];return kinds.length>0&&kinds.every(kind=>files.filter(item=>item.kind===kind).length===(documentCopyLimit(kind,permitType)||1));});
}
