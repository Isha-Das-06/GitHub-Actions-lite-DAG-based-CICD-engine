import { Artifact, CacheEntry } from '../types';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuid } from 'uuid';

export class ArtifactCache {
  private cacheDir: string;
  private index: Map<string, CacheEntry> = new Map();

  constructor(cacheDir: string = './artifacts-cache') {
    this.cacheDir = cacheDir;
    if (!fs.existsSync(cacheDir)) {
      fs.mkdirSync(cacheDir, { recursive: true });
    }
    this.loadIndex();
  }

  private loadIndex(): void {
    const indexPath = path.join(this.cacheDir, 'index.json');
    if (fs.existsSync(indexPath)) {
      const data = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
      for (const entry of data) {
        entry.createdAt = new Date(entry.createdAt);
        this.index.set(entry.contentHash, entry);
      }
    }
  }

  private saveIndex(): void {
    const indexPath = path.join(this.cacheDir, 'index.json');
    const entries = Array.from(this.index.values());
    fs.writeFileSync(indexPath, JSON.stringify(entries, null, 2));
  }

  uploadArtifact(filePath: string, metadata: Record<string, any> = {}): Artifact {
    const content = fs.readFileSync(filePath);
    const contentHash = this.hashContent(content);

    const existingEntry = this.index.get(contentHash);
    if (existingEntry) {
      return {
        id: uuid(),
        contentHash,
        size: content.length,
        path: existingEntry.path,
        uploadedAt: new Date(),
      };
    }

    const cacheFile = path.join(this.cacheDir, contentHash);
    fs.copyFileSync(filePath, cacheFile);

    const entry: CacheEntry = {
      id: uuid(),
      contentHash,
      path: cacheFile,
      size: content.length,
      metadata,
      createdAt: new Date(),
    };

    this.index.set(contentHash, entry);
    this.saveIndex();

    return {
      id: entry.id,
      contentHash,
      size: content.length,
      path: cacheFile,
      uploadedAt: new Date(),
    };
  }

  downloadArtifact(contentHash: string, outputPath: string): boolean {
    const entry = this.index.get(contentHash);
    if (!entry) return false;

    try {
      fs.copyFileSync(entry.path, outputPath);
      return true;
    } catch {
      return false;
    }
  }

  getArtifact(contentHash: string): CacheEntry | null {
    return this.index.get(contentHash) || null;
  }

  getAllArtifacts(): CacheEntry[] {
    return Array.from(this.index.values());
  }

  deleteArtifact(contentHash: string): boolean {
    const entry = this.index.get(contentHash);
    if (!entry) return false;

    try {
      if (fs.existsSync(entry.path)) {
        fs.unlinkSync(entry.path);
      }
      this.index.delete(contentHash);
      this.saveIndex();
      return true;
    } catch {
      return false;
    }
  }

  getCacheSize(): number {
    return Array.from(this.index.values()).reduce((sum, entry) => sum + entry.size, 0);
  }

  pruneCache(maxSizeBytes: number): void {
    const entries = Array.from(this.index.values());
    entries.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    let currentSize = this.getCacheSize();
    for (const entry of entries) {
      if (currentSize <= maxSizeBytes) break;

      this.deleteArtifact(entry.contentHash);
      currentSize -= entry.size;
    }
  }

  private hashContent(content: Buffer): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  getContentHash(filePath: string): string {
    const content = fs.readFileSync(filePath);
    return this.hashContent(content);
  }
}
