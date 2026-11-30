import path from "path";
import fs from "fs";
import ExcelJS from "exceljs";
import bcrypt from "bcrypt";
import { prisma } from "../src/lib/prisma";

const SCHOOL_ID = 254;
const SCHOOL_NAME = "Sheba Academy";
const STUDENT_DETAILS_DIR = path.resolve(__dirname, "../../student_details");
const ROOT_DIR = path.resolve(__dirname, "../../");

interface TeacherCred {
  role: "teacher";
  name: string;
  email: string;
  password: string;
  homeroomClasses: string[];
}

interface StudentCred {
  role: "student";
  name: string;
  className: string;
  email: string;
  password: string;
}

interface ParsedClass {
  name: string;
  grade: number;
  section: string;
  homeroomTeacher: string | null;
  assignments: Array<{ subject: string; teacher: string }>;
}

interface RawStudent {
  name: string;
  className: string;
}

function cleanText(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    const obj = val as Record<string, any>;
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((t: any) => t.text ?? "").join("").trim();
    }
    if (obj.result !== undefined && obj.result !== null) return String(obj.result).trim();
    if (obj.text !== undefined && obj.text !== null) return String(obj.text).trim();
    return "";
  }
  return String(val).trim();
}

function normalizeName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

function normalizeTeacherAlias(name: string): string {
  const n = normalizeName(name);
  const lower = n.toLowerCase();
  if (lower === "hailemariam g/hiwot") return "H/mariam G/hiwot";
  if (lower === "natnaeal efrata") return "Natnael Efrata";
  if (lower === "neguse w/tekle") return "Nigus W/tekle";
  return n;
}

