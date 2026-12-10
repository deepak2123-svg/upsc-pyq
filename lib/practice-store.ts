"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { practiceDurationMinutes, safePracticeReturnPath, type Bookmark, type LocalAttempt, type PracticeSnapshot } from "./practice-types";

interface PracticeDb extends DBSchema {
  attempts: { key: string; value: LocalAttempt; indexes: { "by-updated": string } };
  bookmarks: { key: string; value: Bookmark; indexes: { "by-saved": string } };
}

let dbPromise: Promise<IDBPDatabase<PracticeDb>> | undefined;

function openPracticeDatabase() {
  return new Promise<IDBPDatabase<PracticeDb>>((resolve, reject) => {
    let blocked = false;
    void openDB<PracticeDb>("upscpuraan-pyq", 2, {
      blocked() {
        blocked = true;
        reject(new Error("Close other UPSC Puraan tabs and try again to open practice storage."));
      },
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const attempts = db.createObjectStore("attempts", { keyPath: "id" });
          attempts.createIndex("by-updated", "updatedAt");
          const bookmarks = db.createObjectStore("bookmarks", { keyPath: "questionId" });
          bookmarks.createIndex("by-saved", "savedAt");
        }
      },
    }).then((db) => {
      if (blocked) db.close();
      else resolve(db);
    }, reject);
  });
}

async function database() {
  if (typeof window === "undefined") throw new Error("Local practice storage is available in the browser only.");
  dbPromise ??= openPracticeDatabase().catch((cause: unknown) => {
    dbPromise = undefined;
    throw new Error("This browser could not open practice storage. Allow browser storage, close other UPSC Puraan tabs, and try again.", { cause });
  });
  return dbPromise;
}

export async function createLocalAttempt(snapshot: PracticeSnapshot, returnPath?: string) {
  const now = new Date().toISOString();
  const duration = practiceDurationMinutes(snapshot.recipe);
  const attempt: LocalAttempt = {
    id: snapshot.id,
    snapshot,
    status: "in_progress",
    currentIndex: 0,
    answers: {},
    feedback: {},
    elapsedSeconds: 0,
    startedAt: now,
    updatedAt: now,
    timingMode: "wall_clock",
    returnPath: safePracticeReturnPath(returnPath ?? (typeof window !== "undefined" ? window.location.pathname : "/")),
    ...(duration !== null ? { deadlineAt: new Date(Date.parse(now) + duration * 60_000).toISOString() } : {}),
  };
  await (await database()).put("attempts", attempt);
  return attempt;
}

export async function putAttempt(attempt: LocalAttempt) {
  const saved = { ...attempt, updatedAt: new Date().toISOString() };
  await (await database()).put("attempts", saved);
}

export async function getAttempt(id: string) { return (await database()).get("attempts", id); }
export async function listAttempts() { return (await database()).getAllFromIndex("attempts", "by-updated").then((items) => items.reverse()); }
export async function deleteAttempt(id: string) { await (await database()).delete("attempts", id); }
export async function listBookmarks() { return (await database()).getAllFromIndex("bookmarks", "by-saved").then((items) => items.reverse()); }
export async function getBookmark(id: string) { return (await database()).get("bookmarks", id); }
export async function saveBookmark(bookmark: Bookmark) { await (await database()).put("bookmarks", bookmark); }
export async function deleteBookmark(id: string) { await (await database()).delete("bookmarks", id); }

export async function clearPracticeData() {
  const db = await database();
  await Promise.all([db.clear("attempts"), db.clear("bookmarks")]);
}

export async function exportPracticeData() {
  return JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), attempts: await listAttempts(), bookmarks: await listBookmarks() }, null, 2);
}
