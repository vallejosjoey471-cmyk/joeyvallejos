export type DocumentRevisionReason={documentId:string;kind:string;fileName?:string;reason:string};
export function addDocumentRevisionReason(existing:DocumentRevisionReason[],document:{id:string;kind:string;file_name?:string},reason:string):DocumentRevisionReason[]{
 const text=reason.trim();
 if(!document.id||!document.kind)throw new Error('Select a document to revise.');
 if(text.length<5)throw new Error('Enter a revision reason with at least 5 characters.');
 const item={documentId:document.id,kind:document.kind,fileName:document.file_name,reason:text};
 const index=existing.findIndex(value=>value.documentId===document.id);
 return index<0?[...existing,item]:existing.map((value,i)=>i===index?item:value);
}
export function documentRevisionComments(reasons:DocumentRevisionReason[]):string{
 return reasons.map(item=>item.kind+(item.fileName?' ('+item.fileName+')':'')+': '+item.reason).join('\n\n');
}
