import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AppState,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { createThemedStyles, fonts, touch, useTheme } from '../theme';
import type { IStatus } from '../player/types';
import { Action, IconButton } from './Controls';
import { Header } from './Header';
import { Icon } from './Icon';
import { ThemePicker } from './ThemePicker';

type TAction =
  | 'status'
  | 'startup'
  | 'enable'
  | 'disable'
  | 'check'
  | 'download'
  | 'update'
  | 'cancel'
  | 'install'
  | 'skip'
  | 'leave';
interface IUpdate {
  phase: 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'verifying' | 'error';
  installed?: string;
  automatic: boolean;
  progress: number;
  version?: string;
  digest?: string;
  size?: number;
  message?: string;
}
interface IModule {
  appUpdate(action: TAction, digest: string): Promise<string>;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<IModule>('FolderAudio') : null;
const initial: IUpdate = { phase: 'idle', automatic: false, progress: 0 };

/** One owner across Library, Listen and Car. Never wait for the network to show a book. */
function useUpdates() {
  const [update, setUpdate] = useState(initial);
  const [foreground, setForeground] = useState(true);
  const request = useRef<symbol | null>(null);
  const run = useCallback(async (action: TAction, digest = '') => {
    if (!native) return;
    if (action === 'download' && Number(Platform.Version) >= 33) {
      // Notification access is optional. Downloads also work with in-app progress alone.
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    }
    const id = Symbol();
    request.current = id;
    return native
      .appUpdate(action, digest)
      .then(result => {
        if (request.current === id) setUpdate(JSON.parse(result) as IUpdate);
      })
      .catch(() => {
        if (request.current === id)
          setUpdate(prev => ({ ...prev, phase: 'error', message: 'Could not open the updater.' }));
      });
  }, []);

  useEffect(() => {
    if (!native) return;
    void run('startup');
    const subscription = AppState.addEventListener('change', state => {
      setForeground(state === 'active');
      if (state === 'active') void run('startup');
    });
    return () => {
      request.current = null;
      subscription.remove();
    };
  }, [run]);

  useEffect(() => {
    if (!foreground || !['checking', 'downloading', 'verifying'].includes(update.phase)) return;
    const timer = setTimeout(() => void run('status'), 400);
    return () => clearTimeout(timer);
  }, [foreground, run, update]);
  return { update, action: (next: TAction) => void run(next, update.digest) };
}

interface ISettings {
  open: () => void;
  version?: string;
  suggested: boolean;
}

const SettingsContext = createContext<ISettings | null>(null);

export function SettingsButton({ onOpen }: { onOpen: () => void }) {
  const settings = useContext(SettingsContext);
  const s = useStyles();
  if (!settings) return null;
  return (
    <View>
      <IconButton
        name="settings"
        label={settings.version ? 'Settings, update available' : 'Settings'}
        onPress={() => {
          onOpen();
          settings.open();
        }}
      />
      {settings.version ? <View pointerEvents="none" style={s.dot} /> : null}
    </View>
  );
}

/** A real offer takes a slot in the header, clear of the timeline and playback controls. */
export function PlayerUpdate() {
  const settings = useContext(SettingsContext);
  const { colors } = useTheme();
  const s = useStyles();
  if (!settings?.suggested) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Update to ${settings.version}`}
      onPress={settings.open}
      style={s.updateButton}
    >
      <Icon name="download" size={21} color={colors.gold} />
      <Text style={s.updateLabel}>Update</Text>
    </Pressable>
  );
}

interface IProps {
  children: ReactNode;
  scanning: boolean;
  playback: IStatus;
}

function installationBlocker(scanning: boolean, playback: IStatus) {
  if (scanning) return 'Finish scanning before installing.';
  if (playback.import?.state === 'running') return 'Finish the archive import before installing.';
  if (playback.canPause) return 'Pause playback before installing.';
  if (playback.loading) return 'Wait for the chapter to open before installing.';
}

export function AppSettings({ children, scanning, playback }: IProps) {
  const s = useStyles();
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const [later, setLater] = useState<string>();
  const { update, action } = useUpdates();
  const { phase, automatic, version, message, progress, size } = update;
  const blockedBy = installationBlocker(scanning, playback);
  const active = phase === 'downloading' || phase === 'checking' || phase === 'verifying';
  const offered = phase === 'available' || phase === 'ready';
  const status = {
    idle: 'Check GitHub for a newer version.',
    checking: 'Checking for updates…',
    current: 'You’re up to date.',
    available: `Version ${version} is available`,
    downloading: `Downloading ${version} · ${progress}%`,
    ready: `Version ${version} is ready to install`,
    verifying: 'Verifying the update…',
    error: 'Update check failed',
  }[phase];
  const close = () => {
    action('leave');
    setVisible(false);
  };
  if (!native) return children;
  return (
    <SettingsContext.Provider
      value={{
        open: () => setVisible(true),
        version: offered ? version : undefined,
        suggested: offered && later !== version,
      }}
    >
      {children}
      <Modal visible={visible} onRequestClose={close} animationType="slide">
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <Header left={<IconButton name="back" label="Close settings" onPress={close} />} title="Settings" />
            <ScrollView contentContainerStyle={s.content}>
              <View style={s.row}>
                <View style={s.section}>
                  <Text style={s.heading} accessibilityRole="header">
                    App updates
                  </Text>
                  <Text style={s.copy}>Installed version {update.installed ?? '…'}</Text>
                </View>
                {offered && <IconButton name="refresh" label="Check for updates" onPress={() => action('check')} />}
              </View>
              <View style={s.card}>
                <Text accessibilityLiveRegion="polite" style={s.status}>
                  {status}
                </Text>
                {message ? <Text style={s.copy}>{message}</Text> : null}
                {phase === 'downloading' && (
                  <View
                    style={s.track}
                    accessibilityRole="progressbar"
                    accessibilityValue={{ min: 0, max: 100, now: progress }}
                  >
                    <View style={[s.fill, { width: `${progress}%` }]} />
                  </View>
                )}
                {offered && (
                  <Text style={s.copy}>
                    {phase === 'ready'
                      ? 'Android will ask you to confirm. Your books and listening history stay on this device.'
                      : 'The app verifies this download from GitHub. It bypasses F-Droid’s checks. Android will ask you to confirm.'}
                  </Text>
                )}
                {offered && blockedBy ? <Text style={s.copy}>{blockedBy}</Text> : null}
                {phase === 'available' && (
                  <Action
                    label={`${blockedBy ? 'Download' : 'Update now'} · ${((size ?? 0) / 1e6).toFixed(1)} MB`}
                    icon="download"
                    tone="primary"
                    onPress={() => action(blockedBy ? 'download' : 'update')}
                  />
                )}
                {phase === 'ready' && (
                  <Action
                    label="Install update"
                    disabled={!!blockedBy}
                    tone="primary"
                    onPress={() => action('install')}
                  />
                )}
                {phase === 'downloading' && <Action label="Cancel download" onPress={() => action('cancel')} />}
                {offered && (
                  <View style={s.row}>
                    <Pressable
                      accessibilityRole="button"
                      style={s.choice}
                      onPress={() => {
                        setLater(version);
                        close();
                      }}
                    >
                      <Text style={s.choiceText}>Later</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" style={s.choice} onPress={() => action('skip')}>
                      <Text style={s.choiceText}>Skip this version</Text>
                    </Pressable>
                  </View>
                )}
                {!active && !offered && (
                  <Action label="Check for updates" icon="refresh" tone="primary" onPress={() => action('check')} />
                )}
              </View>
              <View style={s.row}>
                <Text style={s.status}>Check automatically</Text>
                <Switch
                  accessibilityLabel="Check automatically"
                  value={automatic}
                  onValueChange={value => action(value ? 'enable' : 'disable')}
                  thumbColor={automatic ? colors.mint : colors.muted}
                  trackColor={{ true: colors.ring, false: colors.line }}
                />
              </View>
              <Text style={s.copy}>
                Show an Update button when GitHub has a newer version, even in Car mode. No listening data is sent.
              </Text>
              <Text style={[s.heading, s.theme]} accessibilityRole="header">
                Theme
              </Text>
              <ThemePicker />
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </SettingsContext.Provider>
  );
}

const useStyles = createThemedStyles(colors =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 20, gap: 8, maxWidth: 600, width: '100%', alignSelf: 'center' },
    dot: {
      position: 'absolute',
      top: 9,
      right: 10,
      height: 11,
      width: 11,
      borderRadius: 6,
      backgroundColor: colors.gold,
    },
    section: { gap: 4, flex: 1 },
    choice: {
      minHeight: touch.min,
      minWidth: touch.min,
      justifyContent: 'center',
      paddingHorizontal: 10,
      flexShrink: 1,
    },
    choiceText: { color: colors.muted, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center' },
    theme: { marginTop: 22 },
    updateButton: { minWidth: touch.min, minHeight: touch.min, alignItems: 'center', justifyContent: 'center', gap: 2 },
    updateLabel: { color: colors.gold, fontFamily: fonts.medium, fontSize: 12 },
    heading: { fontFamily: fonts.display, color: colors.text, fontSize: 23 },
    status: { fontFamily: fonts.bold, color: colors.text, fontSize: 17, flexShrink: 1 },
    copy: { fontFamily: fonts.regular, color: colors.muted, fontSize: 15, lineHeight: 22 },
    card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 12, marginVertical: 8 },
    track: { backgroundColor: colors.line, borderRadius: 5, height: 8, overflow: 'hidden' },
    fill: { backgroundColor: colors.mint, height: '100%' },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  }),
);
