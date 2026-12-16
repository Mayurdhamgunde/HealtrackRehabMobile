import React from 'react';
import {useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import PlanFormShared from '@/features/plans/components/PlanFormShared';
import type {RootStackParamList} from '@/app/navigation/types';

export default function CreateTherapyPlanScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'CreatePlan'>>();
  const {patientId, patientName} = route.params;

  return (
    <PlanFormShared
      mode="create"
      patientId={patientId}
      patientName={patientName}
    />
  );
}
