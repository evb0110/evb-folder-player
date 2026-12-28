export interface ITrack {
  id: string;
  uri: string;
  name: string;
  title: string;
  duration: number;
}

export interface IPoint {
  bookId: string;
  bookName: string;
  trackId: string;
  trackTitle: string;
  trackIndex: number;
  position: number;
  duration: number;
  savedAt?: number;
}

export interface IBook {
  id: string;
  root: string;
  name: string;
  path: string;
  tracks: ITrack[];
  progress?: IPoint | null;
}

export interface IHistoryEntry extends IPoint {
  id: number;
  time: number;
  reason: string;
  undone?: boolean;
}

/** A ZIP archive opened with the app, unpacked by the native import service. */
export interface IImport {
  id: number;
  state: 'running' | 'done' | 'failed' | 'cancelled';
  name: string;
  /** 0 to 1, or -1 when the archive size is unknown. */
  progress?: number;
  folder?: string;
  destination?: string;
  bookId?: string | null;
  /** Deleted only when the app that shared it allowed writing; otherwise it stays with its source. */
  archive?: 'deleted' | 'kept';
  source?: 'telegram' | 'downloads' | 'other';
  message?: string;
}

export interface IStatus extends Partial<IPoint> {
  playing: boolean;
  /** Pause is available as soon as a play request is accepted, even before the first sample. */
  canPause: boolean;
  loading: boolean;
  speed: number;
  /** Decibels of volume boost above the system volume, 0 when off. */
  boost: number;
  canUndo: boolean;
  sleepAt?: number;
  error?: string | null;
  import?: IImport | null;
}

export type TImportMethod = 'folder' | 'device' | 'rescan' | 'sample';

export type TCommand =
  | { action: 'open'; bookId: string; trackId?: string; play?: boolean }
  | { action: 'toggle' | 'pause' | 'undo' | 'bookmark' }
  | { action: 'seek'; position: number }
  | { action: 'skip'; delta: number }
  | { action: 'restore'; point: IPoint }
  | { action: 'speed'; speed: number }
  | { action: 'boost'; boost: number }
  | { action: 'sleep'; minutes: number };

/** Kept across restarts, because Android closes an idle app without telling the listener. */
export interface ICarMode {
  on: boolean;
  keepAwake: boolean;
}

export interface IPlayerAdapter {
  getLibrary(): Promise<IBook[]>;
  getStatus(): Promise<IStatus>;
  getHistory(): Promise<IHistoryEntry[]>;
  command(command: TCommand): Promise<void>;
  pickFolder(): Promise<boolean>;
  scanDevice(): Promise<number>;
  rescan(): Promise<boolean>;
  addSample(book: IBook): Promise<boolean>;
  getImportFolder(): Promise<string | null>;
  cancelImport(): Promise<void>;
  dismissImport(): Promise<void>;
  /** Opens the system Downloads view, where a downloaded archive can be deleted. */
  openDownloads(): Promise<void>;
  isTipDismissed(id: string): Promise<boolean>;
  dismissTip(id: string): Promise<void>;
  getCarMode(): Promise<ICarMode>;
  setCarMode(value: ICarMode): Promise<void>;
  /** Paths of folders and books removed from the library list. Their files and positions stay. */
  getHiddenFolders(): Promise<string[]>;
  setHiddenFolders(paths: string[]): Promise<void>;
}
