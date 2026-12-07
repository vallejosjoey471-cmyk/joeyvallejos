import {createHmac,randomInt,randomUUID} from 'node:crypto';
export function otpHash(secret:string,value:string){return createHmac('sha256',secret).update(value).digest('hex');}
export function registrationBinding(secret:string,details:{first:string;middle:string;last:string;phone:string;username:string;password:string}){
 return otpHash(secret,JSON.stringify(details));
}
export function newRegistrationOtp(secret:string,phone:string){
 const id=randomUUID();const code=String(randomInt(0,1000000)).padStart(6,'0');
 return {id,code,hash:registrationCodeHash(secret,id,phone,code)};
}
export function registrationCodeHash(secret:string,id:string,phone:string,code:string){return otpHash(secret,JSON.stringify([id,phone,code]));}
