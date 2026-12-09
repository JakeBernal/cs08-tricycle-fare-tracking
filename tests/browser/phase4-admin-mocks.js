// CS-08 Tricycle Fare Tracking System | ELEC 3 - Node.js | JesseZero2 | December 9, 2026

// CS-08 | ELEC 3 - Node.js | JesseZero2 | December 9, 2026 - Offline fixtures only.
window.mockCalls=[];window.mockPutError=0;window.mockDelay=15;window.mockConfirmations=0;
window.confirm=()=>{mockConfirmations++;return true;};
const scenario=document.documentElement.dataset.scenario||'normal';
const user={id:9,name:'Offline Administrator',email:'admin@example.invalid',role:'admin',created_at:'2026-10-01T00:00:00Z'};
window.mockSettings={id:3,base_fare:12,included_km:1.5,rate_per_km:5,minimum_fare:12,student_discount:20,senior_discount:20,pwd_discount:20};
window.mockUsers=[user,{id:7,name:'North <img src=x onerror=alert(1)>',email:'north@example.invalid',role:'passenger',created_at:'2026-11-01T00:00:00Z'},{id:8,name:'South',email:'south@example.invalid',role:'passenger',created_at:'2026-11-02T00:00:00Z'}];
window.mockFares=[{id:11,user_id:7,route_id:61,fare_setting_id:2,origin_name:'North',destination_name:'Harbor',distance_km:1.234,total_fare:12.3,discount_type:'student',base_fare:'10.00',additional_charge:'4.00',subtotal:'14.00',discount_amount:'1.70',minimum_fare_applied:0,created_at:'2026-12-08T23:30:00Z'},
{id:12,user_id:8,route_id:62,fare_setting_id:2,origin_name:'Market',destination_name:'Airport',distance_km:2,total_fare:20,discount_type:'pwd',base_fare:'20.00',additional_charge:'0.00',subtotal:'20.00',discount_amount:'0.00',minimum_fare_applied:1,created_at:'2026-12-09T01:00:00Z'}];
const geometry={type:'LineString',coordinates:[[120.23194,16.02182],[120.235,16.025],[120.24,16.03]]};
window.mockRoutes=mockFares.map(f=>({...f,id:f.route_id,duration_seconds:300,route_geometry:geometry}));
window.mockLogs=[{id:2,user_id:9,user_name:user.name,action:'USER_LOGIN',description:'Offline sign-in',created_at:'2026-12-09T01:00:00Z'},{id:1,user_id:7,user_name:'North',action:'FARE_CREATED',description:'<script>offline markup</script>',created_at:'2026-12-08T23:30:00Z'}];
if(scenario==='empty'){mockUsers=[];mockFares=[];mockRoutes=[];mockLogs=[];}
window.fetch=async(path,options={})=>{
 mockCalls.push({path,method:options.method||'GET',body:options.body&&JSON.parse(options.body),headers:options.headers});await new Promise(resolve=>setTimeout(resolve,mockDelay));
 if(path==='/api/users/9')return Response.json({user});
 if(path==='/api/admin/dashboard'){
  if(scenario==='denied')return Response.json({message:'Administrator access required'},{status:403});
  return Response.json({stats:scenario==='empty'?{totalUsers:0,passengers:0,administrators:0,totalCalculations:0,totalEstimatedFare:0}:{totalUsers:18,passengers:16,administrators:2,totalCalculations:140,totalEstimatedFare:2840.5},fareRecords:mockFares.map(f=>({...f,passenger:'Offline passenger'})),activityLogs:mockLogs});
 }
 if(path==='/api/users'){if(scenario==='user-error')return Response.json({message:'Offline user service unavailable'},{status:503});return Response.json({total:mockUsers.length,users:mockUsers});}
 if(path==='/api/fares')return Response.json({total:mockFares.length,fares:mockFares});
 if(path==='/api/routes')return Response.json({total:mockRoutes.length,routes:mockRoutes});
 if(path.startsWith('/api/fares/')){const fare=mockFares.find(f=>String(f.id)===path.split('/').at(-1));return fare?Response.json({fare}):Response.json({message:'Missing'},{status:404});}
 if(path==='/api/settings/fares'){
  if(scenario==='no-settings')return Response.json({message:'No active fare settings found.'},{status:404});
  if(options.method==='PUT'){
   if(mockPutError==='network')throw new Error('Offline network failure');
   if(mockPutError)return Response.json({message:'Offline forbidden update'},{status:mockPutError});
   mockSettings={...JSON.parse(options.body),id:mockSettings.id+1};mockLogs.unshift({id:3,user_id:9,user_name:user.name,action:'FARE_SETTINGS_UPDATED',description:'Offline version #'+mockSettings.id,created_at:'2026-12-09T02:00:00Z'});
  }return Response.json({settings:mockSettings});
 }
 if(path==='/api/map/config')return Response.json({tileUrl:'https://tiles.example.invalid/{z}/{x}/{y}.png',attributionUrl:'https://www.openstreetmap.org/copyright',attributionText:'OpenStreetMap contributors',center:[16.02182,120.23194],zoom:14,maxZoom:19});
 throw new Error('Unexpected offline request '+path);
};
if(window.L)L.TileLayer.prototype.createTile=function(coords,done){const tile=document.createElement('div');tile.style.cssText='background:#e8ece4;border:1px solid #d7dfd4';setTimeout(()=>done(null,tile),0);return tile;};
