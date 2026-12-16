// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 16, 2026
import {Router,json} from 'express';
import {authorize} from '../middleware/authorize.js';
import {createRateLimit} from '../middleware/rateLimit.js';
import {eligibilityConfig} from '../config/eligibility.js';
import {privateDocumentHeaders} from './eligibilityRoutes.js';
import {EligibilityError} from '../services/eligibilityPolicy.js';
import {DocumentError} from '../services/documentStorage.js';
import {FareReportError,requireReportId} from '../services/fareReportPolicy.js';
import {createFareReportService} from '../services/fareReportService.js';
import {logRuntimeError} from '../utils/runtimeError.js';

function revision(req){
    const match=/^"([1-9]\d*)"$/.exec(req.get('If-Match')||'');
    if(!match)throw new FareReportError('A quoted report revision is required in If-Match.',428);
    return requireReportId(match[1]);
}
export function createFareReportRouters({database,authenticate}){
    const config=eligibilityConfig(),service=createFareReportService(database,config);
    const writes=createRateLimit({limit:30,windowMs:60000,key:req=>req.user.id});
    const passenger=Router(),admin=Router();
    const ledger=config.staging?'schema_migrations_tidb_v1':'schema_migrations';
    async function ready(){
        if(!config.enabled||!config.syntheticOnly)throw new Error('Reports unavailable');
        const [[row]]=await database.execute(`SELECT version FROM ${ledger} WHERE version = 5 AND status = 'applied'`);
        if(row?.version!==5)throw new Error('Missing schema');
    }
    let cleanup,nextCleanup=0;
    function retain(){
        if(!cleanup&&Date.now()>=nextCleanup){
            cleanup=service.cleanup().then(()=>{nextCleanup=Date.now()+60000;}).finally(()=>{cleanup=null;});
        }
        return cleanup;
    }
    // Catch up after free-host sleep. Blob reads also check expiry inside the transaction.
    if(config.enabled)setInterval(()=>ready().then(retain).catch(error=>logRuntimeError(error)),60000).unref();
    for(const [router,role] of [[passenger,'passenger'],[admin,'admin']]){
        router.use(authenticate,authorize(role),async(req,res,next)=>{
            res.set('Cache-Control','private, no-store');
            await ready();await retain();next();
        });
        router.get('/',async(req,res)=>res.json(await service.list(req.user,req.query)));
        router.get('/:id',async(req,res)=>res.json(await service.detail(req.user,req.params.id)));
        router.get('/:id/evidence/:evidenceId',writes,async(req,res)=>{
            const image=await service.evidence(req.user,req.params.id,req.params.evidenceId);
            privateDocumentHeaders(res,image.mimeType);
            res.set('Content-Disposition','inline; filename="trip-note.'+(image.mimeType==='image/png'?'png':'jpg')+'"');
            res.send(image.bytes);
        });
    }
    passenger.post('/compare',writes,json(),async(req,res)=>res.json(await service.compare(req.user,req.body)));
    passenger.post('/',writes,json({limit:'800kb'}),async(req,res)=>{
        const report=await service.create(req.user,req.body,req.get('Idempotency-Key'));
        res.status(201).json({report,message:'Your fare report has been successfully submitted. You may track its status and view administrator feedback in My Reports.'});
    });
    passenger.post('/:id/withdraw',writes,async(req,res)=>{
        res.json({report:await service.transition(req.user,req.params.id,revision(req),'withdrawn')});
    });
    admin.post('/:id/review',writes,json(),async(req,res)=>{
        res.json({report:await service.transition(req.user,req.params.id,revision(req),req.body?.action,req.body?.feedback)});
    });
    function errors(error,req,res,next){
        if(res.headersSent||error.type?.startsWith('entity.'))return next(error);
        const known=error instanceof FareReportError||error instanceof DocumentError||error instanceof EligibilityError;
        const statusCode=known&&error.statusCode<500?error.statusCode:503;
        if(statusCode===503)logRuntimeError(error,{requestId:req.requestId});
        const message=statusCode===503?'Fare reports are temporarily unavailable. Refresh before retrying a submission or review.':error.message;
        res.status(statusCode).json({error:'Request Error',statusCode,message});
    }
    passenger.use(errors);admin.use(errors);
    return {passenger,admin};
}
