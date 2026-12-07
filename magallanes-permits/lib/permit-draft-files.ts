type StoredFile={blob:Blob;name:string;type:string;lastModified:number};
type RecordEntry={ownerId:string;kind:string;files:StoredFile[]};
const databaseName='buildtrack-permit-draft-files';
function openDatabase():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(databaseName,1);
  request.onupgradeneeded=()=>{const store=request.result.createObjectStore('requirements',{keyPath:['ownerId','kind']});store.createIndex('ownerId','ownerId');};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error('Browser storage is unavailable.'));
 });
}
export async function loadRequirementFiles(ownerId:string):Promise<Record<string,File[]>>{
 const db=await openDatabase();
 try{return await new Promise((resolve,reject)=>{
  const transaction=db.transaction('requirements','readonly');
  const request=transaction.objectStore('requirements').index('ownerId').getAll(ownerId);
  transaction.oncomplete=()=>{const files:Record<string,File[]>={};for(const item of request.result as RecordEntry[])files[item.kind]=item.files.map(file=>new File([file.blob],file.name,{type:file.type,lastModified:file.lastModified}));resolve(files);};
  transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error||new Error('Draft image restore was interrupted.'));
 });}finally{db.close();}
}
export async function saveRequirementFiles(ownerId:string,kind:string,files:File[]):Promise<void>{
 if(!ownerId)throw new Error('Sign in before saving draft images.');
 const db=await openDatabase();
 try{await new Promise<void>((resolve,reject)=>{
  const transaction=db.transaction('requirements','readwrite');
  const store=transaction.objectStore('requirements');
  if(files.length)store.put({ownerId,kind,files:files.map(file=>({blob:file,name:file.name,type:file.type,lastModified:file.lastModified}))});else store.delete([ownerId,kind]);
  transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error||new Error('Unable to save draft images.'));
 });}finally{db.close();}
}