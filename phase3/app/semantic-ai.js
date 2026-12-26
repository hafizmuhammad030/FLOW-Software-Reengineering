// FLOW-11–15: local semantic retrieval with grounded, reviewable outputs.
// No course data is sent to a hosted inference service.
const path=require('node:path');
let modelPromise;
async function encoder() {
  if (!modelPromise) modelPromise=(async()=>{
    const {pipeline,env}=await import('@huggingface/transformers');
    env.cacheDir=path.join(__dirname,'model-cache');
    // The bundled model can run without network access.
    env.allowRemoteModels=process.env.FLOW_ALLOW_MODEL_DOWNLOAD==='1';
    return pipeline('feature-extraction','Xenova/all-MiniLM-L6-v2',{
      dtype:'q8',session_options:{intraOpNumThreads:2,interOpNumThreads:1}
    });
  })().catch(e=>{modelPromise=null;throw e;});
  return modelPromise;
}
async function embed(texts) {
  const model=await encoder();
  const tensor=await model(texts,{pooling:'mean',normalize:true});
  const width=tensor.dims[1];
  return texts.map((_,i)=>Array.from(tensor.data.slice(i*width,(i+1)*width)));
}
function cosine(a,b) {
  if(a.length!==b.length) throw Error('Vector dimensions differ');
  return a.reduce((n,x,i)=>n+x*b[i],0);
}
async function rank(query,items) {
  if(typeof query!=='string'||!query.trim()||!items.length) throw Error('Text is required');
  const [q,...vectors]=await embed([query.slice(0,2000),...items.map(x=>x.description)]);
  return items.map((x,i)=>({...x,score:cosine(q,vectors[i])})).sort((a,b)=>b.score-a.score);
}
const RUBRIC=[
  {level:1,name:'Remember',description:'Recall facts, definitions, names or a list of known items from memory.'},
  {level:2,name:'Understand',description:'Explain a concept in your own words, interpret meaning or summarize an idea.'},
  {level:3,name:'Apply',description:'Use a learned method or formula to solve a concrete problem or perform a procedure.'},
  {level:4,name:'Analyze',description:'Break a problem into parts, examine relationships, distinguish causes or compare structure.'},
  {level:5,name:'Evaluate',description:'Judge alternatives against criteria, justify a decision or critique evidence.'},
  {level:6,name:'Create',description:'Design an original solution, construct a plan or produce a new artifact.'}
];
// Task verbs at clause boundaries help disambiguate the semantic nearest neighbour.
// A verb inside a noun phrase (e.g. "database design") is not treated as an instruction.
const CUES={
  1:['define','list','name','state','identify','recall'],
  2:['explain','describe','summarize','interpret','illustrate'],
  3:['calculate','apply','use','solve','implement','demonstrate','compute'],
  4:['analyze','analyse','compare','differentiate','distinguish','investigate','examine','break'],
  5:['evaluate','justify','critique','judge','recommend','assess','defend'],
  6:['design','create','develop','propose','construct','formulate','build']
};
function taskCue(text) {
  const clauses=text.toLowerCase().split(/(?:[.!?;:]\s*|\band\s+|\bthen\s+)/);
  let found=[];
  for(let clause of clauses) {
    const word=clause.trim().replace(/^please\s+/,'').match(/^[a-z]+/);
    if(word)for(const [level,verbs] of Object.entries(CUES))if(verbs.includes(word[0]))found.push(Number(level));
  }
  return found.length?Math.max(...found):null;
}
async function classify(text) {
  if(typeof text!=='string'||!text.trim()||text.length>2000) throw Error('Enter 1–2000 characters.');
  const ranked=await rank(text,RUBRIC);
  const cue=taskCue(text);
  const best=cue?ranked.find(x=>x.level===cue):ranked[0];
  const second=ranked.find(x=>x.level!==best.level);
  return {level:best.level,name:best.name,reason:'The question most closely matches this task: '+best.description,
    similarity:Number(best.score.toFixed(3)),reviewSuggested:!cue||best.score-second.score<0.04,source:'local semantic model + task cues'};
}
const ACTIONS=[
  {id:'practice',description:'Low pass rate and weak understanding of core concepts',action:'Run a short revision workshop on the weakest assessment topics and check understanding with a follow-up quiz.'},
  {id:'support',description:'Students with low marks need individual help and targeted support',action:'Offer targeted office hours to students below the pass threshold and review their progress after the next assessment.'},
  {id:'spread',description:'Wide variation in scores and inconsistent learning outcomes',action:'Review marking consistency and provide differentiated practice for students at different levels.'},
  {id:'maintain',description:'Strong performance and high pass rate, maintain successful teaching',action:'Maintain the current teaching approach and review the next assessment for sustained performance.'}
];
async function draftCqi(sections) {
  if(!sections.length) throw Error('No assessed sections available.');
  const weakest=[...sections].sort((a,b)=>a.average-b.average)[0];
  const context=weakest.passPercent<60?'Low pass rate and weak understanding of core concepts':
    weakest.stdDev>=20?'Wide variation in scores and inconsistent learning outcomes':'Strong performance and high pass rate';
  const [action]=await rank(context,ACTIONS);
  return {section:weakest.section,summary:weakest.section+' has an average of '+weakest.average+'% and a pass rate of '+weakest.passPercent+'%.',
    suggestedAction:action.action,source:'local semantic retrieval + measured statistics',reviewRequired:true};
}
function warnings(sections,students) {
  const alerts=[];
  for(const s of sections) if(s.students && s.passPercent<60)
    alerts.push({type:'weak section',section:s.section,evidence:'Pass rate '+s.passPercent+'% is below 60%.'});
  for(const s of students) if(s.total!==null && s.total<50)
    alerts.push({type:'at-risk',section:s.section,roll:s.roll,evidence:'Assessed total '+s.total+'% is below 50%.'});
  const valid=students.filter(s=>s.total!==null);
  if(valid.length>=3) {
    const avg=valid.reduce((a,s)=>a+s.total,0)/valid.length;
    const sd=Math.sqrt(valid.reduce((a,s)=>a+(s.total-avg)**2,0)/valid.length);
    if(sd>0) for(const s of valid) if(Math.abs(s.total-avg)>2*sd)
      alerts.push({type:'unusual mark',section:s.section,roll:s.roll,evidence:'More than two standard deviations from course mean.'});
  }
  return alerts;
}
async function earlyWarning(sections,students) {
  const alerts=warnings(sections,students);
  if(!alerts.length)return {alerts:[],note:'No thresholds triggered.'};
  const [action]=await rank(alerts.map(a=>a.evidence).join(' '),ACTIONS);
  return {alerts,recommendedAction:action.action,source:'threshold evidence + local semantic retrieval'};
}
const INTENTS=[
  {id:'weakest',description:'Which section is weakest or has the lowest average marks?'},
  {id:'pass',description:'What is the pass percentage and number of students who passed?'},
  {id:'average',description:'What is the average score for each section and the course?'},
  {id:'risk',description:'Which sections or students are at risk or need support?'}
];
async function answer(question,sections,students) {
  if(typeof question!=='string'||!question.trim()||question.length>1000)throw Error('Enter a question up to 1000 characters.');
  const [intent,runner]=await rank(question,INTENTS);
  if(intent.score<0.25 || intent.score-runner.score<0.025)
    return {answer:'Please ask about the weakest section, pass rates, averages or risk.',source:'local semantic retrieval'};
  if(!sections.length)return {answer:'No assessed section data is available.'};
  if(intent.id==='weakest') {
    const w=[...sections].sort((a,b)=>a.average-b.average)[0];
    return {answer:w.section+' has the lowest assessed average, '+w.average+'%.',evidence:[w],source:'local semantic retrieval'};
  }
  if(intent.id==='risk')return {answer:'Risk flags use a pass-rate threshold of 60% and a student score threshold of 50%.',
    evidence:warnings(sections,students).filter(a=>a.type==='weak section'),source:'local semantic retrieval'};
  return {answer:sections.map(s=>s.section+': '+(intent.id==='pass'?s.passPercent+'% pass':s.average+'% average')).join('; '),
    evidence:sections,source:'local semantic retrieval'};
}
async function extractDraft(text) {
  if(typeof text!=='string'||!text.trim())throw Error('Document contains no readable text.');
  const lines=text.split(/\n|\r/).map(x=>x.replace(/^\s*(?:\d+[.)]|[-•])\s*/, '').trim())
    .filter(x=>x.length>=10&&x.length<=500&&!/^[-–— ]*\d+\s+of\s+\d+[-–— ]*$/i.test(x)).slice(0,100);
  if(!lines.length)throw Error('No usable text lines found.');
  const topics=await rank('Course outline topics, lecture headings and subject concepts',lines.map((x,i)=>({index:i,description:x})));
  const questions=lines.filter(x=>x.includes('?')||/^(define|explain|calculate|design|compare|describe|evaluate|analyze)\b/i.test(x));
  const selected=topics.filter(x=>!questions.includes(x.description)).slice(0,12).map(x=>x.description);
  return {topics:selected,questions:questions.slice(0,20),source:'local semantic ranking and document text',reviewRequired:true};
}
module.exports={classify,draftCqi,earlyWarning,answer,extractDraft,rank,cosine};
