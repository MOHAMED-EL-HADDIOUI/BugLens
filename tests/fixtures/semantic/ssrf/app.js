const fetch = require('node-fetch');
async function proxy(req, res) {
  const url = req.query.url;
  const data = await fetch(url);
  res.send(await data.text());
}
