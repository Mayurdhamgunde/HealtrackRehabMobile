import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

interface CalendarPickerModalProps {
  visible: boolean;
  initialDate?: string; // YYYY-MM-DD
  maxDate?: string; // YYYY-MM-DD
  title?: string;
  theme?: 'dark' | 'light';
  onSelectDate: (dateStr: string) => void;
  onClose: () => void;
}

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function toDateString(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

export default function CalendarPickerModal({
  visible,
  initialDate,
  maxDate,
  title = 'Select Date',
  theme = 'dark',
  onSelectDate,
  onClose,
}: CalendarPickerModalProps) {
  const isLight = theme === 'light';
  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(
    () => toDateString(today.getFullYear(), today.getMonth(), today.getDate()),
    [today],
  );

  const maxDateParts = useMemo(() => {
    if (maxDate && /^\d{4}-\d{2}-\d{2}$/.test(maxDate)) {
      const [y, m, d] = maxDate.split('-').map(Number);
      return {year: y, month: m - 1, day: d, str: maxDate};
    }
    return null;
  }, [maxDate]);

  const [pickerMode, setPickerMode] = useState<'calendar' | 'month' | 'year'>(
    'calendar',
  );

  // Initialize viewDate from initialDate
  const [viewDate, setViewDate] = useState<Date>(() => {
    if (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate)) {
      const [y, m, d] = initialDate.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date();
  });

  const yearScrollRef = useRef<any>(null);

  // Dynamic infinite year range (capped at maxDate year if provided)
  const [yearRange, setYearRange] = useState<{min: number; max: number}>(() => {
    const initYear =
      initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate)
        ? parseInt(initialDate.split('-')[0], 10)
        : new Date().getFullYear();
    const maxCap = maxDateParts ? maxDateParts.year : Math.max(initYear + 50, 2050);
    return {
      min: Math.min(initYear - 50, 1950),
      max: maxCap,
    };
  });

  const [customYearInput, setCustomYearInput] = useState('');

  // Reset viewDate when modal opens
  useEffect(() => {
    if (visible) {
      setPickerMode('calendar');
      setCustomYearInput('');
      if (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate)) {
        const [y, m, d] = initialDate.split('-').map(Number);
        setViewDate(new Date(y, m - 1, d));
        setYearRange(prev => ({
          min: Math.min(prev.min, y - 30),
          max: maxDateParts ? maxDateParts.year : Math.max(prev.max, y + 30),
        }));
      } else {
        const curY = new Date().getFullYear();
        setViewDate(new Date());
        setYearRange(prev => ({
          min: Math.min(prev.min, curY - 50),
          max: maxDateParts ? maxDateParts.year : Math.max(prev.max, curY + 50),
        }));
      }
    }
  }, [visible, initialDate, maxDateParts]);

  const selectedStr = initialDate || todayStr;
  const currentYear = viewDate.getFullYear();
  const currentMonth = viewDate.getMonth();

  const visibleYears = useMemo(() => {
    const years: number[] = [];
    for (let y = yearRange.min; y <= yearRange.max; y++) {
      years.push(y);
    }
    return years;
  }, [yearRange.min, yearRange.max]);

  // Scroll to current year when switching to year mode
  useEffect(() => {
    if (pickerMode === 'year' && yearScrollRef.current) {
      const yearIndex = visibleYears.indexOf(currentYear);
      if (yearIndex >= 0) {
        const row = Math.floor(yearIndex / 3);
        const yOffset = Math.max(0, row * 44 - 60);
        setTimeout(() => {
          yearScrollRef.current?.scrollTo({y: yOffset, animated: false});
        }, 80);
      }
    }
  }, [pickerMode, currentYear, visibleYears]);

  // Infinite scroll trigger: expands range dynamically when scrolling up or down
  const handleYearScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const {contentOffset, layoutMeasurement, contentSize} = e.nativeEvent;
    // When user scrolls near top (within 40px), expand backwards by 30 years
    if (contentOffset.y < 40) {
      setYearRange(prev => ({
        ...prev,
        min: Math.max(1900, prev.min - 30),
      }));
    }
    // When user scrolls near bottom (within 40px), expand forward unless capped by maxDate
    if (
      !maxDateParts &&
      contentOffset.y + layoutMeasurement.height > contentSize.height - 40
    ) {
      setYearRange(prev => ({
        ...prev,
        max: prev.max + 30,
      }));
    }
  };

  // Jump directly to typed year
  const handleJumpToYear = () => {
    const parsed = parseInt(customYearInput.trim(), 10);
    if (isNaN(parsed) || parsed < 1900 || parsed > 9999) {
      Alert.alert('Invalid Year', 'Please enter a valid 4-digit year.');
      return;
    }
    if (maxDateParts && parsed > maxDateParts.year) {
      Alert.alert(
        'Invalid Year',
        `Year cannot be greater than ${maxDateParts.year}.`,
      );
      return;
    }

    const clampedMonth =
      maxDateParts && parsed === maxDateParts.year && currentMonth > maxDateParts.month
        ? maxDateParts.month
        : currentMonth;

    setYearRange(prev => ({
      min: Math.min(prev.min, parsed - 30),
      max: maxDateParts ? maxDateParts.year : Math.max(prev.max, parsed + 30),
    }));
    setViewDate(new Date(parsed, clampedMonth, 1));
    setPickerMode('calendar');
    setCustomYearInput('');
  };

  const canGoNextMonth =
    !maxDateParts ||
    currentYear < maxDateParts.year ||
    (currentYear === maxDateParts.year && currentMonth < maxDateParts.month);

  const canGoNextYear = !maxDateParts || currentYear < maxDateParts.year;

  // Navigation handlers
  const prevMonth = () => {
    setViewDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const nextMonth = () => {
    if (!canGoNextMonth) {
      return;
    }
    setViewDate(new Date(currentYear, currentMonth + 1, 1));
  };

  const prevYear = () => {
    const newY = currentYear - 1;
    setYearRange(prev => ({
      ...prev,
      min: Math.min(prev.min, newY - 10),
    }));
    setViewDate(new Date(newY, currentMonth, 1));
  };

  const nextYear = () => {
    if (!canGoNextYear) {
      return;
    }
    const newY = currentYear + 1;
    const clampedMonth =
      maxDateParts && newY === maxDateParts.year && currentMonth > maxDateParts.month
        ? maxDateParts.month
        : currentMonth;
    setYearRange(prev => ({
      ...prev,
      max: maxDateParts ? maxDateParts.year : Math.max(prev.max, newY + 10),
    }));
    setViewDate(new Date(newY, clampedMonth, 1));
  };

  // Generate calendar grid
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay(); // 0 = Sun

  const calendarDays = useMemo(() => {
    const days: Array<{
      dayNumber: number | null;
      dateStr: string | null;
    }> = [];

    // Leading empty slots
    for (let i = 0; i < firstDayIndex; i++) {
      days.push({dayNumber: null, dateStr: null});
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({
        dayNumber: d,
        dateStr: toDateString(currentYear, currentMonth, d),
      });
    }

    return days;
  }, [currentYear, currentMonth, daysInMonth, firstDayIndex]);

  const handleSelectDay = (dateStr: string) => {
    onSelectDate(dateStr);
    onClose();
  };

  const handleSelectToday = () => {
    onSelectDate(todayStr);
    onClose();
  };

  const handleSelectMonth = (monthIdx: number) => {
    setViewDate(new Date(currentYear, monthIdx, 1));
    setPickerMode('calendar');
  };

  const handleSelectYear = (year: number) => {
    const clampedMonth =
      maxDateParts && year === maxDateParts.year && currentMonth > maxDateParts.month
        ? maxDateParts.month
        : currentMonth;
    setViewDate(new Date(year, clampedMonth, 1));
    setPickerMode('calendar');
  };

  const primaryArrowColor = isLight ? '#0F172A' : '#FFFFFF';
  const secondaryArrowColor = isLight ? '#475569' : '#94A3B8';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.modalCard, isLight && styles.modalCardLight]}>
          {/* Header Title & Close button */}
          <View style={styles.modalHeader}>
            <Text style={[styles.titleText, isLight && styles.titleTextLight]}>
              {title}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
              <MaterialCommunityIcons
                name="close"
                size={22}
                color={isLight ? '#64748B' : '#94A3B8'}
              />
            </TouchableOpacity>
          </View>

          {/* Month/Year Navigation Bar */}
          <View style={[styles.monthNavRow, isLight && styles.monthNavRowLight]}>
            {/* Quick 1-Year Back and 1-Month Back */}
            <View style={styles.navGroup}>
              <TouchableOpacity
                style={[styles.navArrowBtn, isLight && styles.navArrowBtnLight]}
                onPress={prevYear}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                <MaterialCommunityIcons
                  name="chevron-double-left"
                  size={18}
                  color={secondaryArrowColor}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.navArrowBtn, isLight && styles.navArrowBtnLight]}
                onPress={prevMonth}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={20}
                  color={primaryArrowColor}
                />
              </TouchableOpacity>
            </View>

            {/* Clickable Month & Year Selectors */}
            <View style={styles.selectorGroup}>
              <TouchableOpacity
                style={[
                  styles.selectorPill,
                  isLight && styles.selectorPillLight,
                  pickerMode === 'month' &&
                    (isLight ? styles.selectorPillActiveLight : styles.selectorPillActive),
                ]}
                onPress={() =>
                  setPickerMode(pickerMode === 'month' ? 'calendar' : 'month')
                }>
                <Text
                  style={[
                    styles.selectorPillText,
                    isLight && styles.selectorPillTextLight,
                    pickerMode === 'month' &&
                      (isLight ? styles.selectorPillTextActiveLight : styles.selectorPillTextActive),
                  ]}>
                  {MONTH_NAMES[currentMonth]}
                </Text>
                <MaterialCommunityIcons
                  name={pickerMode === 'month' ? 'menu-up' : 'menu-down'}
                  size={16}
                  color={
                    pickerMode === 'month'
                      ? isLight
                        ? '#007B8E'
                        : '#00A3B4'
                      : isLight
                        ? '#64748B'
                        : '#94A3B8'
                  }
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.selectorPill,
                  isLight && styles.selectorPillLight,
                  pickerMode === 'year' &&
                    (isLight ? styles.selectorPillActiveLight : styles.selectorPillActive),
                ]}
                onPress={() =>
                  setPickerMode(pickerMode === 'year' ? 'calendar' : 'year')
                }>
                <Text
                  style={[
                    styles.selectorPillText,
                    isLight && styles.selectorPillTextLight,
                    pickerMode === 'year' &&
                      (isLight ? styles.selectorPillTextActiveLight : styles.selectorPillTextActive),
                  ]}>
                  {currentYear}
                </Text>
                <MaterialCommunityIcons
                  name={pickerMode === 'year' ? 'menu-up' : 'menu-down'}
                  size={16}
                  color={
                    pickerMode === 'year'
                      ? isLight
                        ? '#007B8E'
                        : '#00A3B4'
                      : isLight
                        ? '#64748B'
                        : '#94A3B8'
                  }
                />
              </TouchableOpacity>
            </View>

            {/* Quick 1-Month Next and 1-Year Next */}
            <View style={styles.navGroup}>
              <TouchableOpacity
                style={[
                  styles.navArrowBtn,
                  isLight && styles.navArrowBtnLight,
                  !canGoNextMonth && styles.navArrowDisabled,
                ]}
                onPress={nextMonth}
                disabled={!canGoNextMonth}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={primaryArrowColor}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.navArrowBtn,
                  isLight && styles.navArrowBtnLight,
                  !canGoNextYear && styles.navArrowDisabled,
                ]}
                onPress={nextYear}
                disabled={!canGoNextYear}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                <MaterialCommunityIcons
                  name="chevron-double-right"
                  size={18}
                  color={secondaryArrowColor}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* MODE 1: Standard Calendar Day View */}
          {pickerMode === 'calendar' && (
            <>
              {/* Weekday Names Header */}
              <View style={styles.weekdayRow}>
                {DAYS_OF_WEEK.map((d, i) => (
                  <Text
                    key={i}
                    style={[styles.weekdayText, isLight && styles.weekdayTextLight]}>
                    {d}
                  </Text>
                ))}
              </View>

              {/* Days Grid */}
              <View style={styles.daysGrid}>
                {calendarDays.map((item, idx) => {
                  if (!item.dayNumber || !item.dateStr) {
                    return <View key={idx} style={styles.emptyDayCell} />;
                  }

                  const isDisabled = Boolean(maxDateParts && item.dateStr > maxDateParts.str);
                  const isSelected = item.dateStr === selectedStr;
                  const isToday = item.dateStr === todayStr;

                  return (
                    <TouchableOpacity
                      key={idx}
                      disabled={isDisabled}
                      style={[
                        styles.dayCell,
                        isSelected &&
                          (isLight ? styles.dayCellSelectedLight : styles.dayCellSelected),
                        isToday &&
                          !isSelected &&
                          (isLight ? styles.dayCellTodayLight : styles.dayCellToday),
                      ]}
                      onPress={() =>
                        item.dateStr && handleSelectDay(item.dateStr)
                      }>
                      <Text
                        style={[
                          styles.dayText,
                          isLight && styles.dayTextLight,
                          isDisabled &&
                            (isLight ? styles.dayTextDisabledLight : styles.dayTextDisabled),
                          isSelected && styles.dayTextSelected,
                          isToday &&
                            !isSelected &&
                            !isDisabled &&
                            (isLight ? styles.dayTextTodayLight : styles.dayTextToday),
                        ]}>
                        {item.dayNumber}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* MODE 2: Month Quick-Picker Grid */}
          {pickerMode === 'month' && (
            <View style={styles.monthGridContainer}>
              <Text style={[styles.modeSectionTitle, isLight && styles.modeSectionTitleLight]}>
                Choose Month
              </Text>
              <View style={styles.monthGrid}>
                {MONTH_SHORT.map((name, idx) => {
                  const isCurrent = idx === currentMonth;
                  const isMonthDisabled = Boolean(
                    maxDateParts &&
                      (currentYear > maxDateParts.year ||
                        (currentYear === maxDateParts.year && idx > maxDateParts.month)),
                  );
                  return (
                    <TouchableOpacity
                      key={idx}
                      disabled={isMonthDisabled}
                      style={[
                        styles.monthCell,
                        isLight && styles.monthCellLight,
                        isCurrent &&
                          (isLight ? styles.monthCellActiveLight : styles.monthCellActive),
                        isMonthDisabled && styles.cellDisabled,
                      ]}
                      onPress={() => handleSelectMonth(idx)}>
                      <Text
                        style={[
                          styles.monthCellText,
                          isLight && styles.monthCellTextLight,
                          isCurrent && styles.monthCellTextActive,
                        ]}>
                        {name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* MODE 3: Year Quick-Picker Infinite Scroll & Direct Input */}
          {pickerMode === 'year' && (
            <View style={styles.yearGridContainer}>
              {/* Direct Year Input Row */}
              <View style={styles.yearInputRow}>
                <TextInput
                  style={[styles.yearTextInput, isLight && styles.yearTextInputLight]}
                  placeholder={
                    maxDateParts
                      ? `Type year (e.g. 2020 - ${maxDateParts.year})`
                      : 'Type any year (e.g. 1995, 2026)'
                  }
                  placeholderTextColor={isLight ? '#94A3B8' : '#64748B'}
                  keyboardType="number-pad"
                  maxLength={4}
                  value={customYearInput}
                  onChangeText={setCustomYearInput}
                  onSubmitEditing={handleJumpToYear}
                  returnKeyType="done"
                />
                <TouchableOpacity
                  style={[styles.yearGoBtn, isLight && styles.yearGoBtnLight]}
                  onPress={handleJumpToYear}>
                  <Text style={styles.yearGoBtnText}>Go</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.modeSectionTitle, isLight && styles.modeSectionTitleLight]}>
                Scroll or tap year below
              </Text>

              <ScrollView
                ref={yearScrollRef}
                style={styles.yearScroll}
                contentContainerStyle={styles.yearScrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={true}
                onScroll={handleYearScroll}
                scrollEventThrottle={150}>
                {visibleYears.map(year => {
                  const isCurrent = year === currentYear;
                  return (
                    <TouchableOpacity
                      key={year}
                      style={[
                        styles.yearCell,
                        isLight && styles.yearCellLight,
                        isCurrent &&
                          (isLight ? styles.yearCellActiveLight : styles.yearCellActive),
                      ]}
                      onPress={() => handleSelectYear(year)}>
                      <Text
                        style={[
                          styles.yearCellText,
                          isLight && styles.yearCellTextLight,
                          isCurrent && styles.yearCellTextActive,
                        ]}>
                        {year}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Footer Shortcuts */}
          <View style={[styles.footerRow, isLight && styles.footerRowLight]}>
            {pickerMode !== 'calendar' ? (
              <TouchableOpacity
                style={styles.backToCalendarBtn}
                onPress={() => setPickerMode('calendar')}>
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={16}
                  color={isLight ? '#007B8E' : '#00A3B4'}
                />
                <Text
                  style={[
                    styles.backToCalendarText,
                    isLight && styles.accentTextLight,
                  ]}>
                  Back to Calendar
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.todayShortcutBtn}
                onPress={handleSelectToday}>
                <MaterialCommunityIcons
                  name="calendar-today"
                  size={16}
                  color={isLight ? '#007B8E' : '#00A3B4'}
                />
                <Text
                  style={[
                    styles.todayShortcutText,
                    isLight && styles.accentTextLight,
                  ]}>
                  Today
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={[styles.cancelBtnText, isLight && styles.cancelBtnTextLight]}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: '#1E1E1E',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  monthNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  navGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  navArrowBtn: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: '#2A2A2A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectorGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3E4C59',
    gap: 2,
  },
  selectorPillActive: {
    backgroundColor: '#0F3038',
    borderColor: '#00A3B4',
  },
  selectorPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  selectorPillTextActive: {
    color: '#00A3B4',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 8,
  },
  weekdayText: {
    width: 36,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    minHeight: 230,
  },
  emptyDayCell: {
    width: '14.28%',
    height: 38,
  },
  dayCell: {
    width: '14.28%',
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 19,
    marginVertical: 2,
  },
  dayCellSelected: {
    backgroundColor: '#00A3B4',
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: '#00A3B4',
  },
  dayText: {
    fontSize: 14,
    color: '#E2E8F0',
    fontWeight: '500',
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  dayTextToday: {
    color: '#00A3B4',
    fontWeight: '700',
  },
  modeSectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    marginBottom: 8,
    textAlign: 'center',
  },
  monthGridContainer: {
    minHeight: 230,
    justifyContent: 'center',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  monthCell: {
    width: '30%',
    paddingVertical: 12,
    backgroundColor: '#2A2A2A',
    borderRadius: 10,
    alignItems: 'center',
    marginVertical: 5,
    borderWidth: 1,
    borderColor: '#3E4C59',
  },
  monthCellActive: {
    backgroundColor: '#00A3B4',
    borderColor: '#00A3B4',
  },
  monthCellText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  monthCellTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  yearGridContainer: {
    height: 250,
  },
  yearInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  yearTextInput: {
    flex: 1,
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    color: '#FFFFFF',
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#3E4C59',
  },
  yearGoBtn: {
    backgroundColor: '#00A3B4',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  yearGoBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  yearScroll: {
    flex: 1,
  },
  yearScrollContent: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  yearCell: {
    width: '30%',
    paddingVertical: 10,
    backgroundColor: '#2A2A2A',
    borderRadius: 10,
    alignItems: 'center',
    marginVertical: 4,
    borderWidth: 1,
    borderColor: '#3E4C59',
  },
  yearCellActive: {
    backgroundColor: '#00A3B4',
    borderColor: '#00A3B4',
  },
  yearCellText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  yearCellTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
  },
  todayShortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  todayShortcutText: {
    color: '#00A3B4',
    fontSize: 14,
    fontWeight: '600',
  },
  backToCalendarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  backToCalendarText: {
    color: '#00A3B4',
    fontSize: 14,
    fontWeight: '600',
  },
  cancelBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  cancelBtnText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '500',
  },

  // Disabled & Light Theme Overrides
  navArrowDisabled: {
    opacity: 0.35,
  },
  cellDisabled: {
    opacity: 0.35,
  },
  dayTextDisabled: {
    color: '#475569',
  },
  dayTextDisabledLight: {
    color: '#CBD5E1',
  },
  modalCardLight: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    shadowOpacity: 0.15,
  },
  titleTextLight: {
    color: '#0F172A',
  },
  monthNavRowLight: {
    borderBottomColor: '#E2E8F0',
  },
  navArrowBtnLight: {
    backgroundColor: '#F1F5F9',
  },
  selectorPillLight: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  selectorPillActiveLight: {
    backgroundColor: '#E6F4F6',
    borderColor: '#007B8E',
  },
  selectorPillTextLight: {
    color: '#0F172A',
  },
  selectorPillTextActiveLight: {
    color: '#007B8E',
  },
  weekdayTextLight: {
    color: '#64748B',
  },
  dayTextLight: {
    color: '#0F172A',
  },
  dayCellSelectedLight: {
    backgroundColor: '#007B8E',
  },
  dayCellTodayLight: {
    borderWidth: 1,
    borderColor: '#007B8E',
  },
  dayTextTodayLight: {
    color: '#007B8E',
    fontWeight: '700',
  },
  modeSectionTitleLight: {
    color: '#64748B',
  },
  monthCellLight: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  monthCellActiveLight: {
    backgroundColor: '#007B8E',
    borderColor: '#007B8E',
  },
  monthCellTextLight: {
    color: '#0F172A',
  },
  yearTextInputLight: {
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
    borderColor: '#CBD5E1',
  },
  yearGoBtnLight: {
    backgroundColor: '#007B8E',
  },
  yearCellLight: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  yearCellActiveLight: {
    backgroundColor: '#007B8E',
    borderColor: '#007B8E',
  },
  yearCellTextLight: {
    color: '#0F172A',
  },
  footerRowLight: {
    borderTopColor: '#E2E8F0',
  },
  accentTextLight: {
    color: '#007B8E',
  },
  cancelBtnTextLight: {
    color: '#64748B',
  },
});
