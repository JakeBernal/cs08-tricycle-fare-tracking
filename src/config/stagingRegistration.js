// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
import { EligibilityError } from '../services/eligibilityPolicy.js';
// Registration inputs and document safety are independent policies.
export function registrationPolicy(env=process.env){
    const mode=env.TRIKE_REGISTRATION_MODE || 'normal';
    if(!['normal','synthetic','closed'].includes(mode))throw new Error('Invalid TRIKE_REGISTRATION_MODE.');
    return {enabled:mode!=='closed'&&(mode!=='synthetic'||syntheticRegistrationEmails(env).length>0),syntheticOnly:mode==='synthetic'};
}
export function requireRegistration(input,env=process.env){
    const policy=registrationPolicy(env);
    if(!policy.enabled)throw new EligibilityError('New registrations are temporarily closed. Please try again later.',403);
    if(policy.syntheticOnly)requireSyntheticRegistration(input,env);
}
export function syntheticRegistrationEmails(env=process.env){
    const value=env.TRIKE_STAGING_REGISTRATION_EMAILS;
    if(!value)return [];
    const emails=value.split(',').map(email=>email.trim().toLowerCase());
    if(emails.length>50||emails.some(email=>!/^staging[0-9]+@synthetic\.test$/.test(email)))throw new Error('Registration requires an explicit synthetic email allowlist.');
    return [...new Set(emails)];
}
export function requireSyntheticRegistration({name,email,acknowledged},env=process.env){
    if(!syntheticRegistrationEmails(env).includes(email)||!/^Synthetic [a-z0-9 _.-]{1,80}$/i.test(name)||acknowledged!==true){
        throw new EligibilityError('Use an operator-approved staging email, a Synthetic test name and the synthetic-only acknowledgement.',403);
    }
}
