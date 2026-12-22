// Moves v2.2.0 data into the v3 storage keys, once. Delete this file in v3.1.0.
import { isCourseCode, uniqueCodes } from "../shared/catalog.js";
import { addRecords, cleanRecords } from "../shared/course-records.js";
import { cleanProfile } from "../shared/programs.js";
import { KEYS } from "../shared/storage.js";

const OLD_KEYS = ["enrolledCourses", "classrooms", "myProgram", "lastSyncedAt", "lastSyncResult"];
const DROPPED_KEY = "examSlotTimes"; // exam slot times are no longer a setting

/** Returns true when old data was found. Safe to call again if an earlier run was interrupted. */
export async function migrate(storage) {
  const stored = await storage.get([...OLD_KEYS, DROPPED_KEY, KEYS.migratedFrom]);
  if (stored[DROPPED_KEY] !== undefined) await storage.remove(DROPPED_KEY);
  if (!OLD_KEYS.some(key => stored[key] !== undefined)) return false;
  if (!stored[KEYS.migratedFrom]) {
    const entries = uniqueCodes(stored.enrolledCourses).filter(isCourseCode).map((code, index) => {
      const { section, room } = stored.classrooms?.[code] ?? {};
      // v2 saved one room per course and no class days.
      return { code, index, record: { section, meetings: [{ room }] } };
    });
    await storage.set({
      [KEYS.migratedFrom]: "2.2.0",
      [KEYS.courseRecords]: addRecords(cleanRecords(), entries),
      [KEYS.studentProfile]: cleanProfile({ program: stored.myProgram })
    });
  }
  await storage.remove(OLD_KEYS);
  return true;
}
