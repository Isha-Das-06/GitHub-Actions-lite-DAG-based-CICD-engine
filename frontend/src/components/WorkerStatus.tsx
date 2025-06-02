import React from 'react';
import './WorkerStatus.css';

interface Worker {
  id: string;
  status: string;
  currentJobId?: string;
  completedJobs: number;
}

interface Props {
  workers: {
    workers: Worker[];
    utilization: number;
    capacity: number;
  };
}

const WorkerStatus: React.FC<Props> = ({ workers }) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'idle':
        return '#6e7681';
      case 'working':
        return '#58a6ff';
      case 'offline':
        return '#f85149';
      default:
        return '#c9d1d9';
    }
  };

  const getStatusEmoji = (status: string) => {
    switch (status) {
      case 'idle':
        return '⊘';
      case 'working':
        return '⟳';
      case 'offline':
        return '⊘';
      default:
        return '?';
    }
  };

  return (
    <div className="worker-status">
      <div className="status-header">
        <h2>Worker Pool Status</h2>
        <div className="capacity-info">
          <span className="utilization">
            {workers.utilization.toFixed(1)}% Utilized
          </span>
          <span className="capacity">
            {workers.workers.filter(w => w.status === 'working').length} / {workers.capacity} Workers Active
          </span>
        </div>
      </div>

      <div className="utilization-bar">
        <div
          className="utilization-fill"
          style={{ width: `${workers.utilization}%` }}
        />
      </div>

      <div className="workers-grid">
        {workers.workers.map(worker => (
          <div
            key={worker.id}
            className={`worker-card ${worker.status}`}
          >
            <div className="worker-header">
              <div
                className="worker-status-dot"
                style={{ color: getStatusColor(worker.status) }}
              >
                {getStatusEmoji(worker.status)}
              </div>
              <div className="worker-info">
                <div className="worker-id">{worker.id.substring(0, 16)}</div>
                <div className="worker-status-text">{worker.status}</div>
              </div>
            </div>

            <div className="worker-details">
              <div className="detail">
                <span className="label">Completed:</span>
                <span className="value">{worker.completedJobs}</span>
              </div>
              {worker.currentJobId && (
                <div className="detail current">
                  <span className="label">Running:</span>
                  <span className="value">{worker.currentJobId.substring(0, 12)}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Total Workers</span>
          <span className="stat-value">{workers.capacity}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Active Workers</span>
          <span className="stat-value">
            {workers.workers.filter(w => w.status === 'working').length}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Idle Workers</span>
          <span className="stat-value">
            {workers.workers.filter(w => w.status === 'idle').length}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Total Jobs Completed</span>
          <span className="stat-value">
            {workers.workers.reduce((sum, w) => sum + w.completedJobs, 0)}
          </span>
        </div>
      </div>
    </div>
  );
};

export default WorkerStatus;
