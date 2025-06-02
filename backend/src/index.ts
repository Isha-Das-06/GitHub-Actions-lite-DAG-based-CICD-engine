import { WorkflowParser } from './parser/workflowParser';
import { DAGBuilder } from './dag/dagBuilder';
import { Scheduler } from './scheduler/scheduler';
import { WorkerPool } from './workers/workerPool';
import { ArtifactCache } from './cache/artifactCache';
import { DatabaseManager } from './database/database';
import { WebhookServer } from './server/webhookServer';
import { v4 as uuid } from 'uuid';
import * as fs from 'fs';
import * as path from 'path';

class CICDEngine {
  private webhookServer: WebhookServer;
  private scheduler: Scheduler;
  private workerPool: WorkerPool;
  private artifactCache: ArtifactCache;
  private database: DatabaseManager;
  private workflows: Map<string, any> = new Map();

  constructor(port: number = 3000) {
    this.webhookServer = new WebhookServer(port);
    this.scheduler = new Scheduler();
    this.workerPool = new WorkerPool(4);
    this.artifactCache = new ArtifactCache('./artifacts-cache');
    this.database = new DatabaseManager('./data');

    this.setupEventHandlers();
    this.startScheduler();
  }

  private setupEventHandlers(): void {
    this.webhookServer.on('push', (pushData: any) => {
      console.log(`Push event received: ${pushData.repository}`);
      this.triggerWorkflow(pushData);
    });

    this.webhookServer.on('workflow:upload', (data: any, callback: Function) => {
      const workflowId = uuid();
      const workflow = WorkflowParser.parse(data.content);

      this.workflows.set(workflowId, {
        id: workflowId,
        name: data.name || workflow.name,
        content: data.content,
        workflow,
      });

      this.database.saveWorkflow(workflowId, data.name || workflow.name, data.content);
      console.log(`Workflow uploaded: ${workflowId}`);

      callback(workflowId);
    });

    this.webhookServer.on('workflow:trigger', (data: any, callback: Function) => {
      const { workflowId } = data;
      const workflowData = this.workflows.get(workflowId);

      if (!workflowData) {
        console.error(`Workflow not found: ${workflowId}`);
        callback(null);
        return;
      }

      const dag = DAGBuilder.build(workflowData.workflow);
      const run = this.scheduler.schedulePipeline(workflowData.workflow, dag, workflowId);

      this.database.savePipelineRun(run);
      console.log(`Pipeline scheduled: ${run.id}`);

      callback(run.id);
    });

    this.webhookServer.on('status:request', (data: any, callback: Function) => {
      const run = this.scheduler.getPipelineRun(data.runId);
      if (run) {
        const jobsArray = Array.from(run.jobs.entries()).map(([key, job]) => ({
          id: key,
          jobId: job.jobId,
          status: job.status,
          logs: job.logs,
        }));
        callback({
          id: run.id,
          status: run.status,
          startTime: run.startTime,
          endTime: run.endTime,
          jobs: jobsArray,
        });
      } else {
        callback(null);
      }
    });

    this.webhookServer.on('runs:list', (data: any, callback: Function) => {
      const runs = this.scheduler.getAllRuns();
      const runsArray = runs.map(run => ({
        id: run.id,
        workflowId: run.workflowId,
        status: run.status,
        startTime: run.startTime,
        endTime: run.endTime,
        jobCount: run.jobs.size,
      }));
      callback(runsArray);
    });

    this.webhookServer.on('artifacts:list', (data: any, callback: Function) => {
      const artifacts = this.artifactCache.getAllArtifacts();
      callback(artifacts);
    });

    this.webhookServer.on('workers:status', (data: any, callback: Function) => {
      const workers = this.workerPool.getWorkerStatus();
      const utilization = this.workerPool.getUtilization();
      callback({
        workers,
        utilization,
        capacity: this.workerPool.getCapacity(),
      });
    });

    this.workerPool.on('job:start', (data: any) => {
      console.log(`Job started: ${data.jobId} on ${data.workerId}`);
      this.webhookServer.broadcastJobUpdate(data.runId, data.jobId, {
        status: 'running',
      });
    });

    this.workerPool.on('job:complete', (data: any) => {
      console.log(`Job completed: ${data.jobId} - ${data.status}`);
    });

    this.workerPool.on('log', (data: any) => {
      this.webhookServer.broadcastLog(data.runId, data.jobId, data.message);
      this.scheduler.addLog(data.runId, data.jobId, data.message);
    });
  }

