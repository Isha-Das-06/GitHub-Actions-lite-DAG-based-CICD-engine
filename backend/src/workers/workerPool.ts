import { Worker, JobExecution } from '../types';
import { v4 as uuid } from 'uuid';
import { execSync } from 'child_process';
import { EventEmitter } from 'events';

export class WorkerPool extends EventEmitter {
  private workers: Worker[] = [];
  private capacity: number;
  private jobQueue: Map<string, JobExecution> = new Map();

  constructor(capacity: number = 4) {
    super();
    this.capacity = capacity;
    this.initializeWorkers();
  }

  private initializeWorkers(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.workers.push({
        id: `worker-${uuid()}`,
        status: 'idle',
        completedJobs: 0,
      });
    }
  }

  getIdleWorker(): Worker | null {
    return this.workers.find(w => w.status === 'idle') || null;
  }

  assignJob(runId: string, jobId: string, execution: JobExecution): boolean {
    const worker = this.getIdleWorker();
    if (!worker) return false;

    worker.status = 'working';
    worker.currentJobId = jobId;
    this.jobQueue.set(jobId, execution);

    setImmediate(() => {
      this.executeJob(worker, runId, jobId, execution);
    });

    return true;
  }

  private executeJob(
    worker: Worker,
    runId: string,
    jobId: string,
    execution: JobExecution
  ): void {
    try {
      this.emit('job:start', { runId, jobId, workerId: worker.id });

      const command = `echo "Starting job ${jobId}"`;
      const output = execSync(command, { encoding: 'utf-8', stdio: 'pipe' });

      execution.logs.push(output);
      this.emit('log', { runId, jobId, message: output });

      setTimeout(() => {
        execution.status = 'success';
        execution.endTime = new Date();
        worker.completedJobs++;
        worker.status = 'idle';
        worker.currentJobId = undefined;

        this.emit('job:complete', {
          runId,
          jobId,
          workerId: worker.id,
          status: 'success',
        });
      }, 100);
    } catch (error: any) {
      execution.status = 'failure';
      execution.endTime = new Date();
      const errorMsg = error.message || 'Job execution failed';
      execution.logs.push(errorMsg);
      this.emit('log', { runId, jobId, message: `Error: ${errorMsg}` });

      worker.status = 'idle';
      worker.currentJobId = undefined;

      this.emit('job:complete', {
        runId,
        jobId,
        workerId: worker.id,
        status: 'failure',
      });
    }
  }

  getWorkerStatus(): Worker[] {
    return [...this.workers];
  }

  getUtilization(): number {
    const busy = this.workers.filter(w => w.status === 'working').length;
    return (busy / this.capacity) * 100;
  }

  getCapacity(): number {
    return this.capacity;
  }

  scalePool(newCapacity: number): void {
    if (newCapacity > this.capacity) {
      const diff = newCapacity - this.capacity;
      for (let i = 0; i < diff; i++) {
        this.workers.push({
          id: `worker-${uuid()}`,
          status: 'idle',
          completedJobs: 0,
        });
      }
    }
    this.capacity = newCapacity;
  }
}
