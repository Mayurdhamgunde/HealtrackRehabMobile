import React, {useEffect, useRef, useState} from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

interface TimePickerModalProps {
  visible: boolean;
  initialTime?: string; // 24-hour "HH:mm"
  title?: string;
  onSelectTime: (hhmm: string) => void;
  onClose: () => void;
}

const HOURS_12 = [
  '12',
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
];

const MINUTES_60 = Array.from({length: 60}, (_, i) =>
  String(i).padStart(2, '0'),
);

const MERIDIEMS: Array<'AM' | 'PM'> = ['AM', 'PM'];
const ITEM_HEIGHT = 38;

function split24h(hhmm?: string): {
  hour: string;
  minute: string;
  ampm: 'AM' | 'PM';
} {
  const [hRaw, mRaw] = (hhmm || '10:00').split(':');
  const h24 = Math.min(23, Math.max(0, parseInt(hRaw || '10', 10) || 0));
  const minNum = Math.min(59, Math.max(0, parseInt(mRaw || '00', 10) || 0));
  const ampm: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return {
    hour: String(h12).padStart(2, '0'),
    minute: String(minNum).padStart(2, '0'),
    ampm,
  };
}

function to24h(hour: string, minute: string, ampm: 'AM' | 'PM'): string {
  const h12 = parseInt(hour, 10) || 12;
  let h24 = h12 % 12;
  if (ampm === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${minute}`;
}

/**
 * 3-column Hour | Minute | AM/PM time picker modal matching Chrome/Web's native time dropdown.
 */
export default function TimePickerModal({
  visible,
  initialTime,
  title = 'Select Time',
  onSelectTime,
  onClose,
}: TimePickerModalProps) {
  const insets = useSafeAreaInsets();
  const [hour, setHour] = useState('12');
  const [minute, setMinute] = useState('00');
  const [ampm, setAmPm] = useState<'AM' | 'PM'>('PM');

  const hourScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const minuteScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!visible) return;
    const parts = split24h(initialTime);
    setHour(parts.hour);
    setMinute(parts.minute);
    setAmPm(parts.ampm);

    const hIdx = Math.max(0, HOURS_12.indexOf(parts.hour));
    const mIdx = Math.max(0, MINUTES_60.indexOf(parts.minute));

    const timer = setTimeout(() => {
      hourScrollRef.current?.scrollTo({
        y: Math.max(0, (hIdx - 1) * ITEM_HEIGHT),
        animated: false,
      });
      minuteScrollRef.current?.scrollTo({
        y: Math.max(0, (mIdx - 1) * ITEM_HEIGHT),
        animated: false,
      });
    }, 50);

    return () => clearTimeout(timer);
  }, [visible, initialTime]);

  const handleConfirm = () => {
    onSelectTime(to24h(hour, minute, ampm));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      navigationBarTranslucent={false}
      onRequestClose={onClose}>
      <Pressable
        style={[
          styles.overlay,
          {
            paddingTop: Math.max(insets.top + 12, 24),
            paddingBottom: Math.max(insets.bottom + 12, 24),
          },
        ]}
        onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <MaterialCommunityIcons
                name="clock-outline"
                size={18}
                color="#007B8E"
              />
              <Text style={styles.title}>{title}</Text>
            </View>
            <View style={styles.previewBadge}>
              <Text style={styles.previewText}>
                {hour}:{minute} {ampm}
              </Text>
            </View>
          </View>

          <View style={styles.columnLabels}>
            <Text style={styles.colLabel}>HR</Text>
            <Text style={styles.colLabel}>MIN</Text>
            <Text style={styles.colLabel}>AM/PM</Text>
          </View>

          <View style={styles.columnsWrap}>
            {/* Hour Column */}
            <ScrollView
              ref={hourScrollRef}
              style={styles.columnScroll}
              showsVerticalScrollIndicator={false}>
              {HOURS_12.map(h => {
                const active = h === hour;
                return (
                  <TouchableOpacity
                    key={h}
                    style={[styles.cell, active && styles.cellActive]}
                    onPress={() => setHour(h)}>
                    <Text
                      style={[
                        styles.cellText,
                        active && styles.cellTextActive,
                      ]}>
                      {h}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.colDivider} />

            {/* Minute Column */}
            <ScrollView
              ref={minuteScrollRef}
              style={styles.columnScroll}
              showsVerticalScrollIndicator={false}>
              {MINUTES_60.map(m => {
                const active = m === minute;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[styles.cell, active && styles.cellActive]}
                    onPress={() => setMinute(m)}>
                    <Text
                      style={[
                        styles.cellText,
                        active && styles.cellTextActive,
                      ]}>
                      {m}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.colDivider} />

            {/* AM / PM Column */}
            <View style={styles.meridiemCol}>
              {MERIDIEMS.map(mer => {
                const active = mer === ampm;
                return (
                  <TouchableOpacity
                    key={mer}
                    style={[styles.cell, active && styles.cellActive]}
                    onPress={() => setAmPm(mer)}>
                    <Text
                      style={[
                        styles.cellText,
                        active && styles.cellTextActive,
                      ]}>
                      {mer}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.applyBtn}
              onPress={handleConfirm}>
              <Text style={styles.applyText}>Apply</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#111827',
  },
  previewBadge: {
    backgroundColor: '#E6F4F6',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  previewText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#007B8E',
  },
  columnLabels: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  colLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  columnsWrap: {
    flexDirection: 'row',
    height: 228,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    overflow: 'hidden',
  },
  columnScroll: {
    flex: 1,
  },
  meridiemCol: {
    flex: 1,
    paddingVertical: 4,
  },
  colDivider: {
    width: 1,
    backgroundColor: '#E5E7EB',
  },
  cell: {
    height: ITEM_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
    marginVertical: 1,
    borderRadius: 6,
  },
  cellActive: {
    backgroundColor: '#007B8E',
  },
  cellText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
  },
  cellTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#374151',
  },
  applyBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
