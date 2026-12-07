import {buildingRequirements,occupancyRequirements,additionalBuildingRequirements} from './permit-requirements';

export function documentCopyLimit(kind:string,permitType?:string):number|null{
 const requirements=permitType==='Occupancy Permit'?occupancyRequirements:permitType==='Building Permit'?[...buildingRequirements,...additionalBuildingRequirements]:[...buildingRequirements,...additionalBuildingRequirements,...occupancyRequirements];
 const requirement=requirements.find(item=>item.kind===kind);
 return requirement?(Number(requirement.copies.match(/^\d+/)?.[0])||1):null;
}
export function assertDocumentCopyLimit(kind:string,count:number,permitType?:string){
 const limit=documentCopyLimit(kind,permitType);
 if(limit!==null&&count>limit)throw new Error(`${kind}: maximum ${limit} picture${limit===1?'':'s'} allowed. Remove an image before choosing another.`);
}
export function mergeRequirementFiles(existing:File[],selected:File[],maxFiles:number):File[]{
 const combined=[...new Set([...existing,...selected])];
 if(combined.length>maxFiles)throw new Error(`Maximum ${maxFiles} picture${maxFiles===1?'':'s'} allowed. Choose only the remaining ${Math.max(0,maxFiles-existing.length)} picture${maxFiles-existing.length===1?'':'s'}.`);
 return combined;
}
