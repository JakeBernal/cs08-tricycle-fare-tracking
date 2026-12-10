// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
// Directory evidence and school coverage: JesseZero2 | December 11, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateLocations, matchLocations, normalizeLocation, createLocationLoader, createLocationSelection } from '../public/js/local-locations.js';
import { initializeLocationAutocomplete } from '../public/js/location-autocomplete.js';
import { inputSnapshot } from '../public/js/fare-view.js';
const data = JSON.parse(fs.readFileSync(new URL('../public/data/lingayen-locations.json', import.meta.url),'utf8'));
const clone = () => structuredClone(data);
test('Reviewed local directory stays within 500 entries, preserves 32 barangays and has no coordinate data', () => {
    assert.equal(validateLocations(data).length,338);
    assert.equal(data.filter(place => place.category === 'Barangay').length,32);
    assert.ok(data.every(place => !('lat' in place) && !('lon' in place)));
    assert.equal(new Set(data.map(place => normalizeLocation(place.name))).size,data.length);
    assert.ok(data.every(place => place.municipality === 'Lingayen' && place.province === 'Pangasinan'));
    assert.equal(data.filter(place => /^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/.test(place.sourceUrl)).length,332);
    assert.equal(data.filter(place => place.sourceUrl.startsWith('https://psa.gov.ph/')).length,6);
    assert.deepEqual(data.filter(place => place.geocodingVerified).map(place => place.name).sort(),[
        'Balangobong','Lingayen Plaza','Pangasinan National High School','Pangasinan State University'
    ]);
});

