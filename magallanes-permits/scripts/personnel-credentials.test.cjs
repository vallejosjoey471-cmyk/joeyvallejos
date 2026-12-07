const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const Module=require('node:module');

const source=fs.readFileSync('lib/personnel-credentials.ts','utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const loaded=new Module(__filename);
loaded._compile(compiled,__filename);
const generatePersonnelPassword=loaded.exports.generatePersonnelPassword;

const first=generatePersonnelPassword();
const second=generatePersonnelPassword();

assert.match(first,/^[A-Za-z0-9_-]{32}$/);
assert.match(second,/^[A-Za-z0-9_-]{32}$/);
assert.notEqual(first,second);
console.log('PASS: personnel passwords are generated as distinct, URL-safe 192-bit secrets.');
