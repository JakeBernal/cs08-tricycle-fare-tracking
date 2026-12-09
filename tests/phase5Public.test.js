// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { rateRows, ratesError } from '../public/js/rates-data.js';
const settings = { id: 7, base_fare: 12.5, included_km: 1.25, rate_per_km: 2, minimum_fare: 10, student_discount: 20, senior_discount: 15, pwd_discount: 25 };
test('Active rates format every server field without calculating a fare', () => {
    const rows = rateRows({ settings });
    assert.equal(rows.length, 9);
    assert.equal(rows.find(([key]) => key === 'Student discount')[1], '20%');
    assert.equal(rows.find(([key]) => key === 'Included distance')[1], '1.25 km');
    assert.equal(rows[0][1], '7');
    assert.equal(rows.at(-1)[1], 'No discount');
});
test('Invalid or incomplete responses cannot display invented rates', () => {
    for (const data of [null, {}, { settings: {} }, { settings: {...settings, base_fare: null} }, { settings: {...settings, minimum_fare: -1} }, { settings: {...settings, pwd_discount: 101} }, { settings: {...settings, included_km: Infinity} }]) assert.throws(() => rateRows(data));
    assert.doesNotThrow(() => rateRows({ settings: Object.fromEntries(Object.keys(settings).map(key => [key, key === 'id' ? 1 : 0])) }));
});
test('Public error messages suppress internal server details', () => {
    assert.match(ratesError({status:404}), /No active/);
    assert.match(ratesError({status:429}), /Wait/);
    for (const status of [0,400,500,502,503,504]) assert.doesNotMatch(ratesError({status,message:'private database error'}), /private|database/);
});
test('All public local asset and navigation targets exist, including fragments', () => {
    for (const file of readdirSync('public').filter(name => name.endsWith('.html'))) {
        const source = readFileSync('public/'+file, 'utf8');
        for (const [,url] of source.matchAll(/(?:href|src)="(\/[^"]*|#[^"]+)"/g)) {
            const [pathname, fragment] = url.split('#');
            const path = pathname ? 'public'+pathname : 'public/'+file;
            assert.ok(existsSync(path), file+': '+url);
            if (fragment && path.endsWith('.html')) assert.ok(readFileSync(path,'utf8').includes('id="'+fragment+'"'), file+': '+url);
        }
        assert.match(source, /href="\/about.html"/);
        assert.match(source, /href="\/fare-rates.html"/);
        assert.match(source, /href="\/architecture.html"/);
        assert.doesNotMatch(source, /Phase [1-5]|Coming soon/i);
        // The course-required architecture legend describes planned deployment, not a dead feature control.
        if (file === 'architecture.html') assert.match(source, /Status and color legend/);
        else assert.doesNotMatch(source, />Planned</i);
    }
});
test('Rates UI handles loading, success, failure, retry and suppresses duplicate requests offline', async () => {
    class Element {
        constructor(){ this.children=[];this.hidden=false;this.disabled=false;this.textContent='';this.events={}; }
        setAttribute(){}
        append(...children){this.children.push(...children);}
        replaceChildren(){this.children=[];}
        addEventListener(name,callback){this.events[name]=callback;}
    }
    const elements = Object.fromEntries(['rates-status','active-rates','refresh-rates'].map(id=>[id,new Element()]));
    const oldDocument=globalThis.document,oldFetch=globalThis.fetch;
    let respond, calls=0;
    globalThis.document={getElementById:id=>elements[id],createElement:()=>new Element()};
    globalThis.fetch=async url=>{
        assert.equal(url,'/api/settings/fares');calls++;
        return new Promise(resolve=>{respond=resolve;});
    };
    const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
    try {
        await import('../public/js/fare-rates.js?offline-phase5');
        assert.equal(elements['refresh-rates'].disabled,true);
        elements['refresh-rates'].events.click();
        assert.equal(calls,1);
        respond({ok:true,status:200,json:async()=>({settings})}); await settle();
        assert.equal(elements['active-rates'].hidden,false);
        assert.equal(elements['active-rates'].children.length,9);
        assert.equal(elements['refresh-rates'].disabled,false);
        elements['refresh-rates'].events.click();
        assert.equal(elements['active-rates'].hidden,true);
        respond({ok:false,status:500,json:async()=>({message:'private database error'})}); await settle();
        assert.doesNotMatch(elements['rates-status'].textContent,/private|database/);
        assert.equal(elements['active-rates'].children.length,0);
        elements['refresh-rates'].events.click();
        respond({ok:false,status:404,json:async()=>({})}); await settle();
        assert.match(elements['rates-status'].textContent,/No active/);
        assert.equal(elements['refresh-rates'].disabled,false);
    } finally {globalThis.document=oldDocument;globalThis.fetch=oldFetch;}
});
