// Backup and restore in Settings.
import { backupSummary, makeBackup, MAX_BACKUP, readBackup } from "../../shared/backup.js";
import { downloadFile } from "../../shared/download.js";
import { hasRecord } from "../../shared/record.js";
import { originPattern } from "../../shared/sites.js";
import { KEYS, MESSAGES } from "../../shared/storage.js";
import { dateStamp, formatDate } from "../../shared/time.js";
import { $, h, pickFile } from "../dom.js";
import { send, state } from "../store.js";
import { showToast } from "./toast.js";

let chosen = null; // { createdAt, data } while the review is open
let restoring = false;

function fail(text) {
  $("#backupMsg").textContent = text;
  $("#backupMsg").hidden = !text;
}

export function renderBackup() {
  $("#backupRecordRow").hidden = !hasRecord(state.record);
  $("#backupReview").hidden = !chosen;
  if (!chosen) return;
  $("#backupReviewTitle").textContent = chosen.createdAt ? "Backup from " + formatDate(dateStamp(new Date(chosen.createdAt))) : "Backup";
  $("#backupReviewList").replaceChildren(...backupSummary(chosen.data).map(text => h("li", { text })));
}

const everything = () => chrome.storage.local.get(null);

async function saveBackup() {
  fail("");
  const withRecord = $("#backupRecord").checked && hasRecord(state.record);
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
    const before = makeBackup(await everything(), { withRecord: true }).data;
    const { replaced } = await send({ type: MESSAGES.restoreBackup, data });
    chosen = null;
    renderBackup();
    const result = complete ? "Your backup is restored" : "Restored, except websites or reminders you did not allow";
    const note = replaced.length ? `. Your prerequisites for ${replaced.join(", ")} go in a circle with the catalog, so the shared ones are used` : "";
    showToast(result + note, "success", { label: "Undo", run: async () => {
      try {
        await send({ type: MESSAGES.restoreBackup, data: before, exact: true });
        showToast("Everything is back as it was", "success");
      } catch { showToast("Could not undo. Try again.", "error"); }
    } });
  } catch (error) { fail(error.message); } finally { restoring = false; }
}

export function closeBackup() {
  chosen = null;
  fail("");
}

export function setupBackup() {
  $("#backupSaveBtn").addEventListener("click", saveBackup);
  $("#backupOpenBtn").addEventListener("click", () => pickFile($("#backupFile"), "settings/backup"));
  $("#backupFile").addEventListener("change", readFile);
  $("#backupCancelBtn").addEventListener("click", () => { closeBackup(); renderBackup(); });
  $("#backupRestoreBtn").addEventListener("click", restore);
}
