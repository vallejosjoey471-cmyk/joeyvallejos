const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const ts=require('typescript');const vm=require('node:vm');
function setup(){
 const nodes=[];
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.style={};this.value='';this.isConnected=true;nodes.push(this);}
  append(...children){this.children.push(...children);}
  setAttribute(key,value){this.attributes[key]=value;}
  focus(){this.focused=true;}
  click(){this.onclick?.();}
  showModal(){this.open=true;}
  close(){this.open=false;}
  remove(){this.isConnected=false;}
  reportValidity(){return !this.required||this.value.length>0;}
 }
 const previous=new Element('button');const body=new Element('body');
 const exports={};const context={exports,HTMLElement:Element,document:{activeElement:previous,body,createElement:tag=>new Element(tag),createElementNS:(_namespace,tag)=>new Element(tag)},require:()=>({getSupabase:()=>{throw new Error('Unexpected authentication call');}})};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/admin-confirmation.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,context);
 return {nodes,previous,run:exports.adminPasswordHeaders};
}
test('action confirmation avoids a login form and accepts click or Enter without retaining the password',async()=>{
 for(const enter of [false,true]){
  const {nodes,previous,run}=setup();const pending=run();
  const input=nodes.find(node=>node.tag==='input');const dialog=nodes.find(node=>node.tag==='dialog');
  const confirm=nodes.find(node=>node.textContent==='Confirm');
  assert.equal(nodes.some(node=>node.tag==='form'),false);assert.equal(input.autocomplete,'off');assert.equal(input.name,undefined);
  confirm.onclick();assert.equal(dialog.open,true);
  input.value='example-secret';
  if(enter)input.onkeydown({key:'Enter',isComposing:false,preventDefault(){}});else confirm.onclick();
  const headers=await pending;assert.equal(headers['x-admin-password'],'example-secret');
  assert.equal(input.value,'');assert.equal(dialog.isConnected,false);assert.equal(previous.focused,true);
 }
});
test('cancel and Escape reject without authorizing and clear the password',async()=>{
 for(const escape of [false,true]){
  const {nodes,run}=setup();const pending=run();const input=nodes.find(node=>node.tag==='input');input.value='example-secret';
  if(escape)nodes.find(node=>node.tag==='dialog').oncancel({preventDefault(){}});else nodes.find(node=>node.textContent==='Cancel').onclick();
  await assert.rejects(pending,/Action cancelled/);assert.equal(input.value,'');
 }
});
