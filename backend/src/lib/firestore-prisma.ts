import type { Firestore, DocumentData, Query } from "firebase-admin/firestore";
import { Timestamp } from "firebase-admin/firestore";
import { getFirestoreDb, isFirebaseConfigured } from "./firebase";

export type ModelName =
  | "school"
  | "user"
  | "student"
  | "parentStudent"
  | "class"
  | "classTeacher"
  | "subject"
  | "teachingAssignment"
  | "grade"
  | "attendance"
  | "notification"
  | "assessment"
  | "scheduleSlot"
  | "conversation"
  | "message"
  | "material"
  | "submission";

type RelationKind = "belongsTo" | "hasMany" | "hasOne";

interface RelationDef {
  target: ModelName;
  kind: RelationKind;
  localField: string;
  foreignField: string;
}

interface ModelMeta {
  collection: string;
  autoId: boolean;
  compositeKey?: string[];
  uniqueSets: string[][];
  dateFields: string[];
  defaults: Record<string, unknown>;
  updatedAtField?: string;
  relations: Record<string, RelationDef>;
}

const MODEL_META: Record<ModelName, ModelMeta> = {
  school: {
    collection: "schools",
    autoId: true,
    uniqueSets: [],
    dateFields: ["createdAt"],
    defaults: {},
    relations: {
      users: { target: "user", kind: "hasMany", localField: "id", foreignField: "schoolId" },
      students: { target: "student", kind: "hasMany", localField: "id", foreignField: "schoolId" },
      classes: { target: "class", kind: "hasMany", localField: "id", foreignField: "schoolId" },
      subjects: { target: "subject", kind: "hasMany", localField: "id", foreignField: "schoolId" },
    },
  },
  user: {
    collection: "users",
    autoId: true,
    uniqueSets: [["email", "schoolId"]],
    dateFields: ["createdAt"],
    defaults: { phone: null, avatarUrl: null },
    relations: {
      school: { target: "school", kind: "belongsTo", localField: "schoolId", foreignField: "id" },
      parentChildren: { target: "parentStudent", kind: "hasMany", localField: "id", foreignField: "parentUserId" },
      classesTeaching: { target: "classTeacher", kind: "hasMany", localField: "id", foreignField: "teacherId" },
      homeroomClasses: { target: "class", kind: "hasMany", localField: "id", foreignField: "homeroomTeacherId" },
      teachingAssignments: { target: "teachingAssignment", kind: "hasMany", localField: "id", foreignField: "teacherId" },
      attendanceMarked: { target: "attendance", kind: "hasMany", localField: "id", foreignField: "markedBy" },
      notifications: { target: "notification", kind: "hasMany", localField: "id", foreignField: "parentUserId" },
      notificationsReceived: { target: "notification", kind: "hasMany", localField: "id", foreignField: "recipientUserId" },
      createdAssessments: { target: "assessment", kind: "hasMany", localField: "id", foreignField: "teacherId" },
      scheduleSlots: { target: "scheduleSlot", kind: "hasMany", localField: "id", foreignField: "teacherId" },
      studentProfile: { target: "student", kind: "hasOne", localField: "id", foreignField: "userId" },
      teacherConversations: { target: "conversation", kind: "hasMany", localField: "id", foreignField: "teacherId" },
      parentConversations: { target: "conversation", kind: "hasMany", localField: "id", foreignField: "parentId" },
      sentMessages: { target: "message", kind: "hasMany", localField: "id", foreignField: "senderUserId" },
      materialsCreated: { target: "material", kind: "hasMany", localField: "id", foreignField: "teacherId" },
    },
  },
  student: {
    collection: "students",
    autoId: true,
    uniqueSets: [["userId"]],
    dateFields: ["dob", "createdAt"],
    defaults: { userId: null, dob: null },
    relations: {
      user: { target: "user", kind: "belongsTo", localField: "userId", foreignField: "id" },
      school: { target: "school", kind: "belongsTo", localField: "schoolId", foreignField: "id" },
      class: { target: "class", kind: "belongsTo", localField: "classId", foreignField: "id" },
      parents: { target: "parentStudent", kind: "hasMany", localField: "id", foreignField: "studentId" },
      attendances: { target: "attendance", kind: "hasMany", localField: "id", foreignField: "studentId" },
      notifications: { target: "notification", kind: "hasMany", localField: "id", foreignField: "studentId" },
      grades: { target: "grade", kind: "hasMany", localField: "id", foreignField: "studentId" },
      conversations: { target: "conversation", kind: "hasMany", localField: "id", foreignField: "studentId" },
      submissions: { target: "submission", kind: "hasMany", localField: "id", foreignField: "studentId" },
    },
  },
  parentStudent: {
    collection: "parent_students",
    autoId: false,
    compositeKey: ["parentUserId", "studentId"],
    uniqueSets: [["parentUserId", "studentId"]],
    dateFields: [],
    defaults: { relationship: null, isPrimary: false },
    relations: {
      parent: { target: "user", kind: "belongsTo", localField: "parentUserId", foreignField: "id" },
      student: { target: "student", kind: "belongsTo", localField: "studentId", foreignField: "id" },
    },
  },
  class: {
    collection: "classes",
    autoId: true,
    uniqueSets: [],
    dateFields: ["createdAt"],
    defaults: { homeroomTeacherId: null },
    relations: {
      school: { target: "school", kind: "belongsTo", localField: "schoolId", foreignField: "id" },
      homeroomTeacher: { target: "user", kind: "belongsTo", localField: "homeroomTeacherId", foreignField: "id" },
      students: { target: "student", kind: "hasMany", localField: "id", foreignField: "classId" },
      teachers: { target: "classTeacher", kind: "hasMany", localField: "id", foreignField: "classId" },
      teachingAssignments: { target: "teachingAssignment", kind: "hasMany", localField: "id", foreignField: "classId" },
      attendances: { target: "attendance", kind: "hasMany", localField: "id", foreignField: "classId" },
      assessments: { target: "assessment", kind: "hasMany", localField: "id", foreignField: "classId" },
      scheduleSlots: { target: "scheduleSlot", kind: "hasMany", localField: "id", foreignField: "classId" },
      materials: { target: "material", kind: "hasMany", localField: "id", foreignField: "classId" },
    },
  },
  classTeacher: {
    collection: "class_teachers",
    autoId: false,
    compositeKey: ["classId", "teacherId"],
    uniqueSets: [["classId", "teacherId"]],
    dateFields: [],
    defaults: {},
    relations: {
      class: { target: "class", kind: "belongsTo", localField: "classId", foreignField: "id" },
      teacher: { target: "user", kind: "belongsTo", localField: "teacherId", foreignField: "id" },
    },
  },
  subject: {
    collection: "subjects",
    autoId: true,
    uniqueSets: [["schoolId", "name"]],
    dateFields: ["createdAt"],
    defaults: {},
    relations: {
      school: { target: "school", kind: "belongsTo", localField: "schoolId", foreignField: "id" },
      teachingAssignments: { target: "teachingAssignment", kind: "hasMany", localField: "id", foreignField: "subjectId" },
      assessments: { target: "assessment", kind: "hasMany", localField: "id", foreignField: "subjectId" },
      scheduleSlots: { target: "scheduleSlot", kind: "hasMany", localField: "id", foreignField: "subjectId" },
      materials: { target: "material", kind: "hasMany", localField: "id", foreignField: "subjectId" },
    },
  },
  teachingAssignment: {
    collection: "teaching_assignments",
    autoId: true,
    uniqueSets: [["classId", "teacherId", "subjectId"]],
    dateFields: ["createdAt"],
    defaults: {},
    relations: {
      class: { target: "class", kind: "belongsTo", localField: "classId", foreignField: "id" },
      teacher: { target: "user", kind: "belongsTo", localField: "teacherId", foreignField: "id" },
      subject: { target: "subject", kind: "belongsTo", localField: "subjectId", foreignField: "id" },
      grades: { target: "grade", kind: "hasMany", localField: "id", foreignField: "teachingAssignmentId" },
    },
  },
  grade: {
    collection: "grades",
    autoId: true,
    uniqueSets: [["studentId", "teachingAssignmentId", "academicYear", "quarter"]],
    dateFields: ["createdAt", "updatedAt"],
    defaults: {},
    updatedAtField: "updatedAt",
    relations: {
      student: { target: "student", kind: "belongsTo", localField: "studentId", foreignField: "id" },
      teachingAssignment: { target: "teachingAssignment", kind: "belongsTo", localField: "teachingAssignmentId", foreignField: "id" },
    },
  },
  attendance: {
    collection: "attendances",
    autoId: true,
    uniqueSets: [["studentId", "classId", "date"]],
    dateFields: ["date", "createdAt", "updatedAt"],
    defaults: {},
    updatedAtField: "updatedAt",
    relations: {
      student: { target: "student", kind: "belongsTo", localField: "studentId", foreignField: "id" },
      class: { target: "class", kind: "belongsTo", localField: "classId", foreignField: "id" },
      marked: { target: "user", kind: "belongsTo", localField: "markedBy", foreignField: "id" },
      notifications: { target: "notification", kind: "hasMany", localField: "id", foreignField: "attendanceId" },
    },
  },
  notification: {
    collection: "notifications",
    autoId: true,
    uniqueSets: [],
    dateFields: ["readAt", "createdAt"],
    defaults: {
      parentUserId: null,
      recipientUserId: null,
      attendanceId: null,
      messageId: null,
      type: "absence",
      readAt: null,
    },
    relations: {
      parent: { target: "user", kind: "belongsTo", localField: "parentUserId", foreignField: "id" },
      recipient: { target: "user", kind: "belongsTo", localField: "recipientUserId", foreignField: "id" },
      student: { target: "student", kind: "belongsTo", localField: "studentId", foreignField: "id" },
      attendance: { target: "attendance", kind: "belongsTo", localField: "attendanceId", foreignField: "id" },
      message: { target: "message", kind: "belongsTo", localField: "messageId", foreignField: "id" },
    },
  },
  assessment: {
    collection: "assessments",
    autoId: true,
    uniqueSets: [],
    dateFields: ["dueDate", "createdAt", "updatedAt"],
    defaults: { description: null, type: "assignment" },
    updatedAtField: "updatedAt",
    relations: {
      class: { target: "class", kind: "belongsTo", localField: "classId", foreignField: "id" },
      subject: { target: "subject", kind: "belongsTo", localField: "subjectId", foreignField: "id" },
      teacher: { target: "user", kind: "belongsTo", localField: "teacherId", foreignField: "id" },
      submissions: { target: "submission", kind: "hasMany", localField: "id", foreignField: "assessmentId" },
    },
  },
  scheduleSlot: {
    collection: "schedule_slots",
    autoId: true,
    uniqueSets: [["classId", "dayOfWeek", "startTime"]],
    dateFields: ["createdAt", "updatedAt"],
    defaults: { room: null },
    updatedAtField: "updatedAt",
    relations: {
      class: { target: "class", kind: "belongsTo", localField: "classId", foreignField: "id" },
      subject: { target: "subject", kind: "belongsTo", localField: "subjectId", foreignField: "id" },
      teacher: { target: "user", kind: "belongsTo", localField: "teacherId", foreignField: "id" },
    },
  },
  conversation: {
    collection: "conversations",
    autoId: true,
    uniqueSets: [["studentId", "teacherId", "parentId"]],
    dateFields: ["createdAt", "updatedAt"],
    defaults: {},
    updatedAtField: "updatedAt",
    relations: {
      student: { target: "student", kind: "belongsTo", localField: "studentId", foreignField: "id" },
      teacher: { target: "user", kind: "belongsTo", localField: "teacherId", foreignField: "id" },
      parent: { target: "user", kind: "belongsTo", localField: "parentId", foreignField: "id" },
      messages: { target: "message", kind: "hasMany", localField: "id", foreignField: "conversationId" },
    },
  },
  message: {
    collection: "messages",
    autoId: true,
    uniqueSets: [],
    dateFields: ["createdAt"],
    defaults: { isRead: false },
    relations: {
      conversation: { target: "conversation", kind: "belongsTo", localField: "conversationId", foreignField: "id" },
      sender: { target: "user", kind: "belongsTo", localField: "senderUserId", foreignField: "id" },
      notifications: { target: "notification", kind: "hasMany", localField: "id", foreignField: "messageId" },
    },
  },
  material: {
    collection: "materials",
    autoId: true,
    uniqueSets: [],
    dateFields: ["createdAt", "updatedAt"],
    defaults: { description: null, mimeType: null },
    updatedAtField: "updatedAt",
    relations: {
      class: { target: "class", kind: "belongsTo", localField: "classId", foreignField: "id" },
      subject: { target: "subject", kind: "belongsTo", localField: "subjectId", foreignField: "id" },
      teacher: { target: "user", kind: "belongsTo", localField: "teacherId", foreignField: "id" },
    },
  },
  submission: {
    collection: "submissions",
    autoId: true,
    uniqueSets: [["assessmentId", "studentId"]],
    dateFields: ["submittedAt", "gradedAt"],
    defaults: {
      content: null,
      fileUrl: null,
      fileName: null,
      fileSize: null,
      mimeType: null,
      gradeScore: null,
      feedback: null,
      gradedAt: null,
      status: "submitted",
    },
    relations: {
      assessment: { target: "assessment", kind: "belongsTo", localField: "assessmentId", foreignField: "id" },
      student: { target: "student", kind: "belongsTo", localField: "studentId", foreignField: "id" },
    },
  },
};

