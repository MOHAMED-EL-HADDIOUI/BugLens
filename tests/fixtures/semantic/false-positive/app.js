const db = require('./db');
async function getUser(req) {
  const id = req.query.id;
  // sanitized via parameterized
  const query = 'SELECT * FROM users WHERE id = ?';
  return db.query(query, [id]);
}
