/**
 * TransportationSupportCard
 *
 * Shared toggle card matching Web registerPatient.tsx / updatePatient.tsx
 * for capturing `patient.transportation_support` (`boolean`).
 */
import React from 'react';
import {
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

interface TransportationSupportCardProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function TransportationSupportCard({
  value,
  onValueChange,
  disabled = false,
  style,
}: TransportationSupportCardProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{checked: value, disabled}}
      style={[
        styles.card,
        value && styles.cardActive,
        disabled && styles.cardDisabled,
        style,
      ]}>
      <View style={styles.iconBox}>
        <MaterialCommunityIcons
          name="car-outline"
          size={20}
          color={value ? '#00685F' : '#007B8E'}
        />
      </View>

      <Text style={styles.title} numberOfLines={1}>
        Transportation Support
      </Text>

      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{false: '#CBD5E1', true: '#00685F'}}
        thumbColor="#FFFFFF"
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardActive: {
    backgroundColor: '#E6F4F1',
    borderColor: 'rgba(0, 104, 95, 0.35)',
  },
  cardDisabled: {
    opacity: 0.65,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(0, 104, 95, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
});