function normalizeSubject(subject: string): string {
  const s = normalizeName(subject);
  if (/^mathamatics$/i.test(s)) return "Mathematics";
  if (/^env'?t(?:al)?\s*science$/i.test(s)) return "Environmental Science";
  if (/^moral$/i.test(s)) return "Moral Education";
  if (/^pyhsics$/i.test(s)) return "Physics";
  if (/^chemistery$/i.test(s)) return "Chemistry";
  if (/^s\/?science$/i.test(s)) return "Social Science";
  if (/^acconting\s+and\s+finance$/i.test(s)) return "Accounting and Finance";
  if (/^accounting\s+and\s+finance$/i.test(s)) return "Accounting and Finance";
  if (/^geography$/i.test(s)) return "Geography";
  return s;
}

function generatePassword(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const baseName = (parts[0] || "User").replace(/[^a-zA-Z]/g, "") || "User";
  const capitalBase = baseName.charAt(0).toUpperCase() + baseName.slice(1).toLowerCase();

  const chars = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  let rand = "";
  for (let i = 0; i < 4; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${capitalBase}@${rand}`;
}

function generateEmail(fullName: string, domain: string, existingEmails: Set<string>): string {
  const parts = fullName
    .toLowerCase()
    .replace(/[\/\\]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const base = parts.length >= 2 ? `${parts[0]}.${parts[parts.length - 1]}` : (parts[0] || "user");
  let email = `${base}@${domain}`;
  let counter = 2;
  while (existingEmails.has(email)) {
    email = `${base}${counter}@${domain}`;
    counter++;
  }
  existingEmails.add(email);
  return email;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function loadExistingCsvCredentials(csvPath: string): {
  teachers: TeacherCred[];
  students: StudentCred[];
} {
  const teachers: TeacherCred[] = [];
  const students: StudentCred[] = [];
  if (!fs.existsSync(csvPath)) return { teachers, students };

  const lines = fs.readFileSync(csvPath, "utf-8").split(/\r?\n/).filter((l) => l.trim().length > 0);
  for (let i = 1; i < lines.length; i++) {
    const [roleRaw, nameRaw, classRaw, emailRaw, passwordRaw, homeroomRaw] = parseCsvLine(lines[i]);
    const role = (roleRaw || "").trim().toLowerCase();
    const name = normalizeName(nameRaw || "");
    const className = normalizeName(classRaw || "");
    const email = (emailRaw || "").trim().toLowerCase();
    const password = (passwordRaw || "").trim();
    const homeroomClasses = (homeroomRaw || "")
      .split(",")
      .map((s) => normalizeName(s))
      .filter(Boolean);

    if (!name || !email || !password) continue;
    if (role === "teacher") {
      teachers.push({ role: "teacher", name, email, password, homeroomClasses });
    } else if (role === "student") {
      if (name.toLowerCase().includes("homeroom teacher name")) continue;
      students.push({ role: "student", name, className, email, password });
    }
  }
  return { teachers, students };
}

async function parseTeacherWorkbook(
  fileName: string,
  sheetKeys: string[],
  parsedClassesMap: Map<string, ParsedClass>,
  teacherNamesSet: Set<string>,
  subjectNamesSet: Set<string>,
  aliasTeacherNames: boolean
) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path.join(STUDENT_DETAILS_DIR, fileName));

  for (const sheetKey of sheetKeys) {
    const sheet = wb.getWorksheet(sheetKey);
    if (!sheet) continue;
    const gradeMatch = sheetKey.match(/\d+/);
    if (!gradeMatch) continue;
    const gradeStr = gradeMatch[0];

    for (let r = 1; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      for (const [c1, c2, c3] of [
        [1, 2, 3],
        [5, 6, 7],
      ]) {
        const v1 = cleanText(row.getCell(c1).value);
        const v2 = cleanText(row.getCell(c2).value);
        const v3 = cleanText(row.getCell(c3).value);

        if ((v1 === gradeStr || v2 === gradeStr) && /^[A-Z]$/.test(v3)) {
          const clsName = `Grade ${gradeStr}${v3}`;
          if (parsedClassesMap.has(clsName)) continue;

          const clsObj: ParsedClass = {
            name: clsName,
            grade: parseInt(gradeStr, 10),
            section: v3,
            homeroomTeacher: null,
            assignments: [],
          };

          for (let subR = r + 1; subR <= Math.min(r + 25, sheet.rowCount); subR++) {
            const sRow = sheet.getRow(subR);
            const s1 = cleanText(sRow.getCell(c1).value);
            const subj = cleanText(sRow.getCell(c2).value);
            const teach = cleanText(sRow.getCell(c3).value);
            const fullText = `${s1} ${subj} ${teach}`.trim();

            if (fullText.toLowerCase().includes("home room teacher")) {
              const m = fullText.match(/home room teacher\s*[:_\-]+\s*(.+)/i);
              if (m && m[1]) {
                const rawHr = normalizeName(m[1].split(/home room teacher/i)[0]);
                const hr = aliasTeacherNames ? normalizeTeacherAlias(rawHr) : rawHr;
                if (hr) {
                  clsObj.homeroomTeacher = hr;
                  teacherNamesSet.add(hr);
                }
              }
              break;
            }

            if (subj && teach && subj !== "Subject" && !teach.toLowerCase().includes("teacher's name") && isNaN(Number(subj))) {
              const cleanSubj = normalizeSubject(subj);
              const cleanTeach = aliasTeacherNames ? normalizeTeacherAlias(teach) : normalizeName(teach);
              clsObj.assignments.push({ subject: cleanSubj, teacher: cleanTeach });
              subjectNamesSet.add(cleanSubj);
              teacherNamesSet.add(cleanTeach);
            }
          }

          parsedClassesMap.set(clsName, clsObj);
        }
      }
    }
  }
}

async function parseCycle1Students(rawStudents: RawStudent[]) {
  // G-1 & G-2
  for (const [file, grade] of [
    ["G-1.xlsx", "1"],
    ["G-2.xlsx", "2"],
  ] as const) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(STUDENT_DETAILS_DIR, file));
    const sheet = wb.getWorksheet("Sheet1");
    if (!sheet) continue;

    const sections: Array<{ name: string; col: number }> = [];
    sheet.getRow(1).eachCell((c, col) => {
      const t = cleanText(c.value);
      const m = t.match(new RegExp(`Grade\\s*${grade}([A-Z])`, "i"));
      if (m && !sections.find((s) => s.name === `Grade ${grade}${m[1].toUpperCase()}`)) {
        sections.push({ name: `Grade ${grade}${m[1].toUpperCase()}`, col });
      }
    });

    for (const s of sections) {
      let nameCol = s.col + 1;
      for (let c = s.col; c <= s.col + 3; c++) {
        if (cleanText(sheet.getRow(2).getCell(c).value).toLowerCase() === "name") {
          nameCol = c;
          break;
        }
      }
      for (let r = 3; r <= sheet.rowCount; r++) {
        const name = cleanText(sheet.getRow(r).getCell(nameCol).value);
        if (
          name &&
          isNaN(Number(name)) &&
          !name.toLowerCase().includes("homeroom") &&
          !name.toLowerCase().includes("student's")
        ) {
          rawStudents.push({ name: normalizeName(name), className: s.name });
        }
      }
    }
  }

  // G-3 & G-4
  for (const [file, grade] of [
    ["G-3.xlsx", "3"],
    ["G-4.xlsx", "4"],
  ] as const) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(STUDENT_DETAILS_DIR, file));
    const sheet = wb.getWorksheet("Sheet1");
    if (!sheet) continue;

    const sections: Array<{ name: string; col: number }> = [];
    sheet.getRow(2).eachCell((c, col) => {
      const t = cleanText(c.value);
      const m = t.match(new RegExp(`${grade}\\s*[-]?\\s*([A-Z])`, "i"));
      if (m && !sections.find((s) => s.name === `Grade ${grade}${m[1].toUpperCase()}`)) {
        sections.push({ name: `Grade ${grade}${m[1].toUpperCase()}`, col });
      }
    });

    for (const s of sections) {
      let nameCol = s.col;
      for (let c = s.col - 1; c <= s.col + 2; c++) {
        if (cleanText(sheet.getRow(3).getCell(c).value).toLowerCase().includes("name")) {
          nameCol = c;
          break;
        }
      }
      for (let r = 4; r <= sheet.rowCount; r++) {
        const name = cleanText(sheet.getRow(r).getCell(nameCol).value);
        if (
          name &&
          isNaN(Number(name)) &&
          !name.toLowerCase().includes("homeroom") &&
          !name.toLowerCase().includes("student's")
        ) {
          rawStudents.push({ name: normalizeName(name), className: s.name });
        }
      }
    }
  }
}

async function parseCycle2Students(rawStudents: RawStudent[]) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path.join(STUDENT_DETAILS_DIR, "2019 2nd cycle sections.xlsx"));

  const seenPerClass = new Map<string, Set<string>>();

  for (const ws of wb.worksheets) {
    if (ws.name === "New registered") continue;

    let headerRow = 3;
    for (let r = 1; r <= 6; r++) {
      if (cleanText(ws.getRow(r).getCell(2).value).toLowerCase().includes("names of student")) {
        headerRow = r;
        break;
      }
    }

    for (const nameCol of [2, 7]) {
      const secHeader = cleanText(ws.getRow(1).getCell(nameCol).value);
      const m = secHeader.match(/([5-8][A-Z])/i);
      if (!m) continue;
      const className = `Grade ${m[1].toUpperCase()}`;

      for (let r = headerRow + 1; r <= ws.rowCount; r++) {
        const name = normalizeName(cleanText(ws.getRow(r).getCell(nameCol).value));
        if (
          name &&
          isNaN(Number(name)) &&
          !name.toLowerCase().includes("names of student") &&
          !name.toLowerCase().includes("homeroom")
        ) {
          rawStudents.push({ name, className });
          if (!seenPerClass.has(className)) seenPerClass.set(className, new Set());
          seenPerClass.get(className)!.add(name.toLowerCase());
        }
      }
    }
  }

  // Also include any student on "New registered" not already listed in their section sheet
  const newRegSheet = wb.getWorksheet("New registered");
  if (newRegSheet) {
    const allSeenLower = new Set<string>();
    for (const set of seenPerClass.values()) {
      for (const n of set) allSeenLower.add(n);
    }
    for (let r = 4; r <= newRegSheet.rowCount; r++) {
      const name = normalizeName(cleanText(newRegSheet.getRow(r).getCell(2).value));
      const sec = normalizeName(cleanText(newRegSheet.getRow(r).getCell(4).value)).toUpperCase();
      const m = sec.match(/^([5-8][A-Z])$/);
      if (name && isNaN(Number(name)) && m && !allSeenLower.has(name.toLowerCase())) {
        const className = `Grade ${m[1]}`;
        rawStudents.push({ name, className });
        allSeenLower.add(name.toLowerCase());
      }
    }
  }
}

async function parseCycle3Students(rawStudents: RawStudent[]) {
  for (const gf of ["Grade 9 New.xlsx", "Grade 10 New.xlsx", "Grade 11 New.xlsx", "Grade 12 New.xlsx"]) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(STUDENT_DETAILS_DIR, gf));

    wb.eachSheet((sheet) => {
      const match = sheet.name.match(/(\d+)\s*[-]?\s*([A-Za-z])/i);
      if (!match) return;
      const targetClassName = `Grade ${match[1]}${match[2].toUpperCase()}`;

      for (let r = 3; r <= sheet.rowCount; r++) {
        const name = normalizeName(cleanText(sheet.getRow(r).getCell(2).value));
        if (name && isNaN(Number(name)) && !name.toLowerCase().includes("homeroom")) {
          rawStudents.push({ name, className: targetClassName });
        }
      }
    });
  }
}

async function hashBatch(passwords: string[]): Promise<string[]> {
  const BATCH_SIZE = 50;
  const hashes: string[] = [];
  for (let i = 0; i < passwords.length; i += BATCH_SIZE) {
    const chunk = passwords.slice(i, i + BATCH_SIZE);
    const chunkHashes = await Promise.all(chunk.map((p) => bcrypt.hash(p, 10)));
    hashes.push(...chunkHashes);
  }
  return hashes;
}

function csvEscape(val: string): string {
  if (val.includes('"') || val.includes(",")) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return `"${val}"`;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  console.log(`=== Unified Import (Cycle 1 + Cycle 2 + Cycle 3)${dryRun ? " [DRY RUN]" : ""} ===`);

  const csvPath = path.join(ROOT_DIR, "accounts_credentials.csv");
  const jsonPath = path.join(ROOT_DIR, "accounts_credentials.json");

  // 1. Load existing credentials from accounts_credentials.csv
  const existingCsv = loadExistingCsvCredentials(csvPath);
  const usedEmails = new Set<string>(["admin@testschool.com"]);
  const existingTeachersByName = new Map<string, TeacherCred>();
  const existingTeachersByLower = new Map<string, TeacherCred>();
  for (const t of existingCsv.teachers) {
    usedEmails.add(t.email.toLowerCase());
    existingTeachersByName.set(t.name, t);
    existingTeachersByLower.set(t.name.toLowerCase(), t);
  }

  // Queue per (className::name) so duplicate names in the same class keep distinct accounts
  const existingStudentQueues = new Map<string, StudentCred[]>();
  for (const s of existingCsv.students) {
    usedEmails.add(s.email.toLowerCase());
    const key = `${s.className}::${s.name.toLowerCase()}`;
    if (!existingStudentQueues.has(key)) existingStudentQueues.set(key, []);
    existingStudentQueues.get(key)!.push(s);
  }

  console.log(
    `Loaded existing CSV credentials: ${existingCsv.teachers.length} teachers, ${existingCsv.students.length} students.`
  );

  // 2. Parse all classes, teachers, subjects across Cycles 1, 2, 3
  const parsedClassesMap = new Map<string, ParsedClass>();
  const teacherNamesSet = new Set<string>();
  const subjectNamesSet = new Set<string>();

  await parseTeacherWorkbook(
    "1 cycle Teachers name and subject.xlsx",
    ["1", "2", "3", "4"],
    parsedClassesMap,
    teacherNamesSet,
    subjectNamesSet,
    false
  );
  if (!parsedClassesMap.has("Grade 4H")) {
    parsedClassesMap.set("Grade 4H", {
      name: "Grade 4H",
      grade: 4,
      section: "H",
      homeroomTeacher: null,
      assignments: [],
    });
  }

  await parseTeacherWorkbook(
    "2 Cycle Teachers name and subject.xlsx",
    ["Grade 5", "Grade 6", "Grade 7", "Grade 8"],
    parsedClassesMap,
    teacherNamesSet,
    subjectNamesSet,
    true
  );

  await parseTeacherWorkbook(
    "3 cycle Teachers name and Subject.xlsx",
    ["9", "10", "11", "12"],
    parsedClassesMap,
    teacherNamesSet,
    subjectNamesSet,
    false
  );

  // Preserve any existing teachers from CSV (e.g., if a teacher was in CSV but not matched cleanly)
  for (const t of existingCsv.teachers) {
    teacherNamesSet.add(t.name);
  }

  // 3. Reconcile Teacher Credentials
  const teacherCreds: TeacherCred[] = [];
  const teacherCredByName = new Map<string, TeacherCred>();
  let reusedTeachers = 0;
  let createdTeachers = 0;

  // Keep existing CSV teachers first in order, updating homeroomClasses from spreadsheets
  for (const t of existingCsv.teachers) {
    const cred: TeacherCred = {
      role: "teacher",
      name: t.name,
      email: t.email,
      password: t.password,
      homeroomClasses: [],
    };
    teacherCreds.push(cred);
    teacherCredByName.set(t.name, cred);
    reusedTeachers++;
  }

  for (const tName of teacherNamesSet) {
    if (teacherCredByName.has(tName)) continue;
    const matched = existingTeachersByLower.get(tName.toLowerCase());
    if (matched) {
      teacherCredByName.set(tName, teacherCredByName.get(matched.name)!);
      continue;
    }
    const email = generateEmail(tName, "sheba.edu", usedEmails);
    const password = generatePassword(tName);
    const cred: TeacherCred = {
      role: "teacher",
      name: tName,
      email,
      password,
      homeroomClasses: [],
    };
    teacherCreds.push(cred);
    teacherCredByName.set(tName, cred);
    createdTeachers++;
  }

  // Populate homeroomClasses from parsed classes
  for (const cls of parsedClassesMap.values()) {
    if (cls.homeroomTeacher) {
      const cred = teacherCredByName.get(cls.homeroomTeacher);
      if (cred && !cred.homeroomClasses.includes(cls.name)) {
        cred.homeroomClasses.push(cls.name);
      }
    }
  }
  // Ensure existing CSV homeroom classes are preserved if class exists
  for (const t of existingCsv.teachers) {
    const cred = teacherCredByName.get(t.name);
    if (cred) {
      for (const hr of t.homeroomClasses) {
        if (!cred.homeroomClasses.includes(hr)) cred.homeroomClasses.push(hr);
      }
    }
  }

  // 4. Parse all students across Cycles 1, 2, 3
  const rawStudents: RawStudent[] = [];
  await parseCycle1Students(rawStudents);
  await parseCycle2Students(rawStudents);
  await parseCycle3Students(rawStudents);

  // Reconcile Student Credentials (reuse existing CSV email+password first)
  const studentCreds: StudentCred[] = [];
  let reusedStudents = 0;
  let createdStudents = 0;
  const newlyCreatedSamples: StudentCred[] = [];

  for (const st of rawStudents) {
    const qKey = `${st.className}::${st.name.toLowerCase()}`;
    const queue = existingStudentQueues.get(qKey);
    if (queue && queue.length > 0) {
      const existing = queue.shift()!;
      studentCreds.push({
        role: "student",
        name: existing.name,
        className: existing.className,
        email: existing.email,
        password: existing.password,
      });
      reusedStudents++;
    } else {
      const email = generateEmail(st.name, "student.sheba.edu", usedEmails);
      const password = generatePassword(st.name);
      const cred: StudentCred = {
        role: "student",
        name: st.name,
        className: st.className,
        email,
        password,
      };
      studentCreds.push(cred);
      createdStudents++;
      if (newlyCreatedSamples.length < 10) newlyCreatedSamples.push(cred);
    }
  }

  // Any leftover existing CSV students not matched by exact name (report & keep)
  let leftoverCsvStudents = 0;
  for (const q of existingStudentQueues.values()) {
    for (const s of q) {
      studentCreds.push(s);
      leftoverCsvStudents++;
    }
  }

  console.log("\n=== PARSE & RECONCILE SUMMARY ===");
  console.log(`Classes: ${parsedClassesMap.size}`);
  console.log(`Subjects: ${subjectNamesSet.size} -> ${[...subjectNamesSet].sort().join(", ")}`);
  console.log(`Teachers: ${teacherCreds.length} (reused from CSV: ${reusedTeachers}, new: ${createdTeachers})`);
  console.log(
    `Students: ${studentCreds.length} (reused from CSV: ${reusedStudents}, new: ${createdStudents}, leftover CSV: ${leftoverCsvStudents})`
  );

  const missingClassRefs = studentCreds.filter((s) => !parsedClassesMap.has(s.className));
  if (missingClassRefs.length > 0) {
    console.warn(`Warning: ${missingClassRefs.length} students reference unknown classes:`, missingClassRefs.slice(0, 5));
  }

  if (dryRun) {
    console.log("\nSample new teachers:", teacherCreds.slice(reusedTeachers, reusedTeachers + 5));
    console.log("Sample new students:", newlyCreatedSamples.slice(0, 5));
    return;
  }

  // 5. Database Upserts / Inserts
  console.log("\nUpserting School ID 254 and Admin user...");
  await prisma.school.upsert({
    where: { id: SCHOOL_ID },
    update: { name: SCHOOL_NAME },
    create: { id: SCHOOL_ID, name: SCHOOL_NAME },
  });
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('schools', 'id'), GREATEST((SELECT COALESCE(MAX(id), 0) FROM schools), ${SCHOOL_ID}));`
  );

  const adminHash = await bcrypt.hash("Admin@123", 10);
  await prisma.user.upsert({
    where: { email_schoolId: { email: "admin@testschool.com", schoolId: SCHOOL_ID } },
    update: { name: "Admin User", role: "admin", passwordHash: adminHash },
    create: {
      schoolId: SCHOOL_ID,
      name: "Admin User",
      email: "admin@testschool.com",
      role: "admin",
      passwordHash: adminHash,
      phone: null,
    },
  });

  // Subjects
  console.log("Upserting subjects...");
  const existingDbSubjects = await prisma.subject.findMany({ where: { schoolId: SCHOOL_ID } });
  const existingSubjSet = new Set(existingDbSubjects.map((s) => s.name));
  const newSubjects = [...subjectNamesSet].filter((s) => !existingSubjSet.has(s));
  if (newSubjects.length > 0) {
    await prisma.subject.createMany({
      data: newSubjects.map((name) => ({ schoolId: SCHOOL_ID, name })),
      skipDuplicates: true,
    });
  }
  const allDbSubjects = await prisma.subject.findMany({ where: { schoolId: SCHOOL_ID } });
  const subjectDbMap = new Map(allDbSubjects.map((s) => [s.name, s.id]));

  // Teachers (hash passwords & insert missing)
  console.log(`Hashing ${teacherCreds.length} teacher passwords...`);
  const teacherHashes = await hashBatch(teacherCreds.map((t) => t.password));
  const existingDbUsers = await prisma.user.findMany({
    where: { schoolId: SCHOOL_ID },
    select: { id: true, email: true },
  });
  const dbUserIdByEmail = new Map(existingDbUsers.map((u) => [u.email.toLowerCase(), u.id]));

  const teachersToCreate = teacherCreds
    .map((t, idx) => ({ t, hash: teacherHashes[idx] }))
    .filter(({ t }) => !dbUserIdByEmail.has(t.email.toLowerCase()));

  if (teachersToCreate.length > 0) {
    await prisma.user.createMany({
      data: teachersToCreate.map(({ t, hash }) => ({
        schoolId: SCHOOL_ID,
        name: t.name,
        email: t.email,
        role: "teacher",
        passwordHash: hash,
      })),
      skipDuplicates: true,
    });
  }

  const refreshedTeachers = await prisma.user.findMany({
    where: { schoolId: SCHOOL_ID, role: "teacher" },
    select: { id: true, email: true },
  });
  for (const u of refreshedTeachers) dbUserIdByEmail.set(u.email.toLowerCase(), u.id);

  const teacherDbMap = new Map<string, number>();
  for (const [name, cred] of teacherCredByName.entries()) {
    const id = dbUserIdByEmail.get(cred.email.toLowerCase());
    if (id) teacherDbMap.set(name, id);
  }

  // Classes
  console.log("Creating/updating classes...");
  const existingDbClasses = await prisma.class.findMany({ where: { schoolId: SCHOOL_ID } });
  const classDbMap = new Map(existingDbClasses.map((c) => [c.name, c.id]));

  const classesToCreate = [...parsedClassesMap.values()].filter((c) => !classDbMap.has(c.name));
  if (classesToCreate.length > 0) {
    await prisma.class.createMany({
      data: classesToCreate.map((c) => ({
        schoolId: SCHOOL_ID,
        name: c.name,
        homeroomTeacherId: c.homeroomTeacher ? teacherDbMap.get(c.homeroomTeacher) ?? null : null,
      })),
    });
  }
  const allDbClasses = await prisma.class.findMany({ where: { schoolId: SCHOOL_ID } });
  for (const c of allDbClasses) classDbMap.set(c.name, c.id);

  // Update homeroomTeacherId on existing classes if needed
  for (const c of parsedClassesMap.values()) {
    const clsId = classDbMap.get(c.name);
    const hrId = c.homeroomTeacher ? teacherDbMap.get(c.homeroomTeacher) ?? null : null;
    if (clsId && hrId) {
      await prisma.class.update({ where: { id: clsId }, data: { homeroomTeacherId: hrId } });
    }
  }

  // ClassTeachers & TeachingAssignments
  console.log("Creating class_teachers and teaching_assignments...");
  const classTeacherRows: Array<{ classId: number; teacherId: number }> = [];
  const assignmentRows: Array<{ classId: number; teacherId: number; subjectId: number }> = [];

  for (const c of parsedClassesMap.values()) {
    const classId = classDbMap.get(c.name);
    if (!classId) continue;
    if (c.homeroomTeacher) {
      const hrId = teacherDbMap.get(c.homeroomTeacher);
      if (hrId) classTeacherRows.push({ classId, teacherId: hrId });
    }
    for (const a of c.assignments) {
      const teacherId = teacherDbMap.get(a.teacher);
      const subjectId = subjectDbMap.get(a.subject);
      if (teacherId && subjectId) {
        classTeacherRows.push({ classId, teacherId });
        assignmentRows.push({ classId, teacherId, subjectId });
      }
    }
  }

  await prisma.classTeacher.createMany({ data: classTeacherRows, skipDuplicates: true });
  await prisma.teachingAssignment.createMany({ data: assignmentRows, skipDuplicates: true });

  // Students (Users + Student profiles)
  console.log(`Hashing ${studentCreds.length} student passwords...`);
  const studentHashes = await hashBatch(studentCreds.map((s) => s.password));

  const studentsToCreateUsers = studentCreds
    .map((s, idx) => ({ s, hash: studentHashes[idx] }))
    .filter(({ s }) => !dbUserIdByEmail.has(s.email.toLowerCase()));

  const CHUNK = 500;
  for (let i = 0; i < studentsToCreateUsers.length; i += CHUNK) {
    const batch = studentsToCreateUsers.slice(i, i + CHUNK);
    await prisma.user.createMany({
      data: batch.map(({ s, hash }) => ({
        schoolId: SCHOOL_ID,
        name: s.name,
        email: s.email,
        role: "student",
        passwordHash: hash,
      })),
      skipDuplicates: true,
    });
  }

  const allStudentUsers = await prisma.user.findMany({
    where: { schoolId: SCHOOL_ID, role: "student" },
    select: { id: true, email: true },
  });
  for (const u of allStudentUsers) dbUserIdByEmail.set(u.email.toLowerCase(), u.id);

  const existingDbStudents = await prisma.student.findMany({
    where: { schoolId: SCHOOL_ID },
    select: { userId: true },
  });
  const existingStudentUserIds = new Set(
    existingDbStudents.map((s) => s.userId).filter((id): id is number => id !== null)
  );

  const studentProfileRows: Array<{
    schoolId: number;
    classId: number;
    name: string;
    userId: number;
  }> = [];

  for (const s of studentCreds) {
    const userId = dbUserIdByEmail.get(s.email.toLowerCase());
    const classId = classDbMap.get(s.className);
    if (!userId || !classId) continue;
    if (!existingStudentUserIds.has(userId)) {
      studentProfileRows.push({
        schoolId: SCHOOL_ID,
        classId,
        name: s.name,
        userId,
      });
      existingStudentUserIds.add(userId);
    }
  }

  for (let i = 0; i < studentProfileRows.length; i += CHUNK) {
    await prisma.student.createMany({
      data: studentProfileRows.slice(i, i + CHUNK),
      skipDuplicates: true,
    });
  }

  // 6. Write updated accounts_credentials.csv & accounts_credentials.json
  const csvRows: string[] = ["Role,Name,Class,Email,Password,HomeroomFor"];
  for (const t of teacherCreds) {
    const hr = t.homeroomClasses.length > 0 ? csvEscape(t.homeroomClasses.join(", ")) : "";
    csvRows.push(`Teacher,${csvEscape(t.name)},"",${t.email},${t.password},${hr}`);
  }
  for (const s of studentCreds) {
    csvRows.push(`Student,${csvEscape(s.name)},${csvEscape(s.className)},${s.email},${s.password},""`);
  }
  fs.writeFileSync(csvPath, csvRows.join("\n") + "\n");

  fs.writeFileSync(
    jsonPath,
    JSON.stringify(
      {
        school: `${SCHOOL_NAME} (ID: ${SCHOOL_ID})`,
        lastUpdated: new Date().toISOString(),
        totalAccounts: teacherCreds.length + studentCreds.length,
        teacherCount: teacherCreds.length,
        studentCount: studentCreds.length,
        teachers: teacherCreds,
        students: studentCreds,
      },
      null,
      2
    )
  );

  console.log("\n=== IMPORT COMPLETE ===");
  console.log(`Updated ${csvPath} and ${jsonPath}`);
}

main()
  .catch((err) => {
    console.error("Import failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
