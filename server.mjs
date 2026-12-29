import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const HOST = '0.0.0.0';
const INDEX_PATH = path.join(__dirname, 'dist', 'index.html');

if (!fs.existsSync(INDEX_PATH)) {
  console.error('Erro: dist/index.html não encontrado. Execute "npm run build" antes de iniciar.');
  process.exit(1);
}

const htmlBuffer = fs.readFileSync(INDEX_PATH);

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];

  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok', game: 'Volante do Sertão' }));
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': htmlBuffer.length,
    'Cache-Control': 'public, max-age=300',
  });
  res.end(htmlBuffer);
});

server.listen(PORT, HOST, () => {
  console.log(`Volante do Sertão online em http://${HOST}:${PORT}`);
});
