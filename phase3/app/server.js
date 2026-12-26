// FLOW v1.0 - Functional Learning Outcome Workflow (Phase 1 build)
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const PDFDocument = require('pdfkit');
const path = require('path');
const db = require('./db');
const { scope: courseScope } = require('./insight-routes');
const bloom = require('./bloom');
const { sectionStats, studentTotals, PASS_MARK } = require('./assessed-stats');

const SECRET = process.env.JWT_SECRET || require('node:crypto').randomBytes(32).toString('hex');
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));

// ---------- auth (FLOW-1) ----------
function auth(roles) {
  return (req, res, next) => {
    const h = req.headers.authorization || '';
    try {
      req.user = jwt.verify(h.replace('Bearer ', ''), SECRET);
    } catch (e) { return res.status(401).json({ error: 'Please log in' }); }
    if (roles && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed for your role' });
    next();
  };
}

app.post('/api/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  const u = await db.users.findOneAsync({ email });
  if (!u || !u.active || !bcrypt.compareSync(password || '', u.password)) return res.status(401).json({ error: 'Invalid email or password' });
  const token = jwt.sign({ id: u._id, role: u.role, name: u.name }, SECRET, { expiresIn: '8h' });
  res.json({ token, user: { id: u._id, name: u.name, role: u.role, email: u.email } });
}));

// ---------- user management (FLOW-2) ----------
app.get('/api/users', auth(['admin', 'coordinator']), wrap(async (req, res) => {
  const list = await db.users.findAsync({});
  res.json(list.map(({ password, ...u }) => u));
}));
app.post('/api/users', auth(['admin']), wrap(async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password || !role) return res.status(400).json({ error: 'All fields are required' });
  if (!['admin', 'coordinator', 'instructor', 'hod'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  if (await db.users.findOneAsync({ email })) return res.status(400).json({ error: 'Email already exists' });
  const u = await db.users.insertAsync({ name, email, role, active: true, password: bcrypt.hashSync(password, 10) });
  res.json({ _id: u._id, name, email, role, active: true });
}));
app.put('/api/users/:id', auth(['admin']), wrap(async (req, res) => {
  const set = {};
  for (const k of ['name', 'role', 'active']) if (req.body[k] !== undefined) set[k] = req.body[k];
  await db.users.updateAsync({ _id: req.params.id }, { $set: set });
  res.json({ ok: true });
}));

// ---------- semester / courses / sections (FLOW-3, FLOW-4) ----------
app.get('/api/courses', auth(), wrap(async (req, res) => {
  const courses = await db.courses.findAsync({});
  const visible = [];
  for (const c of courses) {
    const access = await courseScope(db, req.user, c._id);
    if (access) visible.push({ ...c, sections: access.sections });
  }
  res.json(visible);
}));
app.post('/api/courses', auth(['admin', 'coordinator']), wrap(async (req, res) => {
  const { semester, code, title, creditHours, coordinatorId } = req.body;
  if (!semester || !code || !title) return res.status(400).json({ error: 'Semester, code and title are required' });
  const c = await db.courses.insertAsync({ semester, code, title, creditHours: Number(creditHours) || 3, coordinatorId: req.user.role==='coordinator' ? req.user.id : coordinatorId });
  res.json(c);
}));
app.get('/api/courses/:id', auth(), wrap(async (req, res) => {
  const access = await courseScope(db, req.user, req.params.id);
  if (!access) return res.status(403).json({ error: 'Course access denied' });
  const c = access.course;
  c.sections = access.sections;
  c.assessments = await db.assessments.findAsync({ courseId: c._id });
  res.json(c);
}));
app.post('/api/courses/:id/sections', auth(['admin', 'coordinator']), wrap(async (req, res) => {
  const access = await courseScope(db, req.user, req.params.id);
  if (!access) return res.status(403).json({error:'Course access denied'});
  const { name, instructorId } = req.body;
  if (!name) return res.status(400).json({ error: 'Section name is required' });
  const s = await db.sections.insertAsync({ courseId: req.params.id, name, instructorId: instructorId || null });
  res.json(s);
}));
app.put('/api/sections/:id', auth(['admin', 'coordinator']), wrap(async (req, res) => {
  const section = await db.sections.findOneAsync({_id:req.params.id});
  if (!section || !await courseScope(db, req.user, section.courseId)) return res.status(403).json({error:'Section access denied'});
  await db.sections.updateAsync({ _id: req.params.id }, { $set: { instructorId: req.body.instructorId || null } });
  res.json({ ok: true });
}));

