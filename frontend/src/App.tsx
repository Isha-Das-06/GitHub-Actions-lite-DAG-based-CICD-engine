import React, { useState, useEffect, useRef } from 'react';
import './App.css';
import PipelineRuns from './components/PipelineRuns';
import LogViewer from './components/LogViewer';
import WorkflowUpload from './components/WorkflowUpload';
import WorkerStatus from './components/WorkerStatus';

interface Run {
  id: string;
  workflowId: string;
  status: string;
  startTime: string;
  endTime?: string;
  jobCount: number;
}

interface LogEntry {
  runId: string;
  jobId: string;
  message: string;
  timestamp: string;
}

interface Worker {
  id: string;
  status: string;
  currentJobId?: string;
  completedJobs: number;
}

interface WorkerInfo {
  workers: Worker[];
  utilization: number;
  capacity: number;
}

const App: React.FC = () => {
  const [runs, setRuns] = useState<Run[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [workers, setWorkers] = useState<WorkerInfo | null>(null);
  const [activeTab, setActiveTab] = useState<'runs' | 'workflow' | 'workers'>('runs');
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    connectWebSocket();
    fetchRuns();
    fetchWorkers();

    const interval = setInterval(() => {
      fetchRuns();
      fetchWorkers();
    }, 3000);

    return () => {
      clearInterval(interval);
      wsRef.current?.close();
    };
  }, []);

  const connectWebSocket = () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//localhost:3000`);

    ws.onopen = () => {
      console.log('WebSocket connected');
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.type === 'log') {
        setLogs(prev => [...prev, {
          runId: data.runId,
          jobId: data.jobId,
          message: data.message,
          timestamp: new Date().toISOString(),
        }]);
      } else if (data.type === 'status') {
        fetchRuns();
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    wsRef.current = ws;
  };

  const fetchRuns = async () => {
    try {
      const response = await fetch('http://localhost:3000/runs');
      const data = await response.json();
      setRuns(data);
    } catch (error) {
      console.error('Failed to fetch runs:', error);
    }
  };

  const fetchWorkers = async () => {
    try {
      const response = await fetch('http://localhost:3000/workers');
      const data = await response.json();
      setWorkers(data);
    } catch (error) {
      console.error('Failed to fetch workers:', error);
    }
  };

  const handleRunSelect = (runId: string) => {
    setSelectedRunId(runId);
  };

  const handleWorkflowUpload = (workflowId: string) => {
    fetchRuns();
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <h1>⚡ GitHub Actions-lite</h1>
          <p>DAG-based CI/CD Engine</p>
        </div>
      </header>

      <nav className="tabs">
        <button
          className={`tab ${activeTab === 'runs' ? 'active' : ''}`}
          onClick={() => setActiveTab('runs')}
        >
          Pipeline Runs
        </button>
        <button
          className={`tab ${activeTab === 'workflow' ? 'active' : ''}`}
          onClick={() => setActiveTab('workflow')}
        >
          Upload Workflow
        </button>
        <button
          className={`tab ${activeTab === 'workers' ? 'active' : ''}`}
          onClick={() => setActiveTab('workers')}
        >
          Workers
        </button>
      </nav>

      <main className="main">
        {activeTab === 'runs' && (
          <div className="layout">
            <div className="sidebar">
              <PipelineRuns
                runs={runs}
                selectedRunId={selectedRunId}
                onSelectRun={handleRunSelect}
              />
            </div>
            <div className="content">
              {selectedRunId && (
                <LogViewer
                  runId={selectedRunId}
                  logs={logs.filter(log => log.runId === selectedRunId)}
                />
              )}
              {!selectedRunId && (
                <div className="empty-state">
                  <p>Select a pipeline run to view logs</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'workflow' && (
          <WorkflowUpload onUpload={handleWorkflowUpload} />
        )}

        {activeTab === 'workers' && workers && (
          <WorkerStatus workers={workers} />
        )}
      </main>

      <footer className="footer">
        <p>© 2024 GitHub Actions-lite • Build, Test, Deploy</p>
      </footer>
    </div>
  );
};

export default App;
