export function documentSealScanLabel(status:string|undefined):string{
 switch(status){
  case 'found':return 'AI scan: seal or stamp possibly visible';
  case 'not_found':return 'AI scan: no seal or stamp detected';
  case 'unclear':return 'AI scan: unclear; office review needed';
  case 'not_configured':return 'AI scan unavailable; office review needed';
  case 'error':return 'AI scan failed; office review needed';
  default:return 'AI scan pending';
 }
}
