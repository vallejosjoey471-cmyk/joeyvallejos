export const imageUploadAccept='image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
export function uploadFormat(name:string,type:string,permit=false){
 const extension=name.toLowerCase().split('.').pop();
 if(permit&&extension==='pdf'&&type==='application/pdf')return {extension:'pdf',contentType:'application/pdf'};
 if(!permit){
  if(['jpg','jpeg'].includes(extension||'')&&type==='image/jpeg')return {extension:'jpg',contentType:'image/jpeg'};
  if(extension==='png'&&type==='image/png')return {extension:'png',contentType:'image/png'};
  if(extension==='webp'&&type==='image/webp')return {extension:'webp',contentType:'image/webp'};
 }
 throw new Error(permit?'Choose an official permit PDF.':'Choose a JPG, PNG or WebP picture. PDFs are not accepted for supporting documents.');
}
export function validateUploadBytes(bytes:Uint8Array,extension:string){
 const matches=(values:number[],offset=0)=>values.every((value,index)=>bytes[offset+index]===value);
 const valid=extension==='pdf'?matches([37,80,68,70,45]):extension==='jpg'?matches([255,216,255]):extension==='png'?matches([137,80,78,71,13,10,26,10]):extension==='webp'?matches([82,73,70,70])&&matches([87,69,66,80],8):false;
 if(!valid)throw new Error('The file contents do not match the selected file format.');
}