// ---------- assessments & weightage (FLOW-5) ----------
app.post('/api/courses/:id/assessments', auth(['admin', 'coordinator', 'instructor']), wrap(async (req, res) => {
  if (!await courseScope(db, req.user, req.params.id)) return res.status(403).json({error:'Course access denied'});
  const { name, type, total, weightage } = req.body;
  if (!name || !(Number(total) > 0) || !(Number(weightage) > 0)) return res.status(400).json({ error: 'Name, total marks and weightage are required' });
  const existing = await db.assessments.findAsync({ courseId: req.params.id });
  const used = existing.reduce((a, x) => a + x.weightage, 0);
  if (used + Number(weightage) > 100) return res.status(400).json({ error: `Total weightage cannot exceed 100% (already ${used}%)` });
  const a = await db.assessments.insertAsync({ courseId: req.params.id, name, type: type || 'Quiz', total: Number(total), weightage: Number(weightage) });
  res.json(a);
}));
app.delete('/api/assessments/:id', auth(['admin', 'coordinator']), wrap(async (req, res) => {
  const a = await db.assessments.findOneAsync({_id:req.params.id});
  if (!a || !await courseScope(db,req.user,a.courseId)) return res.status(403).json({error:'Assessment access denied'});
  await db.assessments.removeAsync({ _id: req.params.id }, {});
  await db.marks.removeAsync({ assessmentId: req.params.id }, { multi: true });
  res.json({ ok: true });
}));

// ---------- marks entry (FLOW-6) ----------
async function loadSection(sectionId) {
  const section = await db.sections.findOneAsync({ _id: sectionId });
  if (!section) return null;
  const assessments = await db.assessments.findAsync({ courseId: section.courseId });
  const marks = await db.marks.findAsync({ sectionId });
  const byRoll = {};
  for (const m of marks) {
    byRoll[m.roll] = byRoll[m.roll] || { roll: m.roll, name: m.name, scores: {} };
    byRoll[m.roll].scores[m.assessmentId] = m.obtained;
  }
  return { section, assessments, rows: Object.values(byRoll).sort((a, b) => a.roll.localeCompare(b.roll)) };
}
function canEdit(user, section) {
  return user.role === 'admin' || (user.role === 'coordinator' && section.coordinatorId === user.id) || (user.role === 'instructor' && section.instructorId === user.id);
}
app.get('/api/sections/:id/marks', auth(), wrap(async (req, res) => {
  const d = await loadSection(req.params.id);
  if (!d) return res.status(404).json({ error: 'Section not found' });
  const access = await courseScope(db, req.user, d.section.courseId);
  if (!access || !access.sections.some(s=>s._id===d.section._id)) return res.status(403).json({error:'Section access denied'});
  res.json({ ...d, canEdit: req.user.role !== 'hod' });
}));
app.put('/api/sections/:id/marks', auth(['admin', 'coordinator', 'instructor']), wrap(async (req, res) => {
  const d = await loadSection(req.params.id);
  if (!d) return res.status(404).json({ error: 'Section not found' });
  const access = await courseScope(db, req.user, d.section.courseId);
  if (!access || !access.sections.some(s=>s._id===d.section._id) || req.user.role==='hod')
    return res.status(403).json({ error: 'This is not your section' });
  const totals = Object.fromEntries(d.assessments.map((a) => [a._id, a.total]));
  if (!Array.isArray(req.body.rows)) return res.status(400).json({error:'Rows must be an array'});
  for (const r of req.body.rows) {
    if (!r.roll || !r.name) return res.status(400).json({ error: 'Roll number and name are required' });
    for (const [aid, v] of Object.entries(r.scores || {})) {
      if (!Object.hasOwn(totals, aid)) return res.status(400).json({error:'Unknown assessment'});
      if (v === '' || v === null) continue;
      if (isNaN(Number(v)) || Number(v) < 0 || Number(v) > totals[aid]) return res.status(400).json({ error: `Marks for ${r.roll} must be between 0 and ${totals[aid]}` });
    }
  }
  await db.marks.removeAsync({ sectionId: req.params.id }, { multi: true });
  for (const r of req.body.rows) {
    for (const [aid, v] of Object.entries(r.scores || {})) {
      if (v === '' || v === null) continue;
      await db.marks.insertAsync({ sectionId: req.params.id, assessmentId: aid, roll: r.roll, name: r.name, obtained: Number(v) });
    }
  }
  res.json({ ok: true });
}));

