import express from 'express';
import cors from 'cors';
import config from '../config/index.js';
import healthRoutes from './routes/health.routes.js';

const app = express();

app.use(
  cors({
    origin: config.app.corsOrigin,
    credentials: true,
  })
);
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({
    message: `${config.app.name} API is running`,
    health: '/api/health',
  });
});

app.use('/api/health', healthRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
  });
});

export default app;
