// Every chrome.storage.local key the extension uses.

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
  courseRecords: "courseRecords",         // My courses, see course-records.js
  studentProfile: "studentProfile",       // { program, batch }
  welcomeDismissed: "welcomeDismissed",
  examSlotTimes: "examSlotTimes",
  migratedFrom: "migratedFrom"            // set by migrate.js
});

export const DISPLAY_MODES = ["highlight", "tooltip", "inline"];

export const MESSAGES = Object.freeze({
  addCourses: "ADD_COURSES",
  editCourse: "EDIT_COURSE",
  updateTrash: "UPDATE_TRASH",
  resetCatalog: "RESET_CATALOG",
  addRecords: "ADD_COURSE_RECORDS",
  removeRecords: "REMOVE_COURSE_RECORDS",
  saveRecord: "SAVE_COURSE_RECORD",
  dismissSyncResult: "DISMISS_SYNC_RESULT",
  checkForUpdates: "SYNC_COURSES",
  applyUpdate: "APPLY_CATALOG_UPDATE",
  enableTab: "ENABLE_TAB"
});
