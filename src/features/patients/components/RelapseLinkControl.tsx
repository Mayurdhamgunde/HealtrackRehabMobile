import React, {useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  Patient,
  RelapseCandidate,
  linkRelapsedPatient,
  searchPreviousPatients,
} from '../api/patientRepository';

interface RelapseLinkControlProps {
  patientId: string;
  patientName?: string;
  previousPatientId?: string | null;
  onLinked: (updatedPatient?: Patient | null) => void;
  onViewPrevious: (previousPatientId: string) => void;
}

const MATCH_LABELS: Record<string, string> = {
  patient_phone: 'Phone',
  guardian_phone: 'Guardian Phone',
  guardian_phone_2: 'Guardian Phone',
  patient_alternate_number: 'Alternate Phone',
  identity_card: 'ID Card',
};

function formatCandidateDate(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'N/A';
  }
}

/**
 * Hero control for marking a patient as relapsed / re-admission by linking
 * an earlier admission record, or inspecting the already-linked prior record.
 * Mirrors web `RelapsedlinkControle.tsx`.
 */
export default function RelapseLinkControl({
  patientId,
  patientName,
  previousPatientId,
  onLinked,
  onViewPrevious,
}: RelapseLinkControlProps) {
  const insets = useSafeAreaInsets();
  const isRelapsed = Boolean(previousPatientId);

  const [showModal, setShowModal] = useState(false);
  const [candidates, setCandidates] = useState<RelapseCandidate[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [resultsSource, setResultsSource] = useState<'auto' | 'manual'>('auto');
  const [manualPhone, setManualPhone] = useState('');
  const [manualIdentity, setManualIdentity] = useState('');
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  const runSearch = async (
    params: {
      patient_id?: string;
      patient_phone?: string;
      identity_card_number?: string;
    },
    source: 'auto' | 'manual',
  ) => {
    setSearchLoading(true);
    setSearchError(null);
    setLinkError(null);
    try {
      const list = await searchPreviousPatients(params);
      setCandidates(list);
      setResultsSource(source);
    } catch (err: any) {
      setSearchError(
        err?.response?.data?.message ||
          'Failed to search for matching patients.',
      );
      setCandidates([]);
    } finally {
      setSearchLoading(false);
      setHasSearched(true);
    }
  };

  const openModal = () => {
    if (isRelapsed) return;
    setShowModal(true);
    setCandidates([]);
    setHasSearched(false);
    setSearchError(null);
    setLinkError(null);
    setManualPhone('');
    setManualIdentity('');
    runSearch({patient_id: patientId}, 'auto');
  };

  const closeModal = () => {
    if (linkingId) return;
    setShowModal(false);
  };

  const handleManualSearch = () => {
    const trimmedPhone = manualPhone.trim();
    const trimmedId = manualIdentity.trim();
    if (!trimmedPhone && !trimmedId) {
      setSearchError('Enter a phone number or identity card number to search.');
      return;
    }
    const params: {patient_phone?: string; identity_card_number?: string} = {};
    if (trimmedPhone) params.patient_phone = trimmedPhone;
    if (trimmedId) params.identity_card_number = trimmedId;
    runSearch(params, 'manual');
  };

  const performLink = async (candidateId: string) => {
    setLinkingId(candidateId);
    setLinkError(null);
    try {
      const res = await linkRelapsedPatient(patientId, candidateId);
      onLinked(res.patient ?? null);
      setShowModal(false);
      Alert.alert(
        'Relapse Linked',
        `${patientName || 'Patient'} marked as a relapsed patient.`,
      );
    } catch (err: any) {
      setLinkError(
        err?.response?.data?.message ||
          'Failed to link the selected patient record.',
      );
    } finally {
      setLinkingId(null);
    }
  };

  const handleLink = (candidate: RelapseCandidate) => {
    const candidateName =
      `${candidate.patient_first_name || ''} ${candidate.patient_last_name || ''}`.trim() ||
      'this patient';
    Alert.alert(
      'Link Previous Record',
      `Link ${candidateName} (UHID: ${candidate.UHID || 'N/A'}) as ${
        patientName || 'this patient'
      }'s previous record? This marks the current record as a relapse / re-admission.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Link Record',
          onPress: () => {
            performLink(candidate._id);
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      {isRelapsed && previousPatientId ? (
        <View style={styles.badgeGroup}>
          <View style={styles.relapseBadge}>
            <MaterialCommunityIcons name="history" size={12} color="#B91C1C" />
            <Text style={styles.relapseBadgeText}>Relapsed Patient</Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => onViewPrevious(previousPatientId)}
            hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
            <Text style={styles.viewLinkedText}>View previous record</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={styles.checkboxRow}
          activeOpacity={0.75}
          onPress={openModal}
          hitSlop={{top: 6, bottom: 6, left: 4, right: 8}}>
          <View style={styles.checkboxBox} />
          <Text style={styles.checkboxLabel}>
            MARK AS RELAPSED / RE-ADMISSION
          </Text>
        </TouchableOpacity>
      )}

      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={closeModal}>
        <Pressable
          style={[
            styles.modalOverlay,
            {
              paddingTop: Math.max(insets.top + 12, 24),
              paddingBottom: Math.max(insets.bottom + 12, 24),
            },
          ]}
          onPress={closeModal}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <MaterialCommunityIcons
                  name="history"
                  size={18}
                  color="#007B8E"
                />
                <Text style={styles.modalTitle}>Link Previous Record</Text>
              </View>
              <TouchableOpacity
                onPress={closeModal}
                disabled={Boolean(linkingId)}
                style={styles.closeBtn}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={styles.modalBodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <Text style={styles.modalIntro}>
                Search for an earlier record for {patientName || 'this patient'}{' '}
                by matching phone number or identity card, then link it to mark
                this as a relapse / re-admission.
              </Text>

              <View style={styles.searchSection}>
                <Text style={styles.sectionLabel}>
                  Search by phone or identity card
                </Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.searchInput, styles.flexInput]}
                    placeholder="Phone number"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    value={manualPhone}
                    onChangeText={setManualPhone}
                  />
                  <TextInput
                    style={[styles.searchInput, styles.flexInput]}
                    placeholder="Identity card number"
                    placeholderTextColor="#94A3B8"
                    value={manualIdentity}
                    onChangeText={setManualIdentity}
                  />
                </View>
                <TouchableOpacity
                  style={[
                    styles.searchBtn,
                    searchLoading && styles.btnDisabled,
                  ]}
                  activeOpacity={0.85}
                  onPress={handleManualSearch}
                  disabled={searchLoading}>
                  <MaterialCommunityIcons
                    name="magnify"
                    size={15}
                    color="#FFFFFF"
                  />
                  <Text style={styles.searchBtnText}>Search</Text>
                </TouchableOpacity>
              </View>

              {searchError ? (
                <Text style={styles.errorText}>{searchError}</Text>
              ) : null}
              {linkError ? (
                <Text style={styles.errorText}>{linkError}</Text>
              ) : null}

              <Text style={styles.resultsHeader}>
                {resultsSource === 'auto'
                  ? "Matches based on this patient's saved phone & ID"
                  : 'Search results'}
              </Text>

              {searchLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#007B8E" />
                  <Text style={styles.loadingText}>Searching...</Text>
                </View>
              ) : candidates.length === 0 ? (
                hasSearched ? (
                  <View style={styles.emptyState}>
                    <Text style={styles.emptyStateText}>
                      No matching patient records found.
                    </Text>
                  </View>
                ) : null
              ) : (
                <View style={styles.candidateList}>
                  {candidates.map(candidate => {
                    const name =
                      `${candidate.patient_first_name || ''} ${candidate.patient_last_name || ''}`.trim() ||
                      'Unnamed Patient';
                    const isLinking = linkingId === candidate._id;
                    return (
                      <View key={candidate._id} style={styles.candidateCard}>
                        {candidate.patient_image ? (
                          <Image
                            source={{uri: candidate.patient_image}}
                            style={styles.candidateAvatar}
                          />
                        ) : (
                          <View style={styles.candidateAvatarFallback}>
                            <Text style={styles.candidateAvatarFallbackText}>
                              {name.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}
                        <View style={styles.candidateInfo}>
                          <Text style={styles.candidateName} numberOfLines={1}>
                            {name}
                          </Text>
                          <Text style={styles.candidateMeta}>
                            UHID: {candidate.UHID || 'N/A'} •{' '}
                            {candidate.patient_phone || 'No phone'}
                          </Text>
                          <Text style={styles.candidateMeta}>
                            Reg:{' '}
                            {formatCandidateDate(
                              candidate.patient_registration_date,
                            )}
                            {candidate.status ? ` • ${candidate.status}` : ''}
                          </Text>
                          {candidate.matched_on &&
                          candidate.matched_on.length > 0 ? (
                            <View style={styles.matchTagRow}>
                              {candidate.matched_on.map(field => (
                                <View key={field} style={styles.matchTag}>
                                  <Text style={styles.matchTagText}>
                                    {MATCH_LABELS[field] || field}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          ) : null}
                        </View>
                        <TouchableOpacity
                          style={[
                            styles.linkBtn,
                            isLinking && styles.btnDisabled,
                          ]}
                          activeOpacity={0.85}
                          onPress={() => handleLink(candidate)}
                          disabled={Boolean(linkingId)}>
                          {isLinking ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <>
                              <MaterialCommunityIcons
                                name="link-variant"
                                size={13}
                                color="#FFFFFF"
                              />
                              <Text style={styles.linkBtnText}>Link</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                activeOpacity={0.8}
                disabled={Boolean(linkingId)}
                onPress={closeModal}>
                <Text style={styles.cancelBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 2,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  checkboxBox: {
    width: 15,
    height: 15,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#64748B',
    backgroundColor: '#FFFFFF',
  },
  checkboxLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    letterSpacing: 0.35,
    flexShrink: 1,
  },
  badgeGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  relapseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  relapseBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  viewLinkedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007B8E',
    textDecorationLine: 'underline',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    maxHeight: '86%',
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
  },
  modalBody: {
    maxHeight: 460,
  },
  modalBodyContent: {
    padding: 18,
    gap: 12,
  },
  modalIntro: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
  },
  searchSection: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  searchInput: {
    height: 40,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  searchBtn: {
    height: 38,
    backgroundColor: '#007B8E',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  searchBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  errorText: {
    fontSize: 12.5,
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  resultsHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginTop: 2,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  emptyState: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 20,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 13,
    color: '#64748B',
  },
  candidateList: {
    gap: 10,
  },
  candidateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  candidateAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  candidateAvatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  candidateAvatarFallbackText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#007B8E',
  },
  candidateInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  candidateName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  candidateMeta: {
    fontSize: 11.5,
    color: '#64748B',
  },
  matchTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  matchTag: {
    backgroundColor: '#E6F4F6',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  matchTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#007B8E',
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#007B8E',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  linkBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalFooter: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'flex-end',
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
});

