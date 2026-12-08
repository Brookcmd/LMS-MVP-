import fs from "fs";
import path from "path";
import { Timestamp } from "firebase-admin/firestore";
import { getFirestoreDb } from "../src/lib/firebase";

interface TableMapping {
  collection: string;
  autoId: boolean;
  compositeKey?: string[];
  columns: Record<string, { field: string; type: "int" | "bool" | "date" | "string" }>;
}

const TABLE_MAP: Record<string, TableMapping> = {
  "public.schools": {
    collection: "schools",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      name: { field: "name", type: "string" },
      created_at: { field: "createdAt", type: "date" },
    },
  },
  "public.users": {
    collection: "users",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      school_id: { field: "schoolId", type: "int" },
      role: { field: "role", type: "string" },
      name: { field: "name", type: "string" },
      email: { field: "email", type: "string" },
      phone: { field: "phone", type: "string" },
      password_hash: { field: "passwordHash", type: "string" },
      created_at: { field: "createdAt", type: "date" },
      avatar_url: { field: "avatarUrl", type: "string" },
    },
  },
  "public.classes": {
    collection: "classes",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      school_id: { field: "schoolId", type: "int" },
      name: { field: "name", type: "string" },
      created_at: { field: "createdAt", type: "date" },
      homeroom_teacher_id: { field: "homeroomTeacherId", type: "int" },
    },
  },
  "public.subjects": {
    collection: "subjects",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      school_id: { field: "schoolId", type: "int" },
      name: { field: "name", type: "string" },
      created_at: { field: "createdAt", type: "date" },
    },
  },
  "public.students": {
    collection: "students",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      school_id: { field: "schoolId", type: "int" },
      class_id: { field: "classId", type: "int" },
      name: { field: "name", type: "string" },
      dob: { field: "dob", type: "date" },
      created_at: { field: "createdAt", type: "date" },
      user_id: { field: "userId", type: "int" },
    },
  },
  "public.parent_students": {
    collection: "parent_students",
    autoId: false,
    compositeKey: ["parentUserId", "studentId"],
    columns: {
      parentUserId: { field: "parentUserId", type: "int" },
      studentId: { field: "studentId", type: "int" },
      is_primary: { field: "isPrimary", type: "bool" },
      relationship: { field: "relationship", type: "string" },
    },
  },
  "public.class_teachers": {
    collection: "class_teachers",
    autoId: false,
    compositeKey: ["classId", "teacherId"],
    columns: {
      class_id: { field: "classId", type: "int" },
      teacher_id: { field: "teacherId", type: "int" },
    },
  },
  "public.teaching_assignments": {
    collection: "teaching_assignments",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      class_id: { field: "classId", type: "int" },
      teacher_id: { field: "teacherId", type: "int" },
      subject_id: { field: "subjectId", type: "int" },
      created_at: { field: "createdAt", type: "date" },
    },
  },
  "public.grades": {
    collection: "grades",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      student_id: { field: "studentId", type: "int" },
      teaching_assignment_id: { field: "teachingAssignmentId", type: "int" },
      academic_year: { field: "academicYear", type: "string" },
      quarter: { field: "quarter", type: "int" },
      score: { field: "score", type: "int" },
      created_at: { field: "createdAt", type: "date" },
      updated_at: { field: "updatedAt", type: "date" },
    },
  },
  "public.attendances": {
    collection: "attendances",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      student_id: { field: "studentId", type: "int" },
      class_id: { field: "classId", type: "int" },
      date: { field: "date", type: "date" },
      marked_by: { field: "markedBy", type: "int" },
      created_at: { field: "createdAt", type: "date" },
      updated_at: { field: "updatedAt", type: "date" },
      status: { field: "status", type: "string" },
    },
  },
  "public.notifications": {
    collection: "notifications",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      parent_user_id: { field: "parentUserId", type: "int" },
      student_id: { field: "studentId", type: "int" },
      attendance_id: { field: "attendanceId", type: "int" },
      type: { field: "type", type: "string" },
      read_at: { field: "readAt", type: "date" },
      created_at: { field: "createdAt", type: "date" },
      message_id: { field: "messageId", type: "int" },
      recipient_user_id: { field: "recipientUserId", type: "int" },
    },
  },
  "public.assessments": {
    collection: "assessments",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      title: { field: "title", type: "string" },
      description: { field: "description", type: "string" },
      type: { field: "type", type: "string" },
      due_date: { field: "dueDate", type: "date" },
      class_id: { field: "classId", type: "int" },
      subject_id: { field: "subjectId", type: "int" },
      teacher_id: { field: "teacherId", type: "int" },
      created_at: { field: "createdAt", type: "date" },
      updated_at: { field: "updatedAt", type: "date" },
    },
  },
  "public.schedule_slots": {
    collection: "schedule_slots",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      class_id: { field: "classId", type: "int" },
      subject_id: { field: "subjectId", type: "int" },
      teacher_id: { field: "teacherId", type: "int" },
      day_of_week: { field: "dayOfWeek", type: "string" },
      start_time: { field: "startTime", type: "string" },
      end_time: { field: "endTime", type: "string" },
      room: { field: "room", type: "string" },
      created_at: { field: "createdAt", type: "date" },
      updated_at: { field: "updatedAt", type: "date" },
    },
  },
  "public.conversations": {
    collection: "conversations",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      student_id: { field: "studentId", type: "int" },
      teacher_id: { field: "teacherId", type: "int" },
      parent_id: { field: "parentId", type: "int" },
      created_at: { field: "createdAt", type: "date" },
      updated_at: { field: "updatedAt", type: "date" },
    },
  },
  "public.messages": {
    collection: "messages",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      conversation_id: { field: "conversationId", type: "int" },
      sender_user_id: { field: "senderUserId", type: "int" },
      content: { field: "content", type: "string" },
      is_read: { field: "isRead", type: "bool" },
      created_at: { field: "createdAt", type: "date" },
    },
  },
  "public.materials": {
    collection: "materials",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      title: { field: "title", type: "string" },
      description: { field: "description", type: "string" },
      file_url: { field: "fileUrl", type: "string" },
      file_name: { field: "fileName", type: "string" },
      file_size: { field: "fileSize", type: "int" },
      mime_type: { field: "mimeType", type: "string" },
      class_id: { field: "classId", type: "int" },
      subject_id: { field: "subjectId", type: "int" },
      teacher_id: { field: "teacherId", type: "int" },
      created_at: { field: "createdAt", type: "date" },
      updated_at: { field: "updatedAt", type: "date" },
    },
  },
  "public.submissions": {
    collection: "submissions",
    autoId: true,
    columns: {
      id: { field: "id", type: "int" },
      assessment_id: { field: "assessmentId", type: "int" },
      student_id: { field: "studentId", type: "int" },
      content: { field: "content", type: "string" },
      file_url: { field: "fileUrl", type: "string" },
      file_name: { field: "fileName", type: "string" },
      file_size: { field: "fileSize", type: "int" },
      mime_type: { field: "mimeType", type: "string" },
      grade_score: { field: "gradeScore", type: "int" },
      feedback: { field: "feedback", type: "string" },
      submitted_at: { field: "submittedAt", type: "date" },
      graded_at: { field: "gradedAt", type: "date" },
      status: { field: "status", type: "string" },
    },
  },
};

