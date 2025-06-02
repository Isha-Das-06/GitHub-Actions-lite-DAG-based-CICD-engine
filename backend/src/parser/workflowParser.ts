import * as YAML from 'yaml';
import { Workflow, WorkflowJob } from '../types';
import * as fs from 'fs';
import * as path from 'path';

export class WorkflowParser {
  static parseFile(filePath: string): Workflow {
    const content = fs.readFileSync(filePath, 'utf-8');
    return this.parse(content);
  }

  static parse(yamlContent: string): Workflow {
    const parsed = YAML.parse(yamlContent);
    return this.validateAndNormalize(parsed);
  }

  private static validateAndNormalize(parsed: any): Workflow {
    if (!parsed.name) {
      throw new Error('Workflow must have a name');
    }

    if (!parsed.on) {
      throw new Error('Workflow must have triggers (on)');
    }

    if (!parsed.jobs || Object.keys(parsed.jobs).length === 0) {
      throw new Error('Workflow must have at least one job');
    }

    const normalizedJobs: Record<string, WorkflowJob> = {};
    for (const [jobId, job] of Object.entries(parsed.jobs)) {
      normalizedJobs[jobId] = this.normalizeJob(job as any, jobId);
    }

    return {
      name: parsed.name,
      on: parsed.on,
      jobs: normalizedJobs,
      env: parsed.env || {},
    };
  }

  private static normalizeJob(job: any, jobId: string): WorkflowJob {
    if (!job.steps || job.steps.length === 0) {
      throw new Error(`Job '${jobId}' must have at least one step`);
    }

    return {
      name: job.name || jobId,
      runs_on: job.runs_on || job['runs-on'] || 'ubuntu-latest',
      steps: job.steps.map((step: any, idx: number) => ({
        name: step.name || `Step ${idx + 1}`,
        run: step.run,
        uses: step.uses,
        with: step.with || {},
        env: step.env || {},
        if: step.if,
        id: step.id || `step-${idx}`,
      })),
      needs: job.needs ? (Array.isArray(job.needs) ? job.needs : [job.needs]) : [],
      if: job.if,
      strategy: job.strategy,
      outputs: job.outputs || {},
      env: job.env || {},
    };
  }
}
