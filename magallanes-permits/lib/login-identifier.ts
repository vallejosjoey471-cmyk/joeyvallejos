// These public aliases resolve to existing Supabase Auth accounts.
// Supabase still verifies the password and enforces the account's permissions.
const staffEmails:Record<string,string>={
 'admin.123':'admin@magallanes.gov.ph',
 'engineering.123':'engineering@magallanes.gov.ph',
 'mpdc.123':'mpdc@magallanes.gov.ph',
};
export function resolveLoginIdentifier(value:string){
 const identifier=value.trim().toLowerCase();
 if(/^(?:\+63|0)?9\d{9}$/.test(identifier)){
  const national=identifier.startsWith('+63')?identifier.slice(3):identifier.startsWith('0')?identifier.slice(1):identifier;
  return `client.${national}@clients.magallanes.invalid`;
 }
 if(staffEmails[identifier])return staffEmails[identifier];
 if(/^[a-z]+\.[0-9]+$/.test(identifier))return `${identifier}@clients.magallanes.invalid`;
 return identifier;
}
