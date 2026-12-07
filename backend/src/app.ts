import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import apiRouter from './routes/index.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { HttpError } from './utils/httpError.js';

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const isVercel = Boolean(process.env.VERCEL);

// Always trust first proxy when running behind Vercel, Render, or production reverse proxies
// so express-rate-limit never throws ValidationError on X-Forwarded-For headers.
if (isProduction || isVercel) {
  app.set('trust proxy', 1);
}

app.disable('x-powered-by');
app.use(securityHeaders);

const configuredOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((o) => o.trim()).filter((o) => o && o !== '*')
  : ['http://localhost:5173'];

const allowedOriginSet = new Set<string>(configuredOrigins);
for (const origin of configuredOrigins) {
  try {
    const parsed = new URL(origin);
    if (parsed.hostname.startsWith('www.')) {
      allowedOriginSet.add(`${parsed.protocol}//${parsed.hostname.slice(4)}`);
    } else if (!parsed.hostname.includes('localhost')) {
      allowedOriginSet.add(`${parsed.protocol}//www.${parsed.hostname}`);
    }
  } catch {
    // Ignore malformed entries
  }
}
if (process.env.VERCEL_URL) {
  allowedOriginSet.add(`https://${process.env.VERCEL_URL.trim()}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  allowedOriginSet.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOriginSet.has(origin)) {
        return callback(null, true);
      }
      if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new HttpError(403, `Origin ${origin} not allowed by CORS`, 'CORS_FORBIDDEN'));
    },
    credentials: true,
  })
);

app.use(
  express.json({
    limit: '5mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(requestLogger);

const makeRateMessage = (message: string) => ({
  success: false,
  message,
  error: { code: 429, message },
});

const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: makeRateMessage('Too many requests from this IP. Please wait a minute and try again.'),
});
app.use(globalLimiter);

const formLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: makeRateMessage(
    'Form submission limit reached. Please wait a moment before sending another request or contact us via WhatsApp.'
  ),
});
app.use('/api/bookings', formLimiter);
app.use('/api/enquiries', formLimiter);
app.use('/api/drivers', formLimiter);

const securityLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: makeRateMessage('Too many verification requests. Please retry shortly.'),
});
app.use('/api/security', securityLimiter);
app.use('/api/track', securityLimiter);

const accountLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: makeRateMessage('Account request limit reached. Please pause briefly.'),
});
app.use('/api/account', accountLimiter);
app.use('/api/payments', accountLimiter);

app.use('/api', apiRouter);

app.get('/', (_req, res) => {
  res.json({
    name: 'Shree Krishna Group Transportation API',
    status: 'online',
    version: '2.0.0',
    documentation: '/api/health',
  });
});

app.all('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint '${req.originalUrl}' not found. Please refer to /api/health for available services.`,
    error: {
      code: 404,
      message: `API endpoint '${req.originalUrl}' not found.`,
    },
  });
});

app.use(errorHandler);

export default app;

