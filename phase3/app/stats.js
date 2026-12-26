// FLOW-30: behaviour-preserving v1 refactor. Assessed-weight changes live separately.
const PASS_MARK=50;
const round2=n=>Math.round(n*100)/100;
function weightedTotal(assessments,scores) {
  let total=0;
  for (const a of assessments) {
    const got=Number(scores[a._id]);
    if (!isNaN(got) && a.total>0) total+=(got/a.total)*a.weightage;
  }
  return round2(total);
}
function studentTotals(assessments,rows) {
  return rows.map(r=>({roll:r.roll,name:r.name,total:weightedTotal(assessments,r.scores)}));
}
function summarize(t) {
  if (!t.length) return {students:0,average:0,highest:0,lowest:0,stdDev:0,passCount:0,passPercent:0};
  const avg=t.reduce((a,b)=>a+b,0)/t.length;
  const variance=t.reduce((a,b)=>a+(b-avg)**2,0)/t.length;
  const pass=t.filter(x=>x>=PASS_MARK).length;
  return {students:t.length,average:round2(avg),highest:Math.max(...t),lowest:Math.min(...t),
    stdDev:round2(Math.sqrt(variance)),passCount:pass,passPercent:round2(pass/t.length*100)};
}
function sectionStats(assessments,rows) {return summarize(studentTotals(assessments,rows).map(x=>x.total));}
module.exports={studentTotals,sectionStats,PASS_MARK,round2};
