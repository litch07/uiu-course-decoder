// The page Backup and restore.
import { backupSummary, compareBackup, hasPersonal, makeBackup, MAX_BACKUP, readBackup } from "../../shared/backup.js";
import { downloadFile } from "../../shared/download.js";
import { hasRecord } from "../../shared/record.js";
import { originPattern } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { dateStamp, formatDate } from "../../shared/time.js";
import { $, h, pickFile, plural } from "../dom.js";
import { send, state } from "../store.js";
import { forgetDetails, putBackDetails, typedDetails } from "../views/results-export.js";
import { fillList } from "./beside.js";
import { showToast } from "./toast.js";

let chosen = null; // { createdAt, data, skipped } while the review is open
let restoring = false;

function fail(text) {
  $("#backupMsg").textContent = text;
  $("#backupMsg").hidden = !text;
}

function renderBackup() {
  $("#backupRecordRow").hidden = !hasRecord(state.record);
  $("#backupReview").hidden = !chosen;
  // One filled button at a time: with a file open, that is Restore this backup.
  $("#backupSaveBtn").classList.toggle("btn-primary", !chosen);
  $("#backupSaveBtn").classList.toggle("btn-secondary", !!chosen);
  showContents();
  if (!chosen) return;
  $("#backupReviewTitle").textContent = chosen.createdAt ? "Backup from " + formatDate(dateStamp(new Date(chosen.createdAt))) : "Backup";
  showComparison(chosen);
}

const everything = () => chrome.storage.local.get(null);

/** What is saved now beside what the file holds, and what the restore takes away. */
async function showComparison(backup) {
  const stored = await everything();
  if (chosen !== backup) return;
  const { rows, removed, kept } = compareBackup(backup.data, makeBackup(stored, { withRecord: true }).data, hasPersonal(stored, typedDetails().includes('"value"')));
  $("#backupRows").replaceChildren(...rows.map(({ label, now, file }) => h("tr", {}, h("th", { scope: "row", text: label }), h("td", { text: now }), h("td", { text: file }))));
  $("#backupSkipped").textContent = backup.skipped ? `${plural(backup.skipped, "damaged entry", "damaged entries")} in the file ${backup.skipped === 1 ? "is" : "are"} left out.` : "";
  $("#backupSkipped").hidden = !backup.skipped;
  $("#backupRemoved").hidden = !removed.length;
  $("#backupRemovedList").replaceChildren(...removed.map(text => h("li", { text })));
  $("#backupKept").textContent = kept;
  $("#backupKept").hidden = !kept;
}
const wantsRecord = () => $("#backupRecord").checked && hasRecord(state.record);

async function showContents() {
  const { data } = makeBackup(await everything(), { withRecord: wantsRecord() });
  fillList($("#backupContents"), "What goes into the file", "", backupSummary(data).map(title => ({ title })));
}

async function saveBackup() {
  fail("");
  const withRecord = wantsRecord();
  const name = `uiu-course-decoder-backup-${dateStamp()}.json`;
  downloadFile(name, JSON.stringify(makeBackup(await everything(), { withRecord }), null, 2), "application/json;charset=utf-8");
  showToast("Download started: " + name, "success");
}

async function readFile({ target }) {
  const [file] = target.files;
  target.value = "";
  if (!file) return;
  chosen = null;
  fail("");
  try {
    if (file.size > MAX_BACKUP) throw new Error("This file is too large to be a backup.");
    chosen = readBackup(await file.text());
  } catch (error) { fail(error.message); }
  renderBackup();
}

/** Websites and the reminder work only with the browser's permission. What was not allowed is left out. */
async function withPermissions(data) {
  const sites = data[KEYS.allowedSites] ?? [];
  const reminder = data[KEYS.eveningReminder];
  const permissions = reminder?.on ? ["notifications"] : [];
  // The permission prompt must come straight from the click.
  if (await chrome.permissions.request({ origins: sites.map(originPattern), permissions }).catch(() => false)) return { data, complete: true };
  const has = wanted => chrome.permissions.contains(wanted).catch(() => false);
  const allowed = await Promise.all(sites.map(site => has({ origins: [originPattern(site)] })));
  return { complete: false, data: { ...data,
    ...(data[KEYS.allowedSites] ? { [KEYS.allowedSites]: sites.filter((_, index) => allowed[index]) } : {}),
    ...(reminder?.on && !(await has({ permissions })) ? { [KEYS.eveningReminder]: { ...reminder, on: false } } : {}) } };
}

async function restore() {
  if (!chosen || restoring) return;
  restoring = true;
  try {
    const { data, complete } = await withPermissions(chosen.data);
    const stored = await everything();
    const before = makeBackup(stored, { withRecord: true }).data;
    const personal = { student: stored[KEYS.studentDetails], sheet: stored[KEYS.advisingSheet] };
    const typed = typedDetails();
    const { replaced } = await send({ type: MESSAGES.restoreBackup, data });
    if (data[KEYS.academicRecord]) forgetDetails();
    chosen = null;
    renderBackup();
    const result = complete ? "Your backup is restored" : "Restored, except websites or reminders you did not allow";
    const note = replaced.length ? `. Your prerequisites for ${replaced.join(", ")} go in a circle with the catalog, so the shared ones are used` : "";
    showToast(result + note, "success", { label: "Undo", run: async () => {
      try {
        await send({ type: MESSAGES.restoreBackup, data: before, exact: true, personal });
        putBackDetails(typed);
        showToast("Your previous data is restored", "success");
      } catch { showToast("Could not undo. Try again.", "error"); }
    } });
  } catch (error) { fail(error.message); } finally { restoring = false; }
}

function closeBackup() {
  chosen = null;
  fail("");
}

export const backup = {
  enter() { closeBackup(); renderBackup(); },
  refresh: renderBackup
};

export function setupBackup() {
  $("#backupSaveBtn").addEventListener("click", saveBackup);
  $("#backupRecord").addEventListener("change", showContents);
  $("#backupOpenBtn").addEventListener("click", () => pickFile($("#backupFile"), "backup"));
  $("#backupFile").addEventListener("change", readFile);
  $("#backupCancelBtn").addEventListener("click", () => { closeBackup(); renderBackup(); });
  $("#backupRestoreBtn").addEventListener("click", restore);
}
