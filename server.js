'use strict';

const path = require('path');
const express = require('express');
const { init, db, DB_FILE } = require('./src/db');
const auth = require('./src/auth');
const api = require('./src/api');
const messaging = require('./src/messaging');
const crud = require('./src/crud');

const app = express();
const PORT = Number(process.env.PORT || 3000);

init();

// Първо стартиране на празна база → създава се чиста инсталация
// (институция, учебна година, номенклатури, администратор alex4o).
// Така публикуваното копие работи веднага, без ръчни команди.
const installed = require('./src/install').installIfEmpty();
if (installed) console.log('  Извършена е начална инсталация:', JSON.stringify(installed));

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// CORS – интерфейсът може да бъде отворен и от друг адрес (вграден преглед,
// статично копие) и тогава заявките към /api идват от различен произход.
// Бисквитки не се споделят между произходи; сесията се носи от токен.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Session-Token');
    res.setHeader('Access-Control-Max-Age', '600');
    if (req.method === 'OPTIONS') return res.status(204).end();
  }
  next();
});

app.use(auth.loadUser);

// защитни заголовки
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; " +
      "script-src 'self' https://www.gstatic.com https://www.googletagmanager.com; " +
      "connect-src 'self' https://wbapp-iwlchsdbekmdhaebz5gx4u.apps.workbuddy.host https://*.google-analytics.com https://*.analytics.google.com https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com; " +
      "img-src 'self' data: https://www.googletagmanager.com; " +
      "style-src 'self' 'unsafe-inline'; font-src 'self' data:; " +
      "form-action 'self'; base-uri 'self'; frame-ancestors 'self'"
  );
  next();
});

app.use('/api', api);
app.use('/api', messaging);
app.use('/api', crud);

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.get('/health', (req, res) => res.json({ ok: true, db: DB_FILE }));

// SPA fallback (без API)
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Вътрешна грешка на сървъра.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    const y = db.prepare('SELECT name FROM academic_years WHERE is_current=1').get();
    console.log(`\n  НЕИСПУО – ПИГ „Св. Климент Охридски“`);
    console.log(`  Сървър: http://localhost:${PORT}`);
    console.log(`  База:   ${DB_FILE}`);
    console.log(`  Учебна година: ${y ? y.name : '—'}\n`);
  });
}

module.exports = app;
