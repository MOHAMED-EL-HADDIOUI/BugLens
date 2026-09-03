const repo = require('./repository');
exports.getUser = async (id) => {
  return repo.findById(id);
};
