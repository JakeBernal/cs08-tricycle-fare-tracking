// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleDocuments} from '../public/js/demo-documents.js';
import {apiRequest} from '../public/js/api.js';
import {publicDemoDocuments} from '../src/services/demoDocuments.js';
import {documentTypes} from '../src/services/registrationEvidence.js';
class Element{
    constructor(tag='div'){this.tag=tag;this.nodeType=1;this.children=[];this.events={};this.dataset={};this.value='';}
    append(...children){this.children.push(...children);if(this.tag==='select'&&!this.value)this.value=children[0]?.value||'';}
    replaceChildren(...children){this.children=[];if(this.tag==='select')this.value='';this.append(...children);}
    addEventListener(name,fn){this.events[name]=fn;}setAttribute(){}removeAttribute(name){delete this[name];}
    set innerHTML(value){throw new Error('Unsafe HTML');}
    set value(value){this._value=value;if(this.tag==='input'&&value==='')this.files=[];}get value(){return this._value;}
}
test('sample picker filters types, uses safe PNG bytes, supports downloads and discards stale choices',async()=>{
    const saved={document:globalThis.document,fetch:globalThis.fetch,DataTransfer:globalThis.DataTransfer};
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.DataTransfer=class{constructor(){this.files=[];this.items={add:file=>this.files.push(file)};}};
    const container=new Element(),fileInput=new Element('input'),typeInput=new Element('select'),categoryInput=new Element('select');typeInput.value='school_id';categoryInput.value='student';
    const config={sampleDocuments:publicDemoDocuments,documentTypes,limits:{maxBytes:524288}};let resolve;
    globalThis.fetch=async()=>new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/png'}});
    try{
        sampleDocuments(config,{container,fileInput,typeInput,categoryInput});assert.equal(container.hidden,false);
        const select=container.children[2].children[0],use=container.children[3],download=container.children[4],status=container.children[5];
        assert.equal(select.children.length,3);assert.match(download.href,/school_id-/);await use.events.click();
        assert.equal(fileInput.files[0].type,'image/png');assert.deepEqual(new Uint8Array(await fileInput.files[0].arrayBuffer()),new Uint8Array([1,2,3]));assert.match(status.textContent,/Accept the synthetic-image confirmation/);
        categoryInput.value='pwd';typeInput.value='pwd_id';categoryInput.events.change();assert.equal(fileInput.value,'');assert.equal(select.children.length,3);assert.match(download.href,/pwd_id-/);
        globalThis.fetch=()=>new Promise(done=>{resolve=done;});const loading=use.events.click();
        categoryInput.value='senior';typeInput.value='senior_id';categoryInput.events.change();fileInput.files=[];
        resolve(new Response(new Uint8Array([9]),{headers:{'Content-Type':'image/png'}}));await loading;assert.deepEqual(fileInput.files,[]);assert.match(download.href,/senior_id-/);
        delete globalThis.DataTransfer;globalThis.fetch=async()=>new Response(new Uint8Array([1]),{headers:{'Content-Type':'image/png'}});await use.events.click();assert.match(status.textContent,/Download.*choose that saved file/);
    }finally{for(const [key,value]of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
});
test('all 18 samples synchronize type, clear incompatible files and preserve same-application choices in both picker contexts',async()=>{
    const saved={document:globalThis.document,fetch:globalThis.fetch,DataTransfer:globalThis.DataTransfer};
    globalThis.document={createElement:tag=>new Element(tag)};
    globalThis.DataTransfer=class{constructor(){this.files=[];this.items={add:file=>this.files.push(file)};}};
    globalThis.fetch=async()=>new Response(new Uint8Array([1]),{headers:{'Content-Type':'image/png'}});
    try{
        for(const mode of ['registration','resubmission']){
            const container=new Element(),fileInput=new Element('input'),typeInput=new Element('select'),categoryInput=new Element('select');
            categoryInput.value='regular';let appId=1;
            const picker=sampleDocuments({sampleDocuments:publicDemoDocuments,documentTypes,limits:{maxBytes:524288}},
                {container,fileInput,typeInput,...(mode==='registration'?{categoryInput}:{getCategory:()=>categoryInput.value,getContext:()=>appId+':'+categoryInput.value})});
            const select=container.children[2].children[0],use=container.children[3],attachment=container.children[6];
            assert.equal(select.children.length,0);assert.equal(use.disabled,true);
            const seen=new Set();
            for(const [category,types]of Object.entries(documentTypes))for(const type of Object.keys(types)){
                categoryInput.value=category;typeInput.value=type;picker.refresh();assert.deepEqual(fileInput.files,[]);
                assert.equal(select.children.length,3);
                for(const option of select.children){
                    const sample=publicDemoDocuments.find(item=>item.id===option.value);seen.add(sample.id);
                    assert.equal(sample.document_type,type);assert.ok(types[sample.document_type]);
                    select.value=sample.id;select.events.change();assert.deepEqual(fileInput.files,[]);
                    await use.events.click();assert.equal(typeInput.value,sample.document_type);assert.equal(fileInput.files[0].name,sample.id+'.png');
                    assert.match(attachment.textContent,new RegExp(sample.id+'\\.png'));assert.ok(attachment.textContent.includes(types[type]));
                    const attached=fileInput.files[0];picker.refresh();assert.equal(select.value,sample.id);assert.equal(fileInput.files[0],attached);
                }
            }
            assert.equal(seen.size,18);
            // A saved library download also sets its matching declared type.
            categoryInput.value='student';typeInput.value='school_id';picker.refresh();
            fileInput.files=[new File(['sample'],'school_registration-purple.png',{type:'image/png'})];fileInput.events.change();
            assert.equal(typeInput.value,'school_registration');assert.equal(select.value,'school_registration-purple');assert.equal(fileInput.files.length,1);
            typeInput.value='school_id';typeInput.events.change();assert.deepEqual(fileInput.files,[]);
            // Invalid category/type pairs never offer selectable sample options.
            categoryInput.value='pwd';picker.refresh();assert.equal(select.children.length,0);assert.equal(use.disabled,true);
            typeInput.value='pwd_id';picker.refresh();await use.events.click();
            if(mode==='resubmission'){appId++;picker.refresh();assert.deepEqual(fileInput.files,[]);}
            // Download names are a UX hint only; an incompatible category clears it.
            fileInput.files=[new File(['sample'],'school_id-navy.png',{type:'image/png'})];fileInput.events.change();assert.deepEqual(fileInput.files,[]);
            categoryInput.value='regular';picker.refresh();assert.equal(select.children.length,0);assert.deepEqual(fileInput.files,[]);
        }
    }finally{for(const [key,value]of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
});
test('rate-limit errors display the existing retry interval without reducing protections',async()=>{
    const saved=globalThis.fetch;
    try{
        globalThis.fetch=async()=>Response.json({message:'Too many requests.'},{status:429,headers:{'Retry-After':'3599'}});
        await assert.rejects(apiRequest('/api/auth/register',{method:'POST',body:{}}),error=>error.status===429&&/60 minutes/.test(error.message));
    }finally{globalThis.fetch=saved;}
});
