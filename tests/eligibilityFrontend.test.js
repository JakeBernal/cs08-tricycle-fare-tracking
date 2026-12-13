// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 13, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile}from'node:fs/promises';
import {validityEnd,phtInstant,validateUpload,renderApplication,documentPreview}from'../public/js/eligibility-ui.js';
import {apiRequest,SESSION_KEY}from'../public/js/api.js';
test('PHT dates have explicit exclusive boundaries and reject invalid calendar input',()=>{
    assert.equal(validityEnd('2026-12-13'),'2026-12-13T16:00:00.000Z');
    assert.equal(phtInstant('2026-12-13T08:00'),'2026-12-13T00:00:00.000Z');
    for(const date of ['2026-02-30','invalid','2026-13-01'])assert.throws(()=>validityEnd(date));
    assert.throws(()=>phtInstant('2026-02-30T08:00'));
});
test('Upload instructions enforce synthetic acknowledgement, type and configured bytes',()=>{
    const config={limits:{maxBytes:1000}};
    for(const [file,confirmed]of[[{type:'image/png',size:100},false],[null,true],[{type:'image/svg+xml',size:1},true],[{type:'image/jpeg',size:1001},true]])assert.throws(()=>validateUpload(file,config,confirmed));
    validateUpload({type:'image/png',size:100},config,true);
});
class Element{
    constructor(tag='div'){this.tag=tag;this.nodeType=1;this.children=[];this.events={};this.attrs={};this.open=false;this.textContent='';}
    append(...items){this.children.push(...items);}addEventListener(name,fn){this.events[name]=fn;}setAttribute(k,v){this.attrs[k]=v;}removeAttribute(k){delete this.attrs[k];}
    showModal(){this.open=true;}close(){this.open=false;this.events.close?.();}
    set src(value){this.attrs.src=value;}get src(){return this.attrs.src;}
    set innerHTML(value){throw new Error('Unsafe HTML');}
}
test('Decision reasons and history render as text with no reviewer identity or HTML interpretation',()=>{
    const previous=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
    try{const root=new Element();renderApplication(root,{application:{id:1,category:'student',status:'rejected',decision_reason:'<script>synthetic</script>'},events:[{event_type:'rejected',created_at:'2026-12-13T00:00:00Z',reason:'<img onerror=alert(1)>'}]});
        const text=node=>[node.textContent,...node.children.filter(child=>child?.nodeType).flatMap(text)].join(' ');assert.match(text(root),/<script>synthetic<\/script>/);assert.match(text(root),/<img onerror/);
    }finally{globalThis.document=previous;}
});
test('Raw uploads preserve Bearer and revision headers and never JSON/base64 encode documents',async()=>{
    const saved={fetch:globalThis.fetch,sessionStorage:globalThis.sessionStorage,window:globalThis.window};let request;
    globalThis.sessionStorage={getItem:key=>key===SESSION_KEY?JSON.stringify({token:'synthetic-token'}):null,removeItem(){}};
    globalThis.window={location:{replace(){}}};globalThis.fetch=async(path,options)=>{request={path,...options};return new Response(JSON.stringify({document:{id:1}}),{headers:{'Content-Type':'application/json'}});};
    try{const file=new File([new Uint8Array([1,2,3])],'synthetic.png',{type:'image/png'});
        await apiRequest('/api/eligibility/applications/1/documents',{method:'POST',authenticated:true,expectedRevision:3,documentUpload:{file,synthetic:true}});
        assert.equal(request.body,file);assert.equal(request.headers.Authorization,'Bearer synthetic-token');assert.equal(request.headers['If-Match'],'"3"');assert.equal(request.headers['X-Synthetic-Evidence'],'true');assert.equal(request.cache,'no-store');assert.equal(request.headers['Content-Type'],'image/png');
    }finally{Object.assign(globalThis,saved);}
});
test('Private preview fetches with authorization and revokes Blob URLs on close',async()=>{
    const saved={fetch:globalThis.fetch,document:globalThis.document,window:globalThis.window,sessionStorage:globalThis.sessionStorage};const originalCreate=URL.createObjectURL,originalRevoke=URL.revokeObjectURL;
    const dialog=new Element('dialog'),image=new Element('img'),caption=new Element(),close=new Element('button');const revoked=[];let options;
    dialog.querySelector=selector=>selector==='img'?image:selector==='[data-preview-caption]'?caption:close;
    globalThis.document={addEventListener(){}};globalThis.window={addEventListener(){},location:{replace(){}}};globalThis.sessionStorage={getItem:()=>JSON.stringify({token:'synthetic-token',user:{id:1,name:'Synthetic',email:'synthetic@synthetic.test',role:'passenger'}})};
    URL.createObjectURL=()=> 'blob:synthetic-private-preview';URL.revokeObjectURL=value=>revoked.push(value);
    globalThis.fetch=async(path,request)=>{options=request;return new Response(new Uint8Array([1,2]),{headers:{'Content-Type':'image/png'}});};
    try{const preview=documentPreview(dialog);await preview.open(1);assert.equal(image.src,'blob:synthetic-private-preview');assert.equal(options.headers.Authorization,'Bearer synthetic-token');assert.equal(options.cache,'no-store');dialog.close();assert.deepEqual(revoked,['blob:synthetic-private-preview']);assert.equal(image.src,undefined);}
    finally{Object.assign(globalThis,saved);URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;}
});
test('New UI modules preserve safe DOM construction and have no map/fare mutations',async()=>{
    for(const filename of ['eligibility.js','admin-eligibility.js','eligibility-ui.js']){
        const source=await readFile(new URL('../public/js/'+filename,import.meta.url),'utf8');assert.doesNotMatch(source,/innerHTML|insertAdjacentHTML|\/api\/fares|nominatim|osrm/i);
    }
    for(const filename of ['dashboard.html','admin.html']){const source=await readFile(new URL('../public/'+filename,import.meta.url),'utf8');assert.match(source,/aria-live="polite"/);assert.match(source,/type="file"|data-preview-caption/);assert.match(source,/Synthetic|synthetic/);}
});