// ---------- statistics & comparison (FLOW-7, FLOW-8) ----------
app.get('/api/sections/:id/stats', auth(), wrap(async (req, res) => {
  const d = await loadSection(req.params.id);
  if (!d) return res.status(404).json({ error: 'Section not found' });
  const access = await courseScope(db, req.user, d.section.courseId);
  if (!access || !access.sections.some(s=>s._id===d.section._id)) return res.status(403).json({error:'Section access denied'});
  res.json({ section: d.section.name, passMark: PASS_MARK, ...sectionStats(d.assessments, d.rows), students_list: studentTotals(d.assessments, d.rows) });
}));
async function compare(courseId) {
  const sections = await db.sections.findAsync({ courseId });
  sections.sort((a, b) => a.name.localeCompare(b.name));
  const out = [];
  for (const s of sections) {
    const d = await loadSection(s._id);
    out.push({ sectionId: s._id, section: s.name, ...sectionStats(d.assessments, d.rows) });
  }
  const n = out.reduce((a, x) => a + x.students, 0);
  const avg = n ? out.reduce((a, x) => a + x.average * x.students, 0) / n : 0;
  const pass = out.reduce((a, x) => a + x.passCount, 0);
  const lowest = out.filter((x) => x.students).sort((a, b) => a.average - b.average)[0];
  return { sections: out, course: { students: n, average: Math.round(avg * 100) / 100, passPercent: n ? Math.round((pass / n) * 10000) / 100 : 0 }, weakest: lowest ? lowest.section : null };
}
app.get('/api/courses/:id/compare', auth(), wrap(async (req, res) => {
  const access = await courseScope(db, req.user, req.params.id);
  if (!access) return res.status(403).json({error:'Course access denied'});
  const result = await compare(req.params.id);
  if (req.user.role === 'instructor') {
    const ids = new Set(access.sections.map(s=>s._id));
    result.sections = result.sections.filter(s=>ids.has(s.sectionId));
    const n=result.sections.reduce((a,s)=>a+s.students,0);
    result.course={students:n,average:n?Math.round(result.sections.reduce((a,s)=>a+s.average*s.students,0)/n*100)/100:0,
      passPercent:n?Math.round(result.sections.reduce((a,s)=>a+s.passCount,0)/n*10000)/100:0};
    result.weakest=[...result.sections].filter(s=>s.students).sort((a,b)=>a.average-b.average)[0]?.section||null;
  }
  res.json(result);
}));

// ---------- Bloom's validation (FLOW-9) ----------
app.get('/api/bloom/suggest', auth(), (req, res) => res.json(bloom.suggest(req.query.text)));
app.get('/api/courses/:id/questions', auth(), wrap(async (req, res) => {
  if (!await courseScope(db,req.user,req.params.id)) return res.status(403).json({error:'Course access denied'});
  res.json(await db.questions.findAsync({courseId:req.params.id}));
}));
app.post('/api/courses/:id/questions', auth(['admin', 'coordinator', 'instructor']), wrap(async (req, res) => {
  if (!await courseScope(db,req.user,req.params.id)) return res.status(403).json({error:'Course access denied'});
  const { assessmentName, text, marks, expectedLevel } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: 'Question text is required' });
  const s = bloom.suggest(text);
  const exp = expectedLevel ? Number(expectedLevel) : null;
  const q = await db.questions.insertAsync({
    courseId: req.params.id, assessmentName: assessmentName || 'Midterm', text, marks: Number(marks) || 0,
    expectedLevel: exp, suggestedLevel: s.level, suggestedName: s.name, verb: s.verb,
    mismatch: exp !== null && s.level !== null && s.level !== exp,
  });
  res.json(q);
}));
app.delete('/api/questions/:id', auth(['admin', 'coordinator', 'instructor']), wrap(async (req, res) => {
  const q = await db.questions.findOneAsync({_id:req.params.id});
  if (!q || !await courseScope(db,req.user,q.courseId)) return res.status(403).json({error:'Question access denied'});
  await db.questions.removeAsync({ _id: req.params.id }, {});
  res.json({ ok: true });
}));