const COMPOSITE_KEY_NAME_MAP: Record<string, string[]> = {
  email_schoolId: ["email", "schoolId"],
  classId_teacherId: ["classId", "teacherId"],
  parentUserId_studentId: ["parentUserId", "studentId"],
  schoolId_name: ["schoolId", "name"],
  classId_teacherId_subjectId: ["classId", "teacherId", "subjectId"],
  studentId_teachingAssignmentId_academicYear_quarter: [
    "studentId",
    "teachingAssignmentId",
    "academicYear",
    "quarter",
  ],
  studentId_classId_date: ["studentId", "classId", "date"],
  classId_dayOfWeek_startTime: ["classId", "dayOfWeek", "startTime"],
  studentId_teacherId_parentId: ["studentId", "teacherId", "parentId"],
  assessmentId_studentId: ["assessmentId", "studentId"],
};

class PrismaCompatError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "PrismaClientKnownRequestError";
  }
}

interface CacheEntry {
  rows: Record<string, any>[];
  expiresAt: number;
}

const collectionCache = new Map<ModelName, CacheEntry>();

function getCacheTtlMs(): number {
  const raw = process.env.FIRESTORE_CACHE_TTL_MS;
  if (raw !== undefined) {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return 60_000;
}

export function clearFirestoreCache(model?: ModelName): void {
  if (model) {
    collectionCache.delete(model);
  } else {
    collectionCache.clear();
  }
}

function toJsDate(val: unknown): Date | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val;
  if (val instanceof Timestamp) return val.toDate();
  if (typeof (val as { toDate?: () => Date })?.toDate === "function") {
    return (val as { toDate: () => Date }).toDate();
  }
  if (typeof val === "string" || typeof val === "number") {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function hydrateDoc(model: ModelName, raw: DocumentData): Record<string, any> {
  const meta = MODEL_META[model];
  const obj: Record<string, any> = { ...meta.defaults, ...raw };
  delete obj.emailLower;
  for (const df of meta.dateFields) {
    if (df in obj) {
      obj[df] = toJsDate(obj[df]);
    }
  }
  return obj;
}

function serializeForFirestore(model: ModelName, data: Record<string, any>): Record<string, any> {
  const meta = MODEL_META[model];
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    if (meta.dateFields.includes(k) && v !== null) {
      const d = toJsDate(v);
      out[k] = d ? Timestamp.fromDate(d) : v;
    } else {
      out[k] = v;
    }
  }
  if (model === "user" && typeof data.email === "string") {
    out.emailLower = data.email.toLowerCase();
  }
  return out;
}

function getDocId(model: ModelName, record: Record<string, any>): string {
  const meta = MODEL_META[model];
  if (meta.compositeKey) {
    return meta.compositeKey.map((k) => String(record[k])).join("_");
  }
  return String(record.id);
}

function normalizeComparable(v: unknown): unknown {
  if (v instanceof Date) return v.getTime();
  if (v instanceof Timestamp) return v.toDate().getTime();
  return v;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if ((a === null || a === undefined) && (b === null || b === undefined)) {
    return a === b;
  }
  const na = normalizeComparable(a);
  const nb = normalizeComparable(b);
  return na === nb;
}

async function allocateNextIds(db: Firestore, model: ModelName, count: number): Promise<number[]> {
  const meta = MODEL_META[model];
  const counterRef = db.collection("_counters").doc(meta.collection);
  const startId = await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    let currentMax = 0;
    if (snap.exists && typeof snap.data()?.nextId === "number") {
      currentMax = snap.data()!.nextId - 1;
    } else {
      // Fall back to max existing doc id if counter wasn't initialized yet
      const existing = await db.collection(meta.collection).orderBy("id", "desc").limit(1).get();
      if (!existing.empty) {
        currentMax = Number(existing.docs[0].data().id) || 0;
      }
    }
    const first = currentMax + 1;
    tx.set(counterRef, { nextId: first + count }, { merge: true });
    return first;
  });

  return Array.from({ length: count }, (_, idx) => startId + idx);
}

