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
  programData: "programData",             // downloaded programs and offerings, see curriculum.js
  academicCalendars: "academicCalendars", // downloaded calendars by term, see academic-calendar.js
  updateNotice: "updateNotice",           // what the Home banner shows, see data-feed.js
  mode: "mode",                           // "highlight" | "tooltip" | "inline"
  allowedSites: "allowedSites",
  showExamInfo: "showExamInfo",
  showPrerequisites: "showPrerequisites",
  showSectionClassroom: "showSectionClassroom",
  markMyCourses: "markMyCourses",
  courseAlerts: "courseAlerts",         // alerts on UCAM's course selection pages, on unless false
  eveningReminder: "eveningReminder",     // { on, time, shownOn }, see tomorrow.js
  theme: "themePreference",               // "system" | "light" | "dark"
  courseRecords: "courseRecords",         // My courses, see course-records.js
  draftCourses: "draftCourses",           // the plan for the next trimester, see course-plan.js
  academicRecord: "academicRecord",       // results and courses marked as done, see record.js
  examRecords: "examRecords",             // exams saved from UIU's exam site, see exam-records.js
  pendingImport: "pendingImport",         // classes, taken courses or results captured on UCAM, waiting for review
  studentProfile: "studentProfile",       // { program, batch }
  welcomeDismissed: "welcomeDismissed",
  migratedFrom: "migratedFrom"            // set by migrate.js
});

/** Text picked with "Decode course code", kept in chrome.storage.session until the popup reads it. */
export const LOOKUP_KEY = "lookup";
/** The view the popup opens with, such as "courses/exams", kept the same way. */
export const OPEN_KEY = "open";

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
  saveExams: "SAVE_EXAMS",
  saveResults: "SAVE_RESULTS",
  markDone: "MARK_DONE",
  restoreBackup: "RESTORE_BACKUP",
  openCalendarGuide: "OPEN_CALENDAR_GUIDE",
  checkForUpdates: "CHECK_FOR_UPDATES",
  undoUpdate: "UNDO_UPDATE",
  answerBanner: "ANSWER_BANNER",
  enableTab: "ENABLE_TAB"
});
