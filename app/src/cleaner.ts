import { requireNativeModule } from 'expo';

export type Choice = 'KEEP' | 'CLEAN' | 'NOT_SURE';
export type FileItem = { path: string; name: string; size: number; modified: number; kind: string };
export type Folder = { path: string; name: string; count: number; size: number; choice: Choice | null; previews: string[] };
export type Job = { name: string; safe: boolean; files: FileItem[] };
export type BinItem = { id: number; name: string; path: string; size: number; kind: string };
export type Data = { free: number; total: number; kept: number; folders: Folder[]; jobs: Job[]; bin: BinItem[] };
export type Preview = { uri: string | null; risk: string | null };

type Native = {
  hasAccess(): boolean;
  askAccess(): boolean;
  openUpdater(): boolean;
  openFile(path: string): boolean;
  load(): Promise<string>;
  bin(): Promise<string>;
  setFolder(path: string, choice: Choice): Promise<void>;
  keep(path: string, size: number, modified: number): Promise<string | null>;
  toDelete(path: string, size: number, modified: number): Promise<boolean>;
  manyToDelete(json: string): Promise<string[]>;
  undo(): Promise<boolean>;
  putBack(id: number): Promise<boolean>;
  emptyBin(ids: number[]): Promise<number>;
  preview(path: string, px: number): Promise<Preview>;
};

export const native = requireNativeModule<Native>('Cleaner');
