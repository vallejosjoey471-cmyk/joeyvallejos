// Staff display IDs are stored in protected Auth app metadata. Legacy IDs convert deterministically.
export function personnelId(id:string,metadata?:Record<string,unknown>){
 const stored=metadata?.personnel_id;
 if(typeof stored==='string'&&/^\d{4}-\d{4}$/.test(stored))return stored;
 const oldNumber=typeof stored==='string'&&/^MP-\d{9}$/.test(stored)?stored.slice(-8):null;
 const digits=oldNumber||(BigInt('0x'+id.replaceAll('-',''))%100000000n).toString().padStart(8,'0');
 return digits.slice(0,4)+'-'+digits.slice(4);
}
export function formatPersonnelIdInput(value:string){const digits=value.replace(/\D/g,'').slice(0,8);return digits.length>4?digits.slice(0,4)+'-'+digits.slice(4):digits;}
export function matchesPersonnelId(id:string,query:string){const digits=query.replaceAll('-','').trim();return !digits||(/^\d{1,8}$/.test(digits)&&id.replaceAll('-','').includes(digits));}
