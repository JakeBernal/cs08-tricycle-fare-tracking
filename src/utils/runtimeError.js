// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 14, 2026
// Never log raw errors: SQL messages can contain submitted values or private data.
const codes=new Set(['INVALID_PROVIDER_CONFIG','ER_WRONG_ARGUMENTS','ER_BAD_FIELD_ERROR','ER_NO_SUCH_TABLE','ER_TABLEACCESS_DENIED_ERROR','ER_DBACCESS_DENIED_ERROR','ER_ACCESS_DENIED_ERROR','ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT','ER_CON_COUNT_ERROR','ER_DUP_ENTRY','ECONNRESET','ECONNREFUSED','ETIMEDOUT','ENOTFOUND','PROTOCOL_CONNECTION_LOST']);
const kinds=new Set(['TypeError','ReferenceError','SyntaxError','RangeError']);
const operations=new Set([
    'api.request','eligibility.request','eligibility.gate','eligibility.retention','eligibility.recovery',
    'auth.account','auth.activation','fare.settings','fare.geocode','fare.route','fare.eligibility',
    'fare.calculate','fare.transaction','fare.save','fare.rollback','fare.activity'
]);
const sqlStates=new Set(['HY000','42000','42S02','42S22','40001','23000','08001','08004','08S01']);
export function logRuntimeError(error,{requestId,operation}={}){
    console.error(JSON.stringify({event:'runtime_error',operation:operations.has(operation)?operation:'api.request',
        request_id:typeof requestId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId)?requestId:null,
        kind:kinds.has(error?.name)?error.name:'Error',code:codes.has(error?.code)?error.code:'UNKNOWN',
        errno:Number.isInteger(error?.errno)&&error.errno>0&&error.errno<=65535?error.errno:null,
        sql_state:sqlStates.has(error?.sqlState)?error.sqlState:null}));
}
