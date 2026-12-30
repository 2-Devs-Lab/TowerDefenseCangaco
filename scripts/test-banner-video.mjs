import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const size = (path) => statSync(new URL(`../${path}`, import.meta.url)).size;

// Vídeo otimizado do banner: bem abaixo dos 6,6 MB originais (versão cartoon), com poster.
const videoBytes = size('public/banner-cangaceiros-fogueira.mp4');
assert.ok(videoBytes > 100_000, 'vídeo do banner existe e tem conteúdo');
assert.ok(videoBytes < 2_500_000, `vídeo otimizado (${videoBytes} bytes)`);
assert.ok(size('public/banner-cangaceiros-fogueira.jpg') < 200_000, 'poster leve');

// Banner em loop mudo inline, sem controles, com fallback CSS.
const camp = read('src/ui/CampMenu.js');
assert.match(camp, /class="camp-banner-video" autoplay muted loop playsinline/);
assert.match(camp, /poster="\$\{publicAssetUrl\('\/banner-cangaceiros-fogueira\.jpg\?v=2'\)\}"/);
assert.match(camp, /src="\$\{publicAssetUrl\('\/banner-cangaceiros-fogueira\.mp4\?v=2'\)\}" type="video\/mp4"/);
assert.ok(!/camp-banner-video[^>]*controls/.test(camp), 'sem controles');
assert.match(camp, /prefers-reduced-motion: reduce/, 'reduced motion sem vídeo');
assert.match(camp, /video-failed/, 'erro esconde o vídeo e mostra a cena CSS');
assert.match(camp, /camp-scene/, 'cena CSS continua como fallback');
assert.match(camp, /querySelector\('\.camp-banner-video'\)\?\.pause\(\)/, 'pausa ao sair');

const css = read('src/ui/styles/cordel.css');
assert.match(css, /\.camp-banner-video \{[^}]*object-fit: cover/s, 'cover no banner');
assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.camp-banner-video/);

// Servidor entrega o asset do dist com Range e CSP liberando mídia própria.
const server = read('server.mjs');
assert.match(server, /'\/banner-cangaceiros-fogueira\.mp4': \{/);
assert.match(server, /contentType: 'video\/mp4'/);
assert.match(
  server,
  /path\.join\(__dirname, 'public', 'banner-cangaceiros-fogueira\.mp4'\)/,
);
assert.match(server, /'\/banner-cangaceiros-fogueira\.jpg': \{/);
assert.match(server, /contentType: 'image\/jpeg'/);
assert.match(
  server,
  /path\.join\(__dirname, 'public', 'banner-cangaceiros-fogueira\.jpg'\)/,
);
// CodeQL (path expression): nenhum dado da requisição monta caminho.
assert.ok(
  !/path\.join\([^)]*pathname/.test(server),
  'caminho do asset não usa pathname da requisição',
);
assert.match(server, /const \{ contentType, filePaths, cacheControl \} = STATIC_ASSETS\[pathname\];/);
assert.match(server, /Accept-Ranges': 'bytes'/, 'streaming com Range');
assert.match(server, /writeHead\(206/, 'resposta parcial 206');
assert.match(server, /media-src 'self'/, 'CSP libera o vídeo da própria origem');

console.log('test-banner-video: ok');
