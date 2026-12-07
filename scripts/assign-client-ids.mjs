import {createClient} from '@supabase/supabase-js';
import {randomInt} from 'node:crypto';
const admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_AUTH_ADMIN_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const clients=[];for(let offset=0;;offset+=1000){const result=await admin.from('profiles').select('id').eq('role','client').order('id').range(offset,offset+999);if(result.error)throw result.error;clients.push(...result.data);if(result.data.length<1000)break;}
const users=new Map();const used=new Set();
for(let page=1;;page++){const result=await admin.auth.admin.listUsers({page,perPage:1000});if(result.error)throw result.error;for(const user of result.data.users){users.set(user.id,user);if(user.app_metadata?.client_id){if(used.has(user.app_metadata.client_id))throw Error('Duplicate existing client ID; resolve before assigning.');used.add(user.app_metadata.client_id);}}if(result.data.users.length<1000)break;}
let assigned=0;for(const client of clients){const user=users.get(client.id);if(!user)throw Error('Client account not found.');if(user.app_metadata?.client_id)continue;let clientId;do{const digits=String(randomInt(10000000,100000000));clientId=digits.slice(0,4)+'-'+digits.slice(4);}while(used.has(clientId));const result=await admin.auth.admin.updateUserById(user.id,{app_metadata:{...user.app_metadata,client_id:clientId}});if(result.error)throw result.error;used.add(clientId);assigned++;}
console.log('Client IDs assigned: '+assigned+'. Existing clients: '+clients.length+'.');
