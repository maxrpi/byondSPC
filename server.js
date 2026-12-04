"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),C=require("./career");
const data=process.env.DATA_DIR||"/data",master=process.env.SPC_MASTER_KEY||"",password=process.env.SPC_ADMIN_PASSWORD||"";
const enabled=/^[0-9a-f]{64}$/i.test(master)&&password.length>=16;
if(!enabled)console.log("Competition disabled: set a 64-hex master key and admin password of at least 16 characters.");
fs.mkdirSync(data,{recursive:true});
const key=enabled?Buffer.from(master,"hex"):null;
const b64=b=>Buffer.from(b).toString("base64url"),un64=s=>Buffer.from(s,"base64url"),json=o=>Buffer.from(JSON.stringify(o));
const eq=(a,b)=>{a=Buffer.from(a);b=Buffer.from(b);return a.length===b.length&&crypto.timingSafeEqual(a,b);};
function seal(c){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key,iv);cipher.setAAD(Buffer.from("BSPC-I1"));const payload=Buffer.concat([cipher.update(json(c)),cipher.final()]);return ["BSPC-I1",b64(iv),b64(payload),b64(cipher.getAuthTag())].join(".");}
function open(token){try{if(typeof token!=="string"||token.length>16000)throw Error();const [v,i,p,t,...rest]=token.trim().split(".");if(v!=="BSPC-I1"||rest.length||un64(i).length!==12||un64(t).length!==16)throw Error();const d=crypto.createDecipheriv("aes-256-gcm",key,un64(i));d.setAAD(Buffer.from(v));d.setAuthTag(un64(t));const c=JSON.parse(Buffer.concat([d.update(un64(p)),d.final()]));if(c.version!==C.version)throw Error();return c;}catch{throw Error("Invalid or incompatible assignment string");}}
function signed(s){const payload=b64(json({version:C.version,assignment:s.c.id,student:s.student,actions:s.actions,score:C.score(s)}));return "BSPC-R1."+payload+"."+b64(crypto.createHmac("sha256",Buffer.from(s.c.resultKey,"hex")).update("BSPC-R1."+payload).digest());}
function verify(c,token){if(typeof token!=="string"||token.length>500000)throw Error("Invalid result length");const [v,p,h,...rest]=token.trim().split(".");if(v!=="BSPC-R1"||rest.length||!p||!h)throw Error("Invalid result format");const expected=crypto.createHmac("sha256",Buffer.from(c.resultKey,"hex")).update(v+"."+p).digest();if(!eq(expected,un64(h)))throw Error("Result authentication failed");const r=JSON.parse(un64(p));if(r.version!==C.version||r.assignment!==c.id)throw Error("Wrong assignment or version");const s=C.replay(c,r.student,r.actions);if(JSON.stringify(C.score(s))!==JSON.stringify(r.score))throw Error("Replay mismatch");return C.score(s);}
function read(file,otherwise){try{return JSON.parse(fs.readFileSync(file,"utf8"));}catch(e){if(e.code==="ENOENT")return otherwise;throw e;}}
function write(file,obj){const temp=file+".tmp";fs.writeFileSync(temp,JSON.stringify(obj),{mode:0o600});fs.renameSync(temp,file);}
const attempts=path.join(data,"attempts.json");
function attemptKey(c,student){return crypto.createHash("sha256").update(c.id+"\0"+student.toLowerCase()).digest("hex");}
function sessionFile(id){if(!/^[a-f0-9]{64}$/.test(id||""))throw Error("Invalid session");return path.join(data,"session-"+id+".json");}
function load(id){const record=read(sessionFile(id),null);if(!record||!eq(record.binding||"",binding(id)))throw Error("Unknown session or server key changed");return record.state;}
function binding(id){return crypto.createHmac("sha256",key).update("session:"+id).digest("hex");}
function save(id,s){write(sessionFile(id),{binding:binding(id),state:s});}
function admin(req){const auth=req.headers.authorization||"";if(!auth.startsWith("Bearer ")||!eq(auth.slice(7),password))throw Error("Instructor authentication required");}
async function body(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>600000)throw Error("Request too large");chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString()||"{}");}
function send(res,status,obj){res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(obj));}
const staticFiles={"/":"index.html","/training":"index.html","/competition":"competition.html","/instructor":"competition.html","/competition.js":"competition.js","/engine.js":"engine.js","/app.js":"app.js","/style.css":"style.css"};
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,"http://localhost"),p=url.pathname;
 if(req.method==="GET"&&staticFiles[p]){const file=staticFiles[p];res.writeHead(200,{"Content-Type":mime[path.extname(file)],"X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'","Cache-Control":"no-cache"});return res.end(fs.readFileSync(path.join(__dirname,file)));}
 if(req.method!=="POST"||!p.startsWith("/api/"))return send(res,404,{error:"Not found"});
 if(!enabled)return send(res,503,{error:"Competition disabled: instructor must configure server secrets"});
 if(p.startsWith("/api/admin/"))admin(req);
 const b=await body(req);
 if(p==="/api/admin/create"){const c=C.makeConfig(b);return send(res,200,{assignment:seal(c),id:c.id});}
 if(p==="/api/admin/import"){const c=open(b.assignment),score=verify(c,b.result);const file=path.join(data,"leader-"+c.id+".json"),rows=read(file,{});rows["student:"+score.student.toLowerCase()]=score;write(file,rows);return send(res,200,{score,rows:Object.values(rows).sort((a,b)=>b.roi-a.roi)});}
 if(p==="/api/admin/leaderboard"){const c=open(b.assignment);return send(res,200,{rows:Object.values(read(path.join(data,"leader-"+c.id+".json"),{})).sort((a,b)=>b.roi-a.roi)});}
 if(p==="/api/start"){const c=open(b.assignment),student=String(b.student||"").trim();if(!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(student))throw Error("Use a student ID of 1–64 letters, digits, dots, hyphens or underscores");const id=attemptKey(c,student),index=read(attempts,{});if(index[id])throw Error("Attempt already exists; use the saved resume token");const token=crypto.randomBytes(32).toString("hex"),s=C.initial(c,student);save(token,s);index[id]=true;write(attempts,index);return send(res,200,{token,...C.view(s)});}
 if(p==="/api/resume"){const s=load(b.token);return send(res,200,{...C.view(s),...(s.slot===C.limit(s)?{result:signed(s)}:{})});}
 if(p==="/api/action"){const s=load(b.token);if(b.revision!==s.actions.length)throw Error("Stale action; resume before retrying");C.act(s,b.action);save(b.token,s);return send(res,200,{...C.view(s),...(s.slot===C.limit(s)?{result:signed(s)}:{})});}
 return send(res,404,{error:"Not found"});
 }catch(e){send(res,400,{error:e instanceof SyntaxError?"Invalid request":String(e.message||"Request failed")});}});
if(require.main===module)server.listen(Number(process.env.PORT||8080),"0.0.0.0",()=>console.log("byondSPC listening"));
module.exports={server,seal,open,signed,verify};
