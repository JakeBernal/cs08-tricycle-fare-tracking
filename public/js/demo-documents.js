// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import {el,button} from './passenger-ui.js';
export function sampleDocuments(config,{container,fileInput,typeInput,categoryInput}){
    const select=el('select'),label=el('label','Choose a fictional sample'),note=el('p','Samples use fictional names and have no legal validity. Never upload real identification.','field-help');
    const status=el('p',undefined,'field-help'),download=el('a','Download selected PNG','sample-download');
    let version=0,previousType,loading=false;
    label.append(select);download.download='';status.setAttribute('role','status');
    const use=button('Use selected sample',async()=>{
        if(loading)return;
        const sample=current(),requestVersion=version;if(!sample)return;
        loading=true;use.disabled=true;status.textContent='Loading fictional sample...';
        try{
            const response=await fetch(sample.url,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(15000)});
            if(!response.ok)throw new Error('The sample could not be downloaded. Please try again.');
            const blob=await response.blob();
            if(requestVersion!==version)return;
            if(blob.type!=='image/png'||blob.size>config.limits.maxBytes)throw new Error('The sample response is unavailable. Reload the page before retrying.');
            if(typeof DataTransfer!=='function')throw new Error('Download the selected PNG, then choose that saved file in the upload field.');
            const transfer=new DataTransfer();transfer.items.add(new File([blob],sample.id+'.png',{type:'image/png'}));fileInput.files=transfer.files;
            status.textContent='Selected '+sample.label+' for '+sample.persona+'. Accept the synthetic-image confirmation before submitting.';
        }catch(error){if(requestVersion===version)status.textContent=error.message;}
        finally{loading=false;use.disabled=!current();}
    });
    function current(){return config.sampleDocuments.find(sample=>sample.id===select.value&&sample.document_type===typeInput.value&&/^\/assets\/demo-documents\/[a-z_]+-(navy|purple|magenta)\.png$/.test(sample.url));}
    function selection(){version++;const sample=current();download.hidden=!sample;use.disabled=loading||!sample;if(sample)download.href=sample.url;else download.removeAttribute('href');status.textContent=sample?'Fictional name shown: '+sample.persona+'. Administrator review is still required.':'Choose a supporting document type first.';}
    function refresh(){
        const type=typeInput.value;if(previousType!==undefined&&previousType!==type)fileInput.value='';previousType=type;
        select.replaceChildren();
        for(const sample of config.sampleDocuments.filter(sample=>sample.document_type===type)){const option=el('option',sample.persona+' / '+sample.theme);option.value=sample.id;select.append(option);}
        selection();
    }
    select.addEventListener('change',selection);typeInput.addEventListener('change',refresh);categoryInput?.addEventListener('change',refresh);
    container.replaceChildren(el('h4','Fictional sample document library'),note,label,use,download,status);container.hidden=false;refresh();
    return {refresh};
}
