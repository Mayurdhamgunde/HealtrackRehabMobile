import type {NavigatorScreenParams} from '@react-navigation/native';

export type RootStackParamList = {
  Login: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  PatientDetail: {
    patientId: string;
    patientName?: string;
    initialTab?:
      | 'overview'
      | 'assessments'
      | 'plans'
      | 'sessions'
      | 'rehab'
      | 'documents'
      | 'consent'
      | 'complete-info';
  };
  RehabIntake: {
    patientId: string;
    patientName?: string;
  };
  TakeAssessment: {
    patientId: string;
    patientName?: string;
    templateId?: string;
  };
  AssessmentsList: {
    patientId?: string;
    patientName?: string;
  };
  AssessmentDetails: {
    assessmentId: string;
  };
  CreatePlan: {
    patientId: string;
    patientName?: string;
  };
  EditPlan: {
    planId: string;
    patientId?: string;
    patientName?: string;
  };
  PlanDetails: {
    planId: string;
    planName?: string;
    patientId?: string;
  };
  ActivePlans:
    | {
        initialTab?: 'active' | 'completed';
      }
    | undefined;
  MedicationRound: undefined;
  ClosePlan: {
    planId: string;
    planName?: string;
    patientName?: string;
  };
  BookSession?: {
    patientId?: string;
    patientName?: string;
    planId?: string;
  };
  CompleteConsultation: {
    patientId: string;
    appointmentId?: string;
    patientName?: string;
  };
  ConsultationDetails: {
    consultationId: string;
  };
  SessionDetails: {
    sessionId: string;
    sessionTitle?: string;
  };
  CreateSession: {
    patientId: string;
    patientName?: string;
  };
  EditSession: {
    sessionId: string;
  };
  MarkCompleteSession: {
    appointmentId: string;
    appointment: any;
  };
  AftercarePhysician: {
    appointmentId: string;
    appointment?: any;
    patientId?: string;
    patientName?: string;
    isNewFollowUp?: boolean;
  };
  AftercareCounselor: {
    appointmentId: string;
    appointment?: any;
    patientId?: string;
    patientName?: string;
    isNewFollowUp?: boolean;
  };
  GroupsHub: undefined;
  CreateGroupSession: undefined;
  CreateLectureSession: undefined;
  LectureDetail: {
    lectureId: string;
    topicName?: string;
  };
  EditLectureSession: {
    lectureId: string;
  };
  MedicinesHub:
    | {
        initialTab?: 'drugs' | 'templates';
      }
    | undefined;
  CreatePrescription: {
    patientId: string;
    patientName?: string;
    appointmentId?: string;
    planId?: string;
  };
  AllDoctors: undefined;
  DoctorRegister: undefined;
  DoctorDetail: {
    doctorId: string;
  };
  EditDoctor: {
    doctorId: string;
  };
  ClinicalAnalytics: undefined;
  Followups: undefined;
  OrganizationSettings: undefined;
  Notifications: undefined;
  UserLogs: undefined;
  AddPatient: undefined;
  EditPatient: {
    patientId: string;
    patientName?: string;
  };
  PatientPayment:
    | {
        patientId?: string;
        patientName?: string;
        patientUhid?: string;
      }
    | undefined;
  Packages: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Sessions:
    | {
        initialTab?: 'all' | 'my';
      }
    | undefined;
  Patients: {initialTab?: 'my' | 'all' | 'discharged'} | undefined;
  Connect: undefined;
  Profile: undefined;
  // Compatibility aliases
  SearchPatients?: undefined;
  AddPatient?: undefined;
  More?: undefined;
};
