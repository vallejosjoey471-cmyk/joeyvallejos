import type {ReactNode} from 'react';
const feeGroups=[
 {title:'FOR ZONING (ZONING ADMINISTRATOR):',items:['LOCATIONAL / ZONING OF LAND']},
 {title:'FOR BUILDING / STRUCTURE (OBO):',items:['FILING FEE','LINE AND GRADE (Geodetic)','FENCING','ARCHITECTURAL','CIVIL / STRUCTURAL','ELECTRICAL','MECHANICAL','SANITARY','PLUMBING','ELECTRONICS','INTERIOR','SURCHARGES','PENALTIES']},
 {title:'FOR FIRE SAFETY (BFP):',items:['FIRE CODE CONSTRUCTION TAX','HOTWORKS']},
];

export default function BuildingPermitPageTwo({ownerSignature}:{ownerSignature?:ReactNode}={}){
 return <div className="uf-page-two-content">
  <p className="uf-assessment-title">BOX 6 (TO BE ACCOMPLISHED BY THE PROCESSING AND EVALUATION DIVISION)</p>
  <div className="uf-fee-table-scroll"><table className="uf-fee-table" aria-label="Office assessment of fees"><thead><tr><th scope="col">ASSESSED FEES</th><th scope="col">ACCOUNT</th><th scope="col">BASIS OF<br/>ASSESSMENT</th><th scope="col">AMOUNT<br/>DUE</th><th scope="col">ASSESSED BY</th></tr></thead><tbody>{feeGroups.map(group=><FeeGroup key={group.title} {...group}/>)}<tr className="uf-fees-total"><th scope="row" colSpan={2}>TOTAL</th><td/><td/><td/></tr></tbody></table></div>
  <section className="uf-terms"><h3>TERMS AND CONDITIONS:</h3><ol><li>The Owner/Applicant shall accomplish the prescribed Application Form, with the assistance of the concerned design professionals and/or the Architect/Civil Engineer, hired/commissioned by him/her as full-time inspector/supervisor of the construction works, by filling up the necessary data / information required thereat.</li><li>The fully accomplished prescribed Application Form, duly notarized, shall be submitted to the concerned Office of the Building Official, accompanied by the various applicable ancillary and accessory permits, plans and specifications signed and sealed by the corresponding design professionals who shall be responsible for the comprehensive and correctness of the plans in compliance to the National Building Code of the Philippines (PD 1096), its Revised IRR and all applicable referral codes and professional regulatory laws, together with the other documentary requirements pursuant to Section 302 of PD 1096 and its Revised IRR.</li></ol></section>
  <p className="uf-privacy-statement">I have read this form, understood its contents and consent to the processing of my personal data. I understand that my consent does not preclude the existence of other criteria for lawful processing of personal data, and does not waive any of my rights under the Data Privacy Act of 2012 and other applicable laws.</p>
  <div className="uf-owner-signature">{ownerSignature||<span/>}<p>SIGNATURE OVER PRINTED NAME OF OWNER/APPLICANT</p></div>
 </div>;
}
function FeeGroup({title,items}:{title:string;items:string[]}){
 return <>{<tr className="uf-fee-group"><th scope="row">{title}</th><td/><td/><td/><td/></tr>}{items.map(item=><tr key={item}><th scope="row"><span className="uf-empty-checkbox" aria-hidden="true"/>{item}</th><td/><td/><td/><td/></tr>)}</>;
}
