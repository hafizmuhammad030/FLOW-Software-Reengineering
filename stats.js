// FLOW-7 / FLOW-8: calculation engine. Weighted total per student, section statistics.
const PASS_MARK = 50;
const round2 = (n) => Math.round(n * 100) / 100;

function studentTotals(assessments, markRows) {
  // markRows: [{roll, name, scores:{assessmentId: obtained}}]
  return markRows.map((r) => {
    let total = 0;
    for (const a of assessments) {
      const got = Number(r.scores[a._id]);
      if (!isNaN(got) && a.total > 0) total += (got / a.total) * a.weightage;
    }
    return { roll: r.roll, name: r.name, total: round2(total) };
  });
}

function sectionStats(assessments, markRows) {
  const t = studentTotals(assessments, markRows).map((x) => x.total);
  if (!t.length) return { students: 0, average: 0, highest: 0, lowest: 0, stdDev: 0, passCount: 0, passPercent: 0 };
  const avg = t.reduce((a, b) => a + b, 0) / t.length;
  const variance = t.reduce((a, b) => a + (b - avg) ** 2, 0) / t.length;
  const pass = t.filter((x) => x >= PASS_MARK).length;
  return {
    students: t.length, average: round2(avg), highest: Math.max(...t), lowest: Math.min(...t),
    stdDev: round2(Math.sqrt(variance)), passCount: pass, passPercent: round2((pass / t.length) * 100),
  };
}
module.exports = { sectionStats, studentTotals, PASS_MARK, round2 };