function unescapeCopyValue(raw: string): string | null {
  if (raw === "\\N") return null;
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === "t") { out += "\t"; i++; continue; }
      if (next === "n") { out += "\n"; i++; continue; }
      if (next === "r") { out += "\r"; i++; continue; }
      if (next === "\\") { out += "\\"; i++; continue; }
    }
    out += ch;
  }
  return out;
}

function parseTimestampUtc(raw: string): Date {
  // pg_dump emits timestamps without TZ as "YYYY-MM-DD HH:MM:SS(.sss)"
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const withTz = /(Z|[+-]\d{2}(?::?\d{2})?)$/.test(iso) ? iso : `${iso}Z`;
  const parsed = new Date(withTz);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid timestamp value in SQL dump: ${raw}`);
  }
  return parsed;
}

function convertFieldValue(raw: string, type: "int" | "bool" | "date" | "string") {
  const unescaped = unescapeCopyValue(raw);
  if (unescaped === null) return null;
  if (type === "int") {
    const n = Number.parseInt(unescaped, 10);
    if (Number.isNaN(n)) throw new Error(`Invalid integer value: ${unescaped}`);
    return n;
  }
  if (type === "bool") {
    return unescaped === "t" || unescaped === "true" || unescaped === "1";
  }
  if (type === "date") {
    return Timestamp.fromDate(parseTimestampUtc(unescaped));
  }
  return unescaped;
}

export function parsePublicDump(sqlPath: string) {
  const lines = fs.readFileSync(sqlPath, "utf8").split(/\r?\n/);
  const parsed = new Map<string, Array<{ docId: string; data: Record<string, any> }>>();
  const maxIds = new Map<string, number>();

  for (const table of Object.keys(TABLE_MAP)) {
    parsed.set(table, []);
    maxIds.set(TABLE_MAP[table].collection, 0);
  }

  let activeTable: string | null = null;
  let activeCols: string[] = [];

  for (const line of lines) {
    if (!activeTable) {
      const m = line.match(/^COPY (public\.[^ ]+) \((.+)\) FROM stdin;$/);
      if (m) {
        const tbl = m[1];
        if (tbl in TABLE_MAP) {
          activeTable = tbl;
          activeCols = m[2].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        }
      }
      continue;
    }

    if (line === "\\.") {
      activeTable = null;
      activeCols = [];
      continue;
    }

    const mapping = TABLE_MAP[activeTable];
    const parts = line.split("\t");
    if (parts.length !== activeCols.length) {
      throw new Error(
        `Column count mismatch in ${activeTable}: expected ${activeCols.length}, got ${parts.length}`
      );
    }

    const docData: Record<string, any> = {};
    for (let i = 0; i < activeCols.length; i++) {
      const colName = activeCols[i];
      const def = mapping.columns[colName];
      if (!def) continue;
      docData[def.field] = convertFieldValue(parts[i], def.type);
    }

    if (activeTable === "public.users") {
      if (typeof docData.email === "string") {
        docData.emailLower = docData.email.toLowerCase();
      }
      if (typeof docData.avatarUrl === "string" && Buffer.byteLength(docData.avatarUrl, "utf8") > 900_000) {
        const dataMatch = docData.avatarUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
        if (dataMatch) {
          const ext = dataMatch[1].replace(/[^a-zA-Z0-9]/g, "") || "png";
          const avatarsDir = path.resolve(__dirname, "../uploads/avatars");
          fs.mkdirSync(avatarsDir, { recursive: true });
          const fileName = `user-${docData.id}.${ext}`;
          fs.writeFileSync(path.join(avatarsDir, fileName), Buffer.from(dataMatch[2], "base64"));
          docData.avatarUrl = `/uploads/avatars/${fileName}`;
          console.log(`  Saved oversized avatar for user ${docData.id} to ${docData.avatarUrl}`);
        } else {
          console.warn(`  Cleared oversized avatarUrl (>900KB) for user ${docData.id}`);
          docData.avatarUrl = null;
        }
      }
    }

    const docId = mapping.compositeKey
      ? mapping.compositeKey.map((k) => String(docData[k])).join("_")
      : String(docData.id);

    if (mapping.autoId && typeof docData.id === "number") {
      const curMax = maxIds.get(mapping.collection) ?? 0;
      if (docData.id > curMax) {
        maxIds.set(mapping.collection, docData.id);
      }
    }

    parsed.get(activeTable)!.push({ docId, data: docData });
  }

  return { parsed, maxIds };
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const sqlArgIdx = args.indexOf("--sql");
  const sqlPath =
    sqlArgIdx >= 0 && args[sqlArgIdx + 1]
      ? path.resolve(process.cwd(), args[sqlArgIdx + 1])
      : path.resolve(__dirname, "../../20261208_074839.sql");

  if (!fs.existsSync(sqlPath)) {
    throw new Error(`SQL dump file not found: ${sqlPath}`);
  }

  console.log(`Parsing SQL dump: ${sqlPath}${dryRun ? " [DRY RUN]" : ""}`);
  const { parsed, maxIds } = parsePublicDump(sqlPath);

  let totalDocs = 0;
  for (const [table, rows] of parsed.entries()) {
    const col = TABLE_MAP[table].collection;
    totalDocs += rows.length;
    console.log(`  ${col}: ${rows.length} row(s) (maxId=${maxIds.get(col) ?? 0})`);
  }
  console.log(`Total documents to write: ${totalDocs}`);

  if (dryRun) {
    console.log("Dry run complete. No Firestore writes performed.");
    return;
  }

  const db = getFirestoreDb();
  const BATCH_LIMIT = 450;
  let written = 0;

  for (const [table, rows] of parsed.entries()) {
    if (rows.length === 0) continue;
    const col = TABLE_MAP[table].collection;
    for (let i = 0; i < rows.length; i += BATCH_LIMIT) {
      const batch = db.batch();
      for (const item of rows.slice(i, i + BATCH_LIMIT)) {
        batch.set(db.collection(col).doc(item.docId), item.data);
      }
      await batch.commit();
      written += Math.min(BATCH_LIMIT, rows.length - i);
      process.stdout.write(`\rCommitted ${written} / ${totalDocs} documents...`);
    }
  }
  console.log("");

  // Initialize _counters for all auto-increment collections
  const counterBatch = db.batch();
  for (const mapping of Object.values(TABLE_MAP)) {
    if (!mapping.autoId) continue;
    const maxId = maxIds.get(mapping.collection) ?? 0;
    counterBatch.set(db.collection("_counters").doc(mapping.collection), {
      nextId: maxId + 1,
    });
  }
  await counterBatch.commit();

  console.log("Firestore import complete (all documents and _counters initialized).");
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Import failed:", err);
    process.exit(1);
  });
}
