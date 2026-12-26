const fs=require('fs'),path=require('path'),acorn=require('acorn'),walk=require('acorn-walk'),ai=require('../semantic-ai');
const old=require('../../base/bloom'),ref=require('../bloom');
const base=path.resolve(__dirname,'../../base'),app=path.resolve(__dirname,'..');
function counts(dir,files){return {files:files.length,lines:files.reduce((n,f)=>n+fs.readFileSync(path.join(dir,f),'utf8').replace(/\n$/,'').split('\n').length,0)}}
function complexity(file,names){
 const source=fs.readFileSync(file,'utf8'),ast=acorn.parse(source,{ecmaVersion:'latest',locations:true}),result={};
 walk.full(ast,node=>{
  if(node.type!=='FunctionDeclaration'||!names.includes(node.id?.name))return;
  let cc=1;
  function visit(n){if(!n||typeof n!=='object')return;
   if(n!==node&&['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type))return;
   if(['IfStatement','ForStatement','ForOfStatement','ForInStatement','WhileStatement','DoWhileStatement','CatchClause','ConditionalExpression','LogicalExpression'].includes(n.type))cc++;
   if(n.type==='SwitchCase'&&n.test)cc++;
   for(const [k,v] of Object.entries(n))if(k!=='loc'){if(Array.isArray(v))v.forEach(visit);else visit(v)}
  }visit(node);result[node.id.name]={cc,start:node.loc.start.line,end:node.loc.end.line};
 });return result;
}
(async()=>{
 const q='Compare two database designs and justify your choice for a university system.';
 let t=performance.now();let r=await ai.classify(q);let cold=performance.now()-t;
 let before=[],after=[];
 for(let i=0;i<30;i++){t=performance.now();old.suggest(q);before.push(performance.now()-t);t=performance.now();await ai.classify(q);after.push(performance.now()-t)}
 const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
 const p95=a=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1];
 const result={scope:'Production root JS files only; excludes tests, HTML, dependencies and model files',
 v1:counts(base,['server.js','stats.js','bloom.js','db.js','seed.js']),
 v2:counts(app,['server.js','stats.js','bloom.js','db.js','seed.js','ai-bloom.js','assessed-stats.js','semantic-ai.js','insight-routes.js']),
 complexity:{bloomV1:complexity(path.join(base,'bloom.js'),['suggest']),bloomRefactor:complexity(path.join(app,'bloom.js'),['suggest','findVerb']),
 statsV1:complexity(path.join(base,'stats.js'),['studentTotals','sectionStats']),statsRefactor:complexity(path.join(app,'stats.js'),['studentTotals','sectionStats','weightedTotal','summarize'])},
 timingMs:{coldModel:cold,v1Median:median(before),v1P95:p95(before),v2Median:median(after),v2P95:p95(after),samples:30},example:r};
 console.log(JSON.stringify(result,null,2));process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
