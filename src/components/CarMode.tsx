import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useLandscape } from '../frame';
import { createThemedStyles, fonts, touch, useTheme } from '../theme';
import { chapterTitle, sameTitle } from '../player/chapters';
import { bookPlayback } from '../player/playback';
import type { TRunCommand } from '../player/usePlayer';
import type { IBook, IStatus } from '../player/types';
import { PlayerModes, type TPlayerMode } from './PlayerModes';
import { Icon } from './Icon';
import { PlayButton, PositionSlider, SeekButton } from './Transport';

/** Width reserved on each side of the play button for the landscape jump buttons. */
const SEEK_WIDTH = 130;

function KeepAwake() {
  useKeepAwake('folder-player-car', { suppressDeactivateWarnings: true });
  return null;
}

interface IProps {
  onReady: () => void;
  book: IBook;
  status: IStatus;
  keepAwake: boolean;
  onKeepAwake: (value: boolean) => void;
  onMode: (mode: TPlayerMode) => void;
  onExit: () => void;
  onUndo: () => void;
  command: TRunCommand;
}

/** Driving layout: one huge play/pause target and two large jump buttons at the bottom edge. */
export function CarMode({ onReady, book, status, keepAwake, onKeepAwake, onMode, onExit, onUndo, command }: IProps) {
  const s = useStyles();
  const { colors } = useTheme();
  const landscape = useLandscape();
  const playback = bookPlayback(book, status);
  const chapter = chapterTitle(book, playback.track).title;
  const chapterName = chapter && !sameTitle(chapter, book.name) ? chapter : '';
  const [area, setArea] = useState({ width: 0, height: 0 });
  const toggle = () => void command(playback.active ? { action: 'toggle' } : { action: 'open', bookId: book.id });
  const skip = (delta: number) => void command({ action: 'skip', delta });

  // Portrait pins the jump buttons to the bottom edge, within thumb reach, and gives the play
  // button the space in between. Landscape puts them beside it.
  const room = landscape ? Math.min(area.height, area.width - 2 * SEEK_WIDTH) : Math.min(area.width, area.height);
  const playSize = Math.round(Math.max(88, Math.min(360, room - 12)));
  const measure = (event: LayoutChangeEvent) => setArea(event.nativeEvent.layout);
  useEffect(() => {
    if (area.width) onReady();
  }, [area.width, onReady]);

  return (
    <View style={s.screen}>
      {keepAwake ? <KeepAwake /> : null}
      <PlayerModes mode="car" onMode={onMode} onBack={onExit} />
      <View style={s.settings}>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Keep screen on"
          accessibilityState={{ checked: keepAwake }}
          onPress={() => onKeepAwake(!keepAwake)}
          style={s.setting}
        >
          <View style={[s.switchTrack, keepAwake && s.switchOn]}>
            <View style={[s.knob, keepAwake && s.knobOn]} />
          </View>
          <Text style={s.label}>Keep screen on</Text>
        </Pressable>
        {status.canUndo ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Undo last jump" onPress={onUndo} style={s.setting}>
            <Icon name="undo" size={21} color={colors.mint} />
            <Text style={[s.label, s.undo]}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={[s.body, landscape && s.bodyLandscape]}>
        <View style={[s.info, landscape && s.infoLandscape]}>
          {/* The story is what a driver glances at; the book's name stays smaller above it. */}
          {chapterName ? (
            <Text style={s.book} numberOfLines={1}>
              {book.name}
            </Text>
          ) : null}
          <Text style={s.chapter} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
            {chapterName || book.name}
          </Text>
          <View style={s.position}>
            <PositionSlider
              position={playback.position}
              duration={playback.duration}
              onSeek={position => void command({ action: 'seek', position })}
              disabled={!playback.active}
            />
          </View>
        </View>
        <View style={[s.controls, landscape && s.controlsLandscape]} onLayout={measure}>
          {area.width ? (
            <>
              {landscape ? <SeekButton forward={false} size="car" disabled={!playback.active} onSkip={skip} /> : null}
              <PlayButton canPause={playback.canPause} size={playSize} onPress={toggle} />
              {landscape ? <SeekButton forward size="car" disabled={!playback.active} onSkip={skip} /> : null}
            </>
          ) : null}
        </View>
      </View>
      {landscape ? null : (
        <View style={s.seekRow}>
          <SeekButton forward={false} size="car" disabled={!playback.active} onSkip={skip} />
          <SeekButton forward size="car" disabled={!playback.active} onSkip={skip} />
        </View>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(colors =>
  StyleSheet.create({
    screen: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colors.bg,
      paddingBottom: 12,
    },
    settings: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
    setting: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
    switchTrack: {
      width: 40,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.muted,
      justifyContent: 'center',
      padding: 3,
    },
    switchOn: { backgroundColor: colors.mint },
    knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.bg },
    knobOn: { alignSelf: 'flex-end', backgroundColor: colors.ink },
    label: { color: colors.muted, fontFamily: fonts.medium, fontSize: 15 },
    undo: { color: colors.mint },
    body: { flex: 1, paddingHorizontal: 16 },
    bodyLandscape: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    info: { alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8 },
    infoLandscape: { width: '32%' },
    book: {
      alignSelf: 'stretch',
      color: colors.muted,
      fontFamily: fonts.medium,
      fontSize: 16,
      lineHeight: 22,
      textAlign: 'center',
      marginBottom: 4,
    },
    chapter: {
      alignSelf: 'stretch',
      color: colors.text,
      fontFamily: fonts.display,
      fontSize: 26,
      lineHeight: 33,
      textAlign: 'center',
    },
    position: { alignSelf: 'stretch', marginTop: 8 },
    controls: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    controlsLandscape: { flexDirection: 'row', alignSelf: 'stretch', gap: 8 },
    seekRow: { flexDirection: 'row', gap: 12, marginTop: 8, paddingHorizontal: 16 },
  }),
);
