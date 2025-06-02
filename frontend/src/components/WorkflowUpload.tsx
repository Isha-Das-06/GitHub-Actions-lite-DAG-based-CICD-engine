import React, { useState } from 'react';
import './WorkflowUpload.css';

interface Props {
  onUpload: (workflowId: string) => void;
}

const WorkflowUpload: React.FC<Props> = ({ onUpload }) => {
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error' | ''>('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name || !content) {
      setMessageType('error');
      setMessage('Please fill in both name and workflow content');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const response = await fetch('http://localhost:3000/workflows/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, content }),
      });

      if (!response.ok) {
        throw new Error('Failed to upload workflow');
      }

      const data = await response.json();
      setMessageType('success');
      setMessage(`Workflow uploaded successfully! ID: ${data.workflowId}`);
      setName('');
      setContent('');

      onUpload(data.workflowId);
    } catch (error) {
      setMessageType('error');
      setMessage(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="workflow-upload">
      <div className="upload-container">
        <h2>Upload Workflow</h2>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="name">Workflow Name</label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Test and Deploy"
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="content">Workflow YAML</label>
            <textarea
              id="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste your GitHub Actions workflow YAML here..."
              rows={20}
              disabled={loading}
            />
          </div>

          {message && (
            <div className={`message ${messageType}`}>
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="submit-btn"
          >
            {loading ? 'Uploading...' : 'Upload Workflow'}
          </button>
        </form>

        <div className="example-section">
          <h3>Example Workflow</h3>
          <pre className="example-code">{exampleWorkflow}</pre>
        </div>
      </div>
    </div>
  );
};

const exampleWorkflow = `name: Build and Test

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    name: Run Tests
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        run: echo "Checking out repository"

      - name: Install dependencies
        run: echo "Installing dependencies"

      - name: Run tests
        run: echo "Running test suite"

  build:
    name: Build Application
    runs-on: ubuntu-latest
    needs: test
    steps:
      - name: Build
        run: echo "Building application"

      - name: Package artifacts
        run: echo "Packaging artifacts"

  deploy:
    name: Deploy
    runs-on: ubuntu-latest
    needs: build
    steps:
      - name: Deploy to production
        run: echo "Deploying to production"`;

export default WorkflowUpload;
