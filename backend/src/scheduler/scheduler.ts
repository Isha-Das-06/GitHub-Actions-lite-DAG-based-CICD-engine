import {
  PipelineRun,
  DAG,
  JobExecution,
  WorkflowJob,
} from '../types';
import { DAGBuilder } from '../dag/dagBuilder';
import { v4 as uuid } from 'uuid';

export class Scheduler {
  private queue: PipelineRun[] = [];
  private activeRuns = new Map<string, PipelineRun>();

  schedulePipeline(workflow: any, dag: DAG, workflowId: string): PipelineRun {
    const run: PipelineRun = {
      id: uuid(),
      workflowId,
      status: 'pending',
      startTime: new Date(),
      jobs: new Map(),
      dag,
    };

    for (const nodeId of dag.nodes.keys()) {
      run.jobs.set(nodeId, {
        id: uuid(),
        jobId: nodeId,
        status: 'pending',
        logs: [],
        artifacts: [],
      });
    }

    this.queue.push(run);
    this.activeRuns.set(run.id, run);
    return run;
  }

  getNextReadyJob(runId: string): JobExecution | null {
    const run = this.activeRuns.get(runId);
    if (!run) return null;

    const completedJobs = new Set<string>();
    for (const [jobId, execution] of run.jobs) {
      if (execution.status === 'success' || execution.status === 'skipped') {
        completedJobs.add(jobId);
      }
    }

    const readyNodeIds = DAGBuilder.getReadyJobs(run.dag, completedJobs);

    for (const nodeId of readyNodeIds) {
      const job = run.jobs.get(nodeId);
      if (job && job.status === 'pending') {
        return job;
      }
    }

    return null;
  }

  isJobRunningOrPending(runId: string, jobId: string): boolean {
    const run = this.activeRuns.get(runId);
    if (!run) return false;
    const job = run.jobs.get(jobId);
    return job ? job.status === 'running' || job.status === 'pending' : false;
  }

  updateJobStatus(
    runId: string,
    jobId: string,
    status: 'running' | 'success' | 'failure' | 'skipped'
  ): void {
    const run = this.activeRuns.get(runId);
    if (!run) return;

    const job = run.jobs.get(jobId);
    if (!job) return;

    job.status = status;
    if (status === 'running') {
      job.startTime = new Date();
    } else {
      job.endTime = new Date();
    }

    this.updatePipelineStatus(runId);
  }

  addLog(runId: string, jobId: string, message: string): void {
    const run = this.activeRuns.get(runId);
    if (!run) return;

    const job = run.jobs.get(jobId);
    if (!job) return;

    job.logs.push(message);
  }

  private updatePipelineStatus(runId: string): void {
    const run = this.activeRuns.get(runId);
    if (!run) return;

    let allCompleted = true;
    let anyFailed = false;

    for (const job of run.jobs.values()) {
      if (job.status === 'pending' || job.status === 'running') {
        allCompleted = false;
      }
      if (job.status === 'failure') {
        anyFailed = true;
      }
    }

    if (allCompleted) {
      run.status = anyFailed ? 'failure' : 'success';
      run.endTime = new Date();
    } else if (run.status !== 'running') {
      run.status = 'running';
    }
  }

  getPipelineRun(runId: string): PipelineRun | null {
    return this.activeRuns.get(runId) || null;
  }

  getAllRuns(): PipelineRun[] {
    return Array.from(this.activeRuns.values());
  }

  getQueuedRuns(): PipelineRun[] {
    return this.queue.filter(run => run.status === 'pending');
  }

  getActiveRuns(): PipelineRun[] {
    return Array.from(this.activeRuns.values()).filter(
      run => run.status === 'running'
    );
  }
}
