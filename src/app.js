'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const express = require('express');
const cookieParser = require('cookie-parser');
const config = require('./config');
const { securityHeaders, requestId, requestLogger, noStore, checkOrigin, versionCheck } = require('./middlewares/security');
const { csrfProtection } = require('./middlewares/csrf');
const { apiLimiter } = require('./middlewares/rateLimiter');
const { requireAuth } = require('./middlewares/auth');
const { notFound, errorHandler } = require('./middlewares/error');

const app = express();

// Detrás del proxy de Render/Railway: necesario para IP real (rate limit) y cookies Secure.
if (config.isProd) app.set('trust proxy', 1);
app.disable('x-powered-by');

// Cadena de middleware, en orden:
app.use(requestId);                         // 1. ID único por petición
app.use(requestLogger);                     // 2. Log sin datos sensibles
app.use(securityHeaders);                   // 3. Helmet + CSP estricta
app.use(express.json({ limit: '10kb' }));   // 4. JSON con tope de tamaño
app.use(cookieParser());                    // 5. Lectura de cookies

app.get('/health', (req, res) => res.json({ ok: true }));

// API
app.use('/api', noStore, versionCheck, apiLimiter, checkOrigin, csrfProtection);  // 6-9. sin caché, rate limit, Origin, CSRF
app.use('/api/auth', require('./routes/auth'));
app.use('/api', requireAuth, require('./routes/finance'));          // 10. JWT obligatorio para datos
app.use('/api', notFound);

// Frontend
// La versión es un hash de los archivos del frontend: cambia sola en cada despliegue que los toque.
const PUBLIC = path.join(__dirname, '..', 'public');
const VERSION = crypto.createHash('sha256')
  .update(['index.html', 'styles.css', 'edo.css', 'theme.js', 'yakuza.js', 'dragon3d.js', 'ui.js', 'api.js'].map((f) => fs.readFileSync(path.join(PUBLIC, f))).join(''))
  .digest('hex').slice(0, 10);
const INDEX = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8').replaceAll('__V__', VERSION)
  .replace('<html', config.registrationClosed ? '<html data-registro="cerrado"' : '<html');
app.locals.version = VERSION;

// El HTML nunca se guarda en caché; JS y CSS llevan ?v=<hash> en su URL, así que se pueden guardar un año:
// cuando cambian, cambia la URL y el navegador los descarga de nuevo.
// Los textos (HTML, JS, CSS, SVG) se comprimen una sola vez al arrancar: pesan la cuarta parte al viajar.
const br = (b) => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } });
const PACKED = new Map();
for (const f of fs.readdirSync(PUBLIC, { recursive: true })) {
  if (/\.(js|css|svg)$/.test(f) && f !== 'sw.js') PACKED.set(`/${f.split(path.sep).join('/')}`, br(fs.readFileSync(path.join(PUBLIC, f))));
}
const INDEX_BR = br(Buffer.from(INDEX));
const acceptsBr = (req) => /\bbr\b/.test(req.headers['accept-encoding'] || '');
const sendIndex = (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.vary('Accept-Encoding'); res.type('html');
  if (!acceptsBr(req)) return res.send(INDEX);
  res.setHeader('Content-Encoding', 'br'); return res.end(INDEX_BR);
};
const cacheFor = (p) => (/(^|[\\/])(sw\.js|offline\.(html|css))$|\.webmanifest$/.test(p) ? 'no-cache' // sin versión en la URL: siempre se revalidan
  : /[\\/](media|icons|edo)[\\/]/.test(p) && !/dragon3d-/.test(p) ? 'public, max-age=604800' : 'public, max-age=31536000, immutable');
app.get(['/', '/index.html'], sendIndex);
app.use((req, res, next) => {
  const body = (req.method === 'GET' || req.method === 'HEAD') && acceptsBr(req) && PACKED.get(req.path);
  if (!body) return next();
  res.vary('Accept-Encoding'); res.type(path.extname(req.path)); res.setHeader('Content-Encoding', 'br');
  res.setHeader('Cache-Control', cacheFor(req.path)); res.setHeader('Content-Length', body.length);
  return res.end(req.method === 'HEAD' ? undefined : body);
});
app.use(express.static(PUBLIC, {
  index: false,
  setHeaders(res, filePath) { res.setHeader('Cache-Control', cacheFor(filePath)); },
}));
app.use(notFound);
app.use(errorHandler);

module.exports = app;
