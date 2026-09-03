const service = require('./service');
exports.getUser = async (req, res) => {
  const id = req.query.id;
  const user = await service.getUser(id);
  res.json(user);
};