async function ensureCounterAtLeast(db: Firestore, model: ModelName, minId: number): Promise<void> {
  const meta = MODEL_META[model];
  if (!meta.autoId) return;
  const counterRef = db.collection("_counters").doc(meta.collection);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const curNext = snap.exists && typeof snap.data()?.nextId === "number" ? snap.data()!.nextId : 1;
    if (curNext <= minId) {
      tx.set(counterRef, { nextId: minId + 1 }, { merge: true });
    }
  });
}

async function loadAllRows(db: Firestore, model: ModelName): Promise<Record<string, any>[]> {
  const ttl = getCacheTtlMs();
  const cached = collectionCache.get(model);
  if (ttl > 0 && cached && cached.expiresAt > Date.now()) {
    return cached.rows;
  }

  const snap = await db.collection(MODEL_META[model].collection).get();
  const rows = snap.docs.map((doc) => hydrateDoc(model, doc.data()));
  if (ttl > 0) {
    collectionCache.set(model, { rows, expiresAt: Date.now() + ttl });
  }
  return rows;
}

/**
 * Fetches candidate rows using indexed Firestore queries when possible so single-user
 * logins or per-class/per-student lookups avoid scanning entire collections.
 */
async function fetchCandidateRows(
  db: Firestore,
  model: ModelName,
  where?: Record<string, any>
): Promise<Record<string, any>[]> {
  const ttl = getCacheTtlMs();
  const cached = collectionCache.get(model);
  if (ttl > 0 && cached && cached.expiresAt > Date.now()) {
    return cached.rows;
  }

  if (!where || Object.keys(where).length === 0) {
    return loadAllRows(db, model);
  }

  const meta = MODEL_META[model];

  // Fast path: direct primary key lookup
  if (meta.autoId && typeof where.id === "number") {
    const snap = await db.collection(meta.collection).doc(String(where.id)).get();
    return snap.exists ? [hydrateDoc(model, snap.data()!)] : [];
  }

  // Fast path: composite primary key lookup
  if (meta.compositeKey && meta.compositeKey.every((k) => where[k] !== undefined && typeof where[k] !== "object")) {
    const docId = meta.compositeKey.map((k) => String(where[k])).join("_");
    const snap = await db.collection(meta.collection).doc(docId).get();
    return snap.exists ? [hydrateDoc(model, snap.data()!)] : [];
  }

  // Fast path: push simple scalar equality filters to Firestore
  let query: Query = db.collection(meta.collection);
  let pushedFilters = 0;

  for (const [field, cond] of Object.entries(where)) {
    if (field === "AND" || field === "OR" || field === "NOT" || field in meta.relations) {
      continue;
    }

    if (
      model === "user" &&
      field === "email" &&
      (typeof cond === "string" || (cond && typeof cond === "object" && typeof cond.equals === "string"))
    ) {
      const emailStr = typeof cond === "string" ? cond : cond.equals;
      const insensitive = typeof cond === "object" && cond.mode === "insensitive";
      query = query.where(insensitive ? "emailLower" : "email", "==", insensitive ? emailStr.toLowerCase() : emailStr);
      pushedFilters++;
      continue;
    }

    if (cond === null || typeof cond === "string" || typeof cond === "number" || typeof cond === "boolean") {
      query = query.where(field, "==", cond);
      pushedFilters++;
    } else if (cond instanceof Date) {
      query = query.where(field, "==", Timestamp.fromDate(cond));
      pushedFilters++;
    } else if (cond && typeof cond === "object" && cond.equals !== undefined && cond.mode !== "insensitive") {
      const val = cond.equals instanceof Date ? Timestamp.fromDate(cond.equals) : cond.equals;
      query = query.where(field, "==", val);
      pushedFilters++;
    }
  }

  if (pushedFilters > 0) {
    const snap = await query.get();
    return snap.docs.map((doc) => hydrateDoc(model, doc.data()));
  }

  // Fast path: single scalar `in` filter (<= 30 items)
  for (const [field, cond] of Object.entries(where)) {
    if (
      !(field in meta.relations) &&
      field !== "AND" &&
      field !== "OR" &&
      field !== "NOT" &&
      cond &&
      typeof cond === "object" &&
      Array.isArray(cond.in)
    ) {
      if (cond.in.length === 0) return [];
      if (cond.in.length <= 30) {
        const vals = cond.in.map((v: any) => (v instanceof Date ? Timestamp.fromDate(v) : v));
        const snap = await db.collection(meta.collection).where(field, "in", vals).get();
        return snap.docs.map((doc) => hydrateDoc(model, doc.data()));
      }
    }
  }

  return loadAllRows(db, model);
}

