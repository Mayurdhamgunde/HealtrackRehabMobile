import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {getAutoCompleteSuggestions} from '@/features/appointments/api/sessionsRepository';

interface SmartTextAreaProps {
  value: string;
  onChangeText: (val: string) => void;
  placeholder?: string;
  context?: string;
  hasError?: boolean;
  minHeight?: number;
}

/**
 * AI-assisted clinical textarea (mirrors web SmartareaText.tsx):
 * calls POST /auto/complete after 750ms idle pause once >= 4 chars are entered,
 * surfacing a full-text grammar/spelling rewrite pill and appendable chips.
 */
export default function SmartTextArea({
  value,
  onChangeText,
  placeholder,
  context,
  hasError = false,
  minHeight = 96,
}: SmartTextAreaProps) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [rewrite, setRewrite] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const safeValue = typeof value === 'string' ? value : String(value ?? '');

  useEffect(() => {
    setSuggestions([]);
    setRewrite('');

    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = safeValue.trim();
    if (trimmed.length < 4 || /[.!?]\s*$/.test(safeValue)) {
      return;
    }

    debounceRef.current = setTimeout(async () => {
      const reqId = ++requestIdRef.current;
      try {
        const res = await getAutoCompleteSuggestions(safeValue, context);
        if (reqId === requestIdRef.current) {
          setSuggestions(res.suggestions);
          setRewrite(res.rewrite);
        }
      } catch {
        if (reqId === requestIdRef.current) {
          setSuggestions([]);
          setRewrite('');
        }
      }
    }, 750);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [safeValue, context]);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    };
  }, []);

  const needsSpace = safeValue.length > 0 && !/\s$/.test(safeValue);
  const showRewrite =
    Boolean(rewrite.trim()) &&
    rewrite.trim().toLowerCase() !== safeValue.trim().toLowerCase();

  const acceptSuggestion = useCallback(
    (sug: string) => {
      if (!sug) return;
      onChangeText(safeValue + (needsSpace ? ' ' : '') + sug);
      setSuggestions([]);
      setRewrite('');
    },
    [needsSpace, onChangeText, safeValue],
  );

  const acceptRewrite = useCallback(() => {
    if (!rewrite.trim()) return;
    onChangeText(rewrite);
    setSuggestions([]);
    setRewrite('');
  }, [onChangeText, rewrite]);

  return (
    <View style={styles.wrapper}>
      <TextInput
        style={[
          styles.textarea,
          {minHeight},
          isFocused && styles.textareaFocused,
          hasError && styles.textareaError,
        ]}
        multiline
        textAlignVertical="top"
        value={safeValue}
        onChangeText={onChangeText}
        onFocus={() => {
          if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
          setIsFocused(true);
        }}
        onBlur={() => {
          blurTimerRef.current = setTimeout(() => setIsFocused(false), 250);
        }}
        placeholder={placeholder}
        placeholderTextColor="#9CA3AF"
      />

      {isFocused && showRewrite ? (
        <TouchableOpacity
          style={styles.rewritePill}
          activeOpacity={0.8}
          onPress={acceptRewrite}>
          <MaterialCommunityIcons
            name="auto-fix"
            size={14}
            color="#5B21B6"
          />
          <Text style={styles.rewriteLabel}>Fix grammar &amp; spelling:</Text>
          <Text style={styles.rewriteText} numberOfLines={1}>
            {rewrite}
          </Text>
        </TouchableOpacity>
      ) : null}

      {isFocused && suggestions.length > 0 ? (
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="always"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.suggestionsRow}>
          {suggestions.map((sug, idx) => (
            <TouchableOpacity
              key={`${sug}-${idx}`}
              style={styles.suggestionChip}
              activeOpacity={0.8}
              onPress={() => acceptSuggestion(sug)}>
              <Text style={styles.suggestionPlus}>+</Text>
              <Text style={styles.suggestionText}>{sug}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  textarea: {
    width: '100%',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#111827',
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  textareaFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: '#007B8E',
  },
  textareaError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#EF4444',
  },
  rewritePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#F5F3FF',
    borderColor: '#A78BFA',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 8,
  },
  rewriteLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5B21B6',
  },
  rewriteText: {
    flex: 1,
    fontSize: 12,
    color: '#5B21B6',
  },
  suggestionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    paddingVertical: 2,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  suggestionPlus: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  suggestionText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#475569',
  },
});

