// Every chrome.storage.local key the extension uses.

export const KEYS = Object.freeze({
  courses: "courses",                     // merged catalog that content scripts read
  catalogDiagnostics: "catalogDiagnostics",
  userCourses: "userCourses",             // courses added or edited on this device
  remoteCourses: "remoteCourses",         // last applied shared catalog from GitHub
  trash: "softDeletedCourses",            // codes in Trash
  deleted: "hardDeletedCourses",          // codes deleted permanently
  dataFeed: "dataFeed",                   // update checks and file checksums, see data-feed.js
  catalogBackup: "catalogBackup",         // the shared catalog before the last update, for Undo
  academicCalendars: "academicCalendars", // downloaded calendars by term, see academic-calendar.js
  updateNotice: "updateNotice",           // what the Home banner shows, see data-feed.js
  mode: "mode",                           // "highlight" | "tooltip" | "inline"
  allowedSites: "allowedSites",
  showExamInfo: "showExamInfo",
  showPrerequisites: "showPrerequisites",
  showSectionClassroom: "showSectionClassroom",
  theme: "themePreference",               // "system" | "light" | "dark"
  courseRecords: "courseRecords",         // My courses, see course-records.js
  draftCourses: "draftCourses",           // course codes planned for the next trimester
  pendingImport: "pendingImport",         // a class schedule captured on UCAM, waiting for review
  studentProfile: "studentProfile",       // { program, batch }
  welcomeDismissed: "welcomeDismissed",
  examSlotTimes: "examSlotTimes",
  migratedFrom: "migratedFrom"            // set by migrate.js
});

/** Text picked with "Decode course code", kept in chrome.storage.session until the popup reads it. */
export const LOOKUP_KEY = "lookup";

export const DISPLAY_MODES = ["highlight", "tooltip", "inline"];

export const MESSAGES = Object.freeze({
  addCourses: "ADD_COURSES",
  editCourse: "EDIT_COURSE",
  updateTrash: "UPDATE_TRASH",
  resetCatalog: "RESET_CATALOG",
  addRecords: "ADD_COURSE_RECORDS",
  removeRecords: "REMOVE_COURSE_RECORDS",
  saveRecord: "SAVE_COURSE_RECORD",
  importRoutine: "IMPORT_ROUTINE",
  restoreRecords: "RESTORE_COURSE_RECORDS",
  saveCapture: "SAVE_CAPTURE",
  checkForUpdates: "CHECK_FOR_UPDATES",
  undoUpdate: "UNDO_UPDATE",
  answerBanner: "ANSWER_BANNER",
  enableTab: "ENABLE_TAB"
});
