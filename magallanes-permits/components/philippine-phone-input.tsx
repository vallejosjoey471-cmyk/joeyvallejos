'use client';
import { useState } from 'react';

function nationalNumber(value:string){
 const digits=value.replace(/\D/g,'');
 return (digits.startsWith('63')?digits.slice(2):digits.startsWith('0')?digits.slice(1):digits).slice(0,10);
}
export default function PhilippinePhoneInput({name,required=true,value=''}:{name:string;required?:boolean;value?:string}){
 const [number,setNumber]=useState(()=>nationalNumber(value));
 return <span className="phone-input"><span className="phone-prefix" title="Philippines country code">PH +63</span><input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="9XXXXXXXXX" required={required} pattern="9[0-9]{9}" title="Enter your 10-digit Philippine mobile number starting with 9" value={number} onChange={event=>setNumber(nationalNumber(event.target.value))}/><input type="hidden" name={name} value={number?`+63${number}`:''}/></span>;
}
