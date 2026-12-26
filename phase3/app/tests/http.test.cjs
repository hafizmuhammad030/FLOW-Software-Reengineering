const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
test('HTTP demo: login, scoped insights, upload review, CQI and PDF',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flow-http-'));
 process.env.FLOW_DATA=dir;process.env.JWT_SECRET='test-only-secret';
 cp.execFileSync(process.execPath,[path.join(__dirname,'../seed.js')],{env:process.env});
 const app=require('../server'),db=require('../db');
 const server=app.listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const req=(url,token,body)=>fetch(base+url,{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 try{
  const login=async email=>{let r=await req('/api/login',null,{email,password:'flow123'});assert.equal(r.status,200);return (await r.json()).token};
  const coord=await login('coordinator@ucp.edu.pk'),instructor=await login('bilal@ucp.edu.pk');
  const c=(await db.courses.findAsync({}))[0],p='/api/courses/'+c._id;
  assert.equal((await req(p+'/insights/cqi',null,{})).status,401);
  for(const [f,body] of [['bloom',{text:'Evaluate the design.'}],['cqi',{}],['warning',{}],['ask',{question:'Which section is weakest?'}]]){
   const r=await req(p+'/insights/'+f,coord,body);assert.equal(r.status,200,f);assert.ok(await r.json());
  }
  let form=new FormData();form.append('file',new Blob([fs.readFileSync(path.join(__dirname,'../../evidence/sample-outline.pdf'))],{type:'application/pdf'}),'outline.pdf');
  let r=await fetch(base+p+'/insights/extract',{method:'POST',headers:{Authorization:'Bearer '+coord},body:form});assert.equal(r.status,200);
  const draft=await r.json();assert.ok(draft.questions.length);
  r=await req(p+'/extracted-questions',coord,{questions:draft.questions,topics:draft.topics});assert.equal(r.status,201);
  assert.equal((await req(p+'/cqi-reviewed',coord,{summary:'X3 needs support.',action:'Run a revision session.'})).status,201);
  assert.equal((await req(p+'/cqi-reviewed',instructor,{summary:'x',action:'y'})).status,403);
  r=await req(p+'/report/pre-mid',coord);assert.equal(r.status,200);assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0,4).toString(),'%PDF');
 }finally{await new Promise(r=>server.close(r));}
});
