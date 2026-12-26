// Demo data for development and screenshots: node seed.js
const bcrypt = require('bcryptjs');
const db = require('./db');
(async () => {
  for (const k of Object.keys(db)) await db[k].removeAsync({}, { multi: true });
  const mk = (name, email, role) => db.users.insertAsync({ name, email, role, active: true, password: bcrypt.hashSync('flow123', 10) });
  const admin = await mk('Department Admin', 'admin@ucp.edu.pk', 'admin');
  const coord = await mk('Dr. Ahsan Azhar', 'coordinator@ucp.edu.pk', 'coordinator');
  const i1 = await mk('Ms. Sana Malik', 'sana@ucp.edu.pk', 'instructor');
  const i2 = await mk('Mr. Bilal Ahmed', 'bilal@ucp.edu.pk', 'instructor');
  await mk('Prof. Imran Raza (HoD)', 'hod@ucp.edu.pk', 'hod');
  const c = await db.courses.insertAsync({ semester: 'Fall 2026', code: 'SESE4143', title: 'Software Re-engineering', creditHours: 3, coordinatorId: coord._id });
  const sec = {};
  for (const [n, ins] of [['X1', i1], ['X2', i2], ['X3', i1]]) sec[n] = await db.sections.insertAsync({ courseId: c._id, name: n, instructorId: ins._id });
  const quiz = await db.assessments.insertAsync({ courseId: c._id, name: 'Quiz 1', type: 'Quiz', total: 10, weightage: 10 });
  const asg = await db.assessments.insertAsync({ courseId: c._id, name: 'Assignment 1', type: 'Assignment', total: 20, weightage: 10 });
  const mid = await db.assessments.insertAsync({ courseId: c._id, name: 'Midterm', type: 'Midterm', total: 50, weightage: 30 });
  const names = ['Ali Raza', 'Hira Khan', 'Usman Tariq', 'Maryam Noor', 'Zain Abbas', 'Areeba Sheikh', 'Hamza Butt', 'Fatima Iqbal', 'Saad Mehmood', 'Noor Fatima'];
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  let r = 100;
  for (const [n, s] of Object.entries(sec)) {
    const bias = n === 'X3' ? 0.36 : n === 'X2' ? 0.12 : 0;
    for (const nm of names.slice(0, n === 'X3' ? 8 : 10)) {
      r++; const roll = 'L1F23BSSE0' + r;
      for (const a of [quiz, asg, mid]) {
        const v = Math.round(a.total * Math.min(1, Math.max(0.2, 0.78 - bias + (rnd() - 0.5) * 0.5)));
        await db.marks.insertAsync({ sectionId: s._id, assessmentId: a._id, roll, name: nm, obtained: v });
      }
    }
  }
  const qs = [['Define software maintenance.', 1], ['Explain the four types of maintenance with an example of each.', 2],
    ['Design a refactoring plan for a legacy billing module.', 6], ['Compare reverse engineering and re-engineering.', 4]];
  for (const [t, e] of qs) {
    const b = require('./bloom').suggest(t);
    await db.questions.insertAsync({ courseId: c._id, assessmentName: 'Midterm', text: t, marks: 10, expectedLevel: e, suggestedLevel: b.level, suggestedName: b.name, verb: b.verb, mismatch: b.level !== e });
  }
  console.log('Seeded. Login e.g. coordinator@ucp.edu.pk / flow123');
})();
