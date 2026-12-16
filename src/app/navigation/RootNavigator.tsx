import React, {useEffect, useState} from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {DefaultTheme, NavigationContainer, Theme} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import LoginScreen from '@/features/auth/screens/LoginScreen';
import PatientDetailScreen from '@/features/patients/screens/PatientDetailScreen';
import EditPatientScreen from '@/features/patients/screens/EditPatientScreen';
import PatientPaymentScreen from '@/features/payments/screens/PatientPaymentScreen';
import PackagesScreen from '@/features/packages/screens/PackagesScreen';
import AddPatientScreen from '@/features/patients/screens/AddPatientScreen';
import RehabIntakeScreen from '@/features/assessments/screens/RehabIntakeScreen';
import TakeAssessmentScreen from '@/features/assessments/screens/TakeAssessmentScreen';
import AssessmentsListScreen from '@/features/assessments/screens/AssessmentsListScreen';
import AssessmentDetailsScreen from '@/features/assessments/screens/AssessmentDetailsScreen';
import CreateTherapyPlanScreen from '@/features/plans/screens/CreateTherapyPlanScreen';
import EditTherapyPlanScreen from '@/features/plans/screens/EditTherapyPlanScreen';
import PlanDetailsScreen from '@/features/plans/screens/PlanDetailsScreen';
import ActivePlansScreen from '@/features/plans/screens/ActivePlansScreen';
import MedicationRoundScreen from '@/features/medications/screens/MedicationRoundScreen';
import ClosePlanScreen from '@/features/plans/screens/ClosePlanScreen';
import BookSessionScreen from '@/features/appointments/screens/BookSessionScreen';
import CompleteConsultationScreen from '@/features/appointments/screens/CompleteConsultationScreen';
import ConsultationDetailsScreen from '@/features/appointments/screens/ConsultationDetailsScreen';
import SessionDetailsScreen from '@/features/appointments/screens/SessionDetailsScreen';
import CreateSessionScreen from '@/features/appointments/screens/CreateSessionScreen';
import EditSessionScreen from '@/features/appointments/screens/EditSessionScreen';
import MarkCompleteSessionScreen from '@/features/appointments/screens/MarkCompleteSessionScreen';
import AftercarePhysicianScreen from '@/features/appointments/screens/AftercarePhysicianScreen';
import AftercareCounselorScreen from '@/features/appointments/screens/AftercareCounselorScreen';
import GroupsHubScreen from '@/features/groups/screens/GroupsHubScreen';
import CreateGroupSessionScreen from '@/features/groups/screens/CreateGroupSessionScreen';
import CreateLectureSessionScreen from '@/features/groups/screens/CreateLectureSessionScreen';
import EditLectureSessionScreen from '@/features/groups/screens/EditLectureSessionScreen';
import LectureDetailScreen from '@/features/groups/screens/LectureDetailScreen';
import MedicinesHubScreen from '@/features/medicines/screens/MedicinesHubScreen';
import CreatePrescriptionScreen from '@/features/medicines/screens/CreatePrescriptionScreen';
import AllDoctorsScreen from '@/features/doctors/screens/AllDoctorsScreen';
import DoctorRegisterScreen from '@/features/doctors/screens/DoctorRegisterScreen';
import DoctorDetailScreen from '@/features/doctors/screens/DoctorDetailScreen';
import EditDoctorScreen from '@/features/doctors/screens/EditDoctorScreen';
import ClinicalAnalyticsScreen from '@/features/analytics/screens/ClinicalAnalyticsScreen';
import FollowupsScreen from '@/features/analytics/screens/FollowupsScreen';
import OrganizationScreen from '@/features/settings/screens/OrganizationScreen';
import NotificationsScreen from '@/features/settings/screens/NotificationsScreen';
import UserLogsScreen from '@/features/settings/screens/UserLogsScreen';
import {useAppDispatch, useAppSelector} from '@/app/store/hooks';
import {signedIn} from '@/app/store/sessionSlice';
import {getStoredSession} from '@/features/auth/api/authRepository';
import {colors} from '@/theme';
import MainTabs from './MainTabs';
import type {RootStackParamList} from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
};

