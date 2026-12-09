
// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js
// Contributor: JesseZero2 | Date: December 9, 2026
import { verifySession, readSession, landingPage } from './auth.js';
import { numeric } from './passenger-data.js';
export const settingFields = [
    { key:'base_fare', label:'Base fare (PHP)', max:99999999.99, decimals:2 },
    { key:'included_km', label:'Included distance (km)', max:99999.999, decimals:3 },
    { key:'rate_per_km', label:'Additional rate per km (PHP)', max:99999999.99, decimals:2 },
    { key:'minimum_fare', label:'Minimum fare (PHP)', max:99999999.99, decimals:2 },
    { key:'student_discount', label:'Student discount (%)', max:100, decimals:2 },
    { key:'senior_discount', label:'Senior Citizen discount (%)', max:100, decimals:2 },
    { key:'pwd_discount', label:'PWD discount (%)', max:100, decimals:2 }
];
export function settingsBody(values) {
    const body={};
    for(const field of settingFields){
        const value=numeric(values[field.key]);
        if(value===null||value>field.max||Number(value.toFixed(field.decimals))!==value)
            throw new Error(field.label+' must be between 0 and '+field.max+' with at most '+field.decimals+' decimal places.');
        body[field.key]=value;
    }return body;
}
export function settingChanges(before,after) {
    return settingFields.filter(field=>Number(before[field.key])!==Number(after[field.key]));
}
export function normalizeSettings(value) {
    if(!Number.isSafeInteger(numeric(value?.id))||numeric(value.id)<1)throw new Error('The active fare settings response is incomplete.');
    return {...value,...settingsBody(value),id:Number(value.id)};
}
export function adminRecords(records,type='fares') {
    if(!Array.isArray(records)||records.length>100||records.some(item=>!item||!Number.isSafeInteger(numeric(item.id))||numeric(item.id)<1||
        !Number.isSafeInteger(numeric(item.user_id))||numeric(item.user_id)<1||typeof item.origin_name!=='string'||typeof item.destination_name!=='string'||
        numeric(item.distance_km)===null||(type==='fares'&&numeric(item.total_fare)===null)))throw new Error('The administrator record response is invalid. No records are displayed.');
    return records.map(item=>({...item,id:Number(item.id),user_id:Number(item.user_id),distance_km:Number(item.distance_km),...(type==='fares'?{total_fare:Number(item.total_fare)}:{})}));
}
export function registeredUsers(data) {
    if(!Array.isArray(data?.users)||data.users.some(user=>!Number.isSafeInteger(numeric(user?.id))||numeric(user.id)<1||
        typeof user.name!=='string'||typeof user.email!=='string'||!['passenger','admin'].includes(user.role)))throw new Error('Registered user records could not be read.');
    return data.users;
}
export function filterUsers(users,search='',role='') {
    const query=search.trim().toLocaleLowerCase();
    return users.filter(user=>(!role||user.role===role)&&(!query||[user.name,user.email,String(user.id)].some(value=>value.toLocaleLowerCase().includes(query))));
}
export function dashboardData(data) {
    const stats=data?.stats;
    if(!stats||!['totalUsers','passengers','administrators','totalCalculations'].every(key=>Number.isSafeInteger(numeric(stats[key])))||numeric(stats.totalEstimatedFare)===null)
        throw new Error('Administrator dashboard statistics could not be read.');
    if(!Array.isArray(data.activityLogs)||data.activityLogs.length>50||data.activityLogs.some(log=>!log||typeof log.action!=='string'||typeof log.description!=='string'))
        throw new Error('Administrator activity records could not be read.');
    if(!Array.isArray(data.fareRecords)||data.fareRecords.length>50||data.fareRecords.some(record=>!record||
        !Number.isSafeInteger(numeric(record.id))||numeric(record.id)<1||typeof record.passenger!=='string'||
        typeof record.origin_name!=='string'||typeof record.destination_name!=='string'||
        numeric(record.distance_km)===null||numeric(record.total_fare)===null))throw new Error('Recent fare records could not be read.');
    return {...data,stats:Object.fromEntries(Object.entries(stats).map(([key,value])=>[key,Number(value)]))};
}
export async function requireAdministrator() {
    const expectedId=readSession()?.user.id;
    const user=await verifySession();if(!user)return null;
    if(user.role!=='admin'){window.location.replace(landingPage(user.role));return null;}
    if(user.id!==expectedId)throw new Error('The verified administrator did not match this session. Please log in again.');
    window.dispatchEvent(new Event('session-updated'));return user;
}
