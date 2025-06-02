import React from 'react';
import './PipelineRuns.css';

interface Run {
  id: string;
  workflowId: string;
  status: string;
  startTime: string;
  endTime?: string;
  jobCount: number;
}

interface Props {
  runs: Run[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
}

const PipelineRuns: React.FC<Props> = ({ runs, selectedRunId, onSelectRun }) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
        return '#3fb950';
      case 'failure':
        return '#f85149';
      case 'running':
        return '#58a6ff';
      case 'pending':
        return '#6e7681';
      default:
        return '#c9d1d9';
    }
  };

  const getStatusEmoji = (status: string) => {
    switch (status) {
      case 'success':
        return '✓';
      case 'failure':
        return '✕';
      case 'running':
        return '⟳';
      case 'pending':
        return '⋯';
      default:
        return '?';
    }
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="pipeline-runs">
      <h2>Pipeline Runs</h2>
      {runs.length === 0 ? (
        <p className="empty">No pipeline runs yet</p>
      ) : (
        <div className="runs-list">
          {runs.map(run => (
            <div
              key={run.id}
              className={`run-item ${selectedRunId === run.id ? 'active' : ''}`}
              onClick={() => onSelectRun(run.id)}
            >
              <div className="run-status" style={{ color: getStatusColor(run.status) }}>
                {getStatusEmoji(run.status)}
              </div>
              <div className="run-info">
                <div className="run-id">{run.id.substring(0, 8)}</div>
                <div className="run-status-text">{run.status}</div>
                <div className="run-time">{formatTime(run.startTime)}</div>
                <div className="run-jobs">{run.jobCount} jobs</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PipelineRuns;
