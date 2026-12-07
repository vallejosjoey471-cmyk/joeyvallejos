type ApplicationNumber={application_number?:string|null;reference_number?:string|null;project?:{permit_type?:string|null}|null};
export function displayApplicationNumber(application:ApplicationNumber):string{
 const number=String(application.application_number||application.reference_number||'').trim();
 if(!number||/^(BP|OP)-/i.test(number))return number;
 return `${application.project?.permit_type==='Occupancy Permit'?'OP':'BP'}-${number}`;
}