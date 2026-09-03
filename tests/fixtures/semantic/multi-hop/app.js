async function handle(req) {
  const a = req.query.input;
  const b = transform(a);
  const c = service.process(b);
  const d = repo.save(c);
  return d;
}
function transform(x) { return x; }
const service = { process: (y) => y };
const repo = { save: (z) => db.query(\INSERT INTO t VALUES ('\')\) };
