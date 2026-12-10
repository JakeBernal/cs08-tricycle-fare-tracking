// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js | JesseZero2 | December 9, 2026
// Offline API fixtures and tile stubs. Never load in the production calculator.

const fixture={fare_id:7,fare_setting_id:1,route:{origin:{name:'Offline origin',lat:16.02182,lon:120.23194},destination:{name:'Offline destination',lat:16.03,lon:120.24},distance_km:2,duration_minutes:6,route_geometry:{type:'LineString',coordinates:[[120.23194,16.02182],[120.235,16.025],[120.24,16.03]]}},fare:{distance_km:2,base_fare:18,additional_charge:7,subtotal:25,discount_amount:5,discounted_fare:20,minimum_fare:22,minimum_fare_applied:true,total_fare:22,discount_type:'student',discount_rate:20}};
window.mockCalls=[];window.mockDelay=20;window.mockError=0;window.mockSaveError=0;
window.fetch=async(path,options={})=>{
 window.mockCalls.push({path,body:options.body&&JSON.parse(options.body),headers:options.headers});
 if(path==='/api/map/config')return Response.json({tileUrl:'https://tiles.example.invalid/{z}/{x}/{y}.png',attributionUrl:'https://www.openstreetmap.org/copyright',attributionText:'OpenStreetMap contributors',center:[16.02182,120.23194],zoom:14,maxZoom:19});
 if(path==='/api/settings/fares')return Response.json({settings:{id:1}});
 if(!['/api/routes/calculate','/api/fares'].includes(path))throw new Error('Unexpected request: '+path);
 const status=path==='/api/fares'?window.mockSaveError:window.mockError;
 await new Promise(resolve=>setTimeout(resolve,window.mockDelay));
 if(status==='network')throw new Error('Offline mock network failure');
 if(status)return Response.json({message:'Offline test error '+status},{status});
 const data=structuredClone(fixture);
 if(path==='/api/fares'){data.fare.total_fare=24;data.fare.minimum_fare=24;data.fare_setting_id=2;}
 return Response.json(data,{status:path==='/api/fares'?201:200});
};
if(window.L){
 L.TileLayer.prototype.createTile=function(coords,done){const tile=document.createElement('div');tile.style.cssText='background:#e8ece4;border:1px solid #d7dfd4';setTimeout(()=>done(null,tile),0);return tile;};
 const original=L.tileLayer;L.tileLayer=(...args)=>{window.mockTiles=original(...args);return window.mockTiles;};
}
