// The evening reminder: one notification a day about tomorrow, at the time the student chose in Settings.
import { cleanCalendars, pickCalendar } from "../shared/academic-calendar.js";
import { cleanRecords } from "../shared/course-records.js";
import { currentExams } from "../shared/exam-records.js";
import { cleanProfile } from "../shared/programs.js";
import { KEYS } from "../shared/storage.js";
import { dateStamp, formatDate } from "../shared/time.js";
import { cleanReminder, nextReminder, reminderDue, tomorrowBrief } from "../shared/tomorrow.js";

export const REMINDER_ALARM = "evening-reminder";
const NOTIFICATION = "evening-reminder";

/** The notification's title and text for tomorrow, or null when nothing is worth telling. */
export function reminderMessage(stored, today = dateStamp()) {
  const { term, courses } = cleanRecords(stored[KEYS.courseRecords]);
  const catalog = stored[KEYS.courses] ?? {};
  const brief = tomorrowBrief({
    courses, exams: currentExams(stored[KEYS.examRecords], today),
    calendar: pickCalendar(cleanCalendars(stored[KEYS.academicCalendars]), term, cleanProfile(stored[KEYS.studentProfile]).program, today),
    nameOf: code => catalog[code]?.name || courses[code]?.title || ""
  }, today);
  return brief && !brief.quiet ? { title: "Tomorrow, " + formatDate(brief.date), message: brief.lines.map(({ text }) => text).join("\n") } : null;
}

const openTimetable = id => {
  if (id !== NOTIFICATION) return;
  chrome.notifications.clear(id);
  chrome.tabs.create({ url: chrome.runtime.getURL("src/popup/popup.html#timetable") });
};

/** The notifications API is only there once the student allowed it. */
export const listenForClicks = () => chrome.notifications?.onClicked.addListener(openTimetable);

/** Shows today's reminder if its time has come, and sets the alarm for the next one. */
export async function runReminder(storage, now = new Date()) {
  const stored = await storage.get([KEYS.eveningReminder, KEYS.courseRecords, KEYS.examRecords, KEYS.academicCalendars, KEYS.courses,
    KEYS.studentProfile]);
  const reminder = cleanReminder(stored[KEYS.eveningReminder]);
  if (!reminder.on) return void await chrome.alarms.clear(REMINDER_ALARM);
  if (reminderDue(reminder, now)) {
    await storage.set({ [KEYS.eveningReminder]: { ...reminder, shownOn: dateStamp(now) } });
    const text = reminderMessage(stored, dateStamp(now));
    if (text && chrome.notifications) {
      await chrome.notifications.create(NOTIFICATION, { type: "basic", iconUrl: chrome.runtime.getURL("icons/icon128.png"), ...text });
    }
  }
  await chrome.alarms.create(REMINDER_ALARM, { when: nextReminder(reminder, now) });
}
