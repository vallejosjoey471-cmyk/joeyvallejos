export const adminReportNames=['Permit Application Summary','Building Permit Report','Occupancy Permit Report','Application Status Report','Monthly / Annual Report'] as const;
export type AdminReportName=typeof adminReportNames[number];
export function reportPermitType(report:string):string{return report==='Building Permit Report'?'Building Permit':report==='Occupancy Permit Report'?'Occupancy Permit':'';}
export function reportPeriodRange(period:string,annual=false){
 if(!(annual?/^\d{4}$/:/^\d{4}-\d{2}$/).test(period))return {from:'',to:''};
 const year=Number(period.slice(0,4));const month=annual?1:Number(period.slice(5,7));
 if(!Number.isInteger(year)||year<1||!Number.isInteger(month)||month<1||month>12)return {from:'',to:''};
 const from=annual?`${year}-01-01`:`${period}-01`;
 const to=annual?`${year}-12-31`:`${period}-${new Date(Date.UTC(year,month,0)).getUTCDate()}`;
 return {from,to};
}
