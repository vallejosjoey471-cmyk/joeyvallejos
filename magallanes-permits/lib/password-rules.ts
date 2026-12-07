export const passwordRequirement='Use at least 8 characters with letters, a number and a special character.';
export function isStrongPassword(password:string){
 return password.length>=8&&/\p{L}/u.test(password)&&/[0-9]/.test(password)&&/[^\p{L}\p{N}\s]/u.test(password);
}
