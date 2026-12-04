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

interface HttpError extends Error {
  status?: number;
}

const app: Express = express();

app.use(
  cors({
    origin: (origin, callback) => {
      // Non-browser requests (curl, server-side fetch) send no Origin header.
      if (!origin) return callback(null, true);
      if (origin === config.app.corsOrigin) return callback(null, true);
      // Next.js falls back to another port when 3000 is busy, so in
      // development accept any localhost / 127.0.0.1 origin.
      const isLocalDevOrigin =
        config.app.env !== 'production' &&
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
      callback(null, isLocalDevOrigin);
    },
    credentials: true,
  })
);
app.use(express.json());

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

app.use((err: HttpError, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
  });
});

export default app;