function matchScalarCondition(fieldValue: unknown, cond: any): boolean {
  if (cond === undefined) return true;
  if (
    cond === null ||
    typeof cond === "string" ||
    typeof cond === "number" ||
    typeof cond === "boolean" ||
    cond instanceof Date
  ) {
    return valuesEqual(fieldValue, cond);
  }

  if (typeof cond !== "object") return valuesEqual(fieldValue, cond);

  const insensitive = cond.mode === "insensitive";
  const strVal = typeof fieldValue === "string" ? (insensitive ? fieldValue.toLowerCase() : fieldValue) : null;

  if ("equals" in cond) {
    if (insensitive && typeof cond.equals === "string") {
      if (strVal !== cond.equals.toLowerCase()) return false;
    } else if (!valuesEqual(fieldValue, cond.equals)) {
      return false;
    }
  }

  if ("not" in cond) {
    if (cond.not === null) {
      if (fieldValue === null || fieldValue === undefined) return false;
    } else if (typeof cond.not === "object") {
      if (matchScalarCondition(fieldValue, cond.not)) return false;
    } else if (valuesEqual(fieldValue, cond.not)) {
      return false;
    }
  }

  if ("in" in cond && Array.isArray(cond.in)) {
    const matched = cond.in.some((item: unknown) =>
      insensitive && typeof item === "string" && strVal !== null
        ? strVal === item.toLowerCase()
        : valuesEqual(fieldValue, item)
    );
    if (!matched) return false;
  }

  if ("notIn" in cond && Array.isArray(cond.notIn)) {
    const matched = cond.notIn.some((item: unknown) =>
      insensitive && typeof item === "string" && strVal !== null
        ? strVal === item.toLowerCase()
        : valuesEqual(fieldValue, item)
    );
    if (matched) return false;
  }

  if ("lt" in cond) {
    const a = normalizeComparable(fieldValue);
    const b = normalizeComparable(cond.lt);
    if (a === null || a === undefined || !(Number(a) < Number(b) || (a as any) < (b as any))) return false;
  }
  if ("lte" in cond) {
    const a = normalizeComparable(fieldValue);
    const b = normalizeComparable(cond.lte);
    if (a === null || a === undefined || !(Number(a) <= Number(b) || (a as any) <= (b as any))) return false;
  }
  if ("gt" in cond) {
    const a = normalizeComparable(fieldValue);
    const b = normalizeComparable(cond.gt);
    if (a === null || a === undefined || !(Number(a) > Number(b) || (a as any) > (b as any))) return false;
  }
  if ("gte" in cond) {
    const a = normalizeComparable(fieldValue);
    const b = normalizeComparable(cond.gte);
    if (a === null || a === undefined || !(Number(a) >= Number(b) || (a as any) >= (b as any))) return false;
  }

  if ("contains" in cond && typeof cond.contains === "string") {
    if (strVal === null) return false;
    const needle = insensitive ? cond.contains.toLowerCase() : cond.contains;
    if (!strVal.includes(needle)) return false;
  }
  if ("startsWith" in cond && typeof cond.startsWith === "string") {
    if (strVal === null) return false;
    const needle = insensitive ? cond.startsWith.toLowerCase() : cond.startsWith;
    if (!strVal.startsWith(needle)) return false;
  }
  if ("endsWith" in cond && typeof cond.endsWith === "string") {
    if (strVal === null) return false;
    const needle = insensitive ? cond.endsWith.toLowerCase() : cond.endsWith;
    if (!strVal.endsWith(needle)) return false;
  }

  return true;
}

