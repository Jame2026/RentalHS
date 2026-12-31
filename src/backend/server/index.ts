import { app } from "./app";
import { ownerPrisma } from "../database/prisma";
import { startNotificationWorker } from "../modules/notifications/notification.queue";
import { startDailyNotificationScheduler } from "../modules/notifications/notification.scheduler";

const host = process.env.API_HOST ?? "127.0.0.1";
const port = Number(process.env.API_PORT ?? 5000);

const stopWorker = startNotificationWorker(ownerPrisma);
const stopScheduler = startDailyNotificationScheduler(ownerPrisma);

const server = app.listen(port, host, () => {
  console.log(`[api] Express server listening on http://${host}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stopScheduler();
    stopWorker();
    server.close(() => process.exit(0));
  });
}
