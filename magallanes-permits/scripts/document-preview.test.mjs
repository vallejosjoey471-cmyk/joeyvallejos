import test from 'node:test';
import assert from 'node:assert/strict';
import {isImageDocumentUrl} from '../lib/document-preview.ts';
test('signed picture URLs use the centered image preview',()=>{for(const extension of ['jpg','jpeg','png','webp','PNG'])assert.equal(isImageDocumentUrl('https://storage.example/object/sign/bucket/app/document.'+extension+'?token=signed-token'),true);});
test('PDFs and other files retain the document viewer even when query parameters contain image names',()=>{assert.equal(isImageDocumentUrl('https://storage.example/document.pdf?name=picture.png'),false);assert.equal(isImageDocumentUrl('https://storage.example/document?type=image.png'),false);assert.equal(isImageDocumentUrl('https://storage.example/document.pdf'),false);});
test('unsupported and malformed URLs are handled safely',()=>{assert.equal(isImageDocumentUrl('http://['),false);assert.equal(isImageDocumentUrl('https://storage.example/document.svg'),false);});
