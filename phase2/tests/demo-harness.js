// Offline UI demonstration only. This server uses a test double, not an LLM.
const http=require('node:http'), fs=require('node:fs'), path=require('node:path');
const {classify}=require('../ai-bloom');
const mock=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({response:JSON.stringify({level:5,reason:'The question requires a reasoned judgment between two designs.'})}));});
mock.listen(11435,'127.0.0.1');
http.createServer(async (req,res)=>{
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));};
 if(req.url==='/bloom-ai.html'){
  res.writeHead(200,{'Content-Type':'text/html'});return res.end(fs.readFileSync(path.join(__dirname,'../public/bloom-ai.html'),'utf8').replace('<main>','<main><p style="color:#895500;background:#fff2cf;padding:8px">Offline demo · simulated model response</p>'));
 }
 let raw='';for await(const chunk of req)raw+=chunk;
 let body;try{body=JSON.parse(raw||'{}')}catch{return send(400,{error:'Invalid JSON'})}
 if(req.url==='/api/login')return send(200,{token:'demo'});
 if(req.headers.authorization!=='Bearer demo')return send(401,{error:'Sign in first'});
 if(req.url==='/api/courses')return send(200,[{_id:'demo',code:'SESE4143',title:'Software Re-engineering'}]);
 if(req.url==='/api/bloom/ai')try{return send(200,await classify(body.text,{base:'http://127.0.0.1:11435'}))}catch(e){return send(e.status||500,{error:e.message})}
 if(req.url==='/api/courses/demo/questions/reviewed')return send(201,{ok:true});
 send(404,{error:'Not found'});
}).listen(3100,'127.0.0.1',()=>console.log('Demo at http://127.0.0.1:3100/bloom-ai.html'));
