// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// TIMESTAMP columns are read as UNIX_TIMESTAMP in SQL, independent of driver or
// session timezone. Eligibility DATETIME columns have an explicit UTC contract.
export function epochIso(value){
    if(value==null||value==='')return null;
    const seconds=Number(value);return Number.isFinite(seconds)&&Number.isFinite(new Date(seconds*1000).getTime())?new Date(seconds*1000).toISOString():null;
}
export function utcIso(value){
    if(value==null)return null;
    if(value instanceof Date)return Number.isFinite(value.getTime())?value.toISOString():null;
    if(typeof value!=='string')return null;
    const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?$/.test(value)?value.replace(' ','T')+'Z':value;
    if(!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(normalized))return null;
    const ms=Date.parse(normalized);return Number.isFinite(ms)?new Date(ms).toISOString():null;
}
export function timestampRecord(row){
    const {created_at_epoch,...safe}=row;
    return {...safe,created_at:created_at_epoch!=null?epochIso(created_at_epoch):utcIso(row.created_at)};
}
