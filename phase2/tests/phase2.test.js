const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {classify} = require('../ai-bloom');
const {studentTotals, sectionStats} = require('../stats');
async function withServer(handler, fn) {
  const server = http.createServer(handler);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try { await fn('http://127.0.0.1:' + server.address().port); }
  finally { await new Promise(r => server.close(r)); }
}
test('AI adapter validates structured response and sends full question', async () => {
  await withServer((req,res) => {
    let s=''; req.on('data', c => s+=c); req.on('end', () => {
      const body=JSON.parse(s); assert.equal(body.stream,false);
      assert.ok(body.prompt.includes('Compare two designs and justify your choice.'));
      assert.equal(body.format.type,'object');
      res.end(JSON.stringify({response:JSON.stringify({level:5,reason:'The question asks for a justified judgment.'})}));
    });
  }, async base => {
    const out=await classify('Compare two designs and justify your choice.', {base});
    assert.equal(out.name,'Evaluate'); assert.equal(out.source,'ai');
  });
});
test('invalid input is rejected before service call', async () => {
  await assert.rejects(classify('  '), e => e.status === 400);
  await assert.rejects(classify('x'.repeat(2001)), e => e.status === 400);
});
test('invalid model response is reported as unavailable', async () => {
  await withServer((req,res) => res.end(JSON.stringify({response:'{"level":9,"reason":"bad"}'})),
    async base => assert.rejects(classify('List types.', {base}), e => e.status === 503));
});
test('service error remains recoverable', async () => {
  await withServer((req,res) => {res.statusCode=500;res.end();},
    async base => assert.rejects(classify('List types.', {base}), e => e.status === 503));
});
const assessments=[{_id:'q',total:20,weightage:20},{_id:'m',total:50,weightage:50}];
test('partial assessment is normalized to assessed weight', () => {
  const rows=[{roll:'1',scores:{q:12}}];
  assert.equal(studentTotals(assessments,rows)[0].total,60);
  assert.equal(sectionStats(assessments,rows).passPercent,100);
});
test('zero is a mark while missing scores are excluded', () => {
  const rows=[{roll:'1',scores:{q:0}},{roll:'2',scores:{q:null}}];
  assert.equal(studentTotals(assessments,rows)[0].total,0);
  assert.equal(studentTotals(assessments,rows)[1].total,null);
  assert.equal(sectionStats(assessments,rows).students,1);
});
test('complete weighted result remains consistent', () => {
  assert.equal(studentTotals(assessments,[{roll:'1',scores:{q:10,m:40}}])[0].total,71.43);
});
test('empty and invalid marks do not create a pass result', () => {
  assert.equal(sectionStats(assessments,[{roll:'1',scores:{q:99}}]).students,0);
});
