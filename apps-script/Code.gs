/**
 * MGT 171 simulations . Google Sheets receiver
 * Paste into Extensions > Apps Script of your results sheet, then Deploy > New deployment > Web app
 * (Execute as: Me . Who has access: Anyone). Copy the /exec URL into config.js.
 *
 * Tabs created automatically:
 *   one tab per simulation (strategy, process, quality, forecasting, inventory, beergame) with every event
 *   Summary . one row per finished attempt with the score fields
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

function doGet() {
  return ContentService.createTextOutput("MGT 171 receiver is running.");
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
