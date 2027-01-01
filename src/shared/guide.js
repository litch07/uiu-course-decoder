// The guide on the website and what the popup says about each page without a connection.
// docs/INFO_COPY.md lists every text here with its page; change both together (tests/guide.test.js compares them).
const GUIDE_URL = "https://litch07.github.io/uiu-course-decoder/guide/";

/** guideUrl("classes", "problems") */
export const guideUrl = (page, part = "") => `${GUIDE_URL}${page}.html${part && "#" + part}`;

/** name -> { title, text: the paragraphs of the info sheet, page: the file in website/guide/ when it has another name, part: its section there } */
export const GUIDE = {
  week: { title: "My week", text: [
    "Shows seven days from today; the arrows show other weeks. Holidays and exam weeks are marked, and a make-up day shows the classes of the day it replaces.",
    "UIU can change dates. New calendars arrive by themselves; for an important date, check UIU's website too."] },
  dates: { title: "Academic calendar", page: "week", text: [
    "UIU's dates for your trimester: holidays, make-up days, exam weeks and deadlines. My week and Today follow them.",
    "UIU can change dates. New calendars arrive by themselves; for an important date, check UIU's website too."] },
  calendar: { title: "Add to calendar", text: [
    "Import the file into a separate calendar, such as “UIU”. The file does not update itself: after a change, delete that calendar and import a new file. Your other events stay.",
    "Holidays are left out. Exams, deadlines and exam weeks have reminders."] },
  exams: { title: "My exams", text: [
    "Tentative days show the order of the exams, not the real dates. Import your exam routine once UIU publishes it.",
    "Your room is found with the student ID on the exam site's page. The ID and your password are never saved."] },
  "import-exams": { title: "Import exams", page: "exams", text: [
    "Your real dates, times and rooms take the place of the tentative days. You see them before anything is saved.",
    "If UIU changes the routine, import it again. The review shows what is new."] },
  plan: { title: "My plan", text: [
    "This plan does not register you. Register in UCAM.",
    "In the exam table, red means an exam clash and amber more than one exam on a day. Suggested courses come from your saved results; your department decides."] },
  electives: { title: "Electives", page: "plan", text: [
    "Choose a list to see its courses and which ones you can take. Add one to My plan from here.",
    "Save your major and its list opens first. This does not declare it with UIU."] },
  "import-plan": { title: "Import plan", page: "plan", text: [
    "Reads Taken Courses on UCAM's Pre Advising page. You see them before they go into My plan, and nothing changes in UCAM.",
    "Courses you planned yourself stay, unless you remove them in the review or your plan is for another trimester."] },
  results: { title: "Results", text: [
    "Results shows your trimesters; Degree plan shows what is left. A failed course adds to attempted credits, not to completed ones.",
    "“Est.” is worked out from your grades when UCAM gives no number. The curriculum is UIU's newest, so your batch's can differ."] },
  "import-results": { title: "Import results", page: "results", text: [
    "Reads your courses, grades, credits and CGPA from UCAM's Result History. They replace the results saved before.",
    "Courses you marked yourself stay while UCAM does not have them, unless you choose UCAM only in the review."] },
  classes: { title: "Import classes", text: [
    "You see your sections and class times before they are saved. UCAM has no rooms, but the registration PDF does.",
    "The button on UCAM itself opens the same review. Undo brings the old routine back after you import."] },
  "web-pages": { title: "Website settings", text: [
    "On the websites in your list, point at a course code or press it to see its card. On a phone, tap it.",
    "The import buttons on UCAM show only while UCAM is in your list. They open a review, and nothing is saved until you confirm."] },
  catalog: { title: "Your changes to the catalog", text: [
    "What you add or edit stays on this device. If the catalog gets another exam slot than yours, yours stays until you choose.",
    "A course in Trash does not show in the catalog or on web pages. To correct a course for everyone, report it."] },
  settings: { title: "Backup and restore", part: "backup", text: [
    "If you remove the extension or your browser profile, what you saved is gone. A backup file keeps it.",
    "Your results are only in the file if you tick them. Keep the file private."] }
};