// ---------- Pre-Mid report PDF (FLOW-10) ----------
app.get('/api/courses/:id/report/pre-mid', auth(['admin', 'coordinator', 'hod', 'instructor']), wrap(async (req, res) => {
  const access = await require('./insight-routes').scope(db, req.user, req.params.id);
  if (!access) return res.status(403).json({ error: 'Course access denied' });
  const c = access.course;
  const coord = c.coordinatorId ? await db.users.findOneAsync({ _id: c.coordinatorId }) : null;
  const cmp = await compare(c._id);
  if (req.user.role === 'instructor') {
    const allowed = new Set(access.sections.map(s => s.name));
    cmp.sections = cmp.sections.filter(s => allowed.has(s.section));
    const count = cmp.sections.reduce((n,s)=>n+s.students,0);
    cmp.course = {students:count,average:count?Math.round(cmp.sections.reduce((n,s)=>n+s.average*s.students,0)/count*100)/100:0,
      passPercent:count?Math.round(cmp.sections.reduce((n,s)=>n+s.passCount,0)/count*10000)/100:0};
    cmp.weakest = [...cmp.sections].sort((a,b) => a.average-b.average)[0]?.section;
  }
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="PreMid_${c.code}.pdf"`);
  doc.pipe(res);
  doc.fontSize(10).fillColor('#555').text('University of Central Punjab - Faculty of IT & CS', { align: 'center' });
  doc.fontSize(18).fillColor('#0b3d91').text('Pre-Mid Course Analysis Report', { align: 'center' }).moveDown(0.8);
  doc.fontSize(11).fillColor('#000');
  [['Term', c.semester], ['Course Name', c.title], ['Course Code', c.code], ['Credit Hours', c.creditHours],
    ['Coordinator', coord ? coord.name : '-'], ['No. of Sections', cmp.sections.length]].forEach(([k, v]) => {
    doc.font('Helvetica-Bold').text(k + ': ', { continued: true }).font('Helvetica').text(String(v));
  });
  doc.moveDown();
  const cols = [['Section', 60], ['Students', 60], ['Average', 65], ['Highest', 65], ['Lowest', 65], [`% >= ${PASS_MARK}`, 70]];
  let y = doc.y; let x = 50;
  doc.font('Helvetica-Bold');
  cols.forEach(([h, w]) => { doc.rect(x, y, w, 22).fillAndStroke('#e8eefc', '#999'); doc.fillColor('#000').text(h, x + 4, y + 6, { width: w - 8 }); x += w; });
  y += 22; doc.font('Helvetica');
  cmp.sections.forEach((s) => {
    x = 50;
    [s.section, s.students, s.average, s.highest, s.lowest, s.passPercent + '%'].forEach((v, i) => {
      doc.rect(x, y, cols[i][1], 22).stroke('#999'); doc.fillColor('#000').text(String(v), x + 4, y + 6, { width: cols[i][1] - 8 }); x += cols[i][1];
    });
    y += 22;
  });
  doc.y = y + 15; doc.x = 50;
  doc.font('Helvetica-Bold').text(`Course average: ${cmp.course.average}   |   Students: ${cmp.course.students}   |   Above pass mark: ${cmp.course.passPercent}%`);
  if (cmp.weakest) doc.font('Helvetica').moveDown(0.5).text(`Section with the lowest average: ${cmp.weakest}`);
  doc.moveDown(2).font('Helvetica-Oblique').fontSize(9).fillColor('#666').text(`Generated by FLOW v2.0 on ${new Date().toDateString()}`);
  doc.end();
}));

// FLOW-11: suggestion only. The instructor chooses what to save.
app.post('/api/bloom/ai', auth(['admin', 'coordinator', 'instructor']), async (req, res) => {
  try {
    const result = await require('./ai-bloom').classify(req.body && req.body.text);
    res.json(result);
  } catch (e) {
    res.status(e.status || 500).json({error: e.status ? e.message : 'Request failed'});
  }
});

// Save a teacher-reviewed suggestion after checking course access.
app.post('/api/courses/:id/questions/reviewed', auth(['admin', 'coordinator', 'instructor']), wrap(async (req, res) => {
  const course = await db.courses.findOneAsync({_id: req.params.id});
  if (!course) return res.status(404).json({error: 'Course not found'});
  const sections = await db.sections.findAsync({courseId: course._id});
  const allowed = req.user.role === 'admin' ||
    (req.user.role === 'coordinator' && course.coordinatorId === req.user.id) ||
    (req.user.role === 'instructor' && sections.some(s => s.instructorId === req.user.id));
  if (!allowed) return res.status(403).json({error: 'Course access denied'});
  const {text, level, reason, assessmentName, marks} = req.body;
  const names = ['Remember','Understand','Apply','Analyze','Evaluate','Create'];
  if (typeof text !== 'string' || !text.trim() || text.length > 2000 ||
      !Number.isInteger(level) || level < 1 || level > 6 ||
      typeof reason !== 'string' || !reason.trim() || reason.length > 240 ||
      !Number.isFinite(Number(marks)) || Number(marks) < 0)
    return res.status(400).json({error: 'Invalid reviewed question'});
  const q = await db.questions.insertAsync({courseId: course._id, text: text.trim(),
    assessmentName: String(assessmentName || 'Midterm').slice(0,100), marks: Number(marks),
    expectedLevel: level, suggestedLevel: level, suggestedName: names[level-1],
    reviewReason: reason.trim(), reviewedBy: req.user.id, verb: null, mismatch: false});
  res.status(201).json(q);
}));

require('./insight-routes').mount(app, db, auth, wrap);

module.exports = app;
if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log('FLOW v2.0 running on http://localhost:' + port));
}
