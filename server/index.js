import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './db.js';

// Routes
import authRouter from './routes/auth.js';
import dashboardRouter from './routes/dashboard.js';
import partiesRouter from './routes/parties.js';
import invoicesRouter from './routes/invoices.js';
import itemsRouter from './routes/items.js';
import transactionsRouter from './routes/transactions.js';
import balanceRouter from './routes/balance.js';
import reportsRouter from './routes/reports.js';
import auditRouter from './routes/audit.js';
import settingsRouter from './routes/settings.js';
import exportsRouter from './routes/exports.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Basic Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // limit each IP to 300 requests per window
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', limiter);

// API Routes — all under /api/v1
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/dashboard', dashboardRouter);
app.use('/api/v1/parties', partiesRouter);
app.use('/api/v1/invoices', invoicesRouter);
app.use('/api/v1/items', itemsRouter);
app.use('/api/v1/transactions', transactionsRouter);
app.use('/api/v1/balance', balanceRouter);
app.use('/api/v1/reports', reportsRouter);
app.use('/api/v1/audit', auditRouter);
app.use('/api/v1/settings', settingsRouter);
app.use('/api/v1/exports', exportsRouter);

// Serve static files in production
const distPath = path.join(__dirname, '../dist');
app.use(express.static(distPath));

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

// Initialize DB and start server
async function startServer() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`⚡ Maestro Pro server running on http://localhost:${PORT}`);
  });
}

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Error:', err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

if (process.env.NODE_ENV !== 'production' || process.env.VERCEL !== '1') {
  if (process.argv[1] === fileURLToPath(import.meta.url) || !process.env.VERCEL) {
    startServer();
  }
} else {
  initDatabase().catch(console.error);
}

export default app;
