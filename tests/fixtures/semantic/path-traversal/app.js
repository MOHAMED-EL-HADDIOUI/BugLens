const fs = require('fs');
const path = require('path');
function download(req, res) {
  const filename = req.params.filename;
  const full = path.join('/uploads', filename);
  fs.readFile(full, (err, data) => res.send(data));
}
