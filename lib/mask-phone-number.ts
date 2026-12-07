// Display only the country prefix and last four digits in SMS confirmation text.
export function maskPhoneNumber(phone:string):string{
 const digits=phone.replace(/\D/g,'');
 const prefix=digits.startsWith('63')&&digits.length===12?'+63':digits.startsWith('0')&&digits.length===11?'0':'';
 const hidden=Math.max(0,digits.length-prefix.replace(/\D/g,'').length-4);
 if(!hidden)return '*'.repeat(digits.length);
 return prefix+'*'.repeat(hidden)+digits.slice(-4);
}