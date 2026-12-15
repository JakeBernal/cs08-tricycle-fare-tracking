// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 15, 2026
import {el,button} from './passenger-ui.js';
export function sampleDocuments(config,{container,fileInput,typeInput,categoryInput,getCategory=()=>categoryInput?.value,getContext=getCategory}){
    const select=el('select'),label=el('label','Choose a fictional sample'),note=el('p','Samples use fictional names and have no legal validity. Never upload real identification.','field-help');
    const status=el('p',undefined,'field-help'),download=el('a','Download selected PNG','sample-download');
    const attachment=el('p',undefined,'field-help');attachment.setAttribute('role','status');
    let version=0,previousType,previousContext,loading=false;
    function allowed(sample){return Boolean(config.documentTypes?.[getCategory()]?.[sample.document_type]);}
    function describe(){const file=fileInput.files?.[0];attachment.textContent=file?'Selected document: '+file.name+' — '+(config.documentTypes?.[getCategory()]?.[typeInput.value]||typeInput.value)+'.':'No document attached.';}
    function clear(){fileInput.value='';describe();}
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
            typeInput.value=sample.document_type;
            const transfer=new DataTransfer();transfer.items.add(new File([blob],sample.id+'.png',{type:'image/png'}));fileInput.files=transfer.files;describe();
            status.textContent='Selected '+sample.label+' for '+sample.persona+'. Accept the synthetic-image confirmation before submitting.';
        }catch(error){if(requestVersion===version)status.textContent=error.message;}
        finally{loading=false;use.disabled=!current();}
    });
    function current(){return config.sampleDocuments.find(sample=>sample.id===select.value&&allowed(sample)&&sample.document_type===typeInput.value&&/^\/assets\/demo-documents\/[a-z_]+-(navy|purple|magenta)\.png$/.test(sample.url));}
    function selection(){version++;const sample=current();download.hidden=!sample;use.disabled=loading||!sample;if(sample)download.href=sample.url;else download.removeAttribute('href');status.textContent=sample?'Fictional name shown: '+sample.persona+'. Administrator review is still required.':'Choose a supporting document type first.';}
    function refresh(){
        const type=typeInput.value,context=getContext(),chosen=select.value;
        const changed=previousType!==type||previousContext!==context;
        if(previousType!==undefined&&changed)clear();previousType=type;previousContext=context;
        select.replaceChildren();
        for(const sample of config.sampleDocuments.filter(sample=>allowed(sample)&&sample.document_type===type)){const option=el('option',sample.label+' — '+sample.persona+' / '+sample.theme);option.value=sample.id;select.append(option);}
        if(!changed&&config.sampleDocuments.some(sample=>sample.id===chosen&&allowed(sample)&&sample.document_type===type))select.value=chosen;
        selection();describe();
    }
    select.addEventListener('change',()=>{clear();selection();});typeInput.addEventListener('change',refresh);categoryInput?.addEventListener('change',refresh);
    fileInput.addEventListener('change',()=>{
        // Recognize unchanged library download names for convenience only. The
        // server still validates image bytes and category; filenames prove nothing.
        version++;const file=fileInput.files?.[0],sample=config.sampleDocuments.find(item=>file?.name===item.id+'.png');
        if(sample&&allowed(sample)){typeInput.value=sample.document_type;previousType=typeInput.value;refresh();select.value=sample.id;selection();}
        else if(sample){clear();select.value='';selection();status.textContent='Choose a sample for the selected passenger category.';}
        describe();
    });
    container.replaceChildren(el('h4','Fictional sample document library'),note,label,use,download,status,attachment);container.hidden=false;refresh();
    return {refresh};
}
