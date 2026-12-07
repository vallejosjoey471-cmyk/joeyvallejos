type Application=Record<string,any>;
type Dependencies={submit:(id:string)=>Promise<unknown>;sessionUserId:()=>Promise<string|undefined>;isCurrentOwner:()=>boolean;isReceiptActive?:()=>boolean;load:(id:string,ownerId:string)=>Promise<Application>;onReceipt:(application:Application)=>void;onLoaded?:(application:Application)=>Promise<void>};
// Only the submit RPC determines success. Follow-up reads must never turn a saved
// submission into an apparent failure that encourages the client to submit twice.
export async function submitClientApplication(application:Application,ownerId:string,deps:Dependencies){
 if(!ownerId||application.applicant_id!==ownerId||!deps.isCurrentOwner()||await deps.sessionUserId()!==ownerId)throw new Error('Please sign in again before submitting this application.');
 await deps.submit(application.id);
 if(!deps.isCurrentOwner())return;
 try{if(await deps.sessionUserId()!==ownerId||!deps.isCurrentOwner())return;}catch{return;}
 deps.onReceipt({...application,status:'Submitted',tracking_token:undefined});
 try{
  const saved=await deps.load(application.id,ownerId);
  if(!deps.isCurrentOwner()||(deps.isReceiptActive&&!deps.isReceiptActive())||saved.id!==application.id||saved.applicant_id!==ownerId||saved.status==='Draft'||!saved.submitted_at)return;
  if(await deps.sessionUserId()!==ownerId||!deps.isCurrentOwner()||(deps.isReceiptActive&&!deps.isReceiptActive()))return;
  deps.onReceipt(saved);
  if(!deps.isReceiptActive||deps.isReceiptActive())await deps.onLoaded?.(saved);
 }catch{/* Submission already succeeded; the receipt offers a safe QR-only retry. */}
}
