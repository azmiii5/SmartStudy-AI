import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`[SmartStudy AI Server] Berjalan di http://localhost:${env.port}`);
});
