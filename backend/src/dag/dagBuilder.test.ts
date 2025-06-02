import { DAGBuilder } from './dagBuilder';
import { Workflow } from '../types';

describe('DAGBuilder', () => {
  describe('build', () => {
    it('should create a simple linear DAG', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          job1: {
            name: 'Job 1',
            steps: [{ name: 'step1', run: 'echo test' }],
          },
          job2: {
            name: 'Job 2',
            steps: [{ name: 'step1', run: 'echo test' }],
            needs: ['job1'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);

      expect(dag.nodes.size).toBe(2);
      expect(dag.nodes.has('job1')).toBe(true);
      expect(dag.nodes.has('job2')).toBe(true);

      const job2 = dag.nodes.get('job2')!;
      expect(job2.dependencies).toContain('job1');
    });

    it('should detect circular dependencies', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          job1: {
            name: 'Job 1',
            steps: [{ name: 'step1', run: 'echo test' }],
            needs: ['job2'],
          },
          job2: {
            name: 'Job 2',
            steps: [{ name: 'step1', run: 'echo test' }],
            needs: ['job1'],
          },
        },
      };

      expect(() => DAGBuilder.build(workflow)).toThrow('Circular dependency');
    });

    it('should expand matrix jobs to multiple nodes', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
            strategy: {
              matrix: {
                node: [14, 16],
                platform: ['linux', 'macos'],
              },
            },
          },
        },
      };

      const dag = DAGBuilder.build(workflow);

      // 2 node versions × 2 platforms = 4 nodes
      expect(dag.nodes.size).toBe(4);
    });

    it('should preserve dependencies for matrix jobs', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          build: {
            name: 'Build',
            steps: [{ name: 'step1', run: 'echo build' }],
          },
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
            needs: ['build'],
            strategy: {
              matrix: {
                node: [14, 16],
              },
            },
          },
        },
      };

      const dag = DAGBuilder.build(workflow);

      // build: 1 node, test: 2 nodes
      expect(dag.nodes.size).toBe(3);

      // All test nodes should depend on build
      for (const [nodeId, node] of dag.nodes) {
        if (nodeId.startsWith('test')) {
          expect(node.dependencies).toContain('build');
        }
      }
    });
  });

  describe('getTopologicalOrder', () => {
    it('should return jobs in correct execution order', () => {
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
          c: {
            name: 'C',
            steps: [{ name: 'step1', run: 'echo c' }],
            needs: ['b'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const order = DAGBuilder.getTopologicalOrder(dag);

      const aIndex = order.indexOf('a');
      const bIndex = order.indexOf('b');
      const cIndex = order.indexOf('c');

      expect(aIndex < bIndex).toBe(true);
      expect(bIndex < cIndex).toBe(true);
    });

    it('should allow parallel jobs in topological order', () => {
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
          c: {
            name: 'C',
            steps: [{ name: 'step1', run: 'echo c' }],
            needs: ['a', 'b'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const order = DAGBuilder.getTopologicalOrder(dag);

      const aIndex = order.indexOf('a');
      const bIndex = order.indexOf('b');
      const cIndex = order.indexOf('c');

      // a and b can be in any order relative to each other
      expect(aIndex < cIndex).toBe(true);
      expect(bIndex < cIndex).toBe(true);
    });
  });

  describe('getReadyJobs', () => {
    it('should return jobs with met dependencies', () => {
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
          c: {
            name: 'C',
            steps: [{ name: 'step1', run: 'echo c' }],
            needs: ['b'],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);

      // Initially only 'a' is ready
      let ready = DAGBuilder.getReadyJobs(dag, new Set());
      expect(ready).toContain('a');
      expect(ready).not.toContain('b');
      expect(ready).not.toContain('c');

      // After 'a' completes, 'b' becomes ready
      ready = DAGBuilder.getReadyJobs(dag, new Set(['a']));
      expect(ready).toContain('b');
      expect(ready).not.toContain('c');

      // After 'b' completes, 'c' becomes ready
      ready = DAGBuilder.getReadyJobs(dag, new Set(['a', 'b']));
      expect(ready).toContain('c');
    });

    it('should return all independent jobs as ready', () => {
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
          c: {
            name: 'C',
            steps: [{ name: 'step1', run: 'echo c' }],
          },
        },
      };

      const dag = DAGBuilder.build(workflow);
      const ready = DAGBuilder.getReadyJobs(dag, new Set());

      expect(ready.length).toBe(3);
      expect(ready).toContain('a');
      expect(ready).toContain('b');
      expect(ready).toContain('c');
    });

    it('should handle matrix jobs correctly', () => {
      const workflow: Workflow = {
        name: 'test',
        on: { push: {} },
        jobs: {
          build: {
            name: 'Build',
            steps: [{ name: 'step1', run: 'echo build' }],
          },
          test: {
            name: 'Test',
            steps: [{ name: 'step1', run: 'echo test' }],
            needs: ['build'],
            strategy: {
              matrix: {
                node: [14, 16],
              },
            },
          },
        },
      };

      const dag = DAGBuilder.build(workflow);

      // Only 'build' is ready initially
      let ready = DAGBuilder.getReadyJobs(dag, new Set());
      expect(ready.length).toBe(1);
      expect(ready[0]).toBe('build');

      // After build completes, both test variants are ready
      ready = DAGBuilder.getReadyJobs(dag, new Set(['build']));
      expect(ready.length).toBe(2);
      ready.forEach(nodeId => {
        expect(nodeId).toMatch(/test\[/);
      });
    });
  });
});
