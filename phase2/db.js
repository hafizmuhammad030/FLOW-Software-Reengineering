// FLOW v1.0 - tiny file-based datastore (NeDB, Mongo-style API).
const Datastore = require('@seald-io/nedb');
const path = require('path');
const dir = process.env.FLOW_DATA || path.join(__dirname, 'data');
const mk = (n) => new Datastore({ filename: path.join(dir, n + '.db'), autoload: true });
module.exports = {
  users: mk('users'), courses: mk('courses'), sections: mk('sections'),
  assessments: mk('assessments'), marks: mk('marks'), questions: mk('questions'),
};
