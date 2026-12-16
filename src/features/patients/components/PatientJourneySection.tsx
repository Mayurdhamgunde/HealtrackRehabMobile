import React, {useEffect, useState} from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type {PatientJourneyStage} from '@/features/patients/api/patientRepository';

interface PatientJourneySectionProps {
  stages?: PatientJourneyStage[];
  formatDate: (dateStr?: string) => string;
}

const STATUS_BADGE_MAP: Record<string, {bg: string; text: string}> = {
  active: {bg: 'rgba(0, 104, 95, 0.1)', text: '#00685F'},
  inactive: {bg: 'rgba(186, 26, 26, 0.1)', text: '#BA1A1A'},
  completed: {bg: '#E0F2F5', text: '#007B8E'},
  archived: {bg: '#F2F4F6', text: '#3D4947'},
};

function JourneyAvatar({
  photoUri,
}: {
  photoUri?: string | null;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUri]);

  return (
    <View style={styles.avatar}>
      {photoUri && !imgFailed ? (
        <Image
          source={{uri: photoUri}}
          style={styles.avatarImg}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <View style={styles.avatarFallback}>
          <MaterialCommunityIcons name="doctor" size={16} color="#FFFFFF" />
        </View>
      )}
    </View>
  );
}

/**
 * Vertical patient journey timeline matching Web `patientview.tsx` & `PatientView.module.css`:
 * connecting teal rail, bordered doctor avatars, strip cards with status pills,
 * doctor/date meta icons, and shaded left-accent Notes blocks.
 */
export default function PatientJourneySection({
  stages,
  formatDate,
}: PatientJourneySectionProps) {
  if (!stages || stages.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>
          No journey records found for this patient.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      {stages.length > 1 ? <View style={styles.railLine} /> : null}

      {stages.map((stage, index) => {
        const isLast = index === stages.length - 1;
        const statusKey = String(stage.status || '').toLowerCase();
        const badgeColors = STATUS_BADGE_MAP[statusKey] || {
          bg: '#F1F5F9',
          text: '#475569',
        };
        const formattedDate = stage.performed_at
          ? formatDate(stage.performed_at)
          : '';
        const hasName = Boolean(stage.performed_by_name);
        const hasDate = Boolean(formattedDate && formattedDate !== 'N/A');

        return (
          <View
            key={stage._id || `${stage.stage}-${index}`}
            style={[styles.itemRow, !isLast && styles.itemRowSpacing]}>
            <JourneyAvatar photoUri={stage.performed_by_photo} />

            <View style={styles.stripCard}>
              <View style={styles.titleRow}>
                <Text style={styles.stageTitle}>{stage.stage}</Text>
                <View
                  style={[
                    styles.statusBadge,
                    {backgroundColor: badgeColors.bg},
                  ]}>
                  <Text
                    style={[
                      styles.statusBadgeText,
                      {color: badgeColors.text},
                    ]}>
                    {(stage.status || 'Unknown').toUpperCase()}
                  </Text>
                </View>
              </View>

              {hasName || hasDate ? (
                <View style={styles.metaRow}>
                  {hasName ? (
                    <View style={styles.metaItem}>
                      <MaterialCommunityIcons
                        name="doctor"
                        size={12}
                        color="#00685F"
                      />
                      <Text style={styles.metaText}>
                        {stage.performed_by_name}
                      </Text>
                    </View>
                  ) : null}

                  {hasName && hasDate ? (
                    <Text style={styles.metaDivider}>|</Text>
                  ) : null}

                  {hasDate ? (
                    <View style={styles.metaItem}>
                      <MaterialCommunityIcons
                        name="calendar-blank-outline"
                        size={12}
                        color="#00685F"
                      />
                      <Text style={styles.metaText}>{formattedDate}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {stage.notes ? (
                <View style={styles.notesBox}>
                  <View style={styles.notesAccentBar} />
                  <View style={styles.notesContent}>
                    <Text style={styles.notesText}>
                      <Text style={styles.notesLabel}>Notes: </Text>
                      {stage.notes}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    paddingVertical: 2,
  },
  railLine: {
    position: 'absolute',
    top: 18,
    bottom: 18,
    left: 17,
    width: 1.5,
    borderRadius: 2,
    backgroundColor: 'rgba(0, 104, 95, 0.45)',
    zIndex: 0,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    zIndex: 1,
  },
  itemRowSpacing: {
    marginBottom: 12,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#00685F',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 1,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: '#00685F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.03,
    shadowRadius: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  stageTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#131B2E',
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 5,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#3D4947',
  },
  metaDivider: {
    fontSize: 11.5,
    color: '#CBD5E1',
  },
  notesBox: {
    marginTop: 9,
    flexDirection: 'row',
    backgroundColor: '#F2F4F6',
    borderRadius: 6,
    overflow: 'hidden',
  },
  notesAccentBar: {
    width: 2.5,
    backgroundColor: '#00685F',
  },
  notesContent: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  notesText: {
    fontSize: 12,
    color: '#3D4947',
    lineHeight: 17,
  },
  notesLabel: {
    fontWeight: '700',
    color: '#131B2E',
  },
  emptyBox: {
    padding: 20,
    borderRadius: 12,
    backgroundColor: 'rgba(242, 244, 246, 0.6)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(188, 201, 198, 0.6)',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3D4947',
    textAlign: 'center',
  },
});
