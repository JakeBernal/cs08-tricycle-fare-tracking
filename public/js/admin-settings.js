
// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { apiRequest } from './api.js';
import { setStatus } from './auth.js';
import { settingFields, settingsBody, settingChanges, normalizeSettings } from './admin-data.js';
import { el } from './passenger-ui.js';
import { recordError } from './passenger-data.js';
export function initializeSettings({ onUpdated, onDenied }) {
    const get=id=>document.getElementById(id);
    const form=get('settings-form'),fields=get('settings-fields'),status=get('settings-status'),dialog=get('settings-dialog');
    const reviewButton=get('review-settings'),confirm=get('confirm-settings'),cancel=get('cancel-settings'),reload=get('reload-settings');
    let active=null,review=null,loading=false,saving=false,mustReload=false;
    const settingsError=error=>error.status===404?'No current fare rates are available. Use Reload settings to retry.':recordError(error);
    function draft(){return settingsBody(Object.fromEntries(settingFields.map(field=>[field.key,form.elements[field.key].value])));}
    function dirty(){try{return !!active&&settingChanges(active,draft()).length>0;}catch{return !!active;}}
    function sync(){fields.disabled=!active||loading||saving;reviewButton.disabled=!active||loading||saving||mustReload;reload.disabled=loading||saving;confirm.disabled=saving||mustReload;cancel.disabled=saving;form.setAttribute('aria-busy',String(loading||saving));}
    function fill(settings){active=settings;for(const field of settingFields)form.elements[field.key].value=settings[field.key];get('active-version').textContent='Current DEMO fare rates · version #'+settings.id;mustReload=false;}
    async function read(){return normalizeSettings((await apiRequest('/api/settings/fares',{authenticated:true})).settings);}
    async function load(discard=false){
        if(loading||saving)return;
        if(dirty()&&!discard){setStatus(status,'Your unsaved edits were kept. Use Reload settings to discard them and load the current rates.','loading');return;}
        loading=true;sync();setStatus(status,'Loading current fare rates...','loading');
        try{fill(await read());setStatus(status,'Edit the DEMO rates, then review and confirm. Past estimates keep their saved amounts.','success');}
        catch(error){active=null;mustReload=true;get('active-version').textContent='Current fare rates unavailable';setStatus(status,settingsError(error));if(error.status===403)onDenied(error);}
        finally{loading=false;sync();}
    }
    reload.addEventListener('click',()=>{if(!dirty()||window.confirm('Discard these unsaved edits and reload the current fare rates?'))load(true);});
    form.addEventListener('submit',async event=>{
        event.preventDefault();if(!active||loading||saving||mustReload)return;
        let body;try{body=draft();}catch(error){setStatus(status,error.message);status.focus();return;}
        if(!settingChanges(active,body).length){setStatus(status,'No fare rates have changed.','loading');return;}
        loading=true;sync();setStatus(status,'Checking the current fare rates before review...','loading');
        try{
            const latest=await read();
            if(latest.id!==active.id||settingChanges(active,latest).length){mustReload=true;throw new Error('The current fare rates changed since you loaded them. Reload settings and review your edits again.');}
            review={id:latest.id,body};get('settings-review').replaceChildren();
            const dl=el('dl',undefined,'profile-details');
            for(const field of settingChanges(latest,body)){const row=el('div');row.append(el('dt',field.label),el('dd',latest[field.key]+' -> '+body[field.key]));dl.append(row);}
            get('settings-review').append(dl);get('settings-dialog-status').hidden=true;dialog.showModal();
        }catch(error){setStatus(status,settingsError(error));if(error.status===403)onDenied(error);}
        finally{loading=false;sync();}
    });
    cancel.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
    dialog.addEventListener('close',()=>{review=null;sync();if(!reviewButton.disabled)reviewButton.focus({preventScroll:true});});
    confirm.addEventListener('click',async()=>{
        if(!review||saving||mustReload)return;saving=true;sync();const request=review;
        setStatus(get('settings-dialog-status'),'Checking and saving the new fare rates...','loading');
        try{
            const latest=await read();
            if(latest.id!==request.id||settingChanges(active,latest).length)throw new Error('The current fare rates changed during review. Cancel, reload settings, and review again.');
            const data=await apiRequest('/api/settings/fares',{method:'PUT',body:request.body,authenticated:true,expectedSettingsVersion:request.id});
            fill(normalizeSettings(data.settings));saving=false;dialog.close();
            setStatus(status,'New fare rates saved (version #'+active.id+'). Past estimates keep the amounts they were saved with.','success');
            try{await onUpdated();}catch{setStatus(status,'Fare rates were saved, but dashboard data could not refresh. Use Refresh dashboard.','success');}
        }catch(error){
            mustReload=true;setStatus(get('settings-dialog-status'),settingsError(error)+' Cancel and reload settings before trying again. If the connection failed, the update may already have completed.');
            if(error.status===403)onDenied(error);
        }finally{saving=false;sync();}
    });
    sync();return {load,isSaving:()=>saving};
}
