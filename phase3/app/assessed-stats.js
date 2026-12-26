'use strict';
const PASS_MARK = 50;
const round2 = n => Math.round(n * 100) / 100;
function studentTotals(assessments, markRows) {
  return markRows.map(r => {
    let earned = 0, assessedWeight = 0;
    for (const a of assessments) {
      const value = (r.scores || {})[a._id];
      if (value === undefined || value === null || value === '') continue;
      const got = Number(value), total = Number(a.total), weight = Number(a.weightage);
      if (!Number.isFinite(got) || !Number.isFinite(total) || !Number.isFinite(weight) ||
          total <= 0 || weight <= 0 || got < 0 || got > total) continue;
      earned += (got / total) * weight;
      assessedWeight += weight;
    }
    return {roll: r.roll, name: r.name,
      total: assessedWeight ? round2(earned / assessedWeight * 100) : null};
  });
}
function sectionStats(assessments, rows) {
  const t = studentTotals(assessments, rows).map(x => x.total).filter(x => x !== null);
  if (!t.length) return {students: 0, average: 0, highest: 0, lowest: 0, stdDev: 0, passCount: 0, passPercent: 0};
  const avg = t.reduce((a,b) => a+b, 0) / t.length;
  const variance = t.reduce((a,b) => a+(b-avg)**2, 0) / t.length;
  const pass = t.filter(x => x >= PASS_MARK).length;
  return {students: t.length, average: round2(avg), highest: Math.max(...t), lowest: Math.min(...t),
    stdDev: round2(Math.sqrt(variance)), passCount: pass, passPercent: round2(pass/t.length*100)};
}
module.exports = {sectionStats, studentTotals, PASS_MARK, round2};
