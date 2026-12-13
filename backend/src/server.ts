import app from './app';
import { env } from './config/env';
import { initDatabase } from './db/init';
import { runScheduledNotifications, startNotificationScheduler } from './services/notificationService';

async function bootstrap() {
  try {
    await initDatabase();
    await runScheduledNotifications();
    startNotificationScheduler();
    app.listen(env.port, () => {
      console.log(`DigiLibrary Backend running on http://localhost:${env.port}`);
      console.log(`Database Mode: ${env.useInMemoryPg ? 'In-Memory PostgreSQL (pg-mem)' : 'PostgreSQL'}`);
      console.log('In-App Notification Scheduler: Active');
    });
  } catch (err) {
    console.error('Failed to start DigiLibrary backend:', err);
    process.exit(1);
  }
}

bootstrap();
