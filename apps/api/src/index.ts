import cors from 'cors';
import express from 'express';
import { env } from './config/env';
import { getSupabaseDbAdmin } from './config/supabase';
import { errorMiddleware } from './middlewares/error.middleware';
import { adminRouter, authRouter, businessRouter, favoritesRouter, searchRouter } from './modules';
import { asyncHandler } from './utils/async-handler';
import { ApiError } from './utils/api-error';
import { dropsRouter } from './modules/business/business.drops';
import { telemetryRouter } from './modules/telemetry/telemetry.routes';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.get(
  '/api/v1/categories',
  asyncHandler(async (_req, res) => {
    const { data, error } = await getSupabaseDbAdmin()
      .from('categories')
      .select('*')
      .order('name', { ascending: true });
    if (error) throw ApiError.internal(error.message);
    res.status(200).json({ success: true, data: data ?? [] });
  })
);

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/businesses', businessRouter);
app.use('/api/v1/favorites', favoritesRouter);
app.use('/api/v1/drops', dropsRouter);
app.use('/api/v1/search', searchRouter);
app.use('/api/v1/telemetry', telemetryRouter);
app.use('/api/admin', adminRouter);

app.use(errorMiddleware);

app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
});

export default app;
