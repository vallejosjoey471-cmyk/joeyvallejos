type Row=Record<string,any>;
// A checklist item and all its uploaded copies share one document-kind row.
export function groupOfficeDocuments(records:Row[],files:Row[],expectedKinds:string[]=[]){
 const groups=new Map<string,{kind:string;records:Row[];files:Row[]}>();
 for(const kind of expectedKinds)groups.set(kind,{kind,records:[],files:[]});
 for(const record of records){const group=groups.get(record.kind)||{kind:record.kind,records:[] as Row[],files:[] as Row[]};group.records.push(record);groups.set(record.kind,group);}
 for(const file of files){const group=groups.get(file.kind)||{kind:file.kind,records:[] as Row[],files:[] as Row[]};group.files.push(file);groups.set(file.kind,group);}
 return Array.from(groups.values()).map(group=>({...group,verified:group.records.length>0&&group.records.every(record=>record.verified)}));
}
