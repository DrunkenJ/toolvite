// TOOLVITE 브랜드 사이트 (www.toolvite.com) — 정적 사이트 서버
// NAS에서 PM2로 실행, Cloudflare Tunnel이 https://www.toolvite.com → http://localhost:PORT 로 연결
const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 3400;
const CANONICAL_HOST = 'www.toolvite.com';
const PUBLIC_DIR = path.join(__dirname, 'public');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

// 방문자가 http로 접속했는지: Cloudflare가 붙이는 CF-Visitor({"scheme":"http"})를 우선 보고,
// 없으면 X-Forwarded-Proto. 둘 다 없으면(NAS 내부에서 localhost로 직접 접속) 판단하지 않음.
function visitorScheme(req) {
  const cfVisitor = req.headers['cf-visitor'];
  if (cfVisitor) {
    try { return JSON.parse(cfVisitor).scheme; } catch (e) { /* 무시 */ }
  }
  return (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || null;
}

// toolvite.com(루트 도메인) 또는 http 접속이면 https://www로 301 이동
app.use((req, res, next) => {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0];
  if (host === 'toolvite.com' || visitorScheme(req) === 'http') {
    return res.redirect(301, `https://${CANONICAL_HOST}${req.originalUrl}`);
  }
  next();
});

// 기본 보안 헤더
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// /index.html, /brand.html → 깔끔한 주소로 이동
app.get(/^\/(index|brand|product|features|gallery|buy)\.html$/, (req, res) => {
  const name = req.params[0];
  res.redirect(301, name === 'index' ? '/' : `/${name}`);
});

// 정적 파일: /brand → brand.html
app.use(express.static(PUBLIC_DIR, {
  extensions: ['html'],
  index: 'index.html',
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (/\.(webp|png|jpg|svg|css|js)$/.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
    }
  },
}));

// 헬스체크
app.get('/healthz', (req, res) => res.type('text').send('ok'));

// 404
app.use((req, res) => {
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

app.listen(PORT, () => {
  console.log(`[toolvite-site] listening on http://localhost:${PORT}`);
});
