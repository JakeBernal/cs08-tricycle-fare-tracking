// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleDocuments} from '../public/js/demo-documents.js';
import {apiRequest} from '../public/js/api.js';
import {publicDemoDocuments} from '../src/services/demoDocuments.js';
class Element{
    constructor(tag='div'){this.tag=tag;this.nodeType=1;this.children=[];this.events={};this.dataset={};this.value='';}
    append(...children){this.children.push(...children);if(this.tag==='select'&&!this.value)this.value=children[0]?.value||'';}
    replaceChildren(...children){this.children=[];if(this.tag==='select')this.value='';this.append(...children);}
    addEventListener(name,fn){this.events[name]=fn;}setAttribute(){}removeAttribute(name){delete this[name];}
    set innerHTML(value){throw new Error('Unsafe HTML');}
}
test('sample picker filters types, uses safe PNG bytes, supports downloads and discards stale choices',async()=>{
    const saved={document:globalThis.document,fetch:globalThis.fetch,DataTransfer:globalThis.DataTransfer};
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.DataTransfer=class{constructor(){this.files=[];this.items={add:file=>this.files.push(file)};}};
    const container=new Element(),fileInput=new Element('input'),typeInput=new Element('select');typeInput.value='school_id';
    const config={sampleDocuments:publicDemoDocuments,limits:{maxBytes:524288}};let resolve;
    globalThis.fetch=async()=>new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/png'}});
    try{
        sampleDocuments(config,{container,fileInput,typeInput});assert.equal(container.hidden,false);
        const select=container.children[2].children[0],use=container.children[3],download=container.children[4],status=container.children[5];
        assert.equal(select.children.length,3);assert.match(download.href,/school_id-/);await use.events.click();
        assert.equal(fileInput.files[0].type,'image/png');assert.deepEqual(new Uint8Array(await fileInput.files[0].arrayBuffer()),new Uint8Array([1,2,3]));assert.match(status.textContent,/Accept the synthetic-image confirmation/);
        typeInput.value='pwd_id';typeInput.events.change();assert.equal(fileInput.value,'');assert.equal(select.children.length,3);assert.match(download.href,/pwd_id-/);
        globalThis.fetch=()=>new Promise(done=>{resolve=done;});const loading=use.events.click();
        typeInput.value='senior_id';typeInput.events.change();fileInput.files=[];
        resolve(new Response(new Uint8Array([9]),{headers:{'Content-Type':'image/png'}}));await loading;assert.deepEqual(fileInput.files,[]);assert.match(download.href,/senior_id-/);
        delete globalThis.DataTransfer;globalThis.fetch=async()=>new Response(new Uint8Array([1]),{headers:{'Content-Type':'image/png'}});await use.events.click();assert.match(status.textContent,/Download.*choose that saved file/);
    }finally{for(const [key,value]of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
});
test('rate-limit errors display the existing retry interval without reducing protections',async()=>{
    const saved=globalThis.fetch;
    try{
        globalThis.fetch=async()=>Response.json({message:'Too many requests.'},{status:429,headers:{'Retry-After':'3599'}});
        await assert.rejects(apiRequest('/api/auth/register',{method:'POST',body:{}}),error=>error.status===429&&/60 minutes/.test(error.message));
    }finally{globalThis.fetch=saved;}
});
