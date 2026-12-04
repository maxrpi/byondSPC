// Pure simulation engine, also usable from Node for tests.
(function(root){
"use strict";
const faults=["drift","shift","particles","edge","noise","calibration"];
const names={drift:"Chamber buildup",shift:"Recipe disturbance",particles:"Particle shedding",edge:"Edge contamination",noise:"Unstable process",calibration:"Metrology bias"};
function rng(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function normal(r){return Math.sqrt(-2*Math.log(Math.max(r(),1e-12)))*Math.cos(2*Math.PI*r());}
function poisson(r,l){let p=1,k=0;do{k++;p*=r();}while(p>Math.exp(-l));return k-1;}
const dies=[];for(let y=-5;y<5;y++)for(let x=-5;x<5;x++)if(Math.hypot(Math.max(Math.abs(x),Math.abs(x+1)),Math.max(Math.abs(y),Math.abs(y+1)))<=5)dies.push({x,y});
const baselineSigma=Math.sqrt(1+.25*.25), countMean=4, lcl=0,ucl=10;
class Sim{
constructor(seed=42,scenario="mixed"){this.r=rng(seed);this.scenario=scenario;this.n=0;this.recipe=0;this.fault=null;this.age=0;this.history=[];this.events=[];this.cost=0;this.good=0;this.total=0;this.next=12+Math.floor(this.r()*9);this.streak=0;this.lastSign=0;this.signals=0;}
event(message){this.events.push({n:this.n,message});}
adjust(delta){this.recipe=Math.max(-8,Math.min(8,this.recipe+delta));this.cost+=5;this.event("Recipe adjustment: "+this.recipe.toFixed(1)+" nm");}
service(kind){this.cost+=kind==="clean"?100:40;this.event(kind==="clean"?"Chamber maintenance":"Metrology calibration");if((kind==="clean"&&["drift","particles","edge","noise","shift"].includes(this.fault))||(kind==="calibrate"&&this.fault==="calibration")){this.event("Resolved: "+names[this.fault]);this.fault=null;this.age=0;this.next=this.n+15+Math.floor(this.r()*16);}}
step(sample=true){this.n++;if(!this.fault&&this.scenario!=="stable"&&this.n>=this.next){this.fault=this.scenario==="mixed"?faults[Math.floor(this.r()*faults.length)]:this.scenario;this.age=0;this.event("Fault began: "+names[this.fault]);}if(this.fault)this.age++;
const f=this.fault,r=this.r,mu=100+this.recipe+(f==="drift"?Math.min(8,.17*this.age):f==="shift"?2.5:0),sigma=f==="noise"?2.8:1;
const actual=mu+sigma*normal(r), measured=actual+.25*normal(r)+(f==="calibration"?2.8:0);
const lambda=f==="particles"?Math.min(35,8+.8*this.age):f==="edge"?18:5;
const points=[],bad=new Set();const count=poisson(r,lambda);
for(let i=0;i<count;i++){let x,y;if(f==="particles"&&r()<.75){do{x=1.6+.65*normal(r);y=-1.4+.65*normal(r);}while(Math.hypot(x,y)>5);}else{const a=2*Math.PI*r(),rad=f==="edge"?4.3+.7*r():5*Math.sqrt(r());x=rad*Math.cos(a);y=rad*Math.sin(a);}const detected=r()<.8;points.push({x,y,detected});const idx=dies.findIndex(d=>x>=d.x&&x<d.x+1&&y>=d.y&&y<d.y+1);if(idx>=0)bad.add(idx);}
const good=actual>=95&&actual<=105?dies.length-bad.size:0;this.good+=good;this.total+=dies.length;this.cost+=dies.length-good;
const observed=points.filter(p=>p.detected);let alerts=[];if(sample){this.cost+=8;const z=(measured-100)/baselineSigma;if(Math.abs(z)>3)alerts.push("Thickness beyond 3σ");const sign=Math.sign(z);this.streak=sign===this.lastSign?this.streak+1:1;this.lastSign=sign;if(this.streak===8)alerts.push("Eight samples on one side");if(observed.length>ucl)alerts.push("Particle count above UCL");this.signals+=alerts.length;}
const row={n:this.n,sample,measured:sample?measured:null,count:sample?observed.length:null,points:sample?observed:[],good,total:dies.length,alerts,actual,fault:f,allPoints:points,bad:[...bad]};this.history.push(row);return row;}
}
const api={Sim,dies,names,faults,baselineSigma,countMean,lcl,ucl};if(typeof module!=="undefined")module.exports=api;else root.SPC=api;
})(globalThis);
