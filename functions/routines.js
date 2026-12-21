// Pure helpers for scheduled routines: when to run next, and what an unattended run may do.

function tzOffsetMs(utcMs, tz) {
  const p = {};
  new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
    .formatToParts(new Date(utcMs)).forEach((x) => { p[x.type] = Number(x.value); });
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour === 24 ? 0 : p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000) * 60000;
}
function zonedToUtc(y, m, d, h, mi, tz) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off = tzOffsetMs(guess, tz);
  let utc = guess - off;
  const off2 = tzOffsetMs(utc, tz);
  if (off2 !== off) utc = guess - off2;
  return utc;
}
const validTz = (tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } };

// schedule: { kind: "interval", everyMinutes } or { kind: "interval", everySeconds (10 to 3600) } | { kind: "daily" | "weekdays", time: "HH:MM", tz }
// builds a clean interval schedule from what the AI or the page sent (seconds win when given; the shortest is 10 seconds)
function intervalSchedule(minutes, seconds) {
  if (Number(seconds) > 0) return { kind: "interval", everySeconds: Math.max(10, Math.min(3600, Math.round(Number(seconds)))) };
  return { kind: "interval", everyMinutes: Math.max(15, Math.min(1440, Number(minutes) || 60)) };
}
function computeNextRun(schedule, now = Date.now()) {
  if (!schedule || !schedule.kind) return 0;
  if (schedule.kind === "interval") {
    if (Number(schedule.everySeconds) > 0) return now + Math.max(10, Math.min(3600, Number(schedule.everySeconds))) * 1000;
    return now + Math.max(15, Math.min(1440, Number(schedule.everyMinutes) || 60)) * 60000;
  }
  const m = /^(\d{1,2}):(\d{2})$/.exec(schedule.time || "");
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return 0;
  const tz = validTz(schedule.tz) ? schedule.tz : "UTC";
  const local = {};
  new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date(now)).forEach((x) => { local[x.type] = Number(x.value); });
  for (let add = 0; add < 9; add++) {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + add));
    const dow = day.getUTCDay();
    if (schedule.kind === "weekdays" && (dow === 0 || dow === 6)) continue;
    const t = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), Number(m[1]), Number(m[2]), tz);
    if (t > now) return t;
  }
  return 0;
}

// What a routine may do when nobody is there to approve. Reading and looking are always fine; changing things needs "allow actions".
const SAFE = {
  always: new Set(["web_search", "read_page", "remember", "update_plan", "read_file", "list_dir", "system_info", "list_windows", "network_scan", "screenshot", "find_files", "pc_health"]),
  browser: new Set(["open", "read", "find", "scroll", "back", "tabs", "screenshot", "close"]),
  git: new Set(["status", "diff", "log", "show", "branch"]),
  android: new Set(["devices", "info", "read", "screenshot", "apps"]),
};
function allowedUnattended(name, args = {}, allowActions = false) {
  if (SAFE.always.has(name)) return true;
  if (name === "browser") return allowActions || SAFE.browser.has(args.action);
  if (name === "github") return allowActions || !["create_issue", "comment"].includes(args.action);
  if (name === "mcp") return allowActions || ["servers", "tools"].includes(args.action);
  if (name === "mcp_local") return allowActions || ["servers", "tools"].includes(args.action);
  if (name === "git") return allowActions || SAFE.git.has(args.action);
  if (name === "android") return allowActions || SAFE.android.has(args.action);
  if (name === "document") return allowActions || args.action === "read";
  if (name === "app_ui") return allowActions || args.action === "read";
  if (name === "google_mail") return allowActions || ["search", "read"].includes(args.action);
  if (name === "google_calendar") return allowActions || args.action === "list";
  if (name === "google_drive") return allowActions || ["search", "recent", "read"].includes(args.action);
  if (name.startsWith("google_")) return !!allowActions;
  if (name === "lan_http") return allowActions || String(args.method || "GET").toUpperCase() === "GET";
  if (["run_shell", "write_file", "click", "type_text", "press_key", "scroll", "open_url", "run_tests", "send_file", "clipboard", "pc_control", "open_app", "fix_antivirus", "sequence"].includes(name)) return !!allowActions;
  return false;
}

// Free time has its own, narrower list: only what the owner switched on (watching on the web, playing games, a changes folder), and never mail, calendar, Drive, GitHub, other devices, the clipboard or system controls.
function allowedFree(name, args = {}, o = {}) {
  if (["web_search", "read_page", "update_plan", "remember", "screenshot", "list_windows", "system_info", "pc_health"].includes(name)) return true;
  if (name === "browser") return SAFE.browser.has(args.action) || (!!o.web && ["click", "type", "press", "scroll", "back", "open", "read", "find", "tabs", "screenshot", "close"].includes(args.action));
  if ((o.games || o.music) && ["click", "type_text", "press_key", "scroll", "open_app"].includes(name)) return true;
  if (o.changes && ["write_file", "run_shell", "read_file", "list_dir"].includes(name)) return true;
  return false;
}
module.exports = { allowedFree, intervalSchedule, computeNextRun, zonedToUtc, tzOffsetMs, validTz, allowedUnattended };
