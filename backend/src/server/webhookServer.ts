import express, { Request, Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import * as http from 'http';
import { EventEmitter } from 'events';
import cors from 'cors';
import bodyParser from 'body-parser';

export class WebhookServer extends EventEmitter {
  private app: express.Application;
  private server: http.Server;
  private wss: WebSocketServer;
  private clients: Set<WebSocket> = new Set();

  constructor(port: number = 3000) {
    super();
    this.app = express();
    this.server = http.createServer(this.app);
    this.wss = new WebSocketServer({ server: this.server });

    this.setupMiddleware();
    this.setupRoutes();
    this.setupWebSocket();

    this.server.listen(port, () => {
      console.log(`Server running on port ${port}`);
    });
  }

  private setupMiddleware(): void {
    this.app.use(cors());
    this.app.use(bodyParser.json());
    this.app.use(bodyParser.urlencoded({ extended: true }));
  }

  private setupRoutes(): void {
    this.app.get('/health', (req: Request, res: Response) => {
      res.json({ status: 'ok', timestamp: new Date() });
    });

    this.app.post('/webhooks/github', (req: Request, res: Response) => {
      const event = req.headers['x-github-event'];
      const payload = req.body;

      if (event === 'push') {
        this.emit('push', {
          ref: payload.ref,
          repository: payload.repository.full_name,
          commits: payload.commits,
          pusher: payload.pusher.name,
        });
        res.json({ received: true });
      } else {
        res.status(400).json({ error: 'Unsupported event' });
      }
    });

    this.app.post('/runs/:runId/logs', (req: Request, res: Response) => {
      const { runId } = req.params;
      const { jobId, message } = req.body;

      this.broadcastLog(runId, jobId, message);
      res.json({ logged: true });
    });

    this.app.get('/runs/:runId/status', (req: Request, res: Response) => {
      const { runId } = req.params;
      this.emit('status:request', { runId }, (status: any) => {
        res.json(status);
      });
    });

    this.app.get('/runs', (req: Request, res: Response) => {
      this.emit('runs:list', {}, (runs: any[]) => {
        res.json(runs);
      });
    });

    this.app.post('/workflows/upload', (req: Request, res: Response) => {
      const { name, content } = req.body;

      if (!name || !content) {
        return res.status(400).json({ error: 'Missing name or content' });
      }

      this.emit('workflow:upload', { name, content }, (workflowId: string) => {
        res.json({ workflowId });
      });
    });

    this.app.post('/workflows/:workflowId/trigger', (req: Request, res: Response) => {
      const { workflowId } = req.params;

      this.emit('workflow:trigger', { workflowId }, (runId: string) => {
        res.json({ runId });
      });
    });

    this.app.get('/artifacts', (req: Request, res: Response) => {
      this.emit('artifacts:list', {}, (artifacts: any[]) => {
        res.json(artifacts);
      });
    });

    this.app.get('/workers', (req: Request, res: Response) => {
      this.emit('workers:status', {}, (workers: any[]) => {
        res.json(workers);
      });
    });
  }

  private setupWebSocket(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      console.log('Client connected via WebSocket');
      this.clients.add(ws);

      ws.on('message', (message: string) => {
        try {
          const data = JSON.parse(message);
          this.emit('ws:message', data);
        } catch {
          ws.send(JSON.stringify({ error: 'Invalid JSON' }));
        }
      });

      ws.on('close', () => {
        console.log('Client disconnected');
        this.clients.delete(ws);
      });

      ws.send(JSON.stringify({ type: 'connected', timestamp: new Date() }));
    });
  }

  broadcastLog(runId: string, jobId: string, message: string): void {
    const payload = {
      type: 'log',
      runId,
      jobId,
      message,
      timestamp: new Date(),
    };

    this.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(payload));
      }
    });
  }

  broadcastStatus(runId: string, status: string): void {
    const payload = {
      type: 'status',
      runId,
      status,
      timestamp: new Date(),
    };

    this.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(payload));
      }
    });
  }

  broadcastJobUpdate(runId: string, jobId: string, update: any): void {
    const payload = {
      type: 'job:update',
      runId,
      jobId,
      update,
      timestamp: new Date(),
    };

    this.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(payload));
      }
    });
  }

  getClientCount(): number {
    return this.clients.size;
  }

  close(): void {
    this.clients.forEach(client => client.close());
    this.wss.close();
    this.server.close();
  }
}
