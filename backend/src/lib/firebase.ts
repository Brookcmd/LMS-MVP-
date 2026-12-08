import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { initializeApp, getApps, cert, type ServiceAccount } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

let cachedDb: Firestore | null = null;
let testDbOverride: Firestore | null = null;

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    return JSON.parse(rawJson) as ServiceAccount;
  }

  const base64Json = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();
  if (base64Json) {
    const decoded = Buffer.from(base64Json, "base64").toString("utf8");
    return JSON.parse(decoded) as ServiceAccount;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      clientEmail,
      privateKey,
    };
  }

  const credPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (credPath) {
    const candidates = path.isAbsolute(credPath)
      ? [credPath]
      : [path.resolve(process.cwd(), credPath), path.resolve(__dirname, "..", "..", credPath)];
    const resolved = candidates.find((p) => fs.existsSync(p));
    if (!resolved) {
      throw new Error(`Firebase service account file not found at: ${candidates[0]}`);
    }
    return JSON.parse(fs.readFileSync(resolved, "utf8")) as ServiceAccount;
  }

  return null;
}

/**
 * Returns true if Firebase Admin credentials are configured in the environment.
 */
export function isFirebaseConfigured(): boolean {
  if (testDbOverride) return true;
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
      process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim() ||
      (process.env.FIREBASE_PROJECT_ID?.trim() &&
        process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
        process.env.FIREBASE_PRIVATE_KEY?.trim()) ||
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()
  );
}

/**
 * Returns the initialized Firestore instance (or the injected test instance).
 */
export function getFirestoreDb(): Firestore {
  if (testDbOverride) {
    return testDbOverride;
  }
  if (cachedDb) {
    return cachedDb;
  }

  if (getApps().length === 0) {
    const serviceAccount = parseServiceAccountFromEnv();
    if (!serviceAccount) {
      throw new Error(
        "Firebase credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON, " +
          "FIREBASE_SERVICE_ACCOUNT_BASE64, FIREBASE_SERVICE_ACCOUNT_PATH, or " +
          "FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY in backend/.env."
      );
    }

    initializeApp({
      credential: cert(serviceAccount),
      projectId:
        (serviceAccount as { project_id?: string }).project_id ||
        serviceAccount.projectId ||
        process.env.FIREBASE_PROJECT_ID,
    });
  }

  const db = getFirestore();
  db.settings({ ignoreUndefinedProperties: true });
  cachedDb = db;
  return db;
}

/**
 * Test hook to inject an in-memory or emulator Firestore implementation.
 */
export function __setFirestoreForTesting(db: Firestore | null): void {
  testDbOverride = db;
  if (!db) {
    cachedDb = null;
  }
}
