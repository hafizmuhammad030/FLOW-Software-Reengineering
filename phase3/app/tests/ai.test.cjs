const test=require('node:test'),assert=require('node:assert/strict');
const ai=require('../semantic-ai');
test('Local model classifies a full question',async()=>{let r=await ai.classify('Compare two database designs and justify your choice.');assert.ok(r.level>=1&&r.level<=6);assert.ok(r.reason);});
test('Invalid Bloom input rejected',async()=>assert.rejects(ai.classify('')));
test('CQI draft uses measured section values',async()=>{let r=await ai.draftCqi([{section:'X1',average:42,passPercent:40,stdDev:8}]);assert.match(r.summary,/42%/);assert.ok(r.suggestedAction);});
test('Warning evidence respects thresholds and missing scores',async()=>{let r=await ai.earlyWarning([{section:'X1',students:2,passPercent:40}], [{section:'X1',roll:'A',total:30},{section:'X1',roll:'B',total:null}]);assert.equal(r.alerts.length,2);});
test('Assistant grounds weakest section in data',async()=>{let r=await ai.answer('Which section is weakest?',[{section:'X1',average:70},{section:'X2',average:45}],[]);assert.match(r.answer,/X2/);});
test('Document extraction finds question candidates',async()=>{let r=await ai.extractDraft('Software Engineering Outline\nProgram slicing and dependencies\nExplain refactoring and restructuring.');assert.ok(r.topics.length);assert.equal(r.questions.length,1);});
