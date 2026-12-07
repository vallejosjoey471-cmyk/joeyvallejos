// Print a separate document so modal scrolling and dashboard content cannot clip the form.
export async function printPermitForm(source:HTMLElement,downloadFilename?:string){
 const frame=document.createElement('iframe');
 frame.title='Print application';
 frame.style.cssText='position:fixed;left:-10000px;top:0;width:1000px;height:1400px;border:0';
 document.body.append(frame);
 const doc=frame.contentDocument;
 if(!doc){frame.remove();throw new Error('Unable to prepare print preview.');}
 doc.open();doc.write('<!doctype html><html><head><title>Application form</title></head><body></body></html>');doc.close();
 const base=doc.createElement('base');base.href=document.baseURI;doc.head.append(base);
 const styles=Array.from(document.querySelectorAll('style,link[rel="stylesheet"]')).map(node=>{
  const copy=node.cloneNode(true) as HTMLElement;
  const ready=copy instanceof HTMLLinkElement?new Promise<void>((resolve,reject)=>{copy.onload=()=>resolve();copy.onerror=()=>reject(new Error('Print styles could not load.'));}):Promise.resolve();
  doc.head.append(copy);return ready;
 });
 const clone=source.cloneNode(true) as HTMLElement;
 const originals=source.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input,textarea');
 clone.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input,textarea').forEach((control,index)=>{
  const original=originals[index];control.value=original.value;
  if(control instanceof HTMLInputElement&&original instanceof HTMLInputElement)control.checked=original.checked;
 });
 clone.querySelectorAll('.uf-native-page[hidden],.uf-second-page[hidden]').forEach(node=>node.removeAttribute('hidden'));
 clone.querySelectorAll('.uf-page-navigation,.uf-form-actions,.oc-actions,.uf-toolbar,.oc-toolbar').forEach(node=>node.remove());
 doc.body.append(clone);
 const overrides=doc.createElement('style');
 overrides.textContent='html,body{margin:0!important;padding:0!important;background:white!important} .saved-permit{max-width:none!important;width:100%!important} .rn-scroll,.uf-fee-table-scroll{overflow:visible!important} .rn-sheet{min-width:0!important;width:100%!important} .uf-native-page{border:0;margin:0;padding:0;min-width:0} .uf-second-page{break-before:page!important} input:disabled,textarea:disabled{opacity:1!important;-webkit-text-fill-color:currentColor} @page{size:A4 portrait;margin:10mm}';
 doc.head.append(overrides);
 try{
  await Promise.all(styles);
  await Promise.all(Array.from(doc.images).map(img=>img.decode().catch(()=>{})));
  await doc.fonts.ready;
  if(downloadFilename){
   const [{default:html2canvas},{jsPDF}]=await Promise.all([import('html2canvas-pro'),import('jspdf')]);
   const style=doc.createElement('style');
   style.textContent='.uf-second-page>h2,.uf-page-note,.uf-second-page>a,.uf-saved-context,.oc-online-details{display:none!important}.uf-paper,.oc-paper{max-width:none!important;min-height:0!important;width:100%!important;margin:0!important;box-shadow:none!important}.rn-sheet{padding:12px!important}.uf-field input,.rn-fill-line input,.oc-field input{background:transparent!important;color:#111!important}.uf-native-page,.uf-second-page{display:block!important}';
   doc.head.append(style);
   const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
   const pages=Array.from(clone.querySelectorAll<HTMLElement>('.rn-sheet,.uf-second-page,.oc-paper'));
   if(!pages.length)throw new Error('No application pages to download.');
   for(let index=0;index<pages.length;index++){
    const canvas=await html2canvas(pages[index],{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false,windowWidth:1000,windowHeight:1400});
    const ratio=Math.min(190/canvas.width,277/canvas.height);
    const width=canvas.width*ratio,height=canvas.height*ratio;
    if(index)pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/png'),'PNG',(210-width)/2,10,width,height);
    canvas.width=0;canvas.height=0;
   }
   pdf.save(downloadFilename.replace(/[^a-zA-Z0-9._-]/g,'_')+'.pdf');
   frame.remove();return;
  }
  const win=frame.contentWindow;
  if(!win)throw new Error('Unable to open print preview.');
  win.addEventListener('afterprint',()=>frame.remove(),{once:true});
  win.focus();win.print();
 }catch(error){frame.remove();throw error;}
}