export default function RootNavigator() {
  const dispatch = useAppDispatch();
  const user = useAppSelector(state => state.session.user);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const stored = await getStoredSession();
        if (stored && isMounted) {
          dispatch(signedIn(stored));
        }
      } finally {
        if (isMounted) {
          setInitializing(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [dispatch]);

  if (initializing) {
    return (
      <View style={styles.splashContainer}>
        <ActivityIndicator size="large" color="#007b8e" />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{headerShown: false}}>
        {user ? (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen name="AddPatient" component={AddPatientScreen} />
            <Stack.Screen name="EditPatient" component={EditPatientScreen} />
            <Stack.Screen name="PatientPayment" component={PatientPaymentScreen} />
            <Stack.Screen name="Packages" component={PackagesScreen} />
            <Stack.Screen name="PatientDetail" component={PatientDetailScreen} />
            <Stack.Screen name="RehabIntake" component={RehabIntakeScreen} />
            <Stack.Screen name="TakeAssessment" component={TakeAssessmentScreen} />
            <Stack.Screen name="AssessmentsList" component={AssessmentsListScreen} />
            <Stack.Screen name="AssessmentDetails" component={AssessmentDetailsScreen} />
            <Stack.Screen name="CreatePlan" component={CreateTherapyPlanScreen} />
            <Stack.Screen name="EditPlan" component={EditTherapyPlanScreen} />
            <Stack.Screen name="PlanDetails" component={PlanDetailsScreen} />
            <Stack.Screen name="ActivePlans" component={ActivePlansScreen} />
            <Stack.Screen name="MedicationRound" component={MedicationRoundScreen} />
            <Stack.Screen name="ClosePlan" component={ClosePlanScreen} />
            <Stack.Screen name="BookSession" component={BookSessionScreen} />
            <Stack.Screen name="CompleteConsultation" component={CompleteConsultationScreen} />
            <Stack.Screen name="ConsultationDetails" component={ConsultationDetailsScreen} />
            <Stack.Screen name="SessionDetails" component={SessionDetailsScreen} />
            <Stack.Screen name="CreateSession" component={CreateSessionScreen} />
            <Stack.Screen name="EditSession" component={EditSessionScreen} />
            <Stack.Screen name="MarkCompleteSession" component={MarkCompleteSessionScreen} />
            <Stack.Screen name="AftercarePhysician" component={AftercarePhysicianScreen} />
            <Stack.Screen name="AftercareCounselor" component={AftercareCounselorScreen} />
            <Stack.Screen name="GroupsHub" component={GroupsHubScreen} />
            <Stack.Screen name="CreateGroupSession" component={CreateGroupSessionScreen} />
            <Stack.Screen name="CreateLectureSession" component={CreateLectureSessionScreen} />
            <Stack.Screen name="LectureDetail" component={LectureDetailScreen} />
            <Stack.Screen name="EditLectureSession" component={EditLectureSessionScreen} />
            <Stack.Screen name="MedicinesHub" component={MedicinesHubScreen} />
            <Stack.Screen name="CreatePrescription" component={CreatePrescriptionScreen} />
            <Stack.Screen name="AllDoctors" component={AllDoctorsScreen} />
            <Stack.Screen name="DoctorRegister" component={DoctorRegisterScreen} />
            <Stack.Screen name="DoctorDetail" component={DoctorDetailScreen} />
            <Stack.Screen name="EditDoctor" component={EditDoctorScreen} />
            <Stack.Screen name="ClinicalAnalytics" component={ClinicalAnalyticsScreen} />
            <Stack.Screen name="Followups" component={FollowupsScreen} />
            <Stack.Screen name="OrganizationSettings" component={OrganizationScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="UserLogs" component={UserLogsScreen} />
          </>
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#05181D',
  },
});