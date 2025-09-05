import http from 'node:http';
import sirv from 'sirv';

const port = Number(process.argv[2] || process.env.PORT || 4173);
const dir = process.env.BUILD_DIR || 'dist';

const serve = sirv(dir, { single: true, dev: true });
const server = http.createServer((req, res) => serve(req, res));

server.listen(port, () => {
  console.log(`Serving ${dir} on http://localhost:${port}`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