test('OSM corrections retain familiar names as aliases and keep Balangobong scoped to Lingayen',()=>{
    const plaza=matchLocations(data,'Lingayen Town Plaza')[0];
    assert.equal(plaza.name,'Lingayen Plaza');
    assert.equal(plaza.searchQuery,'Lingayen Plaza, Lingayen, Pangasinan, Philippines');
    assert.equal(plaza.sourceUrl,'https://www.openstreetmap.org/way/132917613');
    assert.equal(matchLocations(data,'Balangobong')[0].searchQuery,'Balangobong, Lingayen, Pangasinan, Philippines');
    assert.equal(matchLocations(data,'Pangapisan North')[0].name,'Pangapisan Norte');
    assert.equal(matchLocations(data,'Sison Auditorium')[0].name,'Sison Aditorium');
    assert.equal(matchLocations(data,'Urduja Palace')[0].name,'Urduja House');
    assert.equal(matchLocations(data,'Epiphany of Our Lord Parish')[0].name,'Epiphany of the Lord Co-Cathedral');
});
test('Required fields, bounded strings, source metadata and malformed JSON are rejected', () => {
    for (const value of [null,{},[],Array(501).fill(data[0])]) assert.throws(() => validateLocations(value));
    for (const key of Object.keys(data[0])) {
        const bad=clone();delete bad[0][key];assert.throws(()=>validateLocations(bad),key);
    }
    for (const change of [{aliases:'bad'},{name:''},{searchQuery:'x'.repeat(201)},{sourceUrl:'javascript:alert(1)'},{sourceReviewedOn:'2026-02-30'},{geocodingVerified:'false'}]) {
        const bad=clone();Object.assign(bad[0],change);assert.throws(()=>validateLocations(bad));
    }
    assert.throws(()=>JSON.parse('[{"name":'));
});
test('Duplicate IDs and normalized search queries fail closed',()=>{
    const sameId=clone();sameId[1].id=sameId[0].id.toUpperCase();assert.throws(()=>validateLocations(sameId),/Duplicate/);
    const sameQuery=clone();sameQuery[1].searchQuery='  '+sameQuery[0].searchQuery.toUpperCase()+' ';assert.throws(()=>validateLocations(sameQuery),/Duplicate/);
});
test('Matching prioritizes exact names/aliases, then prefixes and substrings, with at most six results',()=>{
    assert.equal(matchLocations(data,'ALIWEKWEK')[0].name,'Aliwekwek');
    assert.equal(matchLocations(data,'Kapitolyo')[0].id,'lingayen-capitol');
    assert.equal(matchLocations(data,'Brgy. Aliwe')[0].name,'Aliwekwek');
    assert.equal(matchLocations(data,'Municipal Hall')[0].id,'lingayen-municipal-hall');
    assert.ok(matchLocations(data,'auditorium').some(place=>place.id==='lingayen-sison-auditorium'));
    const entries=[{...data[0],name:'Alpha Annex',aliases:[]},{...data[1],name:'Alpha',aliases:[]},{...data[2],name:'Other',aliases:['Alpha']}];
    assert.deepEqual(matchLocations(entries,'alpha').map(place=>place.name),['Alpha','Other','Alpha Annex']);
    assert.equal(matchLocations(data,'Lingayen').length,6);
});
test('Typos are bounded to longer queries and rank below exact matches',()=>{
    assert.equal(matchLocations(data,'Captiol')[0].id,'lingayen-capitol');
    assert.equal(matchLocations(data,'Aliwekwekx')[0].name,'Aliwekwek');
    assert.deepEqual(matchLocations([data[0]],'aliw'),[data[0]]);
    assert.deepEqual(matchLocations([data[0]],'aliwxxxx'),[]);
    assert.deepEqual(matchLocations([{...data[0],name:'Baay',aliases:[],searchQuery:'Baay'}],'baax'),[]);
    assert.deepEqual(matchLocations(data,'x'.repeat(49)),[]);
});
test('Empty, unlisted and outside-area text stays unmatched without changing the data',()=>{
    const before=JSON.stringify(data);
    for(const query of ['', ' ', 'a', 'zzzzzzzzzz', 'Manila outside local directory'])assert.deepEqual(matchLocations(data,query),[]);
    assert.equal(normalizeLocation('  Brgy. ALIWÉKWEK  '),'brgy aliwekwek');
    assert.equal(JSON.stringify(data),before);
});
test('One same-origin fetch is shared across calls, including after failure',async()=>{
    let calls=0;
    const load=createLocationLoader(async(path,options)=>{
        calls++;assert.equal(path,'/data/lingayen-locations.json');assert.equal(options.credentials,'same-origin');return Response.json(data);
    });
    const first=load();assert.equal(load(),first);await Promise.all([first,load()]);assert.equal(calls,1);
    for(const result of [{ok:false}, {ok:true,json:async()=>({})}, {ok:true,json:async()=>{throw new SyntaxError();}}]){
        let failures=0;
        const fail=createLocationLoader(async()=>{failures++;return result;});
        await assert.rejects(fail());await assert.rejects(fail());assert.equal(failures,1);
    }
});
test('Selection state provides the complete searchQuery and clears on invalidation',()=>{
    const state=createLocationSelection();assert.equal(state.select(data[0]),data[0].searchQuery);
    assert.equal(state.selected,data[0]);state.invalidate();assert.equal(state.selected,null);
});
class Element extends EventTarget {
    constructor(doc){super();this.doc=doc;this.children=[];this.attributes=new Map();this.classList={add(){}};this.value='';this.disabled=false;this.hidden=false;this.textContent='';}
    append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
    replaceChildren(){this.children=[];}
    contains(node){return node===this||this.children.some(child=>child.contains(node));}
    closest(){return this.parentElement;}
    setAttribute(k,v){this.attributes.set(k,v);}
    removeAttribute(k){this.attributes.delete(k);}
    getAttribute(k){return this.attributes.get(k);}
    focus(){if(this.doc.activeElement!==this){this.doc.activeElement=this;this.dispatchEvent(new Event('focus'));}}
    scrollIntoView(){}
    dispatchEvent(event){const result=super.dispatchEvent(event);if(event.bubbles&&this.parentElement)this.parentElement.dispatchEvent(event);return result;}
}
function component(load=async()=>data){
    const doc={activeElement:null,events:{},createElement(){return new Element(doc);},getElementById(){return status;},addEventListener(name,fn){(this.events[name]||=[]).push(fn);}};
    const status=new Element(doc),form=new Element(doc);form.elements={};
    for(const id of ['origin','destination']){
        const field=new Element(doc),input=new Element(doc);input.id=id;field.append(input);form.append(field);form.elements[id]=input;
    }
    form.elements.discount_type={value:'none'};
    const controller=initializeLocationAutocomplete(form,{load,doc});
    return {doc,status,form,...controller};
}
function key(input,value){const event=new Event('keydown',{cancelable:true});Object.assign(event,{key:value});input.dispatchEvent(event);return event;}
function type(input,text){input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));}

