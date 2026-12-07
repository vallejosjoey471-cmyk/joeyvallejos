import {randomBytes} from 'node:crypto';

export function generatePersonnelPassword():string{
 return randomBytes(24).toString('base64url');
}
