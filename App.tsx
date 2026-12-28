import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { Frame } from './src/frame';
import { createThemedStyles, fonts, ThemeProvider, touch, useTheme } from './src/theme';
import { usePlayer, type TPlayerModel } from './src/player/usePlayer';
import type { IBook, ICarMode, IHistoryEntry } from './src/player/types';
import { LibraryScreen } from './src/components/LibraryScreen';
import { AppSettings } from './src/components/AppSettings';
import { PlayerScreen } from './src/components/PlayerScreen';
import { HistoryScreen } from './src/components/HistoryScreen';
import type { TPlayerMode, TPlayerTab } from './src/components/PlayerModes';
import { CarMode } from './src/components/CarMode';
import { MiniPlayer } from './src/components/MiniPlayer';
import { Icon } from './src/components/Icon';
import { ImportBanner } from './src/components/ImportBanner';
import { TipBanner } from './src/components/TipBanner';
import { player } from './src/player/adapter';
import { defaultCarMode } from './src/player/carMode';
import { hasLiveAlerts, liveAlertsTip } from './src/player/liveAlerts';

type TScreen = 'library' | 'player' | 'history';

// Keep the one Android launch screen until the destination is laid out. A fade
// would superimpose the app icon on the player's large Play button.
void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 0 });

/** A desktop browser previews the app at phone size instead of stretching it across the window. */
const PHONE = { width: 412, height: 892 };

function usePhoneFrame() {
  const window = useWindowDimensions();
  const desktop = Platform.OS === 'web' && window.width >= PHONE.width + 80 && window.height >= 640;
  return desktop ? { width: PHONE.width, height: Math.min(PHONE.height, window.height - 48) } : null;
}

/** Save the ColorOS advice for the library so it never pushes playback controls under a finger. */
function useLiveAlertsTip(playing: boolean) {
  const eligible =
    Platform.OS === 'android' && hasLiveAlerts(Platform.constants.Manufacturer, Platform.constants.Brand);
  const [pending, setPending] = useState(false);
  const [played, setPlayed] = useState(false);
  useEffect(() => {
    if (!eligible) return;
    // A failed read leaves the tip hidden.
    player.isTipDismissed(liveAlertsTip.id).then(
      dismissed => setPending(!dismissed),
      () => {},
    );
  }, [eligible]);
  if (playing && !played) setPlayed(true);
  const dismiss = () => {
    setPending(false);
    void player.dismissTip(liveAlertsTip.id);
  };
  return { visible: pending && played, dismiss };
}

/** The car controls stay on until the listener leaves them, even if Android closes the app in between. */
function useCarMode() {
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(defaultCarMode);
  useEffect(() => {
    player
      .getCarMode()
      .then(setSaved, () => {})
      .finally(() => setLoaded(true));
  }, []);
  const updateCar = useCallback(
    (change: Partial<ICarMode>) => {
      const next = { ...saved, ...change };
      setSaved(next);
      void player.setCarMode(next);
    },
    [saved],
  );
  return { car: { ...saved, loaded }, updateCar };
}

/** Opening a screen already in the stack returns to it instead of stacking a duplicate. */
function pushScreen(stack: TScreen[], screen: TScreen) {
  const index = stack.indexOf(screen);
  return index >= 0 ? stack.slice(0, index + 1) : [...stack, screen];
}