async function matchWhere(
  db: Firestore,
  model: ModelName,
  row: Record<string, any>,
  where?: Record<string, any>
): Promise<boolean> {
  if (!where) return true;
  const meta = MODEL_META[model];

  for (const [key, val] of Object.entries(where)) {
    if (val === undefined) continue;

    if (key === "AND") {
      const list = Array.isArray(val) ? val : [val];
      for (const sub of list) {
        if (!(await matchWhere(db, model, row, sub))) return false;
      }
      continue;
    }

    if (key === "OR") {
      const list = Array.isArray(val) ? val : [val];
      let anyMatch = false;
      for (const sub of list) {
        if (await matchWhere(db, model, row, sub)) {
          anyMatch = true;
          break;
        }
      }
      if (!anyMatch) return false;
      continue;
    }

    if (key === "NOT") {
      const list = Array.isArray(val) ? val : [val];
      for (const sub of list) {
        if (sub && (await matchWhere(db, model, row, sub))) return false;
      }
      continue;
    }

    const rel = meta.relations[key];
    if (rel) {
      if (rel.kind === "belongsTo" || rel.kind === "hasOne") {
        const localVal = row[rel.localField];
        if (val === null) {
          if (localVal === null || localVal === undefined) continue;
          const allTarget = await loadAllRows(db, rel.target);
          const found = allTarget.find((t) => valuesEqual(t[rel.foreignField], localVal));
          if (found) return false;
          continue;
        }
        if (localVal === null || localVal === undefined) return false;
        const candidates = await fetchCandidateRows(db, rel.target, { [rel.foreignField]: localVal });
        const targetRow = candidates.find((t) => valuesEqual(t[rel.foreignField], localVal));
        if (!targetRow) return false;
        if (!(await matchWhere(db, rel.target, targetRow, val))) return false;
      } else {
        // hasMany: supports some / every / none
        const localVal = row[rel.localField];
        const candidates = await fetchCandidateRows(db, rel.target, { [rel.foreignField]: localVal });
        const related = candidates.filter((t) => valuesEqual(t[rel.foreignField], localVal));
        if (val.some !== undefined) {
          let ok = false;
          for (const r of related) {
            if (await matchWhere(db, rel.target, r, val.some)) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        if (val.none !== undefined) {
          for (const r of related) {
            if (await matchWhere(db, rel.target, r, val.none)) return false;
          }
        }
        if (val.every !== undefined) {
          for (const r of related) {
            if (!(await matchWhere(db, rel.target, r, val.every))) return false;
          }
        }
      }
      continue;
    }

    if (!matchScalarCondition(row[key], val)) return false;
  }

  return true;
}

function getNestedValue(obj: any, pathSegments: string[]): unknown {
  let cur = obj;
  for (const seg of pathSegments) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[seg];
  }
  return cur;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  const na = normalizeComparable(a);
  const nb = normalizeComparable(b);
  if (typeof na === "number" && typeof nb === "number") return na - nb;
  return String(na).localeCompare(String(nb));
}

async function resolveOrderByPaths(
  db: Firestore,
  model: ModelName,
  rows: Record<string, any>[],
  orderBy: any
): Promise<Record<string, any>[]> {
  if (!orderBy || rows.length <= 1) return rows;
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];

  // Extract sort paths; if a path traverses a belongsTo relation, fetch those related docs once
  const extracted: Array<{ path: string[]; dir: "asc" | "desc" }> = [];
  for (const clause of clauses) {
    const walkClause = (obj: Record<string, any>, prefix: string[]) => {
      for (const [k, v] of Object.entries(obj)) {
        if (v === "asc" || v === "desc") {
          extracted.push({ path: [...prefix, k], dir: v });
        } else if (v && typeof v === "object") {
          walkClause(v, [...prefix, k]);
        }
      }
    };
    walkClause(clause, []);
  }

  // Pre-resolve relation fields needed for sorting
  const sortExtras = new Map<Record<string, any>, Record<string, any>>();
  const needRelations = new Set(extracted.filter((e) => e.path.length > 1).map((e) => e.path[0]));
  if (needRelations.size > 0) {
    const includeObj: Record<string, any> = {};
    for (const relName of needRelations) {
      includeObj[relName] = true;
    }
    const hydrated = await applyProjection(db, model, rows, { include: includeObj });
    rows.forEach((r, idx) => sortExtras.set(r, hydrated[idx]));
  }

  return [...rows].sort((a, b) => {
    for (const { path, dir } of extracted) {
      const srcA = path.length > 1 ? sortExtras.get(a) : a;
      const srcB = path.length > 1 ? sortExtras.get(b) : b;
      const cmp = compareValues(getNestedValue(srcA, path), getNestedValue(srcB, path));
      if (cmp !== 0) return dir === "desc" ? -cmp : cmp;
    }
    return 0;
  });
}

async function applyProjection(
  db: Firestore,
  model: ModelName,
  rows: Record<string, any>[],
  args?: { select?: Record<string, any>; include?: Record<string, any> }
): Promise<Record<string, any>[]> {
  if (rows.length === 0) return [];
  const meta = MODEL_META[model];
  const select = args?.select;
  const include = args?.include;

  if (!select && !include) {
    return rows.map((r) => ({ ...r }));
  }

  // Preload needed relation tables in bulk to avoid N+1 queries
  const relEntries: Array<[string, any]> = [];
  if (select) {
    for (const [k, v] of Object.entries(select)) {
      if (v && (k in meta.relations || k === "_count")) relEntries.push([k, v]);
    }
  }
  if (include) {
    for (const [k, v] of Object.entries(include)) {
      if (v && (k in meta.relations || k === "_count")) relEntries.push([k, v]);
    }
  }

  const targetCache = new Map<string, Record<string, any>[]>();
  for (const [relKey, relSpec] of relEntries) {
    if (relKey === "_count") {
      const countSpec = relSpec?.select || {};
      for (const countRel of Object.keys(countSpec)) {
        const def = meta.relations[countRel];
        if (def && !targetCache.has(countRel)) {
          targetCache.set(countRel, await loadAllRows(db, def.target));
        }
      }
      continue;
    }
    const def = meta.relations[relKey];
    if (!def) continue;
    // Collect unique foreign/local keys to avoid loading full target table when small set of keys
    const keys = new Set<unknown>();
    for (const r of rows) {
      const lv = r[def.localField];
      if (lv !== null && lv !== undefined) keys.add(lv);
    }
    if (keys.size === 0) {
      targetCache.set(relKey, []);
    } else if (keys.size <= 30 && !collectionCache.has(def.target)) {
      const arr = [...keys];
      const candidates = await fetchCandidateRows(db, def.target, {
        [def.foreignField]: arr.length === 1 ? arr[0] : { in: arr },
      });
      targetCache.set(relKey, candidates);
    } else {
      targetCache.set(relKey, await loadAllRows(db, def.target));
    }
  }

  const results: Record<string, any>[] = [];
  for (const row of rows) {
    const out: Record<string, any> = {};

    if (select) {
      for (const [k, v] of Object.entries(select)) {
        if (!v) continue;
        if (!(k in meta.relations) && k !== "_count") {
          out[k] = row[k] !== undefined ? row[k] : null;
        }
      }
    } else {
      Object.assign(out, row);
    }

    for (const [relKey, relSpec] of relEntries) {
      if (relKey === "_count") {
        const countObj: Record<string, number> = {};
        const countSelect = relSpec?.select || {};
        for (const countRel of Object.keys(countSelect)) {
          const def = meta.relations[countRel];
          if (!def) continue;
          const allTarget = targetCache.get(countRel) || [];
          countObj[countRel] = allTarget.filter((t) =>
            valuesEqual(t[def.foreignField], row[def.localField])
          ).length;
        }
        out._count = countObj;
        continue;
      }

      const def = meta.relations[relKey];
      if (!def) continue;
      const localVal = row[def.localField];
      const pool = targetCache.get(relKey) || [];

      if (def.kind === "belongsTo" || def.kind === "hasOne") {
        if (localVal === null || localVal === undefined) {
          out[relKey] = null;
          continue;
        }
        const match = pool.find((t) => valuesEqual(t[def.foreignField], localVal));
        if (!match) {
          out[relKey] = null;
          continue;
        }
        const projected = await applyProjection(
          db,
          def.target,
          [match],
          typeof relSpec === "object" ? relSpec : undefined
        );
        out[relKey] = projected[0] ?? null;
      } else {
        let matched = pool.filter((t) => valuesEqual(t[def.foreignField], localVal));
        if (typeof relSpec === "object" && relSpec.where) {
          const filtered: Record<string, any>[] = [];
          for (const item of matched) {
            if (await matchWhere(db, def.target, item, relSpec.where)) {
              filtered.push(item);
            }
          }
          matched = filtered;
        }
        if (typeof relSpec === "object" && relSpec.orderBy) {
          matched = await resolveOrderByPaths(db, def.target, matched, relSpec.orderBy);
        }
        if (typeof relSpec === "object" && typeof relSpec.skip === "number") {
          matched = matched.slice(relSpec.skip);
        }
        if (typeof relSpec === "object" && typeof relSpec.take === "number") {
          matched = matched.slice(0, relSpec.take);
        }
        out[relKey] = await applyProjection(
          db,
          def.target,
          matched,
          typeof relSpec === "object" ? relSpec : undefined
        );
      }
    }

    results.push(out);
  }

  return results;
}

