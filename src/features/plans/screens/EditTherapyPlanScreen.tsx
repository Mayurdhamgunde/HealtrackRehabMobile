import React from 'react';
import {useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import PlanFormShared from '@/features/plans/components/PlanFormShared';
import type {RootStackParamList} from '@/app/navigation/types';

export default function EditTherapyPlanScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'EditPlan'>>();
  const {planId, patientId, patientName} = route.params;

  return (
    <PlanFormShared
      mode="edit"
      planId={planId}
      patientId={patientId}
      patientName={patientName}
    />
  );
}

