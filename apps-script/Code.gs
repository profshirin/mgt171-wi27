/**
 * MGT 171 simulations . Google Sheets receiver
 * Paste into Extensions > Apps Script of your results sheet, then Deploy > New deployment > Web app
 * (Execute as: Me . Who has access: Anyone). Copy the /exec URL into config.js.
 *
 * Tabs created automatically:
 *   one tab per simulation (strategy, process, quality, forecasting, inventory, beergame) with every event
 *   Summary . one row per finished attempt with the score fields
 *   Grades . one row per student with the best score and attempts used for each simulation (best of 3 counts)
 */
const HEAD = ["Timestamp","Student ID","Name","Section","Sim","Attempt","Session","Seq","Event","Round","Received (server)","Window","Data"];
// Your GitHub Pages site. The script reads schedule.json from here to flag work done outside the time window.
const SITE = "https://profshirin.github.io/mgt171-wi27/";
const CHUNK = 45000; // a Sheets cell holds 50,000 characters

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const body = JSON.parse(e.postData.contents);
    const rows = body.rows || [];
    const cache = CacheService.getScriptCache();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const bySim = {};
    const received = new Date();
    const sched = schedule_();
    const finals = [];
    const gradeEvents = [];
    rows.forEach(r => {
      const key = r.session + "|" + r.seq;
      if (cache.get(key)) return;            // drop duplicates (beacon + fetch)
      cache.put(key, "1", 21600);
      const data = String(r.data || "");
      const parts = [];
      for (let i = 0; i < data.length; i += CHUNK) parts.push(data.slice(i, i + CHUNK));
      if (!parts.length) parts.push("");
      const row = [new Date(r.ts), r.pid, r.name, r.section, r.sim, r.attempt, r.session, r.seq, r.event, r.round, received, windowFlag_(sched, r.sim, received)].concat(parts);
      (bySim[r.sim] = bySim[r.sim] || []).push(row);
      if (r.event === "final") finals.push(r);
      if (r.event === "start" || r.event === "final") gradeEvents.push(r);
    });
    Object.keys(bySim).forEach(sim => {
      const sh = sheet_(ss, sim, HEAD);
      const list = bySim[sim];
      const width = Math.max.apply(null, list.map(x => x.length));
      list.forEach(x => { while (x.length < width) x.push(""); });
      sh.getRange(sh.getLastRow() + 1, 1, list.length, width).setValues(list);
    });
    finals.forEach(r => {
      let d = {}; try { d = JSON.parse(r.data); } catch (err) {}
      const sh = sheet_(ss, "Summary", ["Timestamp","Student ID","Name","Section","Sim","Attempt","Score","Score detail","Tab leaves","Blocked actions","Window","Session"]);
      sh.appendRow([new Date(r.ts), r.pid, r.name, r.section, r.sim, r.attempt,
        d.score != null ? d.score : "", JSON.stringify(d.scoreDetail || {}).slice(0, CHUNK),
        d.integrity ? d.integrity.tabLeaves : "", d.integrity ? d.integrity.blocked : "", (d.window && d.window.preview) ? "preview" : windowFlag_(sched, r.sim, received), r.session]);
    });
    gradeEvents.forEach(r => updateGrades_(ss, r));
    return ContentService.createTextOutput(JSON.stringify({ok: true, n: rows.length})).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ok: false, error: String(err)})).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function schedule_() {
  const cache = CacheService.getScriptCache();
  let txt = cache.get("schedule");
  if (!txt) {
    try { txt = UrlFetchApp.fetch(SITE + "schedule.json?v=" + Date.now(), {muteHttpExceptions: true}).getContentText(); cache.put("schedule", txt, 300); }
    catch (err) { txt = "{}"; }
  }
  try { return JSON.parse(txt); } catch (err) { return {}; }
}

function windowFlag_(sched, sim, when) {
  const w = (sched.sims || {})[sim] || {};
  const p = s => s ? Utilities.parseDate(s, "America/Los_Angeles", "yyyy-MM-dd HH:mm") : null;
  const open = p(w.open), close = p(w.close), grace = (sched.graceMinutes || 0) * 60000;
  if (open && when < open) return "BEFORE OPEN";
  if (close && when > close.getTime() + grace) return "AFTER CLOSE";
  if (close && when > close) return "grace";
  return "ok";
}

const SIMS = ["strategy","process","quality","forecasting","inventory","beergame","scheduling"];

// Attempt check used by the simulations: ?action=status&pid=...&sim=...&callback=...
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === "status" && p.pid && p.sim) {
    const g = gradeRow_(SpreadsheetApp.getActiveSpreadsheet(), String(p.pid), false);
    const out = {used: 0, best: 0};
    if (g) { out.used = Number(g.sh.getRange(g.row, g.col(p.sim, "tries")).getValue()) || 0; out.best = Number(g.sh.getRange(g.row, g.col(p.sim, "best")).getValue()) || 0; }
    const cb = String(p.callback || "cb").replace(/[^\w]/g, "");
    return ContentService.createTextOutput(cb + "(" + JSON.stringify(out) + ")").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput("MGT 171 receiver is running.");
}

// Grades tab: one row per student, best score and attempts started for each simulation
function gradeRow_(ss, pid, create, name, section) {
  let sh = ss.getSheetByName("Grades");
  const head = ["Student ID","Name","Section"];
  SIMS.forEach(s => head.push(s + " best", s + " tries"));
  if (!sh) {
    if (!create) return null;
    sh = ss.insertSheet("Grades", 0); sh.appendRow(head);
    sh.getRange(1, 1, 1, head.length).setFontWeight("bold").setBackground("#182B49").setFontColor("#FFFFFF"); sh.setFrozenRows(1);
  }
  const col = (sim, kind) => 4 + SIMS.indexOf(sim) * 2 + (kind === "tries" ? 1 : 0);
  const n = sh.getLastRow();
  const ids = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0])) : [];
  let i = ids.indexOf(pid);
  if (i < 0) {
    if (!create) return null;
    const row = [pid, name || "", section || ""]; SIMS.forEach(() => row.push("", 0));
    sh.appendRow(row); i = sh.getLastRow() - 2;
  }
  return {sh, row: i + 2, col};
}

function updateGrades_(ss, r) {
  if (SIMS.indexOf(r.sim) < 0) return;
  let d = {}; try { d = JSON.parse(r.data); } catch (err) {}
  if (r.event === "start" && d.window && d.window.preview) return;
  if (r.event === "final" && d.window && d.window.preview) return;
  const g = gradeRow_(ss, String(r.pid), true, r.name, r.section);
  if (r.event === "start") {
    const c = g.sh.getRange(g.row, g.col(r.sim, "tries"));
    c.setValue(Math.max(Number(c.getValue()) || 0, Number(r.attempt) || 0));
  }
  if (r.event === "final" && d.score != null) {
    const c = g.sh.getRange(g.row, g.col(r.sim, "best"));
    if (c.getValue() === "" || Number(d.score) > Number(c.getValue())) c.setValue(Number(d.score));
  }
}

function sheet_(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(head);
    sh.getRange(1, 1, 1, head.length).setFontWeight("bold").setBackground("#182B49").setFontColor("#FFFFFF");
    sh.setFrozenRows(1);
  }
  return sh;
}