test('Mapped schools at each education level appear in autocomplete and select their full queries',async()=>{
    const ui=component();await ui.ready;
    const input=ui.form.elements.origin;input.focus();
    const schools=data.filter(place=>['Elementary School','High School','Integrated School','School','College','University'].includes(place.category));
    assert.equal(schools.length,43);
    for(const place of schools){
        type(input,place.name);
        const list=input.parentElement.children[1];
        assert.equal(list.hidden,false);
        assert.equal(list.children[0].children[0].textContent,place.name);
        key(input,'ArrowDown');key(input,'Enter');
        assert.equal(input.value,place.searchQuery);
    }
});
test('Combobox supports arrows, Enter, Escape, manual Enter, Tab and reset without changing API parameters',async()=>{
    let loads=0;const ui=component(async()=>{loads++;return data;});await ui.ready;
    const input=ui.form.elements.origin;input.focus();type(input,'capitol');
    assert.equal(input.getAttribute('role'),'combobox');assert.equal(input.getAttribute('aria-expanded'),'true');
    assert.equal(key(input,'ArrowDown').defaultPrevented,true);
    assert.match(input.getAttribute('aria-activedescendant'),/^origin-suggestion-/);
    let invalidations=0;ui.form.addEventListener('input',()=>invalidations++);
    assert.equal(key(input,'Enter').defaultPrevented,true);assert.equal(invalidations,1);
    assert.equal(input.value,data.find(place=>place.id==='lingayen-capitol').searchQuery);
    assert.equal(input.getAttribute('aria-expanded'),'false');assert.ok(ui.controls[0].selection.selected);
    const snapshot=inputSnapshot(ui.form);assert.equal(snapshot.origin,input.value);assert.deepEqual(Object.keys(snapshot),['origin','destination','discount_type']);
    type(input,'Manila');assert.equal(ui.controls[0].selection.selected,null);assert.equal(key(input,'Enter').defaultPrevented,false);
    type(input,'Lingayen');assert.equal(key(input,'Escape').defaultPrevented,true);assert.equal(input.getAttribute('aria-expanded'),'false');
    key(input,'ArrowUp');assert.ok(input.getAttribute('aria-activedescendant'));key(input,'Tab');assert.equal(input.getAttribute('aria-expanded'),'false');
    ui.form.dispatchEvent(new Event('reset'));assert.equal(ui.controls[0].selection.selected,null);assert.equal(input.getAttribute('aria-expanded'),'false');
    const destination=ui.form.elements.destination;destination.focus();type(destination,'Casa');assert.equal(destination.getAttribute('aria-expanded'),'true');assert.equal(loads,1);
});
test('Mouse/touch click selects safely; disabled inputs, editing and outside focus invalidate/dismiss correctly',async()=>{
    const ui=component();await ui.ready;
    const input=ui.form.elements.destination;input.focus();type(input,'Casa');
    const list=input.parentElement.children[1];
    assert.equal(list.getAttribute('role'),'listbox');
    const touch=new Event('pointerdown',{cancelable:true});Object.assign(touch,{pointerType:'touch',button:0});
    list.children[0].dispatchEvent(touch);assert.equal(touch.defaultPrevented,false);
    list.children[0].dispatchEvent(new Event('click'));
    assert.match(input.value,/Casa Real, Lingayen/);assert.ok(ui.controls[1].selection.selected);
    input.value='Unlisted place';input.dispatchEvent(new Event('change'));assert.equal(ui.controls[1].selection.selected,null);
    type(input,'Casa');input.disabled=true;list.children[0].dispatchEvent(new Event('click'));assert.equal(input.value,'Casa');
    input.disabled=false;type(input,'Casa');
    for(const listener of ui.doc.events.focusin)listener({target:new Element(ui.doc)});
    assert.equal(input.getAttribute('aria-expanded'),'false');
    type(input,'Casa');
    ui.form.dispatchEvent(new Event('reset'));assert.equal(input.getAttribute('aria-expanded'),'false');
});
test('Loader failure leaves both manual inputs editable and explicit submission untouched',async()=>{
    const ui=component(async()=>{throw new Error('private failure detail');});await ui.ready;
    assert.match(ui.status.textContent,/unavailable.*manually/);assert.doesNotMatch(ui.status.textContent,/private/);
    for(const input of Object.values(ui.form.elements).slice(0,2)){type(input,'Unlisted place');assert.equal(input.disabled,false);assert.equal(input.getAttribute('aria-expanded'),'false');assert.equal(key(input,'Enter').defaultPrevented,false);}
});
test('Suggestions use textContent and never treat directory text as HTML',async()=>{
    const ui=component(async()=>[{...data[0],name:'<img onerror=alert(1)>',aliases:['unsafe']}]);await ui.ready;
    const input=ui.form.elements.origin;input.focus();type(input,'unsafe');
    const label=input.parentElement.children[1].children[0].children[0];
    assert.equal(label.textContent,'<img onerror=alert(1)>');assert.equal(label.children.length,0);
});
test('Only local loader makes a request; no provider calls or automatic form submission exist',()=>{
    const ui=fs.readFileSync(new URL('../public/js/location-autocomplete.js',import.meta.url),'utf8');
    assert.doesNotMatch(ui,/fetch\(|apiRequest|requestSubmit|\.submit\(|\/api\//);
    const logic=fs.readFileSync(new URL('../public/js/local-locations.js',import.meta.url),'utf8');
    assert.doesNotMatch(logic,/nominatim\.openstreetmap|router\.project-osrm|\/api\//);
    const html=fs.readFileSync(new URL('../public/calculator.html',import.meta.url),'utf8');
    assert.match(html,/<label for="origin">Starting Point<\/label>/);
    assert.match(html,/Where are you coming from\?/);assert.match(html,/Where are you going\?/);
});
