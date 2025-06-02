export interface WorkflowJob {
  name: string;
  runs_on?: string;
  steps: Step[];
  needs?: string[];
  if?: string;
  strategy?: MatrixStrategy;
  outputs?: Record<string, string>;
  env?: Record<string, string>;
}

export interface MatrixStrategy {
  matrix: Record<string, string[] | number[]>;
  fail_fast?: boolean;
  max_parallel?: number;
}

export interface Step {
  name: string;
  run?: string;
  uses?: string;
  with?: Record<string, string>;
  env?: Record<string, string>;
  if?: string;
  id?: string;
}

export interface Workflow {
  name: string;
  on: TriggerConfig;
  jobs: Record<string, WorkflowJob>;
  env?: Record<string, string>;
}

export interface TriggerConfig {
  push?: {
    branches?: string[];
    paths?: string[];
  };
  pull_request?: {
    branches?: string[];
  };
  schedule?: CronSchedule[];
  workflow_dispatch?: Record<string, any>;
}

export interface CronSchedule {
  cron: string;
}

export interface DAGNode {
  id: string;
  name: string;
  job: WorkflowJob;
  dependencies: string[];
  matrixVariant?: Record<string, string | number>;
}

export interface DAG {
  nodes: Map<string, DAGNode>;
  edges: Map<string, Set<string>>;
}

export interface JobExecution {
  id: string;
  jobId: string;
  status: 'pending' | 'running' | 'success' | 'failure' | 'skipped';
  startTime?: Date;
  endTime?: Date;
  logs: string[];
  artifacts: Artifact[];
  outputs?: Record<string, string>;
}

export interface Artifact {
  id: string;
  contentHash: string;
  size: number;
  path: string;
  uploadedAt: Date;
}

export interface WorkerPool {
  workers: Worker[];
  capacity: number;
}

export interface Worker {
  id: string;
  status: 'idle' | 'working' | 'offline';
  currentJobId?: string;
  completedJobs: number;
}

export interface PipelineRun {
  id: string;
  workflowId: string;
  status: 'pending' | 'running' | 'success' | 'failure';
  startTime: Date;
  endTime?: Date;
  jobs: Map<string, JobExecution>;
  dag: DAG;
}

export interface CacheEntry {
  id: string;
  contentHash: string;
  path: string;
  size: number;
  metadata: Record<string, any>;
  createdAt: Date;
}
