import zlib from 'node:zlib';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import config from '../config/index.js';
import { getStorageMode } from './data/store.js';
import swaggerSpec from './docs/swagger.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import mocksRoutes from './routes/mocks.routes.js';
import edtRoutes from './routes/edt.routes.js';
import seancesRoutes from './routes/seances.routes.js';
import qrRoutes from './routes/qr.routes.js';
import { auditRouter, notificationsRouter } from './routes/audit.routes.js';
import presencesRoutes from './routes/presences.routes.js';
import justificatifsRoutes from './routes/justificatifs.routes.js';
import { exclusionsRouter, verifyRouter } from './routes/exclusions.routes.js';
import resourcesRoutes from './routes/resources.routes.js';
import rattrapagesRoutes from './routes/rattrapages.routes.js';
import progresRoutes from './routes/progres.routes.js';
import wishesRoutes from './routes/wishes.routes.js';
import supervisionRoutes from './routes/supervision.routes.js';
import cvRoutes from './routes/cv.routes.js';
import governanceRoutes from './routes/governance.routes.js';
import editionsRoutes from './routes/editions.routes.js';
import dashboardsRoutes from './routes/dashboards.routes.js';
import academicRoutes from './routes/academic.routes.js';
import schedulesRoutes from './routes/schedules.routes.js';
import delegationsRoutes from './routes/delegations.routes.js';

interface HttpError extends Error {
  status?: number;
}

function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const normalizedOrigin = origin.replace(/\/+$/, '');
  const configuredOrigins = config.app.corsOrigin
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (
    configuredOrigins.includes('*') ||
    configuredOrigins.includes(normalizedOrigin) ||
    normalizedOrigin === 'http://localhost:3000' ||
    normalizedOrigin === 'http://127.0.0.1:3000'
  ) {
    return true;
  }
  if (config.app.env !== 'production') {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        if (parsed.port === '3000') return true;
        const host = parsed.hostname;
        if (
          host === 'localhost' ||
          host === '127.0.0.1' ||
          /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
          /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
          /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)
        ) {
          return true;
        }
      }
    } catch {
      return false;
    }
  }
  return false;
}
const app: Express = express();

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedCorsOrigin(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin '${origin ?? ''}' not allowed by CORS`));
      }
    },
    credentials: true,
  })
);
app.use(express.json());

// Gzip compression for JSON payloads >= 1 KB to speed up API transfers
app.use((req: Request, res: Response, next: NextFunction) => {
  const acceptEncoding = req.headers['accept-encoding'] ?? '';
  if (typeof acceptEncoding !== 'string' || !acceptEncoding.includes('gzip')) {
    return next();
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return originalJson(body);
    }
    const serialized = JSON.stringify(body);
    if (!serialized || serialized.length < 1024) {
      return originalJson(body);
    }
    const compressed = zlib.gzipSync(Buffer.from(serialized, 'utf8'));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', String(compressed.length));
    return res.end(compressed);
  }) as Response['json'];

  return next();
});

app.get('/', (_req: Request, res: Response) => {
  res.json({
    message: `${config.app.name} API is running`,
    health: '/api/health',
    docs: '/api-docs',
    storageMode: getStorageMode(),
  });
});

app.get('/api-docs.json', (_req: Request, res: Response) => {
  res.json(swaggerSpec);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/mocks', mocksRoutes);
app.use('/api/edt', edtRoutes);
app.use('/api/seances', seancesRoutes);
app.use('/api/seances', qrRoutes);
app.use('/api/audit', auditRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/presences', presencesRoutes);
app.use('/api/justificatifs', justificatifsRoutes);
app.use('/api/exclusions', exclusionsRouter);
app.use('/api/verify', verifyRouter);
app.use('/api/resources', resourcesRoutes);
app.use('/api/rattrapages', rattrapagesRoutes);
app.use('/api/progres', progresRoutes);
app.use('/api/wishes', wishesRoutes);
app.use('/api/supervision', supervisionRoutes);
app.use('/api/cv', cvRoutes);
app.use('/api/governance', governanceRoutes);
app.use('/api/editions', editionsRoutes);
app.use('/api/dashboards', dashboardsRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/schedules', schedulesRoutes);
app.use('/api/delegations', delegationsRoutes);

app.use((err: HttpError, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
  });
});

export default app;
