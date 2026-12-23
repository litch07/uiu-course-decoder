// The public data files on GitHub: data/meta.json lists them with their checksums.
// Also decides which changes matter to the student and what the Home banner says.
import { normalizeCourse, prerequisiteCodes } from "./catalog.js";
import { guessProgram } from "./programs.js";
import { isTerm } from "./term.js";
import { dateStamp } from "./time.js";

export const META_FILE = "data/meta.json";
export const CATALOG_FILE = "courses.json";
export const META_SCHEMA = 1;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_ANNOUNCEMENT = 240;

const HASH = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PATH = /^(courses\.json|data\/[a-z0-9-]+(\/[a-z0-9-]+)*\.json)$/;
const isObject = value => !!value && typeof value === "object" && !Array.isArray(value);
const text = value => typeof value === "string" ? value : "";

/** SHA-256 of a Uint8Array, as lowercase hex. */
export async function sha256(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function checkAnnouncement(value) {
  if (value == null) return null;
  if (!isObject(value) || !text(value.id).trim() || !text(value.text).trim() || value.text.length > MAX_ANNOUNCEMENT ||
    !DATE.test(value.until)) throw new Error("The announcement in the data list is not valid.");
  return { id: value.id, text: value.text, until: value.until };
}

/** Reads the text of data/meta.json. Throws a readable error when it cannot be used. */
export function parseMeta(source) {
  let meta;
  try { meta = JSON.parse(source); } catch { throw new Error("The data list is not valid JSON."); }
  if (!isObject(meta) || !Number.isInteger(meta.schema)) throw new Error("The data list is not in the expected format.");
  if (meta.schema > META_SCHEMA) throw new Error("The course data needs a newer version of this extension. Update the extension.");
  if (meta.schema !== META_SCHEMA || !DATE.test(meta.updated) || !isTerm(meta.term) || !isObject(meta.files)) {
    throw new Error("The data list is not in the expected format.");
  }
  const files = {};
  for (const [path, file] of Object.entries(meta.files)) {
    if (!PATH.test(path) || !HASH.test(file?.sha256) || !Number.isInteger(file.bytes) || file.bytes <= 0 || file.bytes > MAX_FILE_BYTES) {
      throw new Error("The data list has a file entry that is not valid: " + path);
    }
    files[path] = { sha256: file.sha256, bytes: file.bytes };
  }
  return { schema: meta.schema, updated: meta.updated, term: meta.term, files, announcement: checkAnnouncement(meta.announcement) };
}

/** Throws unless the downloaded bytes are exactly the file the data list describes. */
export async function checkFile(bytes, file) {
  if (bytes.length !== file.bytes || await sha256(bytes) !== file.sha256) {
    throw new Error("The downloaded course data did not match its checksum, so it was not used. Try again in a few minutes.");
  }
}

const hashes = value => Object.fromEntries(Object.entries(isObject(value) ? value : {}).filter(([, hash]) => HASH.test(hash)));

/**
 * Stored update status. checkedAt: last successful check. error: why the latest check failed. updated: the date of the data list in use.
 * files, previous, undone: path -> checksum of the copy in use, the copy before it, and a copy the student undid.
 */
export const cleanFeed = value => ({
  updated: DATE.test(value?.updated) ? value.updated : "",
  checkedAt: Number.isFinite(value?.checkedAt) ? value.checkedAt : 0,
  error: text(value?.error),
  files: hashes(value?.files),
  previous: hashes(value?.previous),
  undone: hashes(value?.undone)
});

/**
 * Stored messages for the Home banner:
 * update { changed, mine: [{ code, fields }], calendar: [event title], seen } and announcement { id, text, until, seen, dismissed }.
 */
export function cleanNotice(value) {
  const { update, announcement } = isObject(value) ? value : {};
  const mine = (Array.isArray(update?.mine) ? update.mine : []).filter(item => text(item?.code) && Array.isArray(item.fields))
    .map(item => ({ code: item.code, fields: item.fields.filter(field => typeof field === "string") }));
  return {
    update: isObject(update) ? { changed: Number(update.changed) || 0, mine, seen: update.seen === true,
      calendar: (Array.isArray(update.calendar) ? update.calendar : []).filter(title => typeof title === "string") } : null,
    announcement: text(announcement?.id) && text(announcement.text) && DATE.test(announcement.until)
      ? { id: announcement.id, text: announcement.text, until: announcement.until,
          seen: announcement.seen === true, dismissed: announcement.dismissed === true }
      : null
  };
}

/** The prerequisites that apply to the student's program, in a comparable form. */
function prerequisiteRule(course, program) {
  const variant = course?.prerequisiteVariants?.[program]?.prerequisites;
  return prerequisiteCodes(Array.isArray(variant) ? { ...course, prerequisites: variant } : course).sort().join();
}

/**
 * Changes to the student's own courses between two merged catalogs: [{ code, fields }].
 * Titles and rules of other programs are left out.
 */
export function changesForYou(codes, before, after, program = "") {
  const changes = [];
  for (const code of codes) {
    if (!Object.hasOwn(before, code)) continue;
    if (!Object.hasOwn(after, code)) { changes.push({ code, fields: ["removed"] }); continue; }
    const old = normalizeCourse(before[code]);
    const next = normalizeCourse(after[code]);
    const curriculum = program || guessProgram(code);
    const fields = [];
    if (prerequisiteRule(before[code], curriculum) !== prerequisiteRule(after[code], curriculum) ||
      (old.prerequisiteNote || "") !== (next.prerequisiteNote || "")) fields.push("prerequisites");
    if ((old.credits ?? null) !== (next.credits ?? null)) fields.push("credits");
    if ((old.examDay || "") !== (next.examDay || "") || (old.examSlot || "") !== (next.examSlot || "")) fields.push("exam day or slot");
    if (fields.length) changes.push({ code, fields });
  }
  return changes;
}

const REPLACED = "replaced";
/** Changes in which the student's own prerequisites gave way to the shared ones: [{ code, fields }]. */
export const replacedRules = codes => codes.map(code => ({ code, fields: [REPLACED] }));

/** Adds an applied update to the notice. Unread changes to the student's courses and calendar stay in the list. */
export function addUpdate(notice, { changed = 0, mine = [], calendar = [] }) {
  const old = notice.update;
  const merged = new Map((notice.update?.mine || []).map(item => [item.code, item.fields]));
  for (const { code, fields } of mine) merged.set(code, [...new Set([...(merged.get(code) || []), ...fields])]);
  return { ...notice, update: {
    changed: changed || old?.changed || 0, mine: [...merged].map(([code, fields]) => ({ code, fields })),
    calendar: [...new Set([...(old?.calendar || []), ...calendar])], seen: false
  } };
}

/** Takes over the announcement in the data list. One the student already closed stays closed. */
export function setAnnouncement(notice, announcement) {
  if (!announcement) return { ...notice, announcement: null };
  const known = notice.announcement?.id === announcement.id ? notice.announcement : { seen: false, dismissed: false };
  return { ...notice, announcement: { ...announcement, seen: known.seen, dismissed: known.dismissed } };
}

const joinWords = words => words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words.at(-1);

function mineText(mine) {
  if (mine.length === 1) {
    const [{ code, fields }] = mine;
    if (fields.includes(REPLACED)) return `${code}: your own prerequisites would now lead back to the course itself, so the shared ones are used.`;
    return fields.includes("removed") ? code + " was removed from the catalog." : `${code}: ${joinWords(fields)} changed.`;
  }
  const shown = mine.slice(0, 3).map(item => item.code);
  const rest = mine.length - shown.length;
  return `${mine.length} of your courses changed: ${joinWords(rest ? [...shown, rest + " more"] : shown)}.`;
}

const calendarText = titles => "The academic calendar changed: " + titles.slice(0, 2).join(", ") +
  (titles.length > 2 ? ` and ${titles.length - 2} more` : "") + ".";

/**
 * What the Home banner shows, or null: changes to the student's courses and calendar, then an announcement, then other updates.
 * kind is "mine", "calendar", "announcement" or "general"; `unseen` lights the dot on the toolbar icon.
 */
export function banner(notice, today = dateStamp()) {
  const { update, announcement } = notice;
  if (update?.mine.length) {
    return { kind: "mine", unseen: !update.seen,
      text: [mineText(update.mine), update.calendar.length && calendarText(update.calendar)].filter(Boolean).join(" ") };
  }
  if (update?.calendar.length) return { kind: "calendar", text: calendarText(update.calendar), unseen: !update.seen };
  if (announcement && !announcement.dismissed && today <= announcement.until) {
    return { kind: "announcement", text: announcement.text, unseen: !announcement.seen };
  }
  if (update?.changed) {
    return { kind: "general", unseen: !update.seen,
      text: `Course catalog updated: ${update.changed} ${update.changed === 1 ? "course" : "courses"} changed.` };
  }
  return null;
}

/** The notice after the shown banner was seen ("seen") or closed ("dismiss"). */
export function answerBanner(notice, action, today = dateStamp()) {
  const shown = banner(notice, today);
  if (!shown) return notice;
  if (shown.kind === "announcement") {
    return { ...notice, announcement: { ...notice.announcement, seen: true, dismissed: action === "dismiss" } };
  }
  return { ...notice, update: action === "dismiss" ? null : { ...notice.update, seen: true } };
}
