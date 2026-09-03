const db = require('./db');
exports.findById = async (id) => {
  return db.query(\SELECT * FROM users WHERE id = \\);
};
