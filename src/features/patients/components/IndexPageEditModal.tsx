/**
 * IndexPageEditModal
 *
 * Matches web patientview.tsx `showIndexEditModal`: pre-fills the standard clinical
 * index sections, lets staff edit names/page ranges, add or remove rows, set the
 * total file page range summary, and trigger Print Index PDF.
 */
import React, {useEffect, useState} from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export interface IndexPageRow {
  name: string;
  from: string;
  to: string;
}

export interface IndexFooterSummary {
  from: string;
  to: string;
}

export const DEFAULT_INDEX_ITEMS = [
  'Content',
  'Clinical Assessment',
  'Investigation Report',
  'Treatment Plan/Medical Prescription',
  'Drug Use History',
  'Councellor Sessions',
  'Investigation Reports',
  'Summary',
  'Exams',
] as const;

interface IndexPageEditModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (
    rows: IndexPageRow[],
    footerSummary: IndexFooterSummary,
  ) => void;
}

export default function IndexPageEditModal({
  visible,
  onClose,
  onSubmit,
}: IndexPageEditModalProps) {
  const [rows, setRows] = useState<IndexPageRow[]>([]);
  const [footerFrom, setFooterFrom] = useState('');
  const [footerTo, setFooterTo] = useState('');

  useEffect(() => {
    if (visible) {
      setRows(DEFAULT_INDEX_ITEMS.map(name => ({name, from: '', to: ''})));
      setFooterFrom('');
      setFooterTo('');
    }
  }, [visible]);

  const updateRow = (
    idx: number,
    field: keyof IndexPageRow,
    value: string,
  ) => {
    setRows(prev =>
      prev.map((row, i) => (i === idx ? {...row, [field]: value} : row)),
    );
  };

  const removeRow = (idx: number) => {
    setRows(prev => prev.filter((_, i) => i !== idx));
  };

  const addRow = () => {
    setRows(prev => [...prev, {name: '', from: '', to: ''}]);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      navigationBarTranslucent={false}
      onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.kbdWrap}>
          <Pressable style={styles.card} onPress={() => {}}>
            <View style={styles.headerRow}>
              <Text style={styles.title}>Edit Index Page Numbers</Text>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollBody}>
              <Text style={styles.desc}>
                Fill in document names and page numbers for the index before
                printing. Leave blank if not applicable.
              </Text>

              <View style={styles.colHeaderRow}>
                <Text style={[styles.colHeader, styles.colDoc]}>Document Name</Text>
                <Text style={[styles.colHeader, styles.colPage]}>From</Text>
                <Text style={[styles.colHeader, styles.colPage]}>To</Text>
                <View style={styles.colDeleteSpacer} />
              </View>

              {rows.map((row, idx) => (
                <View key={idx} style={styles.indexRow}>
                  <Text style={styles.rowNum}>{idx + 1}.</Text>
                  <TextInput
                    style={[styles.input, styles.docInput]}
                    value={row.name}
                    onChangeText={val => updateRow(idx, 'name', val)}
                    placeholder="Document name"
                    placeholderTextColor="#94A3B8"
                  />
                  <TextInput
                    style={[styles.input, styles.pageInput]}
                    value={row.from}
                    onChangeText={val => updateRow(idx, 'from', val)}
                    placeholder="Pg"
                    placeholderTextColor="#94A3B8"
                    keyboardType="default"
                  />
                  <TextInput
                    style={[styles.input, styles.pageInput]}
                    value={row.to}
                    onChangeText={val => updateRow(idx, 'to', val)}
                    placeholder="Pg"
                    placeholderTextColor="#94A3B8"
                    keyboardType="default"
                  />
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => removeRow(idx)}
                    hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                    <MaterialCommunityIcons
                      name="trash-can-outline"
                      size={18}
                      color="#EF4444"
                    />
                  </TouchableOpacity>
                </View>
              ))}

              <TouchableOpacity
                style={styles.addRowBtn}
                activeOpacity={0.75}
                onPress={addRow}>
                <MaterialCommunityIcons
                  name="plus-circle-outline"
                  size={16}
                  color="#007B8E"
                />
                <Text style={styles.addRowText}>Add Row</Text>
              </TouchableOpacity>

              <View style={styles.footerBox}>
                <Text style={styles.footerBoxTitle}>
                  File Page Summary Statement
                </Text>
                <Text style={styles.footerBoxSub}>
                  “This client record file contains page No. [From] to [To] as
                  described in the index.”
                </Text>
                <View style={styles.footerInputsRow}>
                  <View style={styles.footerInputCol}>
                    <Text style={styles.footerFieldLabel}>From Page</Text>
                    <TextInput
                      style={styles.input}
                      value={footerFrom}
                      onChangeText={setFooterFrom}
                      placeholder="e.g. 1"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={styles.footerInputCol}>
                    <Text style={styles.footerFieldLabel}>To Page</Text>
                    <TextInput
                      style={styles.input}
                      value={footerTo}
                      onChangeText={setFooterTo}
                      placeholder="e.g. 42"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                </View>
              </View>
            </ScrollView>

            <View style={styles.actionsRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.printBtn}
                onPress={() =>
                  onSubmit(rows, {from: footerFrom.trim(), to: footerTo.trim()})
                }>
                <MaterialCommunityIcons
                  name="printer-outline"
                  size={16}
                  color="#FFFFFF"
                />
                <Text style={styles.printBtnText}>Print Index</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  kbdWrap: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    maxHeight: '100%',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  scrollBody: {
    paddingVertical: 12,
  },
  desc: {
    fontSize: 12.5,
    color: '#64748B',
    marginBottom: 12,
    lineHeight: 18,
  },
  colHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 24,
    marginBottom: 6,
    gap: 6,
  },
  colHeader: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  colDoc: {
    flex: 1,
  },
  colPage: {
    width: 48,
    textAlign: 'center',
  },
  colDeleteSpacer: {
    width: 24,
  },
  indexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  rowNum: {
    width: 18,
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  docInput: {
    flex: 1,
  },
  pageInput: {
    width: 48,
    textAlign: 'center',
  },
  deleteBtn: {
    padding: 3,
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#007B8E',
    borderRadius: 9,
    paddingVertical: 9,
    marginTop: 4,
    marginBottom: 14,
    backgroundColor: '#F0FAFB',
  },
  addRowText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#007B8E',
  },
  footerBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
  },
  footerBoxTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 3,
  },
  footerBoxSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginBottom: 10,
  },
  footerInputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  footerInputCol: {
    flex: 1,
  },
  footerFieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  printBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#007B8E',
  },
  printBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

