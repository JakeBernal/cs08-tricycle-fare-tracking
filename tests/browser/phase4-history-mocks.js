// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js | JesseZero2 | December 9, 2026
// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js | JesseZero2 | December 9, 2026

// Offline fixtures only; all API responses and tile creation are mocked.
const scenario=document.documentElement.dataset.scenario||'normal';
window.mockCalls=[];window.mockDelay=20;window.mockDetailStatus=0;window.mockListStatus=0;window.mockDeleteStatus=0;
const user={id:7,name:'Offline Passenger',email:'offline@example.invalid',role:'passenger',created_at:'2026-10-01T00:00:00Z'};
const geometry={type:'LineString',coordinates:[[120.23194,16.02182],[120.235,16.025],[120.24,16.03]]};
window.mockFares=[{id:11,user_id:7,route_id:61,origin_name:'<img src=x onerror=alert(1)> North',destination_name:'Harbor',distance_km:1.234,total_fare:12.3,discount_type:'student',base_fare:'10.00',additional_charge:'4.00',subtotal:'14.00',discount_amount:'1.70',minimum_fare_applied:0,created_at:'2026-12-08T23:30:00Z'},
{id:12,user_id:7,route_id:62,origin_name:'Market',destination_name:'Airport',distance_km:2,total_fare:20,discount_type:'pwd',base_fare:'20.00',additional_charge:'0.00',subtotal:'20.00',discount_amount:'0.00',minimum_fare_applied:1,created_at:'2026-12-09T01:00:00Z'}];
window.mockRoutes=[...mockFares.map(f=>({id:f.route_id,user_id:7,origin_name:f.origin_name,destination_name:f.destination_name,distance_km:f.distance_km,duration_seconds:360,created_at:f.created_at,route_geometry:JSON.stringify(geometry)})),{id:63,user_id:7,origin_name:'Retained',destination_name:'Route',distance_km:3,created_at:'2026-12-01T00:00:00Z',route_geometry:null}];
if(scenario==='empty'){mockFares.length=0;mockRoutes.length=0;}
if(scenario==='unowned')mockFares[0].user_id=8;
if(scenario==='list-error')window.mockListStatus=503;
window.fetch=async(path,options={})=>{
 window.mockCalls.push({path,method:options.method||'GET',headers:options.headers});await new Promise(resolve=>setTimeout(resolve,window.mockDelay));
 if(path==='/api/users/7')return Response.json({user});
 if(path==='/api/fares'){if(mockListStatus)return Response.json({message:'Offline records unavailable'},{status:mockListStatus});return Response.json({total:mockFares.length,fares:mockFares});}
 if(path==='/api/routes')return Response.json({total:mockRoutes.length,routes:mockRoutes});
 const match=path.match(/^\/api\/fares\/(\d+)$/);
 if(match){const id=Number(match[1]);
  if(options.method==='DELETE'){if(mockDeleteStatus==='network')throw new Error('Offline network failure');mockFares=mockFares.filter(f=>f.id!==id);return Response.json({fare_id:id,message:'Deleted'});}
  if(mockDetailStatus)return Response.json({message:'Offline detail unavailable'},{status:mockDetailStatus});
  const fare=mockFares.find(f=>f.id===id);return fare?Response.json({fare}):Response.json({message:'Missing'},{status:404});
 }
 if(path==='/api/map/config')return Response.json({tileUrl:'https://tiles.example.invalid/{z}/{x}/{y}.png',attributionUrl:'https://www.openstreetmap.org/copyright',attributionText:'OpenStreetMap contributors',center:[16.02182,120.23194],zoom:14,maxZoom:19});
 throw new Error('Forbidden unexpected request: '+path);
};
if(window.L)L.TileLayer.prototype.createTile=function(coords,done){const tile=document.createElement('div');tile.style.cssText='background:#e8ece4;border:1px solid #d7dfd4';setTimeout(()=>done(null,tile),0);return tile;};

window.mockScrolls=[];window.mockResizes=0;
const actualMedia=window.matchMedia.bind(window);window.matchMedia=query=>query.includes('prefers-reduced-motion')?{matches:document.documentElement.dataset.reduced==='true'}:actualMedia(query);
const actualInto=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(options){window.mockScrolls.push(options);actualInto.call(this,{...options,behavior:'instant'});};
const actualMap=L.map;L.map=(...args)=>{const map=actualMap(...args);const invalidate=map.invalidateSize.bind(map);map.invalidateSize=(...options)=>{mockResizes++;return invalidate(...options);};return map;};
