// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
// Run explicitly with Node 22+ and Chrome. Fresh profile, in-memory SQL only.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import {portalHarness,closePortalPool} from '../helpers/portalHarness.js';

const f=await portalHarness({port:3003});
const password=randomBytes(20).toString('hex');
const profile=await mkdtemp(join(tmpdir(),'trike-reports-'));
const chrome=spawn(process.argv[2]||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
    {stdio:['ignore','ignore','pipe']});
let ws;
try{
    for(const account of f.state.users)account.password_hash=await bcrypt.hash(password,4);
    const endpoint=await new Promise((resolve,reject)=>{
        chrome.on('error',reject);
        chrome.stderr.on('data',data=>{const url=/DevTools listening on (ws:\/\/\S+)/.exec(String(data));if(url)resolve(url[1]);});
        setTimeout(()=>reject(new Error('Chrome did not start')),15000).unref();
    });
    ws=new WebSocket(endpoint);await once(ws,'open');
    let serial=0,sessionId;
    const pending=new Map(),errors=[];
    function send(method,params={}){
        return new Promise((resolve,reject)=>{
            const id=++serial;pending.set(id,{resolve,reject});
            ws.send(JSON.stringify({method,params,id,sessionId}));
        });
    }
    ws.onmessage=({data})=>{
        const msg=JSON.parse(data);
        if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text);
        if(msg.method==='Page.javascriptDialogOpening')send('Page.handleJavaScriptDialog',{accept:true});
        const call=pending.get(msg.id);
        if(call){pending.delete(msg.id);if(msg.error)call.reject(new Error(msg.error.message));else call.resolve(msg.result);}
    };
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
    await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['https://*']});
    const run=async expression=>{
        const answer=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
        if(answer.exceptionDetails)throw new Error(answer.exceptionDetails.text);
        return answer.result.value;
    };
    const wait=async(expression,label)=>{
        for(let i=0;i<150;i++){
            if(await run(`Boolean(${expression})`))return;
            await delay(80);
        }
        throw new Error('Timed out: '+label);
    };
    const visible=selector=>wait(`document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`,selector);
    const click=async selector=>{await visible(selector);await run(`document.querySelector(${JSON.stringify(selector)}).click()`);};
    const visit=async path=>{await send('Page.navigate',{url:f.base+path});await wait(`location.pathname==='${path}'&&document.readyState==='complete'`,path);};
    const login=async user=>{
        await visit('/login.html');
        await run(`document.querySelector('#email').value=${JSON.stringify(f.state.users.find(u=>u.id===user).email)};
            document.querySelector('#password').value=${JSON.stringify(password)};document.querySelector('#login-form').requestSubmit()`);
        await visible(user===101?'#account-content':'#admin-content');
    };
    async function layouts(label){
        for(const width of [360,390,768,1440]){
            await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
            await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
            const overflow=await run(`Array.from(document.querySelectorAll('body,main,.report-panel,.report-block,.report-results,.report-detail,.report-panel button,.report-panel select,.report-panel input:not([type=file])'))
                .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.id||n.className,n.scrollWidth,n.clientWidth])`);
            assert.deepEqual(overflow,[],label+' at '+width+'px: '+JSON.stringify(overflow));
            if(process.argv.includes('--screenshots')&&[390,1440].includes(width)){
                const {data}=await send('Page.captureScreenshot',{format:'png'});
                await writeFile(join(tmpdir(),`trike-${label.replaceAll(' ','-')}-${width}.png`),Buffer.from(data,'base64'));
            }
        }
        console.log('Layout passed:',label,'360/390/768/1440');
    }
    await send('Page.navigate',{url:f.base+'/reports.html'});await visible('#login-form');
    await login(101);
    await visit('/calculator.html');
    await run(`document.querySelector('#origin').value='Origin A';document.querySelector('#destination').value='Destination B'`);
    await click('#calculate');await click('#report-fare button');await visible('#save-status a');
    await click('#save-fare');await visible('#report-fare a');
    await visit('/history.html');await visible('#records-list a[href="/reports.html?fare=1"]');
    await layouts('Fare history');
    await click('#records-list button');await click('#detail-values a[href="/reports.html?fare=1"]');
    await visible('#report-form');await layouts('Report form');
    assert.equal(await run(`document.querySelector('#submit-report').disabled`),true);
    await run(`document.querySelector('#report-type').value='overcharging';
        document.querySelector('#incident-at').value='2026-01-01T15:25';
        document.querySelector('#incident-description').value='Fictional fare for review.';
        const amount=document.querySelector('#actual-fare');amount.value='43.09';amount.dispatchEvent(new Event('input'));amount.dispatchEvent(new Event('change'))`);
    await wait(`document.querySelector('#fare-difference').textContent.includes('6.32')`,'server comparison');
    await click('#attach-note');await click('#report-synthetic');await click('#report-declaration');await click('#submit-report');
    await visible('#report-message[data-state=success]');await visible('.report-results article');
    await layouts('My Reports');await click('.report-results button');await visible('.report-detail .button-danger');
    await layouts('Passenger detail');
    for(const id of [2,3]){
        f.state.fares.push({...f.state.fares[0],id});
        const result=await f.request('/api/reports',{user:101,method:'POST',body:{fare_id:id,report_type:'other',
            actual_fare:'34.40',incident_at:'2026-01-01T14:00',description:'Example trip note.',declaration_accepted:true}});
        assert.equal(result.status,201);
    }
    await click('.report-filters button[type=button]');await visible('.report-results article:nth-child(3)');
    await click('.report-results button');await click('.report-detail .button-danger');await visible('.report-withdrawn');
    await login(104);assert.equal(await run(`document.querySelectorAll('[data-admin-section]').length`),8);
    await click('[data-admin-section=reports]');await visible('.report-results tbody button');
    await layouts('Admin queue');
    const filter=async type=>{
        await run(`document.querySelector('#filter-report-type').value='${type}';document.querySelector('.report-filters').requestSubmit()`);
        await visible('.report-results tbody button');
    };
    await filter('overcharging');await click('.report-results tbody button');await visible('#report-feedback');
    await layouts('Admin review');await click('.report-detail > button');await wait(`document.querySelector('#admin-reports dialog img').naturalWidth>0`,'private preview');
    await click('#admin-reports [data-close-preview]');await click('.report-detail .record-actions button');
    await visible('.report-under_review');await click('.report-results tbody button');await visible('#report-feedback');
    await run(`document.querySelector('#report-feedback').value='Reviewed fictional charge.'`);
    await click('.report-detail .record-actions button');await visible('.report-resolved');
    await filter('other');await click('.report-results tbody tr:nth-child(2) button');await visible('#report-feedback');
    await click('.report-detail .button-danger');await visible('.report-detail .notice[data-state=error]');
    await run(`document.querySelector('#report-feedback').value='Missing fictional details.'`);
    await click('.report-detail .button-danger');await visible('.report-dismissed');
    await login(101);await click('a[data-passenger-reports]');await visible('.report-resolved');
    assert.ok(await run(`document.querySelector('.report-results').textContent.includes('Reviewed fictional charge.')`));
    assert.deepEqual(errors,[]);assert.deepEqual(f.state.reports.map(r=>r.status),['resolved','dismissed','withdrawn']);
    console.log('PASS: guest redirect, login, calculator, save, history, submission, evidence, withdrawal, filtering, review, resolution, dismissal and passenger feedback.');
}finally{
    ws?.close();const exit=once(chrome,'exit');if(chrome.kill())await exit;
    await f.close();await closePortalPool();
    await rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:150});
}
