import * as fs from 'fs';
import * as path from 'path';
import { PipelineRun, JobExecution } from '../types';

export class DatabaseManager {
  private dataDir: string;

  constructor(dataDir: string = './data') {
    this.dataDir = dataDir;
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  }

  private ensureDir(dir: string): void {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  saveWorkflow(id: string, name: string, content: string): void {
    const workflowsDir = path.join(this.dataDir, 'workflows');
    this.ensureDir(workflowsDir);

    const filePath = path.join(workflowsDir, `${id}.json`);
    fs.writeFileSync(filePath, JSON.stringify({ id, name, content, createdAt: new Date() }, null, 2));
  }

  getWorkflow(id: string): { id: string; name: string; content: string } | null {
    const filePath = path.join(this.dataDir, 'workflows', `${id}.json`);
    if (!fs.existsSync(filePath)) return null;

    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return { id: data.id, name: data.name, content: data.content };
  }

  getAllWorkflows(): Array<{ id: string; name: string; content: string }> {
    const workflowsDir = path.join(this.dataDir, 'workflows');
    if (!fs.existsSync(workflowsDir)) return [];

    return fs.readdirSync(workflowsDir)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const data = JSON.parse(fs.readFileSync(path.join(workflowsDir, f), 'utf-8'));
        return { id: data.id, name: data.name, content: data.content };
      });
  }

  savePipelineRun(run: PipelineRun): void {
    const runsDir = path.join(this.dataDir, 'runs');
    this.ensureDir(runsDir);

    const jobs: Record<string, any> = {};
    for (const [key, job] of run.jobs) {
      jobs[key] = job;
    }

    const data = {
      id: run.id,
      workflowId: run.workflowId,
      status: run.status,
      startTime: run.startTime,
      endTime: run.endTime,
      jobs,
    };

    const filePath = path.join(runsDir, `${run.id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  getPipelineRun(id: string): PipelineRun | null {
    const filePath = path.join(this.dataDir, 'runs', `${id}.json`);
    if (!fs.existsSync(filePath)) return null;

    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const jobs = new Map(Object.entries(data.jobs || {}));

    return {
      id: data.id,
      workflowId: data.workflowId,
      status: data.status,
      startTime: new Date(data.startTime),
      endTime: data.endTime ? new Date(data.endTime) : undefined,
      jobs,
      dag: { nodes: new Map(), edges: new Map() },
    };
  }

  getAllPipelineRuns(): PipelineRun[] {
    const runsDir = path.join(this.dataDir, 'runs');
    if (!fs.existsSync(runsDir)) return [];

    return fs.readdirSync(runsDir)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const data = JSON.parse(fs.readFileSync(path.join(runsDir, f), 'utf-8'));
        const jobs = new Map(Object.entries(data.jobs || {}));
        return {
          id: data.id,
          workflowId: data.workflowId,
          status: data.status,
          startTime: new Date(data.startTime),
          endTime: data.endTime ? new Date(data.endTime) : undefined,
          jobs,
          dag: { nodes: new Map(), edges: new Map() },
        };
      })
      .sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
  }

  getPipelineRunsByWorkflow(workflowId: string): PipelineRun[] {
    return this.getAllPipelineRuns().filter(run => run.workflowId === workflowId);
  }

  saveJobExecution(runId: string, execution: JobExecution): void {
    const execDir = path.join(this.dataDir, 'executions', runId);
    this.ensureDir(execDir);

    const data = {
      id: execution.id,
      jobId: execution.jobId,
      status: execution.status,
      startTime: execution.startTime,
      endTime: execution.endTime,
      logs: execution.logs,
      artifacts: execution.artifacts,
      outputs: execution.outputs,
    };

    const filePath = path.join(execDir, `${execution.id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  getJobExecution(id: string): JobExecution | null {
    const execDir = path.join(this.dataDir, 'executions');
    if (!fs.existsSync(execDir)) return null;

    for (const runDir of fs.readdirSync(execDir)) {
      const filePath = path.join(execDir, runDir, `${id}.json`);
      if (fs.existsSync(filePath)) {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        return {
          id: data.id,
          jobId: data.jobId,
          status: data.status,
          startTime: data.startTime ? new Date(data.startTime) : undefined,
          endTime: data.endTime ? new Date(data.endTime) : undefined,
          logs: data.logs || [],
          artifacts: data.artifacts || [],
          outputs: data.outputs || {},
        };
      }
    }
    return null;
  }

  getJobExecutionsByRun(runId: string): JobExecution[] {
    const execDir = path.join(this.dataDir, 'executions', runId);
    if (!fs.existsSync(execDir)) return [];

    return fs.readdirSync(execDir)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const data = JSON.parse(fs.readFileSync(path.join(execDir, f), 'utf-8'));
        return {
          id: data.id,
          jobId: data.jobId,
          status: data.status,
          startTime: data.startTime ? new Date(data.startTime) : undefined,
          endTime: data.endTime ? new Date(data.endTime) : undefined,
          logs: data.logs || [],
          artifacts: data.artifacts || [],
          outputs: data.outputs || {},
        };
      });
  }

  saveArtifact(id: string, contentHash: string, size: number, path: string, metadata: Record<string, any>): void {
    const artifactsDir = path.join(this.dataDir, 'artifacts-meta');
    this.ensureDir(artifactsDir);

    const data = {
      id,
      contentHash,
      size,
      path,
      metadata,
      uploadedAt: new Date(),
    };

    const filePath = path.join(artifactsDir, `${contentHash}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  getArtifact(contentHash: string): any | null {
    const filePath = path.join(this.dataDir, 'artifacts-meta', `${contentHash}.json`);
    if (!fs.existsSync(filePath)) return null;

    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  }

  getAllArtifacts(): any[] {
    const artifactsDir = path.join(this.dataDir, 'artifacts-meta');
    if (!fs.existsSync(artifactsDir)) return [];

    return fs.readdirSync(artifactsDir)
      .filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(fs.readFileSync(path.join(artifactsDir, f), 'utf-8')))
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  }

  deleteArtifact(contentHash: string): void {
    const filePath = path.join(this.dataDir, 'artifacts-meta', `${contentHash}.json`);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  close(): void {}
}
