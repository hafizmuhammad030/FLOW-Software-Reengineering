// FLOW-30: keep the original first-match behaviour in a small lookup helper.
const VERBS = {
  1: ['define', 'list', 'state', 'name', 'identify', 'recall', 'label', 'recognize', 'mention', 'what'],
  2: ['explain', 'describe', 'summarize', 'discuss', 'classify', 'illustrate', 'interpret', 'compare', 'paraphrase'],
  3: ['apply', 'solve', 'use', 'implement', 'demonstrate', 'calculate', 'execute', 'compute', 'show'],
  4: ['analyze', 'analyse', 'differentiate', 'examine', 'distinguish', 'investigate', 'break', 'contrast'],
  5: ['evaluate', 'justify', 'critique', 'assess', 'judge', 'recommend', 'defend', 'argue'],
  6: ['design', 'create', 'develop', 'propose', 'construct', 'formulate', 'compose', 'plan', 'build'],
};
const NAMES = {1:'Remember',2:'Understand',3:'Apply',4:'Analyze',5:'Evaluate',6:'Create'};
function findVerb(word) {
  for (const lvl of Object.keys(VERBS)) {
    if (VERBS[lvl].includes(word)) return {level:Number(lvl),name:NAMES[lvl],verb:word};
  }
  return null;
}
function suggest(text) {
  const words=String(text || '').toLowerCase().replace(/[^a-z\s]/g,' ').split(/\s+/).filter(Boolean);
  for (const word of words) {
    const match=findVerb(word);
    if (match) return match;
  }
  return {level:null,name:'Unknown',verb:null};
}
module.exports={suggest,NAMES,VERBS};
