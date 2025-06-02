import { Scheduler } from './scheduler';
import { DAGBuilder } from '../dag/dagBuilder';
import { Workflow } from '../types';

describe('Scheduler', () => {
  let scheduler: Scheduler;

  beforeEach(() => {
    scheduler = new Scheduler();
  });

  describe('schedulePipeline', () => {
    it('should create a pipeline run with initial status pending', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      expect(run.status).toBe('pending');
      expect(run.workflowId).toBe('workflow-1');
      expect(run.jobs.size).toBe(1);
    });

    it('should initialize all jobs as pending', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          a: {
            name: 'A',
            steps: [{ name: 'step1', run: 'echo a' }],
          },
          b: {
            name: 'B',
            steps: [{ name: 'step1', run: 'echo b' }],
            needs: ['a'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      for (const job of run.jobs.values()) {
        expect(job.status).toBe('pending');
      }
    });
  });

  describe('getNextReadyJob', () => {
    it('should return the first ready job', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          a: {
            name: 'A',
            steps: [{ name: 'step1', run: 'echo a' }],
          },
          b: {
            name: 'B',
            steps: [{ name: 'step1', run: 'echo b' }],
            needs: ['a'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      const nextJob = scheduler.getNextReadyJob(run.id);
      expect(nextJob).not.toBeNull();
      expect(nextJob!.jobId).toBe('a');
    });

    it('should not return jobs when dependencies are not met', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          a: {
            name: 'A',
            steps: [{ name: 'step1', run: 'echo a' }],
          },
          b: {
            name: 'B',
            steps: [{ name: 'step1', run: 'echo b' }],
            needs: ['a'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      // Mark job 'a' as running (not complete)
      scheduler.updateJobStatus(run.id, 'a', 'running');

      const nextJob = scheduler.getNextReadyJob(run.id);
      expect(nextJob).toBeNull();
    });

    it('should return next job after dependency completes', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          a: {
            name: 'A',
            steps: [{ name: 'step1', run: 'echo a' }],
          },
          b: {
            name: 'B',
            steps: [{ name: 'step1', run: 'echo b' }],
            needs: ['a'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      // Initially 'a' is ready
      let nextJob = scheduler.getNextReadyJob(run.id);
      expect(nextJob!.jobId).toBe('a');

      // Complete 'a'
      scheduler.updateJobStatus(run.id, 'a', 'success');

      // Now 'b' should be ready
      nextJob = scheduler.getNextReadyJob(run.id);
      expect(nextJob!.jobId).toBe('b');
    });

    it('should not return a job twice if already running', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      const firstCall = scheduler.getNextReadyJob(run.id);
      expect(firstCall!.jobId).toBe('test');

      scheduler.updateJobStatus(run.id, 'test', 'running');

      const secondCall = scheduler.getNextReadyJob(run.id);
      expect(secondCall).toBeNull();
    });
  });

  describe('updateJobStatus', () => {
    it('should update job status', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      scheduler.updateJobStatus(run.id, 'test', 'running');
      expect(run.jobs.get('test')!.status).toBe('running');

      scheduler.updateJobStatus(run.id, 'test', 'success');
      expect(run.jobs.get('test')!.status).toBe('success');
    });

    it('should transition pipeline to running when first job starts', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');
      expect(run.status).toBe('pending');

      scheduler.updateJobStatus(run.id, 'test', 'running');
      expect(run.status).toBe('running');
    });

    it('should mark pipeline as success when all jobs succeed', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          a: {
            name: 'A',
            steps: [{ name: 'step1', run: 'echo a' }],
          },
          b: {
            name: 'B',
            steps: [{ name: 'step1', run: 'echo b' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      scheduler.updateJobStatus(run.id, 'a', 'success');
      scheduler.updateJobStatus(run.id, 'b', 'success');

      expect(run.status).toBe('success');
      expect(run.endTime).toBeDefined();
    });

    it('should mark pipeline as failure if any job fails', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          a: {
            name: 'A',
            steps: [{ name: 'step1', run: 'echo a' }],
          },
          b: {
            name: 'B',
            steps: [{ name: 'step1', run: 'echo b' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      scheduler.updateJobStatus(run.id, 'a', 'success');
      scheduler.updateJobStatus(run.id, 'b', 'failure');

      expect(run.status).toBe('failure');
      expect(run.endTime).toBeDefined();
    });

    it('should handle skipped jobs as completion', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          a: {
            name: 'A',
            steps: [{ name: 'step1', run: 'echo a' }],
          },
          b: {
            name: 'B',
            steps: [{ name: 'step1', run: 'echo b' }],
            needs: ['a'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      scheduler.updateJobStatus(run.id, 'a', 'skipped');
      const nextJob = scheduler.getNextReadyJob(run.id);

      expect(nextJob!.jobId).toBe('b');
    });
  });

  describe('addLog', () => {
    it('should append logs to job execution', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      scheduler.addLog(run.id, 'test', 'Log line 1');
      scheduler.addLog(run.id, 'test', 'Log line 2');

      const execution = run.jobs.get('test')!;
      expect(execution.logs.length).toBe(2);
      expect(execution.logs[0]).toBe('Log line 1');
      expect(execution.logs[1]).toBe('Log line 2');
    });
  });

  describe('getPipelineRun', () => {
    it('should retrieve scheduled pipeline run', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const scheduled = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      const retrieved = scheduler.getPipelineRun(scheduled.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.id).toBe(scheduled.id);
    });

    it('should return null for non-existent run', () => {
      const run = scheduler.getPipelineRun('non-existent');
      expect(run).toBeNull();
    });
  });

  describe('isJobRunningOrPending', () => {
    it('should detect running jobs', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const run = scheduler.schedulePipeline(workflow, dag, 'workflow-1');

      expect(scheduler.isJobRunningOrPending(run.id, 'test')).toBe(true);

      scheduler.updateJobStatus(run.id, 'test', 'running');
      expect(scheduler.isJobRunningOrPending(run.id, 'test')).toBe(true);

      scheduler.updateJobStatus(run.id, 'test', 'success');
      expect(scheduler.isJobRunningOrPending(run.id, 'test')).toBe(false);
    });
  });
});
