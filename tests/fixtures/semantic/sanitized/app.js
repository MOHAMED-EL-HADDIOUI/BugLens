const db = require('./db');
function getUser(req, res) {
  const id = req.query.id;
  const clean = parseInt(id, 10);
  if (isNaN(clean)) return res.status(400).send('bad');
  const query = 'SELECT * FROM users WHERE id = ?';
  db.query(query, [clean]);
}
