// Baseline course workflows for the local demonstration.
tabs.push(['setup','Setup'],['marks','Marks'],['report','Questions & report']);
const renderAi=render;
function actionButton(label,fn) {
 const b=el('button',label);b.style.marginTop='10px';
 b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){showError($('panel'),e)}finally{b.disabled=false}};
 return b;
}
function inputRow(parent,label,value='',type='text') {
 const l=el('label',label),f=el('input');f.type=type;f.value=value;parent.append(l,f);return f;
}
function selectRow(parent,label,items,selected='') {
 const s=el('select');parent.append(el('label',label),s);
 for(const [v,n] of items)s.append(new Option(n,v));if(items.some(x=>x[0]===selected))s.value=selected;return s;
}
async function post(url,body,method='POST'){return api(url,{method,body:JSON.stringify(body)})}
async function refreshCourses(){
 const courses=await api('/api/courses');$('course').replaceChildren(...courses.map(c=>new Option(c.code+' — '+c.title,c._id)));
 course=$('course').value;render();
}
render=function(){
 if(!['setup','marks','report'].includes(current))return renderAi();
 last=null;$('tabs').replaceChildren();
 for(const [key,name] of tabs){
  if(key==='setup'&&!['admin','coordinator'].includes(user.role))continue;
  const b=el('button',name,key===current?'active':'');b.onclick=()=>{current=key;render()};$('tabs').append(b);
 }
 const p=$('panel');p.replaceChildren(el('h2',tabs.find(t=>t[0]===current)[1]));
 const run=fn=>fn().catch(e=>showError(p,e));
 if(current==='setup')run(async()=>{
  const users=await api('/api/users');
  if(user.role==='admin'){
   p.append(el('h3','Create faculty account'));
   const name=inputRow(p,'Name'),email=inputRow(p,'Email','','email'),pw=inputRow(p,'Temporary password','','password');
   const role=selectRow(p,'Role',[['instructor','Instructor'],['coordinator','Coordinator'],['hod','HoD'],['admin','Admin']]);
   p.append(actionButton('Create account',async()=>{await post('/api/users',{name:name.value,email:email.value,password:pw.value,role:role.value});render()}));
   for(const u of users){
    if(u._id===user.id)continue;
    p.append(el('p',u.name+' · '+u.role+' · '+(u.active?'Active':'Inactive')));
    p.append(actionButton(u.active?'Deactivate account':'Activate account',async()=>{await post('/api/users/'+u._id,{active:!u.active},'PUT');render()}));
   }
  }
  p.append(el('h3','Create course'));
  const semester=inputRow(p,'Semester','Fall 2026'),code=inputRow(p,'Course code'),title=inputRow(p,'Course title'),credits=inputRow(p,'Credit hours','3','number');
  const coord=selectRow(p,'Coordinator',users.filter(u=>u.role==='coordinator').map(u=>[u._id,u.name]),user.id);
  p.append(actionButton('Create course',async()=>{await post('/api/courses',{semester:semester.value,code:code.value,title:title.value,creditHours:Number(credits.value),coordinatorId:coord.value});await refreshCourses()}));
  if(!course)return;
  const c=await api('/api/courses/'+course);
  p.append(el('h3','Sections for '+c.code));
  const instructors=users.filter(u=>u.role==='instructor').map(u=>[u._id,u.name]);instructors.unshift(['','Unassigned']);
  for(const sec of c.sections){
   const sel=selectRow(p,sec.name,instructors,sec.instructorId||'');
   p.append(actionButton('Save instructor',async()=>{await post('/api/sections/'+sec._id,{instructorId:sel.value},'PUT')}));
  }
  const sn=inputRow(p,'New section name'),ins=selectRow(p,'Instructor',instructors);
  p.append(actionButton('Add section',async()=>{await post('/api/courses/'+course+'/sections',{name:sn.value,instructorId:ins.value});render()}));
  p.append(el('h3','Assessment scheme'),el('p','Current weight: '+c.assessments.reduce((a,x)=>a+x.weightage,0)+'%'));
  for(const a of c.assessments)p.append(el('p',a.name+' · '+a.total+' marks · '+a.weightage+'%'));
  const an=inputRow(p,'Assessment name'),at=inputRow(p,'Total marks','','number'),aw=inputRow(p,'Weight (%)','','number');
  p.append(actionButton('Add assessment',async()=>{await post('/api/courses/'+course+'/assessments',{name:an.value,total:Number(at.value),weightage:Number(aw.value)});render()}));
 });
 if(current==='marks')run(async()=>{
  if(!course){p.append(el('p','Choose a course first.'));return}
  const c=await api('/api/courses/'+course);
  const sec=selectRow(p,'Section',c.sections.map(s=>[s._id,s.name]),c.sections[0]?._id);
  const area=el('div');p.append(area);
  async function grid(){
   area.replaceChildren();if(!sec.value)return;
   const data=await api('/api/sections/'+sec.value+'/marks'),rows=[];
   const t=el('table'),head=el('tr');for(const n of ['Roll','Name',...data.assessments.map(a=>a.name+' / '+a.total)])head.append(el('th',n));t.append(head);area.append(t);
   function addRow(r={}){
    const tr=el('tr'),fields=[];
    for(const value of [r.roll||'',r.name||'',...data.assessments.map(a=>r.scores?.[a._id]??'')]){
     const td=el('td'),f=el('input');f.value=value;f.disabled=!data.canEdit;td.append(f);tr.append(td);fields.push(f);
    }
    t.append(tr);rows.push(fields);
   }
   data.rows.forEach(addRow);
   if(data.canEdit){
    area.append(actionButton('Add student',async()=>addRow()));
    area.append(actionButton('Save marks',async()=>{
     const result=rows.map(f=>({roll:f[0].value,name:f[1].value,scores:Object.fromEntries(data.assessments.map((a,i)=>[a._id,f[i+2].value]))}));
     await post('/api/sections/'+sec.value+'/marks',{rows:result},'PUT');await grid();
    }));
   }
  }
  sec.onchange=()=>grid().catch(e=>showError(area,e));await grid();
 });
 if(current==='report')run(async()=>{
  if(!course){p.append(el('p','Choose a course first.'));return}
  const b=actionButton('Download Pre-Mid PDF',async()=>{
   const r=await fetch('/api/courses/'+course+'/report/pre-mid',{headers:{Authorization:'Bearer '+token}});
   if(!r.ok)throw Error('Report unavailable');const url=URL.createObjectURL(await r.blob());
   const a=el('a');a.href=url;a.download='PreMid.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });p.append(b,el('h3','Question validation'));
  const qs=await api('/api/courses/'+course+'/questions');
  for(const q of qs)p.append(el('p',q.text+' · '+(q.suggestedName||'Unknown')+(q.mismatch?' · Review mismatch':'')));
  if(user.role!=='hod'){
   const text=inputRow(p,'New question'),expected=inputRow(p,'Expected Bloom level (1–6)','','number');
   p.append(actionButton('Save question',async()=>{await post('/api/courses/'+course+'/questions',{text:text.value,expectedLevel:Number(expected.value)});render()}));
  }
 });
};