function expandUniqueWhere(where: Record<string, any>): Record<string, any> {
  const expanded: Record<string, any> = {};
  for (const [k, v] of Object.entries(where)) {
    if (k in COMPOSITE_KEY_NAME_MAP && v && typeof v === "object") {
      Object.assign(expanded, v);
    } else {
      expanded[k] = v;
    }
  }
  return expanded;
}

function buildWhereFromArgs(where?: Record<string, any>): Record<string, any> | undefined {
  if (!where) return undefined;
  return expandUniqueWhere(where);
}

async function checkUniqueConflict(
  db: Firestore,
  model: ModelName,
  candidate: Record<string, any>,
  excludeDocId?: string
): Promise<boolean> {
  const meta = MODEL_META[model];
  for (const fields of meta.uniqueSets) {
    if (fields.some((f) => candidate[f] === null || candidate[f] === undefined)) continue;
    const probeWhere: Record<string, any> = {};
    for (const f of fields) probeWhere[f] = candidate[f];
    const matches = await fetchCandidateRows(db, model, probeWhere);
    for (const m of matches) {
      if (excludeDocId && getDocId(model, m) === excludeDocId) continue;
      if (fields.every((f) => valuesEqual(m[f], candidate[f]))) {
        return true;
      }
    }
  }
  return false;
}

function applyUpdateOps(current: Record<string, any>, data: Record<string, any>): Record<string, any> {
  const next = { ...current };
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    if (v && typeof v === "object" && !(v instanceof Date) && !(v instanceof Timestamp)) {
      if ("set" in v) {
        next[k] = v.set;
        continue;
      }
      if ("increment" in v && typeof v.increment === "number") {
        next[k] = (Number(next[k]) || 0) + v.increment;
        continue;
      }
      if ("decrement" in v && typeof v.decrement === "number") {
        next[k] = (Number(next[k]) || 0) - v.decrement;
        continue;
      }
    }
    next[k] = v;
  }
  return next;
}

