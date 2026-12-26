import 'dotenv/config';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 4000;
const HOST = '0.0.0.0';

const app = createApp();

// Root endpoint for quick verification in a browser on Render
app.get('/', (_req, res) => {
  res.json({
    service: 'Flywheel Moment of Inertia Lab API',
    status: 'running',
    health: '/api/health',
  });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Flywheel Lab backend listening on http://${HOST}:${PORT}`);
});

function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
