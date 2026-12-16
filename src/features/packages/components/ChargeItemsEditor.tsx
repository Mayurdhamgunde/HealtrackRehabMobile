/**
 * ChargeItemsEditor
 *
 * Reusable dynamic line-item rows editor shared between Assign/Edit Package
 * and New/Edit Template modals.
 */
import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type {ItemRow} from '../api/packagesRepository';

interface ChargeItemsEditorProps {
  rows: ItemRow[];
  onChange: (rows: ItemRow[]) => void;
}

export default function ChargeItemsEditor({
  rows,
  onChange,
}: ChargeItemsEditorProps) {
  const updateRow = (index: number, patch: Partial<ItemRow>) => {
    onChange(rows.map((r, i) => (i === index ? {...r, ...patch} : r)));
  };

  const removeRow = (index: number) => {
    if (rows.length <= 1) {
      return;
    }
    onChange(rows.filter((_, i) => i !== index));
  };

  return (
    <View style={styles.container}>
      {rows.map((row, index) => (
        <View key={index} style={styles.row}>
          <TextInput
            style={[styles.input, styles.nameInput]}
            placeholder="e.g. Residential stay (30 days)"
            placeholderTextColor="#94A3B8"
            value={row.name}
            onChangeText={val => updateRow(index, {name: val})}
          />
          <TextInput
            style={[styles.input, styles.amountInput]}
            placeholder="Amount"
            placeholderTextColor="#94A3B8"
            keyboardType="decimal-pad"
            value={row.amount}
            onChangeText={val => updateRow(index, {amount: val})}
          />
          <TouchableOpacity
            style={[
              styles.trashBtn,
              rows.length === 1 && styles.trashBtnDisabled,
            ]}
            disabled={rows.length === 1}
            onPress={() => removeRow(index)}
            accessibilityLabel="Remove charge item">
            <MaterialCommunityIcons
              name="trash-can-outline"
              size={18}
              color={rows.length === 1 ? '#CBD5E1' : '#EF4444'}
            />
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity
        style={styles.addBtn}
        onPress={() => onChange([...rows, {name: '', amount: ''}])}>
        <MaterialCommunityIcons name="plus" size={16} color="#0D6E7A" />
        <Text style={styles.addBtnText}>Add charge item</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  nameInput: {
    flex: 1.8,
  },
  amountInput: {
    flex: 1,
  },
  trashBtn: {
    width: 38,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashBtnDisabled: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D6E7A',
  },
});