function createModelDelegate<TRow extends Record<string, any> = Record<string, any>>(
  model: ModelName,
  getDb: () => Firestore
) {
  const meta = MODEL_META[model];
  type RichRow = TRow & Record<string, any>;

  async function findManyRaw(args: any = {}): Promise<Record<string, any>[]> {
    const db = getDb();
    const where = buildWhereFromArgs(args.where);
    const candidates = await fetchCandidateRows(db, model, where);
    let matched: Record<string, any>[] = [];
    for (const row of candidates) {
      if (await matchWhere(db, model, row, where)) {
        matched.push(row);
      }
    }
    if (args.orderBy) {
      matched = await resolveOrderByPaths(db, model, matched, args.orderBy);
    }
    if (typeof args.skip === "number" && args.skip > 0) {
      matched = matched.slice(args.skip);
    }
    if (typeof args.take === "number") {
      matched = matched.slice(0, args.take);
    }
    return matched;
  }

  return {
    async findMany(args: any = {}): Promise<RichRow[]> {
      const db = getDb();
      const rows = await findManyRaw(args);
      return applyProjection(db, model, rows, args) as Promise<RichRow[]>;
    },

    async findFirst(args: any = {}): Promise<RichRow | null> {
      const db = getDb();
      const rows = await findManyRaw({ ...args, take: 1 });
      if (rows.length === 0) return null;
      const projected = await applyProjection(db, model, [rows[0]], args);
      return (projected[0] as RichRow) ?? null;
    },

    async findFirstOrThrow(args: any = {}): Promise<RichRow> {
      const found = await this.findFirst(args);
      if (!found) throw new PrismaCompatError("P2025", `${model} not found`);
      return found;
    },

    async findUnique(args: any = {}): Promise<RichRow | null> {
      const db = getDb();
      const where = buildWhereFromArgs(args.where);
      const candidates = await fetchCandidateRows(db, model, where);
      for (const row of candidates) {
        if (await matchWhere(db, model, row, where)) {
          const projected = await applyProjection(db, model, [row], args);
          return (projected[0] as RichRow) ?? null;
        }
      }
      return null;
    },

    async findUniqueOrThrow(args: any = {}): Promise<RichRow> {
      const found = await this.findUnique(args);
      if (!found) throw new PrismaCompatError("P2025", `${model} not found`);
      return found;
    },

    async count(args: any = {}): Promise<number> {
      const rows = await findManyRaw({ where: args?.where });
      return rows.length;
    },

    async groupBy(args: any): Promise<Array<Record<string, any>>> {
      const byFields: string[] = Array.isArray(args.by) ? args.by : [args.by];
      const rows = await findManyRaw({ where: args.where });
      const groups = new Map<string, { key: Record<string, any>; items: Record<string, any>[] }>();

      for (const row of rows) {
        const keyObj: Record<string, any> = {};
        const parts: string[] = [];
        for (const f of byFields) {
          keyObj[f] = row[f];
          parts.push(String(row[f]));
        }
        const gk = parts.join("\u0000");
        if (!groups.has(gk)) {
          groups.set(gk, { key: keyObj, items: [] });
        }
        groups.get(gk)!.items.push(row);
      }

      const out: any[] = [];
      for (const g of groups.values()) {
        const entry: Record<string, any> = { ...g.key };
        if (args._count) {
          if (args._count === true) {
            entry._count = g.items.length;
          } else if (typeof args._count === "object") {
            const countOut: Record<string, number> = {};
            for (const cf of Object.keys(args._count)) {
              if (args._count[cf]) {
                countOut[cf] = g.items.filter((it) => it[cf] !== null && it[cf] !== undefined).length;
              }
            }
            entry._count = countOut;
          }
        }
        out.push(entry);
      }
      return out;
    },

    async create(args: any): Promise<RichRow> {
      const db = getDb();
      const now = new Date();
      const data: Record<string, any> = { ...meta.defaults, ...(args.data || {}) };

      if (meta.dateFields.includes("createdAt") && data.createdAt === undefined) {
        data.createdAt = now;
      }
      if (meta.dateFields.includes("submittedAt") && data.submittedAt === undefined) {
        data.submittedAt = now;
      }
      if (meta.updatedAtField && data[meta.updatedAtField] === undefined) {
        data[meta.updatedAtField] = now;
      }

      if (meta.autoId) {
        if (typeof data.id === "number" && data.id > 0) {
          await ensureCounterAtLeast(db, model, data.id);
        } else {
          const [nextId] = await allocateNextIds(db, model, 1);
          data.id = nextId;
        }
      }

      if (await checkUniqueConflict(db, model, data)) {
        throw new PrismaCompatError("P2002", `Unique constraint failed on ${model}`);
      }

      const docId = getDocId(model, data);
      await db.collection(meta.collection).doc(docId).set(serializeForFirestore(model, data));
      clearFirestoreCache(model);

      const hydrated = hydrateDoc(model, data);
      const projected = await applyProjection(db, model, [hydrated], args);
      return projected[0] as RichRow;
    },

    async createMany(args: { data: Record<string, any>[]; skipDuplicates?: boolean }): Promise<{ count: number }> {
      const db = getDb();
      const items = args.data || [];
      if (items.length === 0) return { count: 0 };

      const now = new Date();
      const needAutoCount = meta.autoId ? items.filter((d) => !(typeof d.id === "number" && d.id > 0)).length : 0;
      const allocatedIds = needAutoCount > 0 ? await allocateNextIds(db, model, needAutoCount) : [];
      let idCursor = 0;

      const prepared: Record<string, any>[] = [];
      for (const rawItem of items) {
        const data: Record<string, any> = { ...meta.defaults, ...rawItem };
        if (meta.dateFields.includes("createdAt") && data.createdAt === undefined) {
          data.createdAt = now;
        }
        if (meta.dateFields.includes("submittedAt") && data.submittedAt === undefined) {
          data.submittedAt = now;
        }
        if (meta.updatedAtField && data[meta.updatedAtField] === undefined) {
          data[meta.updatedAtField] = now;
        }
        if (meta.autoId) {
          if (typeof data.id === "number" && data.id > 0) {
            await ensureCounterAtLeast(db, model, data.id);
          } else {
            data.id = allocatedIds[idCursor++];
          }
        }
        prepared.push(data);
      }

      let createdCount = 0;
      const seenDocIds = new Set<string>();
      const toWrite: Array<{ docId: string; payload: Record<string, any> }> = [];

      for (const item of prepared) {
        const docId = getDocId(model, item);
        if (seenDocIds.has(docId) || (await checkUniqueConflict(db, model, item))) {
          if (args.skipDuplicates) continue;
          throw new PrismaCompatError("P2002", `Unique constraint failed on ${model}`);
        }
        seenDocIds.add(docId);
        toWrite.push({ docId, payload: serializeForFirestore(model, item) });
      }

      const BATCH_LIMIT = 450;
      for (let i = 0; i < toWrite.length; i += BATCH_LIMIT) {
        const batch = db.batch();
        for (const w of toWrite.slice(i, i + BATCH_LIMIT)) {
          batch.set(db.collection(meta.collection).doc(w.docId), w.payload);
        }
        await batch.commit();
        createdCount += Math.min(BATCH_LIMIT, toWrite.length - i);
      }

      if (createdCount > 0) clearFirestoreCache(model);
      return { count: createdCount };
    },

    async update(args: any): Promise<RichRow> {
      const db = getDb();
      const where = buildWhereFromArgs(args.where);
      const candidates = await fetchCandidateRows(db, model, where);
      let existing: Record<string, any> | undefined;
      for (const row of candidates) {
        if (await matchWhere(db, model, row, where)) {
          existing = row;
          break;
        }
      }
      if (!existing) {
        throw new PrismaCompatError("P2025", `${model} record to update not found`);
      }

      const next = applyUpdateOps(existing, args.data || {});
      if (meta.updatedAtField && !(meta.updatedAtField in (args.data || {}))) {
        next[meta.updatedAtField] = new Date();
      }

      const oldDocId = getDocId(model, existing);
      if (await checkUniqueConflict(db, model, next, oldDocId)) {
        throw new PrismaCompatError("P2002", `Unique constraint failed on ${model}`);
      }

      await db.collection(meta.collection).doc(oldDocId).set(serializeForFirestore(model, next));
      clearFirestoreCache(model);

      const hydrated = hydrateDoc(model, next);
      const projected = await applyProjection(db, model, [hydrated], args);
      return projected[0] as RichRow;
    },

    async updateMany(args: any): Promise<{ count: number }> {
      const db = getDb();
      const rows = await findManyRaw({ where: args.where });
      if (rows.length === 0) return { count: 0 };

      const BATCH_LIMIT = 450;
      for (let i = 0; i < rows.length; i += BATCH_LIMIT) {
        const batch = db.batch();
        for (const row of rows.slice(i, i + BATCH_LIMIT)) {
          const next = applyUpdateOps(row, args.data || {});
          if (meta.updatedAtField && !(meta.updatedAtField in (args.data || {}))) {
            next[meta.updatedAtField] = new Date();
          }
          batch.set(db.collection(meta.collection).doc(getDocId(model, row)), serializeForFirestore(model, next));
        }
        await batch.commit();
      }

      clearFirestoreCache(model);
      return { count: rows.length };
    },

    async upsert(args: any): Promise<RichRow> {
      const existing = await this.findUnique({ where: args.where });
      if (existing) {
        return this.update({
          where: args.where,
          data: args.update,
          select: args.select,
          include: args.include,
        });
      }
      return this.create({
        data: args.create,
        select: args.select,
        include: args.include,
      });
    },

    async delete(args: any): Promise<RichRow> {
      const db = getDb();
      const where = buildWhereFromArgs(args.where);
      const candidates = await fetchCandidateRows(db, model, where);
      let existing: Record<string, any> | undefined;
      for (const row of candidates) {
        if (await matchWhere(db, model, row, where)) {
          existing = row;
          break;
        }
      }
      if (!existing) {
        throw new PrismaCompatError("P2025", `${model} record to delete not found`);
      }

      const docId = getDocId(model, existing);
      await db.collection(meta.collection).doc(docId).delete();
      clearFirestoreCache(model);

      const projected = await applyProjection(db, model, [existing], args);
      return projected[0] as RichRow;
    },

    async deleteMany(args: any = {}): Promise<{ count: number }> {
      const db = getDb();
      const rows = await findManyRaw({ where: args?.where });
      if (rows.length === 0) return { count: 0 };

      const BATCH_LIMIT = 450;
      for (let i = 0; i < rows.length; i += BATCH_LIMIT) {
        const batch = db.batch();
        for (const row of rows.slice(i, i + BATCH_LIMIT)) {
          batch.delete(db.collection(meta.collection).doc(getDocId(model, row)));
        }
        await batch.commit();
      }

      clearFirestoreCache(model);
      return { count: rows.length };
    },
  };
}

