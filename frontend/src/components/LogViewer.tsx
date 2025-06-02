import React, { useEffect, useRef } from 'react';
import './LogViewer.css';

interface LogEntry {
  runId: string;
  jobId: string;
  message: string;
  timestamp: string;
}

interface Props {
  runId: string;
  logs: LogEntry[];
}

const LogViewer: React.FC<Props> = ({ runId, logs }) => {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="log-viewer">
      <div className="log-header">
        <h2>Logs for {runId.substring(0, 8)}</h2>
        <span className="log-count">{logs.length} entries</span>
      </div>
      <div className="log-content">
        {logs.length === 0 ? (
          <p className="no-logs">No logs available yet</p>
        ) : (
          <div className="logs-list">
            {logs.map((log, idx) => (
              <div key={idx} className="log-line">
                <span className="log-time">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
                <span className="log-job">[{log.jobId.substring(0, 12)}]</span>
                <span className="log-message">{log.message}</span>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
      </div>
    </div>
  );
};

export default LogViewer;
