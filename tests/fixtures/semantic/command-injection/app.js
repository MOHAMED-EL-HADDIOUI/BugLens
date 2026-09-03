const { exec } = require('child_process');
function handle(req, res) {
  const cmd = req.body.command;
  const service = new Runner();
  service.run(cmd);
}
class Runner {
  run(cmd) {
    const builder = 'ls ' + cmd;
    exec(builder);
  }
}
