import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { player } from './adapter';
import { sampleBook } from './sample';
import { sortedBooks, uniqueBooks } from './format';
import type { IBook, IHistoryEntry, IStatus, TCommand, TImportMethod } from './types';

const POLL_MS = 500;
const initialStatus: IStatus = { playing: false, canPause: false, loading: false, speed: 1, boost: 0, canUndo: false };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** Skip re-rendering the whole app when a poll returns the same state. */
function sameStatus(a: IStatus, b: IStatus) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function usePlayer() {
  const [books, setBooks] = useState<IBook[]>([]);
  const [status, setStatus] = useState<IStatus>(initialStatus);
  const [history, setHistory] = useState<IHistoryEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [importFolder, setImportFolder] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const hiddenChanges = useRef(0);
  const mounted = useRef(true);
  const finishedImport = useRef<number | null>(null);

  const updateStatus = useCallback((next: IStatus) => {
    setStatus(current => (sameStatus(current, next) ? current : next));
  }, []);

  const report = useCallback((error: unknown) => {
    if (mounted.current) setMessage(errorMessage(error));
  }, []);

  // Apply status as soon as it arrives. A slow folder provider must never rewind
  // the UI to the snapshot taken before a newer play, seek or pause.
  const readStatus = useCallback(async () => {
    const state = await player.getStatus();
    if (mounted.current) updateStatus(state);
  }, [updateStatus]);

  const refreshHistory = useCallback(async () => {
    try {
      const journal = await player.getHistory();
      if (mounted.current) setHistory(journal);
    } catch (error) {
      report(error);
    }
  }, [report]);

  const refreshId = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++refreshId.current;
    const changes = hiddenChanges.current;
    try {
      const [library, removed] = await Promise.all([player.getLibrary(), player.getHiddenFolders(), readStatus()]);
      if (!mounted.current || id !== refreshId.current) return;
      setBooks(sortedBooks(uniqueBooks(library)));
      // A removal made while this refresh was reading is newer than what it read.
      if (changes === hiddenChanges.current) setHidden(removed);
    } finally {
      // A failed first read must expose the error and library controls.
      if (mounted.current && id === refreshId.current) setReady(true);
    }
    // Neither the history list nor a potentially slow document provider
    // determines which screen to open.
    const journal = await player.getHistory();
    if (!mounted.current || id !== refreshId.current) return;
    setHistory(journal);
    const folder = await player.getImportFolder();
    if (mounted.current && id === refreshId.current) setImportFolder(folder);
  }, [readStatus]);

  useEffect(() => {
    mounted.current = true;
    let foreground = true;
    let polling = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      polling = true;
      await readStatus().catch(report);
      polling = false;
      if (foreground) timer = setTimeout(poll, POLL_MS);
    };
    const resume = () => {
      foreground = true;
      refresh().catch(report);
      if (!polling) timer = setTimeout(poll, POLL_MS);
    };
    resume();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && !foreground) resume();
      else if (state !== 'active') {
        foreground = false;
        clearTimeout(timer);
      }
    });
    return () => {
      foreground = false;
      mounted.current = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [readStatus, refresh, report]);

  const command = useCallback(
    async (next: TCommand) => {
      try {
        await player.command(next);
        // Only a book change can leave new progress on an inactive book.
        // History is refreshed when opened. Transport taps need just the live point.
        if (next.action === 'open' || next.action === 'restore' || next.action === 'undo') await refresh();
        else await readStatus();
      } catch (error) {
        report(error);
      }
    },
    [readStatus, refresh, report],
  );

  const importBooks = useCallback(
    async (method: TImportMethod) => {
      setBusy(true);
      setMessage(null);
      try {
        if (method === 'folder') await player.pickFolder();
        if (method === 'device') {
          const count = await player.scanDevice();
          if (!count) setMessage('No indexed audio found. Try Add folder to scan an audiobook directory.');
        }
        // A rescan commits each readable root independently, even if a later one fails.
        if (method === 'rescan') await player.rescan().catch(report);
        if (method === 'sample') await player.addSample(await sampleBook());
        await refresh();
      } catch (error) {
        report(error);
      } finally {
        if (mounted.current) setBusy(false);
      }
    },
    [refresh, report],
  );

  // A finished import adds books on the native side; reload the library once.
  const job = status.import;
  useEffect(() => {
    if (job?.state !== 'done' || finishedImport.current === job.id) return;
    finishedImport.current = job.id;
    refresh().catch(report);
  }, [job, refresh, report]);

  const importAction = useCallback(
    async (action: 'cancel' | 'dismiss' | 'openDownloads') => {
      try {
        if (action === 'cancel') await player.cancelImport();
        if (action === 'dismiss') await player.dismissImport();
        if (action === 'openDownloads') await player.openDownloads();
        updateStatus(await player.getStatus());
      } catch (error) {
        report(error);
      }
    },
    [report, updateStatus],
  );

  const saveHidden = useCallback(
    (next: string[]) => {
      hiddenChanges.current++;
      setHidden(next);
      player.setHiddenFolders(next).catch(report);
    },
    [report],
  );
  const hideFolder = useCallback(
    (path: string) => saveHidden([...hidden.filter(item => item !== path), path]),
    [hidden, saveHidden],
  );
  const showFolder = useCallback(
    (path: string) => saveHidden(hidden.filter(item => item !== path)),
    [hidden, saveHidden],
  );

  const dismissMessage = useCallback(() => setMessage(null), []);

  return {
    ready,
    books,
    status,
    history,
    busy,
    message,
    importFolder,
    hidden,
    hideFolder,
    showFolder,
    dismissMessage,
    refreshHistory,
    command,
    importBooks,
    importAction,
  };
}

export type TPlayerModel = ReturnType<typeof usePlayer>;
export type TRunCommand = TPlayerModel['command'];
