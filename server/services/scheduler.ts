import { orchestrateCommand } from './agents/masterAgent.ts';
import { computeNextRunAt } from './agents/toolRegistry.ts';
import { getDb, pushNotification, saveDb } from './database.ts';

let schedulerStarted = false;

export function startSchedulerWorker() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  // Poll every 15 seconds on the server so scheduled tasks run reliably
  // without relying on the browser or mobile client remaining open.
  setInterval(async () => {
    const db = getDb();
    const now = Date.now();
    const dueJobs = db.scheduledTasks.filter(
      (job) =>
        !job.isPaused &&
        job.nextRunAt &&
        new Date(job.nextRunAt).getTime() <= now
    );

    for (const job of dueJobs) {
      try {
        job.runCount += 1;
        job.lastRunAt = new Date().toISOString();
        if (job.scheduleType === 'once') {
          job.isPaused = true;
          job.nextRunAt = null;
        } else {
          job.nextRunAt = computeNextRunAt(job.scheduleType);
        }
        saveDb();

        const { task } = await orchestrateCommand({
          userId: job.userId,
          instruction: job.instruction,
          projectId: job.projectId,
          priority: job.priority,
        });
        job.lastStatus = task.status;
        job.updatedAt = new Date().toISOString();
        saveDb();
      } catch (err) {
        job.lastStatus = 'failed';
        job.updatedAt = new Date().toISOString();
        saveDb();
        pushNotification(
          job.userId,
          'Scheduled Task Failed',
          `${job.title}: ${err instanceof Error ? err.message : 'Execution error'}`,
          'error'
        );
      }
    }
  }, 15_000);
}
