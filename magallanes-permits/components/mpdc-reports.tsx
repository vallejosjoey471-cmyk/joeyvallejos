'use client';
import EngineeringReports from './engineering-reports';
type Row=Record<string,any>;
export default function MpdcReports({applications,evaluations,notifications}:{applications:Row[];evaluations:Row[];notifications:Row[]}){
 return <EngineeringReports applications={applications} evaluations={evaluations} notifications={notifications} office="mpdc"/>;
}
