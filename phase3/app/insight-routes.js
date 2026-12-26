// Course-scoped AI tools. Uploaded files remain in memory and are never executed.
const multer=require('multer');
const {PDFParse}=require('pdf-parse');
const mammoth=require('mammoth');
const ai=require('./semantic-ai');
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:4}});
async function scope(db,user,id) {
  const course=await db.courses.findOneAsync({_id:id});
  if(!course)return null;
  const all=await db.sections.findAsync({courseId:id});
  if(user.role==='admin'||(user.role==='coordinator'&&course.coordinatorId===user.id))return {course,sections:all};
  if(user.role==='instructor') {
    const sections=all.filter(s=>s.instructorId===user.id);
    if(sections.length)return {course,sections};
  }
  if(user.role==='hod')return {course,sections:all};
  return null;
}
async function metrics(db,sections) {
  const {sectionStats,studentTotals}=require('./assessed-stats');
  const stats=[],students=[];
  for(const section of sections) {
    const assessments=await db.assessments.findAsync({courseId:section.courseId});
    const marks=await db.marks.findAsync({sectionId:section._id});
    const rows={};
    for(const m of marks) {
      if(!rows[m.roll]) rows[m.roll]={roll:m.roll,name:m.name,scores:{}};
      rows[m.roll].scores[m.assessmentId]=m.obtained;
    }
    const list=Object.values(rows);
    const st=sectionStats(assessments,list);
    if(st.students)stats.push({section:section.name,...st});
    students.push(...studentTotals(assessments,list).map(s=>({section:section.name,roll:s.roll,total:s.total})));
  }
  return {stats,students};
}
function mount(app,db,auth,wrap) {
  app.post('/api/courses/:id/insights/:feature',auth(),upload.single('file'),wrap(async(req,res)=>{
    const access=await scope(db,req.user,req.params.id);
    if(!access)return res.status(403).json({error:'Course access denied'});
    const feature=req.params.feature;
    if(!['cqi','extract','warning','ask','bloom'].includes(feature))return res.status(404).json({error:'Unknown tool'});
    if(['extract','bloom'].includes(feature)&&req.user.role==='hod')return res.status(403).json({error:'Read-only role'});
    try {
      if(feature==='bloom')return res.json(await ai.classify(req.body.text));
      if(feature==='extract') {
        if(!req.file)return res.status(400).json({error:'Choose a PDF or DOCX file.'});
        const ext=req.file.originalname.toLowerCase().split('.').pop();
        let text;
        if(ext==='pdf') { const doc=new PDFParse({data:req.file.buffer}); try {text=(await doc.getText()).text;} finally {await doc.destroy();} }
        else if(ext==='docx')text=(await mammoth.extractRawText({buffer:req.file.buffer})).value;
        else return res.status(400).json({error:'Only PDF and DOCX are supported.'});
        return res.json(await ai.extractDraft(text.slice(0,30000)));
      }
      const {stats,students}=await metrics(db,access.sections);
      if(feature==='cqi')return res.json(await ai.draftCqi(stats));
      if(feature==='warning')return res.json(await ai.earlyWarning(stats,students));
      return res.json(await ai.answer(req.body.question,stats,students));
    } catch(e) {return res.status(400).json({error:e.message||'Unable to process request'});}
  }));
  app.post('/api/courses/:id/extracted-questions',auth(['admin','coordinator','instructor']),wrap(async(req,res)=>{
    const access=await scope(db,req.user,req.params.id);
    if(!access)return res.status(403).json({error:'Course access denied'});
    const qs=req.body.questions;
    const topics=req.body.topics||[];
    if(!Array.isArray(topics)||topics.length>12||topics.some(t=>typeof t!=='string'||!t.trim()||t.length>500))return res.status(400).json({error:'Invalid topics.'});
    if(!Array.isArray(qs)||!qs.length||qs.length>20||qs.some(q=>typeof q!=='string'||!q.trim()||q.length>500))
      return res.status(400).json({error:'Provide 1–20 reviewed questions of up to 500 characters.'});
    const saved=[];
    for(const text of qs) saved.push(await db.questions.insertAsync({
      courseId:req.params.id,text:text.trim(),assessmentName:'Imported draft',marks:0,
      expectedLevel:null,suggestedLevel:null,suggestedName:'Unknown',verb:null,mismatch:false
    }));
    if(topics.length)await db.courses.updateAsync({_id:req.params.id},{$set:{outlineTopics:topics.map(t=>t.trim())}});
    res.status(201).json({saved:saved.length,topics:topics.length});
  }));
  app.post('/api/courses/:id/cqi-reviewed',auth(['admin','coordinator']),wrap(async(req,res)=>{
    const access=await scope(db,req.user,req.params.id);
    if(!access)return res.status(403).json({error:'Course access denied'});
    const {summary,action}=req.body;
    if(typeof summary!=='string'||typeof action!=='string'||!summary.trim()||!action.trim()||summary.length>2000||action.length>2000)
      return res.status(400).json({error:'Enter a summary and action, up to 2000 characters each.'});
    await db.courses.updateAsync({_id:req.params.id},{$set:{cqiDraft:{summary,action,reviewedBy:req.user.id,updatedAt:new Date().toISOString()}}});
    res.status(201).json({saved:true});
  }));
}
module.exports={mount,scope,metrics};
