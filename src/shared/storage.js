// Every chrome.storage.local key the extension uses.

export const KEYS = Object.freeze({
  courses: "courses",                     // merged catalog that content scripts read
  catalogDiagnostics: "catalogDiagnostics",
  userCourses: "userCourses",             // courses added or edited on this device
  remoteCourses: "remoteCourses",         // last applied shared catalog from GitHub
  liveExams: "liveExams",                 // exam slots taken over from UCAM's exam routines, see cleanLiveExams in catalog.js
  slotReviews: "slotReviews",             // catalog slots that wait beside the student's own, see slotsToReview in catalog.js
  trash: "softDeletedCourses",            // codes in Trash
  deleted: "hardDeletedCourses",          // codes deleted permanently
  dataFeed: "dataFeed",                   // update checks and file checksums, see data-feed.js
  catalogBackup: "catalogBackup",         // the shared catalog before the last update, for Undo
  programData: "programData",             // downloaded programs and offerings, see curriculum.js
  academicCalendars: "academicCalendars", // downloaded calendars by term, see academic-calendar.js
  updateNotice: "updateNotice",           // the message on Home, see data-feed.js
  mode: "mode",                           // "highlight" | "tooltip" | "inline"
  allowedSites: "allowedSites",
  showExamInfo: "showExamInfo",
  showPrerequisites: "showPrerequisites",
  showSectionClassroom: "showSectionClassroom",
  markMyCourses: "markMyCourses",
  courseAlerts: "courseAlerts",         // alerts on UCAM's course selection pages, on unless false
  eveningReminder: "eveningReminder",     // { on, time, shownOn }, see tomorrow.js
  accessDismissed: "accessDismissed",     // websites without access whose message the student closed
  closedLines: "closedLines",             // lines on Today the student closed, see today.js
  theme: "themePreference",               // "system" | "light" | "dark"
  courseRecords: "courseRecords",         // My courses, see course-records.js
  draftCourses: "draftCourses",           // My plan, see course-plan.js
  advisingSheet: "advisingSheet",         // what was typed for the advising sheet, see advising-sheet.js
  academicRecord: "academicRecord",       // results and courses marked as done, see record.js
  studentDetails: "studentDetails",       // the name and ID from UCAM's Result History, only for exports, see cleanStudent in record.js
  examRecords: "examRecords",             // exams saved from UIU's exam site, see exam-records.js
  pendingImport: "pendingImport",         // what a UCAM page showed, kept for the review page
  studentProfile: "studentProfile",       // see cleanProfile in programs.js
  welcomeDismissed: "welcomeDismissed",   // the card of the first visit on Home was closed
  migratedFrom: "migratedFrom"            // set by migrate.js
});

/** Text picked with "Decode course code", kept in chrome.storage.session until the popup reads it. */
export const LOOKUP_KEY = "lookup";

/** What a check on UCAM's exam routine page found, kept the same way until My exams shows its review. */
export const EXAM_REVIEW_KEY = "examReview";

/** Why the last load of a page saved nothing, by page, in chrome.storage.session, see load-notes.js. */
export const LOAD_NOTES_KEY = "loadNotes";

/** What the last save of each kind replaced, for Undo, see catalog-service.js. Also in chrome.storage.session, which no page can read. */
export const UNDO_KEY = "undo";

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
  savePlan: "SAVE_PLAN",
  saveResults: "SAVE_RESULTS",
  saveExams: "SAVE_EXAMS",
  loadPage: "LOAD_PAGE",
  isWaiting: "IS_WAITING",
  saveCapture: "SAVE_CAPTURE",
  undoSave: "UNDO_SAVE",
  reviewExamSlots: "REVIEW_EXAM_SLOTS",
  markDone: "MARK_DONE",
  restoreBackup: "RESTORE_BACKUP",
  openCalendarGuide: "OPEN_CALENDAR_GUIDE",
  checkForUpdates: "CHECK_FOR_UPDATES",
  undoUpdate: "UNDO_UPDATE",
  checkExams: "CHECK_EXAMS",
  saveExamSlots: "SAVE_EXAM_SLOTS",
  revertExamSlots: "REVERT_EXAM_SLOTS",
  useCatalogSlot: "USE_CATALOG_SLOT",
  keepOwnSlot: "KEEP_OWN_SLOT",
  answerBanner: "ANSWER_BANNER",
  enableTab: "ENABLE_TAB"
});
