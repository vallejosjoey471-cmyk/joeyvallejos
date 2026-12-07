export type Requirement={label:string;copies:string;kind?:string;optional?:boolean};
export const buildingRequirements:Requirement[]=[
 {label:'Building Plans (Architectural/Civil), signed and sealed',copies:'5 copies',kind:'Building Plans (Architectural/Civil)'},
 {label:'Electrical Diagram/Plans, signed and sealed',copies:'4 copies',kind:'Electrical Diagram/Plans'},
 {label:'Bill of Materials - Building, with estimate',copies:'5 copies',kind:'Bill of Materials - Building'},
 {label:'Bill of Materials - Electrical, with estimate',copies:'4 copies',kind:'Bill of Materials - Electrical'},
 {label:'Notarized Building Application Form',copies:'5 copies',kind:'Notarized Building Application Form'},
 {label:'Plumbing/Sanitary Plan, signed and sealed',copies:'4 copies',kind:'Plumbing/Sanitary Plan'},
 {label:'Barangay Clearance Certificate',copies:'1 copy',kind:'Barangay Clearance Certificate'},
 {label:'Long Brown Envelope',copies:'2 pieces'},
];
export const occupancyRequirements:Requirement[]=[
 {label:'Accomplished Prescribed Application Form',copies:'3 copies',kind:'Occupancy Permit Application Form'},
 {label:'Certificate of Completion, duly notarized',copies:'3 copies',kind:'Certificate of Completion'},
 {label:'Certificate of Final Electrical Inspection',copies:'3 copies',kind:'Certificate of Final Electrical Inspection'},
 {label:'Approved Building Plans',copies:'3 photocopies',kind:'Approved Building Plans/Drawings'},
 {label:'As-Built Plans - if there are changes in the approved building plans; signed and sealed over the printed names of duly licensed and registered professionals, and signed by the owner',copies:'3 sets - only when applicable',kind:'As-Built Plans',optional:true},
 {label:'Updated PRC ID and PTR of all involved professionals who signed and sealed the plans',copies:'3 photocopies',kind:'Professional PRC ID and PTR'},
 {label:'Approved Building and Ancillary Permits',copies:'3 photocopies',kind:'Approved Building Permit'},
 {label:'Issued Locational Clearance',copies:'3 photocopies',kind:'Issued Locational Clearance'},
 {label:'Pictures of the completed structure showing front, sides, and rear areas',copies:'3 photocopies',kind:'Completed Structure Pictures'},
 {label:'Fire Safety Inspection Certificate (FSIC) from the Bureau of Fire Protection (BFP)',copies:'Copy count not specified in the OBO checklist',kind:'Fire Safety Inspection Certificate (FSIC)'},
];
export const additionalBuildingRequirements:Requirement[]=[
 {label:'Structural Analysis, signed and sealed',copies:'For two-storey buildings and up',kind:'Structural Analysis'},
 {label:'Electrical Analysis, signed and sealed',copies:'For two-storey buildings and up',kind:'Electrical Analysis'},
 {label:'Land Title',copies:'2 copies - lot owner',kind:'Land Title'},
 {label:'Tax Declaration or Deed of Sale',copies:'2 copies - lot owner',kind:'Tax Declaration or Deed of Sale'},
 {label:'Lot Sketch Plan',copies:'2 copies - lot owner',kind:'Lot Sketch Plan'},
 {label:'Notarized Contract of Lease or Affidavit of Consent',copies:'2 copies - non-lot owner',kind:'Notarized Contract of Lease or Affidavit of Consent'},
];
export function supportingDocumentKinds(permitType?:string){
 const requirements=permitType==='Occupancy Permit'?occupancyRequirements:[...buildingRequirements,...additionalBuildingRequirements];
 return [...requirements.flatMap(item=>item.kind?[item.kind]:[]),'Other Supporting Documents'];
}
