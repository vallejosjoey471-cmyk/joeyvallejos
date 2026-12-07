export function validateUsername(value:string,optional=false){
 if(/\s{2,}/.test(value))return 'Double spaces are not allowed in the username.';
 if(/([a-z])\1\1/i.test(value))return 'Three identical consecutive letters are not allowed in the username.';
 const identifier=value.trim();
 if(!identifier)return optional?'':'Please enter your username.';
 if(identifier.length>64)return 'Username must not exceed 64 characters.';
 if(!/^[a-zA-Z]/.test(identifier))return 'Start your username with letters.';
 const letters=identifier.match(/^[a-zA-Z]+/)![0];const remaining=identifier.slice(letters.length);
 if(!remaining)return 'Add a period (.) after the letters.';
 if(remaining[0]!=='.')return 'Use a period (.) immediately after the letters.';
 const numbers=remaining.slice(1);
 if(!numbers)return 'Add numbers after the period (.).';
 if(!/^[0-9]+$/.test(numbers))return 'Only numbers are allowed after the period (.).';
 return '';
}