export interface SchoolRow { id: number; name: string; createdAt: Date; }
export interface UserRow { id: number; schoolId: number; role: string; name: string; email: string; phone: string | null; avatarUrl: string | null; passwordHash: string; createdAt: Date; }
export interface StudentRow { id: number; schoolId: number; classId: number; userId: number | null; name: string; dob: Date | null; createdAt: Date; parents: Array<ParentStudentRow & Record<string, any>>; }
export interface ParentStudentRow { parentUserId: number; studentId: number; relationship: string | null; isPrimary: boolean; }
export interface ClassRow { id: number; schoolId: number; name: string; homeroomTeacherId: number | null; createdAt: Date; students: Array<StudentRow & Record<string, any>>; }
export interface ClassTeacherRow { classId: number; teacherId: number; }
export interface SubjectRow { id: number; schoolId: number; name: string; createdAt: Date; }
export interface TeachingAssignmentRow { id: number; classId: number; teacherId: number; subjectId: number; createdAt: Date; }
export interface GradeRow { id: number; studentId: number; teachingAssignmentId: number; academicYear: string; quarter: number; score: number; createdAt: Date; updatedAt: Date; }
export interface AttendanceRow { id: number; studentId: number; classId: number; date: Date; status: "present" | "absent" | "late"; markedBy: number; createdAt: Date; updatedAt: Date; }
export interface NotificationRow { id: number; parentUserId: number | null; recipientUserId: number | null; studentId: number; attendanceId: number | null; messageId: number | null; type: "absence" | "message"; readAt: Date | null; createdAt: Date; student: { id: number; name: string; class: { id: number; name: string } }; attendance: { id: number; date: Date; status: "present" | "absent" | "late"; class: { id: number; name: string } } | null; }
export interface AssessmentRow { id: number; title: string; description: string | null; type: "assignment" | "exam" | "quiz" | "project"; dueDate: Date; classId: number; subjectId: number; teacherId: number; createdAt: Date; updatedAt: Date; class: ClassRow & Record<string, any>; }
export interface ScheduleSlotRow { id: number; classId: number; subjectId: number; teacherId: number; dayOfWeek: "monday" | "tuesday" | "wednesday" | "thursday" | "friday"; startTime: string; endTime: string; room: string | null; createdAt: Date; updatedAt: Date; }
export interface ConversationRow { id: number; studentId: number; teacherId: number; parentId: number; createdAt: Date; updatedAt: Date; }
export interface MessageRow { id: number; conversationId: number; senderUserId: number; content: string; isRead: boolean; createdAt: Date; }
export interface MaterialRow { id: number; title: string; description: string | null; fileUrl: string; fileName: string; fileSize: number; mimeType: string | null; classId: number; subjectId: number; teacherId: number; createdAt: Date; updatedAt: Date; }
export interface SubmissionRow { id: number; assessmentId: number; studentId: number; content: string | null; fileUrl: string | null; fileName: string | null; fileSize: number | null; mimeType: string | null; gradeScore: number | null; feedback: string | null; submittedAt: Date; gradedAt: Date | null; status: string; }

export interface FirestoreModelDelegate<TRow extends Record<string, any>> {
  findMany(args?: any): Promise<Array<TRow & Record<string, any>>>;
  findFirst(args?: any): Promise<(TRow & Record<string, any>) | null>;
  findFirstOrThrow(args?: any): Promise<TRow & Record<string, any>>;
  findUnique(args?: any): Promise<(TRow & Record<string, any>) | null>;
  findUniqueOrThrow(args?: any): Promise<TRow & Record<string, any>>;
  count(args?: any): Promise<number>;
  groupBy(args: any): Promise<Array<Record<string, any>>>;
  create(args: any): Promise<TRow & Record<string, any>>;
  createMany(args: { data: Record<string, any>[]; skipDuplicates?: boolean }): Promise<{ count: number }>;
  update(args: any): Promise<TRow & Record<string, any>>;
  updateMany(args: any): Promise<{ count: number }>;
  upsert(args: any): Promise<TRow & Record<string, any>>;
  delete(args: any): Promise<TRow & Record<string, any>>;
  deleteMany(args?: any): Promise<{ count: number }>;
}

export interface FirestorePrismaClient {
  school: FirestoreModelDelegate<SchoolRow>;
  user: FirestoreModelDelegate<UserRow>;
  student: FirestoreModelDelegate<StudentRow>;
  parentStudent: FirestoreModelDelegate<ParentStudentRow>;
  class: FirestoreModelDelegate<ClassRow>;
  classTeacher: FirestoreModelDelegate<ClassTeacherRow>;
  subject: FirestoreModelDelegate<SubjectRow>;
  teachingAssignment: FirestoreModelDelegate<TeachingAssignmentRow>;
  grade: FirestoreModelDelegate<GradeRow>;
  attendance: FirestoreModelDelegate<AttendanceRow>;
  notification: FirestoreModelDelegate<NotificationRow>;
  assessment: FirestoreModelDelegate<AssessmentRow>;
  scheduleSlot: FirestoreModelDelegate<ScheduleSlotRow>;
  conversation: FirestoreModelDelegate<ConversationRow>;
  message: FirestoreModelDelegate<MessageRow>;
  material: FirestoreModelDelegate<MaterialRow>;
  submission: FirestoreModelDelegate<SubmissionRow>;
  $connect(): Promise<void>;
  $disconnect(): Promise<void>;
  $queryRaw<T = unknown>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(query: string): Promise<number>;
  $transaction<T>(arg: ((tx: FirestorePrismaClient) => Promise<T>) | Promise<any>[]): Promise<T>;
}

export function createFirestorePrismaClient(
  getDb: () => Firestore = getFirestoreDb
): FirestorePrismaClient {
  const client: FirestorePrismaClient = {
    school: createModelDelegate<SchoolRow>("school", getDb),
    user: createModelDelegate<UserRow>("user", getDb),
    student: createModelDelegate<StudentRow>("student", getDb),
    parentStudent: createModelDelegate<ParentStudentRow>("parentStudent", getDb),
    class: createModelDelegate<ClassRow>("class", getDb),
    classTeacher: createModelDelegate<ClassTeacherRow>("classTeacher", getDb),
    subject: createModelDelegate<SubjectRow>("subject", getDb),
    teachingAssignment: createModelDelegate<TeachingAssignmentRow>("teachingAssignment", getDb),
    grade: createModelDelegate<GradeRow>("grade", getDb),
    attendance: createModelDelegate<AttendanceRow>("attendance", getDb),
    notification: createModelDelegate<NotificationRow>("notification", getDb),
    assessment: createModelDelegate<AssessmentRow>("assessment", getDb),
    scheduleSlot: createModelDelegate<ScheduleSlotRow>("scheduleSlot", getDb),
    conversation: createModelDelegate<ConversationRow>("conversation", getDb),
    message: createModelDelegate<MessageRow>("message", getDb),
    material: createModelDelegate<MaterialRow>("material", getDb),
    submission: createModelDelegate<SubmissionRow>("submission", getDb),

    async $connect(): Promise<void> {
      if (!isFirebaseConfigured()) {
        throw new Error(
          "Firebase is not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY) in backend/.env."
        );
      }
      const db = getDb();
      await db.collection("_counters").limit(1).get();
    },

    async $disconnect(): Promise<void> {
      clearFirestoreCache();
    },

    async $queryRaw<T = unknown>(_strings: TemplateStringsArray, ..._values: unknown[]): Promise<T> {
      const db = getDb();
      await db.collection("_counters").limit(1).get();
      return [{ ok: 1 }] as unknown as T;
    },

    async $executeRawUnsafe(_query: string): Promise<number> {
      return 0;
    },

    async $transaction<T>(arg: ((tx: FirestorePrismaClient) => Promise<T>) | Promise<any>[]): Promise<T> {
      if (Array.isArray(arg)) {
        return Promise.all(arg) as unknown as Promise<T>;
      }
      return arg(client);
    },
  };

  return client;
}
