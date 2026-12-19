import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { createThemedStyles, fonts, useTheme } from '../theme';
import { Action, IconButton } from './Controls';
import { Header } from './Header';
import { ThemePicker } from './ThemePicker';

type TAction = 'status' | 'startup' | 'enable' | 'disable' | 'check' | 'download' | 'cancel' | 'install' | 'skip';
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

/** Only poll while a native operation is in progress and the library is visible. */
function useUpdates() {
  const [update, setUpdate] = useState(initial);
  const [foreground, setForeground] = useState(true);
  const request = useRef(0);
  const run = useCallback(async (action: TAction, digest = '') => {
    if (!native) return;
    if (action === 'download' && Number(Platform.Version) >= 33) {
      // Notification access is optional. Downloads also work with in-app progress alone.
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    }
    const id = ++request.current;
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
      if (state === 'active') void run('status');
    });
    return () => {
      request.current++;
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

interface IProps {
  scanning: boolean;
  onOpen: () => void;
}

export function AppSettings({ scanning, onOpen }: IProps) {
  const s = useStyles();
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const { update, action } = useUpdates();
  const { phase, automatic, version, message, progress, size } = update;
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
  const close = () => setVisible(false);
  return (
    <View>
      <IconButton
        name="settings"
        label={offered ? 'Settings, update available' : 'Settings'}
        onPress={() => {
          onOpen();
          setVisible(true);
        }}
      />
      {offered ? <View pointerEvents="none" style={s.dot} /> : null}
      <Modal visible={visible} onRequestClose={close} animationType="slide">
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <Header left={<IconButton name="back" label="Close settings" onPress={close} />} title="Settings" />
            <ScrollView contentContainerStyle={s.content}>
              <Text style={s.heading} accessibilityRole="header">
                Theme
              </Text>
              <ThemePicker />
              <View style={s.section}>
                <Text style={s.heading} accessibilityRole="header">
                  App updates
                </Text>
                <Text style={s.copy}>Installed version {update.installed ?? '…'}</Text>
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
                      : 'This APK comes directly from GitHub and bypasses F-Droid’s checks. You can wait for F-Droid instead.'}
                  </Text>
                )}
                {phase === 'available' && (
                  <Action
                    label={`Download · ${((size ?? 0) / 1e6).toFixed(1)} MB`}
                    icon="download"
                    tone="primary"
                    onPress={() => action('download')}
                  />
                )}
                {phase === 'ready' && (
                  <Action
                    label={scanning ? 'Wait for scan to finish' : 'Install update'}
                    disabled={scanning}
                    tone="primary"
                    onPress={() => action('install')}
                  />
                )}
                {phase === 'downloading' && <Action label="Cancel download" onPress={() => action('cancel')} />}
                {offered && (
                  <>
                    <Action label="Later" onPress={close} />
                    <Action label="Skip this version" tone="quiet" onPress={() => action('skip')} />
                  </>
                )}
                {!active && (
                  <Action
                    label="Check for updates"
                    icon="refresh"
                    tone={offered ? 'quiet' : 'primary'}
                    onPress={() => action('check')}
                  />
                )}
              </View>
              <View style={s.row}>
                <Text style={s.status}>Check automatically</Text>
                <Switch
                  accessibilityLabel="Check automatically"
                  value={automatic}
                  onValueChange={value => action(value ? 'enable' : 'disable')}
                  trackColor={{ true: colors.mint }}
                />
              </View>
              <Text style={s.copy}>
                When you open your library, check GitHub for new releases. Downloads always start with your permission.
                No listening data is sent.
              </Text>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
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
    section: { marginTop: 22, gap: 4 },
    heading: { fontFamily: fonts.display, color: colors.text, fontSize: 23 },
    status: { fontFamily: fonts.bold, color: colors.text, fontSize: 17, flexShrink: 1 },
    copy: { fontFamily: fonts.regular, color: colors.muted, fontSize: 15, lineHeight: 22 },
    card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 12, marginVertical: 8 },
    track: { backgroundColor: colors.line, borderRadius: 5, height: 8, overflow: 'hidden' },
    fill: { backgroundColor: colors.mint, height: '100%' },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  }),
);
