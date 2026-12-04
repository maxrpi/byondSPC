"use strict";
const crypto=require("node:crypto");
const {dies, faults, baselineSigma}=require("./engine");
const version=1;
function rng(seed,slot,stream){const b=crypto.createHash("sha256").update(seed+":"+slot+":"+stream).digest();let a=b.readUInt32LE(0);return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function normal(r){return Math.sqrt(-2*Math.log(Math.max(r(),1e-12)))*Math.cos(2*Math.PI*r());}
function poisson(r,l){let p=1,k=0;do{k++;p*=r();}while(p>Math.exp(-l));return k-1;}
function makeConfig(input){
 const int=(k,min,max,d)=>{const x=Number(input[k]??d);if(!Number.isSafeInteger(x)||x<min||x>max)throw Error("Invalid "+k);return x;};
 const c={version,id:crypto.randomUUID(),name:String(input.name||"SPC Challenge").slice(0,100),seed:int("seed",0,4294967295,42),months:int("months",1,12,6),capacity:int("capacity",20,200,100),frequency:int("frequency",10,200,45),capital:int("capital",1,100000000,500000),diePrice:int("diePrice",1,10000,25),waferCost:int("waferCost",1,100000,500),inspectionCost:int("inspectionCost",0,10000,80),maintenanceCost:int("maintenanceCost",0,100000,1000),calibrationCost:int("calibrationCost",0,100000,400),adjustCost:int("adjustCost",0,10000,50),maintenanceSlots:int("maintenanceSlots",1,20,5),calibrationSlots:int("calibrationSlots",1,20,2),bonusPct:int("bonusPct",0,100,5),resultKey:crypto.randomBytes(32).toString("hex")};
 return c;
}
function initial(c,student){return {c,student,slot:0,recipe:0,fault:null,age:0,wafers:0,good:0,total:0,inspections:0,maintenance:0,calibrations:0,adjustments:0,downtime:0,revenue:0,expense:0,streak:0,sign:0,signals:0,samples:[],actions:[],months:[],events:[]};}
function limit(s){return s.c.months*s.c.capacity;}
function slot(s,downtime,sample){
 const c=s.c; if(s.slot>=limit(s))return; s.slot++;
 const n=s.slot,rF=rng(c.seed,n,"fault");
 // Exogenous opportunities tied to calendar slots, even during downtime.
 if(rF()<1/c.frequency){const f=faults[Math.floor(rF()*faults.length)];if(!s.fault){s.fault=f;s.age=0;s.events.push({slot:n,fault:f});}}
 if(s.fault)s.age++;
 if(downtime)s.downtime++;
 else{
 const f=s.fault,age=s.age,mu=100+s.recipe+(f==="drift"?Math.min(8,.17*age):f==="shift"?2.5:0);
 const actual=mu+(f==="noise"?2.8:1)*normal(rng(c.seed,n,"thickness"));
 const measured=actual+.25*normal(rng(c.seed,n,"metrology"))+(f==="calibration"?2.8:0);
 const lambda=f==="particles"?Math.min(35,8+.8*age):f==="edge"?18:5;
 const r=rng(c.seed,n,"particles"),det=rng(c.seed,n,"detection"),points=[],bad=new Set();
 const count=poisson(r,lambda);
 for(let i=0;i<count;i++){let x,y;if(f==="particles"&&r()<.75){do{x=1.6+.65*normal(r);y=-1.4+.65*normal(r);}while(Math.hypot(x,y)>5);}else{const a=2*Math.PI*r(),rad=f==="edge"?4.3+.7*r():5*Math.sqrt(r());x=rad*Math.cos(a);y=rad*Math.sin(a);}if(det()<.8)points.push({x,y});const idx=dies.findIndex(d=>x>=d.x&&x<d.x+1&&y>=d.y&&y<d.y+1);if(idx>=0)bad.add(idx);}
 const good=actual>=95&&actual<=105?dies.length-bad.size:0;s.wafers++;s.good+=good;s.total+=dies.length;s.revenue+=good*c.diePrice;s.expense+=c.waferCost;
 if(sample){s.inspections++;s.expense+=c.inspectionCost;const z=(measured-100)/baselineSigma,sign=Math.sign(z),alerts=[];s.streak=sign===s.sign?s.streak+1:1;s.sign=sign;if(Math.abs(z)>3)alerts.push("Thickness beyond 3 sigma");if(s.streak===8)alerts.push("Eight samples on one side");if(points.length>10)alerts.push("Particle count above UCL");s.signals+=alerts.length;s.samples.push({slot:n,wafer:s.wafers,measured,count:points.length,points,alerts});}
 }
 if(n%c.capacity===0)s.months.push({month:n/c.capacity,revenue:s.revenue,expense:s.expense,profit:s.revenue-s.expense,wafers:s.wafers,good:s.good,total:s.total});
}
function act(s,a){
 if(s.slot>=limit(s))throw Error("Assignment complete");
 if(s.actions.length>=limit(s)*4)throw Error("Decision limit reached");
 if(!a||typeof a!=="object")throw Error("Invalid action");
 const c=s.c;let clean;
 if(a.type==="process"){
  if(![1,5,10].includes(a.n)||![1,2,5,10,20,0].includes(a.interval))throw Error("Invalid processing request");
  clean={type:a.type,n:a.n,interval:a.interval};s.actions.push(clean);
  for(let i=0;i<a.n&&s.slot<limit(s);i++)slot(s,false,a.interval>0&&(s.wafers+1)%a.interval===0);
 }else if(a.type==="adjust"){
  if(![-.5,.5].includes(a.delta)||Math.abs(s.recipe+a.delta)>8)throw Error("Invalid recipe adjustment");
  s.actions.push({type:a.type,delta:a.delta});s.recipe+=a.delta;s.adjustments++;s.expense+=c.adjustCost;slot(s,true,false);
 }else if(a.type==="clean"||a.type==="calibrate"){
  s.actions.push({type:a.type});const isClean=a.type==="clean";s.expense+=isClean?c.maintenanceCost:c.calibrationCost;if(isClean)s.maintenance++;else s.calibrations++;
  const duration=isClean?c.maintenanceSlots:c.calibrationSlots;
  for(let i=0;i<duration&&s.slot<limit(s);i++)slot(s,true,false);
  if(isClean&&s.fault&&s.fault!=="calibration"||!isClean&&s.fault==="calibration"){s.events.push({slot:s.slot,resolved:s.fault});s.fault=null;s.age=0;}
 }else throw Error("Unknown action");
}
function score(s){const profit=s.revenue-s.expense;return {student:s.student,assignment:s.c.id,slots:s.slot,wafers:s.wafers,inspections:s.inspections,maintenance:s.maintenance,calibrations:s.calibrations,adjustments:s.adjustments,revenue:s.revenue,expense:s.expense,profit,roi:100*profit/s.c.capital,bonus:Math.max(0,profit*s.c.bonusPct/100),yield:s.total?100*s.good/s.total:0,availability: s.slot?100*(s.slot-s.downtime)/s.slot:100,signals:s.signals};}
function view(s){const {name,months,capacity,capital,diePrice,waferCost,inspectionCost,maintenanceCost,calibrationCost,adjustCost,maintenanceSlots,calibrationSlots,bonusPct}=s.c;return {config:{name,months,capacity,capital,diePrice,waferCost,inspectionCost,maintenanceCost,calibrationCost,adjustCost,maintenanceSlots,calibrationSlots,bonusPct},score:score(s),recipe:s.recipe,done:s.slot>=limit(s),samples:s.samples.slice(-80),months:s.months,actions:s.actions.length};}
function replay(c,student,actions){if(!Array.isArray(actions)||actions.length>c.months*c.capacity*4)throw Error("Invalid action history");const s=initial(c,student);for(const a of actions)act(s,a);if(s.slot!==limit(s))throw Error("Incomplete submission");return s;}
module.exports={version,makeConfig,initial,act,score,view,replay,limit};
