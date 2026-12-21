// Every chrome.storage.local key the extension uses. Names are kept from earlier
// versions so upgrading students keep their data.

export const KEYS = Object.freeze({
  courses: "courses",                     // merged catalog that content scripts read
  catalogDiagnostics: "catalogDiagnostics",
  userCourses: "userCourses",             // courses added or edited on this device
  remoteCourses: "remoteCourses",         // last applied shared catalog from GitHub
  trash: "softDeletedCourses",            // codes in Trash
  deleted: "hardDeletedCourses",          // codes deleted permanently
  lastSyncedAt: "lastSyncedAt",
  lastSyncResult: "lastSyncResult",
  mode: "mode",                           // "highlight" | "tooltip" | "inline"
  allowedSites: "allowedSites",
  showExamInfo: "showExamInfo",
  showPrerequisites: "showPrerequisites",
  showSectionClassroom: "showSectionClassroom",
  theme: "themePreference",               // "system" | "light" | "dark"
  enrolledCourses: "enrolledCourses",
  classrooms: "classrooms",               // { code: { room, section } }
  welcomeDismissed: "welcomeDismissed",
  examSlotTimes: "examSlotTimes",
  myProgram: "myProgram"
});

// Older names, moved into the current keys by the background worker.
export const LEGACY_KEYS = Object.freeze({ hiddenCourses: KEYS.trash, permanentlyDeletedCourses: KEYS.deleted });

export const DISPLAY_MODES = ["highlight", "tooltip", "inline"];

export const MESSAGES = Object.freeze({
  addCourses: "ADD_COURSES",
  editCourse: "EDIT_COURSE",
  updateTrash: "UPDATE_TRASH",
  resetCatalog: "RESET_CATALOG",
  updatePlan: "UPDATE_COURSE_PLAN",
  dismissSyncResult: "DISMISS_SYNC_RESULT",
  checkForUpdates: "SYNC_COURSES",
  applyUpdate: "APPLY_CATALOG_UPDATE",
  enableTab: "ENABLE_TAB"
});
