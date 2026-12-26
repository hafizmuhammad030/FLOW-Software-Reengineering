// FLOW-9: dictionary based Bloom's level suggestion (revised taxonomy, 6 levels)
const VERBS = {
  1: ['define', 'list', 'state', 'name', 'identify', 'recall', 'label', 'recognize', 'mention', 'what'],
  2: ['explain', 'describe', 'summarize', 'discuss', 'classify', 'illustrate', 'interpret', 'compare', 'paraphrase'],
  3: ['apply', 'solve', 'use', 'implement', 'demonstrate', 'calculate', 'execute', 'compute', 'show'],
  4: ['analyze', 'analyse', 'differentiate', 'examine', 'distinguish', 'investigate', 'break', 'contrast'],
  5: ['evaluate', 'justify', 'critique', 'assess', 'judge', 'recommend', 'defend', 'argue'],
  6: ['design', 'create', 'develop', 'propose', 'construct', 'formulate', 'compose', 'plan', 'build'],
};
const NAMES = { 1: 'Remember', 2: 'Understand', 3: 'Apply', 4: 'Analyze', 5: 'Evaluate', 6: 'Create' };

function suggest(text) {
  const words = String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  for (const w of words) {            // first matching action verb wins
    for (const lvl of Object.keys(VERBS)) {
      if (VERBS[lvl].includes(w)) return { level: Number(lvl), name: NAMES[lvl], verb: w };
    }
  }
  return { level: null, name: 'Unknown', verb: null };
}
module.exports = { suggest, NAMES, VERBS };
