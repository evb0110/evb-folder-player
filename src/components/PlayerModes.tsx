import { StyleSheet, View } from 'react-native';
import { IconButton, Segmented } from './Controls';
import { HEADER_HEIGHT } from './Header';
import { PlayerUpdate } from './AppSettings';

export type TPlayerTab = 'listen' | 'chapters';
export type TPlayerMode = TPlayerTab | 'car';

const modes = [
  { value: 'listen', label: 'Listen' },
  { value: 'chapters', label: 'Chapters' },
  { value: 'car', label: 'Car', icon: 'car', accessibilityLabel: 'Car mode' },
] as const;

interface IProps {
  mode: TPlayerMode;
  onMode: (mode: TPlayerMode) => void;
  onBack: () => void;
}

/** Each destination stays under the same finger, including while the car overlay is open. */
export function PlayerModes({ mode, onMode, onBack }: IProps) {
  return (
    <View style={styles.bar}>
      <IconButton name="back" label={mode === 'car' ? 'Exit car mode' : 'Library'} onPress={onBack} />
      <Segmented options={modes} value={mode} onChange={onMode} fill style={styles.modes} />
      <PlayerUpdate />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
  modes: { flex: 1, maxWidth: 420 },
});
