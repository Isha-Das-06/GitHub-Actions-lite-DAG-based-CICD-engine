import { Workflow, DAG, DAGNode, WorkflowJob } from '../types';
import { v4 as uuid } from 'uuid';

export class DAGBuilder {
  static build(workflow: Workflow): DAG {
    const nodes = new Map<string, DAGNode>();
    const edges = new Map<string, Set<string>>();

    for (const [jobId, job] of Object.entries(workflow.jobs)) {
      const expandedNodes = this.expandMatrixJob(jobId, job);

      for (const nodeId of expandedNodes) {
        nodes.set(nodeId, {
          id: nodeId,
          name: job.name || jobId,
          job,
          dependencies: [],
        });
        edges.set(nodeId, new Set());
      }
    }

    for (const [jobId, job] of Object.entries(workflow.jobs)) {
      const jobNodeIds = this.expandMatrixJob(jobId, job);

      if (job.needs && job.needs.length > 0) {
        for (const dependency of job.needs) {
          const depNodeIds = this.expandMatrixJob(dependency, workflow.jobs[dependency]);
          for (const jobNodeId of jobNodeIds) {
            const node = nodes.get(jobNodeId)!;
            for (const depNodeId of depNodeIds) {
              node.dependencies.push(depNodeId);
              edges.get(jobNodeId)?.add(depNodeId);
            }
          }
        }
      }
    }

    this.validateDAG(nodes);

    return { nodes, edges };
  }

  private static expandMatrixJob(jobId: string, job: WorkflowJob): string[] {
    if (!job.strategy || !job.strategy.matrix) {
      return [jobId];
    }

    const matrix = job.strategy.matrix;
    const matrixKeys = Object.keys(matrix);
    const matrixValues = matrixKeys.map(key => {
      const val = matrix[key];
      return Array.isArray(val) ? val : [val];
    });

    const combinations = this.cartesianProduct(matrixValues);
    return combinations.map(combo => {
      const variant: Record<string, string | number> = {};
      matrixKeys.forEach((key, idx) => {
        variant[key] = combo[idx];
      });
      return `${jobId}[${JSON.stringify(variant)}]`;
    });
  }

  private static cartesianProduct<T>(arrays: T[][]): T[][] {
    if (arrays.length === 0) return [[]];
    const [head, ...tail] = arrays;
    const tailProduct = this.cartesianProduct(tail);
    return head.flatMap(h => tailProduct.map(t => [h, ...t]));
  }

  private static validateDAG(nodes: Map<string, DAGNode>): void {
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    for (const nodeId of nodes.keys()) {
      if (!visited.has(nodeId)) {
        this.detectCycle(nodeId, nodes, visited, recursionStack);
      }
    }
  }

  private static detectCycle(
    nodeId: string,
    nodes: Map<string, DAGNode>,
    visited: Set<string>,
    recursionStack: Set<string>
  ): void {
    visited.add(nodeId);
    recursionStack.add(nodeId);

    const node = nodes.get(nodeId);
    if (!node) return;

    for (const depId of node.dependencies) {
      if (!visited.has(depId)) {
        this.detectCycle(depId, nodes, visited, recursionStack);
      } else if (recursionStack.has(depId)) {
        throw new Error(`Circular dependency detected: ${nodeId} -> ${depId}`);
      }
    }

    recursionStack.delete(nodeId);
  }

  static getTopologicalOrder(dag: DAG): string[] {
    const visited = new Set<string>();
    const result: string[] = [];

    const visit = (nodeId: string) => {
      if (visited.has(nodeId)) return;
      visited.add(nodeId);

      const node = dag.nodes.get(nodeId);
      if (!node) return;

      for (const depId of node.dependencies) {
        visit(depId);
      }

      result.push(nodeId);
    };

    for (const nodeId of dag.nodes.keys()) {
      visit(nodeId);
    }

    return result;
  }

  static getReadyJobs(dag: DAG, completedJobs: Set<string>): string[] {
    const ready: string[] = [];

    for (const [nodeId, node] of dag.nodes) {
      if (completedJobs.has(nodeId)) continue;

      const allDependenciesMet = node.dependencies.every(depId =>
        completedJobs.has(depId)
      );

      if (allDependenciesMet) {
        ready.push(nodeId);
      }
    }

    return ready;
  }
}