  private triggerWorkflow(pushData: any): void {
    for (const [workflowId, workflowData] of this.workflows) {
      const workflow = workflowData.workflow;
      if (workflow.on.push) {
        const branches = workflow.on.push.branches || ['*'];
        const ref = pushData.ref.split('/').pop();

        const branchMatches = branches.some((b: string) =>
          b === '*' || b === ref || ref.startsWith(b.replace('*', ''))
        );

        if (branchMatches) {
          console.log(`Triggering workflow ${workflowId} for branch ${ref}`);
          const dag = DAGBuilder.build(workflow);
          const run = this.scheduler.schedulePipeline(workflow, dag, workflowId);
          this.database.savePipelineRun(run);
        }
      }
    }
  }

  private startScheduler(): void {
    const jobCompletionHandler = (data: any) => {
      const runId = data.runId;
      const jobId = data.jobId;
      const run = this.scheduler.getPipelineRun(runId);

      if (run) {
        this.scheduler.updateJobStatus(
          runId,
          jobId,
          data.status === 'success' ? 'success' : 'failure'
        );
        const jobExecution = run.jobs.get(jobId);
        if (jobExecution) {
          this.database.saveJobExecution(runId, jobExecution);
        }
        this.database.savePipelineRun(run);
        this.webhookServer.broadcastStatus(runId, run.status);
      }
    };

    this.workerPool.on('job:complete', jobCompletionHandler);

    setInterval(() => {
      const runs = this.scheduler.getAllRuns().filter(
        run => run.status === 'pending' || run.status === 'running'
      );

      for (const run of runs) {
        const nextJob = this.scheduler.getNextReadyJob(run.id);

        if (nextJob && !this.scheduler.isJobRunningOrPending(run.id, nextJob.jobId)) {
          const worker = this.workerPool.getIdleWorker();
          if (worker) {
            this.scheduler.updateJobStatus(run.id, nextJob.jobId, 'running');
            this.workerPool.assignJob(run.id, nextJob.jobId, nextJob);
          }
        }

        if (run.status === 'success' || run.status === 'failure') {
          this.database.savePipelineRun(run);
        }
      }
    }, 1000);
  }

  loadWorkflowsFromDisk(workflowsDir: string): void {
    if (!fs.existsSync(workflowsDir)) {
      console.log(`Workflows directory not found: ${workflowsDir}`);
      return;
    }

    const files = fs.readdirSync(workflowsDir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));

    for (const file of files) {
      const filePath = path.join(workflowsDir, file);
      const workflowId = uuid();

      try {
        const workflow = WorkflowParser.parseFile(filePath);
        const content = fs.readFileSync(filePath, 'utf-8');

        this.workflows.set(workflowId, {
          id: workflowId,
          name: workflow.name,
          content,
          workflow,
        });

        this.database.saveWorkflow(workflowId, workflow.name, content);
        console.log(`Loaded workflow: ${workflow.name} (${workflowId})`);
      } catch (error: any) {
        console.error(`Failed to load workflow ${file}:`, error.message);
      }
    }
  }

  getStatus(): any {
    return {
      workers: this.workerPool.getWorkerStatus(),
      activeRuns: this.scheduler.getActiveRuns().length,
      queuedRuns: this.scheduler.getQueuedRuns().length,
      workflows: this.workflows.size,
      utilization: this.workerPool.getUtilization(),
    };
  }
}

const engine = new CICDEngine(3000);
engine.loadWorkflowsFromDisk('./workflows');

console.log('GitHub Actions-lite CI/CD Engine started');
console.log('Webhook server listening on http://localhost:3000');
console.log('WebSocket available at ws://localhost:3000');

setInterval(() => {
  const status = engine.getStatus();
  console.log(`[Status] Workers: ${status.workers.length}, Active: ${status.activeRuns}, Queued: ${status.queuedRuns}, Utilization: ${status.utilization.toFixed(1)}%`);
}, 30000);

export default engine;
