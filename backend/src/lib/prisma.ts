import { createFirestorePrismaClient } from "./firestore-prisma";

export const AttendanceStatus = {
  present: "present",
  absent: "absent",
  late: "late",
} as const;
export type AttendanceStatus = (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

export const NotificationType = {
  absence: "absence",
  message: "message",
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const AssessmentType = {
  assignment: "assignment",
  exam: "exam",
  quiz: "quiz",
  project: "project",
} as const;
export type AssessmentType = (typeof AssessmentType)[keyof typeof AssessmentType];

export const DayOfWeek = {
  monday: "monday",
  tuesday: "tuesday",
  wednesday: "wednesday",
  thursday: "thursday",
  friday: "friday",
} as const;
export type DayOfWeek = (typeof DayOfWeek)[keyof typeof DayOfWeek];

export namespace Prisma {
  export type TransactionClient = ReturnType<typeof createFirestorePrismaClient>;
}

export const prisma = createFirestorePrismaClient();
