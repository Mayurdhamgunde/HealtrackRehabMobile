import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

interface ExportExcelButtonProps {
  isExporting: boolean;
  onPress: () => void;
  variant?: 'banner' | 'pill';
}

export function ExcelLogoIcon({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* Right spreadsheet sheet */}
      <Rect x={7} y={3} width={15} height={18} rx={2} fill="#185C37" />
      <Rect x={14.5} y={3} width={7.5} height={4.5} rx={1} fill="#33C481" />
      <Rect x={14.5} y={7.5} width={7.5} height={4.5} fill="#21A366" />
      <Rect x={14.5} y={12} width={7.5} height={4.5} fill="#107C41" />
      <Rect x={7} y={7.5} width={7.5} height={4.5} fill="#21A366" />
      <Rect x={7} y={12} width={7.5} height={4.5} fill="#185C37" />
      <Rect x={7} y={16.5} width={15} height={4.5} rx={1} fill="#14492B" />

      {/* Front Excel X badge */}
      <Rect x={2} y={6} width={12} height={12} rx={2} fill="#107C41" />
      <Path
        d="M5.2 8.7L7.1 12L5.1 15.3H6.7L8 13L9.3 15.3H10.9L8.9 12L10.8 8.7H9.2L8 10.9L6.8 8.7H5.2Z"
        fill="#FFFFFF"
      />
    </Svg>
  );
}

function ExcelGradientBackdrop({ gradientId }: { gradientId: string }) {
  return (
    <View style={styles.gradientLayer} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 320 46">
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0.4">
            <Stop offset="0" stopColor="#DCF3F1" stopOpacity="1" />
            <Stop offset="0.52" stopColor="#EFFAF8" stopOpacity="1" />
            <Stop offset="1" stopColor="#D7F0ED" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={320} height={46} fill={`url(#${gradientId})`} />
        <Path
          d="M0 32 Q 95 14, 185 30 T 320 18 L 320 46 L 0 46 Z"
          fill="#C7EAE6"
          opacity={0.35}
        />
      </Svg>
    </View>
  );
}

export default function ExportExcelButton({
  isExporting,
  onPress,
  variant = 'banner',
}: ExportExcelButtonProps) {
  if (variant === 'pill') {
    return (
      <TouchableOpacity
        style={[styles.pillContainer, isExporting && styles.buttonDisabled]}
        activeOpacity={0.82}
        disabled={isExporting}
        onPress={onPress}>
        <ExcelGradientBackdrop gradientId="excelPillBg" />
        {isExporting ? (
          <ActivityIndicator size="small" color="#006D77" />
        ) : (
          <ExcelLogoIcon size={18} />
        )}
        <Text style={styles.pillLabelText}>
          {isExporting ? 'Exporting...' : 'Export in Excel'}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.buttonContainer, isExporting && styles.buttonDisabled]}
      activeOpacity={0.82}
      disabled={isExporting}
      onPress={onPress}>
      <ExcelGradientBackdrop gradientId="excelBtnBg" />

      {/* Left spacer to keep center group optically balanced against right icon */}
      <View style={styles.sideSpacer} />

      {/* Center: Excel Icon | Divider | Label */}
      <View style={styles.centerContent}>
        <ExcelLogoIcon />
        <View style={styles.verticalDivider} />
        <Text style={styles.labelText}>
          {isExporting ? 'Exporting...' : 'Export in Excel'}
        </Text>
      </View>

      {/* Right Circular Download Badge */}
      <View style={styles.downloadCircle}>
        {isExporting ? (
          <ActivityIndicator size="small" color="#006D77" />
        ) : (
          <MaterialCommunityIcons name="download" size={16} color="#006D77" />
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  buttonContainer: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C4E6E2',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    backgroundColor: '#E6F6F4',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  gradientLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sideSpacer: {
    width: 28,
  },
  centerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verticalDivider: {
    width: 1,
    height: 18,
    backgroundColor: '#8EC9C3',
    marginHorizontal: 11,
  },
  labelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#006D77',
    letterSpacing: 0.15,
  },
  downloadCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#C6EAE6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#C4E6E2',
    backgroundColor: '#E6F6F4',
    overflow: 'hidden',
    gap: 7,
  },
  pillLabelText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#006D77',
  },
});

