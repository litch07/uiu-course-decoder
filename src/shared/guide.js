// The guide on the website and what the popup says about each page without a connection.
// The names are those of the files in website/guide/.
const GUIDE_URL = "https://litch07.github.io/uiu-course-decoder/guide/";

/** guideUrl("classes", "problems") */
export const guideUrl = (page, part = "") => `${GUIDE_URL}${page}.html${part && "#" + part}`;

/** name -> { title, text: the paragraphs of the info sheet, part: the section of the guide page it is about } */
export const GUIDE = {
  classes: { title: "Save your classes", text: [
    "One press saves your sections and class times from UCAM. UCAM shows no rooms, but the registration PDF has them.",
    "If something you saved would be replaced, you are asked first. Undo takes a save back."] },
  week: { title: "Your week", text: [
    "Your week follows UIU's academic calendar. Holidays and exam weeks are marked, and a make-up day shows the classes of the day it replaces.",
    "UIU can change dates. New calendars arrive by themselves; for an important date, look at UIU's website too."] },
  calendar: { title: "Add to your calendar", text: [
    "Classes leave out the holidays and include the make-up days. Exams, deadlines and exam weeks have reminders.",
    "The file does not update itself. After a change, delete the UIU calendar in your calendar app and add a new file."] },
  exams: { title: "Exams", text: [
    "The usual days come from UIU's exam routines and are not dates. Save your real dates, times and rooms once UIU publishes them.",
    "Your room is found with the student ID on the exam site's page. The ID and your password are never saved."] },
  plan: { title: "Plan your next trimester", text: [
    "The plan is only for you. You register in UCAM.",
    "Red at the top means two courses have the same usual exam day and slot, amber that one day has more than one exam. What you can take next comes from your saved results; your department decides."] },
  results: { title: "Results and progress", text: [
    "Each passed, waived or ticked course counts once. Failed, withdrawn and dropped ones do not. No GPA or CGPA is calculated or read; UCAM shows them.",
    "The plan is UIU's newest for your program. Your batch's plan can differ."] },
  "web-pages": { title: "Website settings", text: [
    "On the websites in your list, point at a course code or press it to see its card. A phone or tablet needs a tap.",
    "The buttons on UCAM and on UIU's exam site are not part of these switches. They read a page only when you press them."] },
  catalog: { title: "Your changes to the catalog", text: [
    "What you add or edit stays on this device, and an update does not overwrite it.",
    "A course in Trash does not show in the catalog or on web pages. To correct a course for everyone, report it."] },
  settings: { title: "Backup and restore", part: "backup", text: [
    "If you remove the extension or your browser profile, what you saved is gone. A backup file keeps it.",
    "Your results are only in the file if you tick them. Keep the file private."] }
};
