import { apiRequest } from './api.js';
import { initializePasswords, setStatus } from './auth.js';
import { validityEnd,validateUpload } from './eligibility-ui.js';
import { sampleDocuments } from './demo-documents.js';
initializePasswords();
const form = document.getElementById('register-form');
const status = document.getElementById('form-status');
const category = form.elements.passenger_category, categoryHelp = document.getElementById('category-help');
const button = form.querySelector('[type="submit"]'), agreement = form.elements.declaration_accepted;
const agreementHelp = document.getElementById('registration-agreement-help');
let verificationConfig, processing = false, registered = false;
function syncSubmitButton() {
    button.disabled = !agreement.checked || processing || registered || verificationConfig?.registration?.enabled === false;
    button.textContent = processing ? 'Creating account...' : registered ? 'Account created' : 'Create account';
    agreementHelp.hidden = agreement.checked;
}
agreement.addEventListener('change', syncSubmitButton);
syncSubmitButton();
// Route ordinary programmatic submission through the same consent and native
// field validation as clicking the button. Server validation remains mandatory.
form.submit = () => { syncSubmitButton(); if (!button.disabled) form.requestSubmit(button); };
function categoryInstructions() {
    const special=category.value!=='regular',panel=document.getElementById('registration-evidence'),types=form.elements.document_type;
    panel.hidden=!special;types.replaceChildren();
    for(const [value,label]of Object.entries(verificationConfig?.documentTypes?.[category.value]||{})){const option=document.createElement('option');option.value=value;option.textContent=label;types.append(option);}
    types.required=special;document.getElementById('registration-document').required=special;document.getElementById('registration-synthetic').required=special;
    document.getElementById('registration-enrollment-field').hidden=category.value!=='student';document.getElementById('registration-enrollment').required=category.value==='student';
    categoryHelp.textContent = (category.value==='regular'?'Your account activates immediately. No supporting document is required.':(verificationConfig?.requirements[category.value] || '') + ' Your account has limited access until a designated reviewer approves your application. Use the fictional sample library or an original approved image; do not upload real identification.');
    syncSubmitButton();
}
category.addEventListener('change', categoryInstructions);
apiRequest('/api/eligibility/config').then(config => {
    verificationConfig = config; category.disabled = !config.enabled;
    const synthetic=config.registration?.syntheticOnly===true;
    document.getElementById('synthetic-registration').hidden=!synthetic;
    form.elements.synthetic_acknowledgement.required=synthetic;
    if(synthetic){form.elements.name.placeholder='Synthetic Passenger';form.elements.email.placeholder='Operator-approved staging email';}
    if(config.registration?.enabled===false)setStatus(status,'New registrations are temporarily closed. Please try again later.');
    categoryInstructions(); if (!config.enabled) categoryHelp.textContent = config.message + ' Register as Regular; you can apply later when verification is enabled.';
    if(config.sampleDocuments?.length)sampleDocuments(config,{container:document.getElementById('registration-samples'),fileInput:document.getElementById('registration-document'),typeInput:form.elements.document_type,categoryInput:category});
}).catch(() => { categoryHelp.textContent = 'Category verification is unavailable. Regular registration remains available.'; });
form.addEventListener('submit', async event => {
    event.preventDefault();
    syncSubmitButton();
    if (processing || registered || verificationConfig?.registration?.enabled === false) return;
    if (!agreement.checked) { setStatus(status,'Read and accept the Declaration and Agreement.'); return; }
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim().toLowerCase();
    const password = form.elements.password.value;
    const passenger_category = category.disabled ? 'regular' : category.value;
    let message, field;
    if (!name || name.length > 100 || /[\x00-\x1f\x7f]/.test(name)) { message = 'Enter your name using up to 100 characters without control characters.'; field = 'name'; }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) { message = 'Enter a valid email address of up to 150 characters.'; field = 'email'; }
    else if (password.length < 8 || new TextEncoder().encode(password).length > 72) { message = 'Password must have at least 8 characters and no more than 72 UTF-8 bytes.'; field = 'password'; }
    else if (password !== form.elements['confirm-password'].value) { message = 'The passwords do not match.'; field = 'confirm-password'; }
    if (message) { setStatus(status, message); form.elements[field].focus(); return; }
    processing = true; syncSubmitButton(); form.setAttribute('aria-busy', 'true');
    try {
        let evidence;
        if(passenger_category!=='regular'){
            const fileInput=document.getElementById('registration-document'),file=fileInput.files[0],documentType=form.elements.document_type.value;validateUpload(file,verificationConfig,document.getElementById('registration-synthetic').checked);
            const enrollmentDate=passenger_category==='student'?document.getElementById('registration-enrollment').value:undefined;
            if(passenger_category==='student'){
                try{validityEnd(enrollmentDate);}catch{throw new Error('Enter a valid enrollment end date in YYYY-MM-DD format.');}
            }
            const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(new Error('The image could not be read. Choose it again.'));reader.readAsDataURL(file);});
            if(category.value!==passenger_category||form.elements.document_type.value!==documentType||fileInput.files[0]!==file)throw new Error('Your supporting document selection changed. Review it and create your account again.');
            evidence={document_type:documentType,mime_type:file.type,filename:file.name,data,synthetic:true,enrollment_ends_at:enrollmentDate};
        }
        // Consent may have been withdrawn while FileReader was processing.
        if (!agreement.checked) { setStatus(status,'Read and accept the Declaration and Agreement.'); return; }
        if (verificationConfig?.registration?.enabled === false) { setStatus(status,'New registrations are temporarily closed. Please try again later.'); return; }
        setStatus(status, 'Creating your passenger account...', 'loading');
        const result=await apiRequest('/api/auth/register', { method: 'POST', timeoutMs:30000,body: { name, email, password, passenger_category,evidence,declaration_accepted:true,synthetic_acknowledgement:form.elements.synthetic_acknowledgement.checked } });
        registered = true;
        form.reset(); setStatus(status, 'Account created. Taking you to login...', 'success'); window.location.replace('/login.html?registered=1'+(result.activation?.status==='pending_verification'?'&verification=required':''));
    } catch (error) { setStatus(status, error.message); status.focus(); }
    finally { processing = false; form.removeAttribute('aria-busy'); syncSubmitButton(); }
});
