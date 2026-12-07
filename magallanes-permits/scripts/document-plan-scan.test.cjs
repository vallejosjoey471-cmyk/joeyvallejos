const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2020}}).outputText;
for(const ext of ['.tsx','.ts'])require.extensions[ext]=(mod,file)=>mod._compile(compile(file),file);
require.extensions['.css']=()=>{};
const file=path.resolve(__dirname,'../lib/document-seal-scan.ts');
const Module=require('node:module');
const scanModule=new Module(file,module);
scanModule.filename=file;scanModule.paths=module.paths;
scanModule._compile(compile(file),file);
const {scanDocumentForSeal}=scanModule.exports;
let db;
let uploadScan;
const routeFile=path.resolve(__dirname,'../app/api/documents/route.ts');
const route=new Module(routeFile,module);
route.filename=routeFile;route.paths=module.paths;
route.require=id=>id==='@/lib/server'?{serverSupabase:async()=>db}:id==='@/lib/document-seal-scan'?{scanDocumentForSeal:async()=>uploadScan}:id.startsWith('@/')?require(path.resolve(__dirname,'..',id.slice(2))):require(id);
route._compile(ts.transpileModule(fs.readFileSync(routeFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,routeFile);

async function uploadPlan(architecturalPlan){
 let stored=0;
 db={
  auth:{getUser:async()=>({data:{user:{id:'client'}}})},
  from:table=>table==='applications'?{select(){return this;},eq(){return this;},single:async()=>({data:{id:'00000000-0000-4000-8000-000000000001',status:'Draft',applicant_id:'client',project:{permit_type:'Building Permit'}}})}:{select(){return this;},eq(){return this;},is(){return this;},then(resolve){return Promise.resolve({count:0,error:null}).then(resolve);}},
  storage:{from:()=>({upload:async()=>{stored++;return {};},remove:async()=>({})})},
  rpc:async()=>({data:'version-id'})
 };
 uploadScan={status:'found',summary:'test scan',signature:'visible',seal:'visible',stamp:'visible',architecturalPlan};
 const form=new FormData();
 form.set('app_id','00000000-0000-4000-8000-000000000001');
 form.set('kind','Building Plans (Architectural/Civil)');
 form.set('file',new File([new Uint8Array([137,80,78,71,13,10,26,10])],'plan.png',{type:'image/png'}));
 const result=await route.exports.POST(new Request('https://example.test/api/documents',{method:'POST',headers:{origin:'https://example.test'},body:form}));
 return {status:result.status,body:await result.json(),stored};
}

const originalKey=process.env.OPENAI_API_KEY;
const originalFetch=global.fetch;
process.env.OPENAI_API_KEY='test-key';
function response(result){
 return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]})};
}

(async()=>{
 let requestBody;
 global.fetch=async(_url,options)=>{
  requestBody=JSON.parse(options.body);
  return response({signature:'visible',seal:'visible',stamp:'visible',architectural_plan:'architectural',summary:'Plan drawing detected.'});
 };
 let scan=await scanDocumentForSeal(new Uint8Array([1]),'image/png','Building Plans (Architectural/Civil)');
 assert.equal(scan.architecturalPlan,'architectural');
 assert.match(requestBody.input[0].content[0].text,/floor\/site plan, elevation, or section/);

 global.fetch=async()=>response({signature:'visible',seal:'visible',stamp:'visible',architectural_plan:'not_architectural'});
 scan=await scanDocumentForSeal(new Uint8Array([1]),'image/png','Building Plans (Architectural/Civil)');
 assert.equal(scan.architecturalPlan,'not_architectural');

 global.fetch=async()=>response({signature:'visible',seal:'visible',stamp:'visible',architectural_plan:'maybe'});
 scan=await scanDocumentForSeal(new Uint8Array([1]),'image/png','Building Plans (Architectural/Civil)');
 assert.equal(scan.architecturalPlan,'unclear');

 global.fetch=async()=>response({signature:'visible',seal:'visible',stamp:'visible',architectural_plan:'not_applicable'});
 scan=await scanDocumentForSeal(new Uint8Array([1]),'image/png','Electrical Diagram/Plans');
 assert.equal(scan.architecturalPlan,'not_applicable');

 let upload=await uploadPlan('not_architectural');
 assert.equal(upload.status,400);
 assert.match(upload.body.error,/does not appear to be an architectural or civil plan/);
 assert.equal(upload.stored,0);
 upload=await uploadPlan('unclear');
 assert.equal(upload.status,400);
 assert.match(upload.body.error,/could not confirm/);
 assert.equal(upload.stored,0);
 upload=await uploadPlan('architectural');
 assert.equal(upload.status,200);
 assert.equal(upload.stored,1);

 console.log('PASS: architectural-plan classification accepts clear plan drawings, rejects non-plans, fails closed when unclear, and blocks invalid uploads before storage.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
 if(originalKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=originalKey;
 global.fetch=originalFetch;
});
