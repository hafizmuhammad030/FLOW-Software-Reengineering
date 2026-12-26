const test=require('node:test'),assert=require('node:assert/strict');
const oldBloom=require('../../base/bloom'),newBloom=require('../bloom');
const oldStats=require('../../base/stats'),newStats=require('../stats'),assessed=require('../assessed-stats');
const questions=['Define a compiler.','Please explain the design.','Calculate the mean.','Compare two approaches.',
 'Justify your choice.','Design a new system.','No matching words here.','',null,'LIST and explain the steps.','Analyze data.','What is a queue?'];
for(const [i,q] of questions.entries())test('Bloom v1/refactor parity '+i,()=>assert.deepEqual(newBloom.suggest(q),oldBloom.suggest(q)));
const a=[{_id:'q',total:20,weightage:20},{_id:'m',total:50,weightage:50}];
const cases=[[],[{roll:'1',name:'A',scores:{q:12}}],[{roll:'1',name:'A',scores:{q:0,m:40}}],
 [{roll:'1',name:'A',scores:{q:10,m:40}},{roll:'2',name:'B',scores:{q:20,m:50}}],
 [{roll:'1',name:'A',scores:{q:null,m:0}}]];
for(const [i,rows] of cases.entries())test('Statistics v1/refactor parity '+i,()=>{
 assert.deepEqual(newStats.studentTotals(a,rows),oldStats.studentTotals(a,rows));
 assert.deepEqual(newStats.sectionStats(a,rows),oldStats.sectionStats(a,rows));
});
test('Phase 2 correction normalizes assessed weight',()=>{
 assert.equal(assessed.studentTotals(a,[{roll:'1',scores:{q:12}}])[0].total,60);
 assert.equal(assessed.sectionStats(a,[{roll:'1',scores:{q:12}}]).passPercent,100);
});
test('Zero is valid and missing is excluded',()=>{
 assert.equal(assessed.sectionStats(a,[{roll:'1',scores:{q:0}},{roll:'2',scores:{}}]).students,1);
});