function PlayerApp({ model, car, updateCar }: { model: TPlayerModel } & ReturnType<typeof useCarMode>) {
  const { dark } = useTheme();
  const s = useStyles();
  const phone = usePhoneFrame();
  const { status, command } = model;
  const activeBook = model.books.find(book => book.id === status.bookId);
  const [stack, setStack] = useState<TScreen[]>(() => (activeBook ? ['library', 'player'] : ['library']));
  // null follows whatever book the player has loaded.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playerTab, setPlayerTab] = useState<TPlayerTab>('listen');
  const tip = useLiveAlertsTip(status.playing);

  const screen = stack[stack.length - 1];
  const selectedBook = model.books.find(book => book.id === selectedId) ?? activeBook;
  const carMode = car.on && screen === 'player' && !!selectedBook;
  const open = (next: TScreen) => setStack(current => pushScreen(current, next));
  const back = () => setStack(current => (current.length > 1 ? current.slice(0, -1) : current));

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (carMode) updateCar({ on: false });
      else if (stack.length > 1) setStack(current => current.slice(0, -1));
      else return false;
      return true;
    });
    return () => subscription.remove();
  }, [carMode, stack.length, updateCar]);

  const selectMode = (mode: TPlayerMode) => {
    if (mode !== 'car') setPlayerTab(mode);
    updateCar({ on: mode === 'car' });
  };
  const openBook = (bookId: string | null) => {
    if ((bookId ?? activeBook?.id) !== selectedBook?.id) setPlayerTab('listen');
    setSelectedId(bookId);
    open('player');
  };
  const selectBook = useCallback((book: IBook) => {
    setSelectedId(book.id);
    setPlayerTab('listen');
    setStack(current => pushScreen(current, 'player'));
  }, []);
  const openHistory = () => {
    void model.refreshHistory();
    open('history');
  };
  const undo = () => {
    // Undo can return to another book; follow the player.
    setSelectedId(null);
    void command({ action: 'undo' });
  };
  const restore = (entry: IHistoryEntry) => {
    void command({ action: 'restore', point: entry });
    openBook(entry.bookId);
  };

  const error = model.message || status.error;
  const showPlayer = screen === 'player' && selectedBook;

  return (
    <SafeAreaView style={[s.safe, phone && s.desktop]} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Frame style={[s.app, phone && [s.phone, phone]]}>
        {error ? <ErrorBanner text={error} onDismiss={model.message ? model.dismissMessage : undefined} /> : null}
        {status.import && !carMode ? (
          <ImportBanner
            job={status.import}
            onOpen={bookId => {
              void model.importAction('dismiss');
              openBook(bookId);
            }}
            onCancel={() => void model.importAction('cancel')}
            onDismiss={() => void model.importAction('dismiss')}
            onOpenDownloads={() => void model.importAction('openDownloads')}
          />
        ) : null}
        {tip.visible && screen === 'library' ? (
          <TipBanner title={liveAlertsTip.title} text={liveAlertsTip.text} onDismiss={tip.dismiss} />
        ) : null}
        <View style={s.main}>
          {/* Car mode covers the player instead of replacing it, so the chapter list keeps its place. */}
          <View style={s.main} aria-hidden={carMode} pointerEvents={carMode ? 'none' : 'auto'}>
            {screen === 'library' || (screen === 'player' && !selectedBook) ? (
              <LibraryScreen
                onReady={SplashScreen.hide}
                books={model.books}
                hidden={model.hidden}
                status={status}
                busy={model.busy}
                importFolder={model.importFolder}
                onImport={method => void model.importBooks(method)}
                onBook={selectBook}
                onHide={model.hideFolder}
                onShow={model.showFolder}
                onHistory={openHistory}
              />
            ) : null}
            {showPlayer ? (
              <PlayerScreen
                key={selectedBook.id}
                onReady={carMode ? undefined : SplashScreen.hide}
                book={selectedBook}
                status={status}
                tab={playerTab}
                onTab={selectMode}
                onBack={back}
                onHistory={openHistory}
                onUndo={undo}
                command={command}
              />
            ) : null}
            {screen === 'history' ? (
              <HistoryScreen
                history={model.history}
                books={model.books}
                canUndo={status.canUndo}
                onBack={back}
                onUndo={undo}
                onRestore={restore}
              />
            ) : null}
          </View>
          {carMode && selectedBook ? (
            <CarMode
              onReady={SplashScreen.hide}
              book={selectedBook}
              status={status}
              keepAwake={car.keepAwake}
              onKeepAwake={keepAwake => updateCar({ keepAwake })}
              onMode={selectMode}
              onExit={() => updateCar({ on: false })}
              onUndo={undo}
              command={command}
            />
          ) : null}
        </View>
        {activeBook && !carMode && screen !== 'player' ? (
          <MiniPlayer
            book={activeBook}
            status={status}
            onOpen={() => openBook(null)}
            onToggle={() => void command({ action: 'toggle' })}
          />
        ) : null}
      </Frame>
    </SafeAreaView>
  );
}

function ErrorBanner({ text, onDismiss }: { text: string; onDismiss?: () => void }) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View accessibilityRole="alert" style={s.error}>
      <Text style={s.errorText}>{text}</Text>
      {onDismiss ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onDismiss} style={s.dismiss}>
          <Icon name="close" color={colors.error} size={20} />
        </Pressable>
      ) : null}
    </View>
  );
}

export default function App() {
  const carMode = useCarMode();
  const model = usePlayer();
  const [loaded, error] = useFonts({
    DMSans_400Regular: require('@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf'),
    DMSans_500Medium: require('@expo-google-fonts/dm-sans/500Medium/DMSans_500Medium.ttf'),
    DMSans_700Bold: require('@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf'),
    Lora_500Medium: require('@expo-google-fonts/lora/500Medium/Lora_500Medium.ttf'),
  });
  return (
    <ThemeProvider>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        {(loaded || error) && model.ready && carMode.car.loaded ? (
          <AppSettings scanning={model.busy} playback={model.status}>
            <PlayerApp model={model} {...carMode} />
          </AppSettings>
        ) : null}
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

const useStyles = createThemedStyles(colors =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.outer },
    app: {
      flex: 1,
      width: '100%',
      alignSelf: 'center',
      backgroundColor: colors.bg,
      // A phone uses its whole screen in either orientation; only a wide browser needs a column.
      ...(Platform.OS === 'web' ? { maxWidth: 1100, boxShadow: '0 0 100px #00000030' } : {}),
    },
    desktop: { justifyContent: 'center' },
    phone: {
      flexGrow: 0,
      flexBasis: 'auto',
      flexShrink: 0,
      borderRadius: 32,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.line,
    },
    main: { flex: 1, minHeight: 0 },
    error: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, backgroundColor: colors.errorBg },
    errorText: {
      flex: 1,
      paddingVertical: 14,
      color: colors.error,
      fontFamily: fonts.regular,
      fontSize: 13,
      lineHeight: 18,
    },
    dismiss: { width: touch.button, height: touch.button, alignItems: 'center', justifyContent: 'center' },
  }),
);
