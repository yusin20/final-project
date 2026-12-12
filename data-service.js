const DATA_KEY = "multi_progress_planner_v1";
const SNAPSHOT_KEY = "multi_progress_planner_snapshots_v1";
const todayKey = () => new Date().toLocaleDateString("sv-SE");
const retentionCutoff = () => new Date(Date.now() - 60 * 86400000).toLocaleDateString("sv-SE");
const ownerKey = ownerUid => ownerUid || null;

export const dataService = {
  initialize(data) {
    if (!this.load()) localStorage.setItem(DATA_KEY, JSON.stringify(data));
  },
  load() {
    try { return JSON.parse(localStorage.getItem(DATA_KEY) || "null"); }
    catch { return null; }
  },
  save(data, {ownerUid = null, forceSnapshot = false, reason = "before-change"} = {}) {
    const current = this.load();
    if (current && JSON.stringify(current) !== JSON.stringify(data) && !this.backup(current, {ownerUid, force: forceSnapshot, reason})) {
      throw new Error("無法建立本機還原點，為保護舊資料已停止覆寫。請先匯出 JSON 或清出瀏覽器儲存空間後重試。");
    }
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
  },
  backup(data, {ownerUid = null, force = false, reason = "manual-backup"} = {}) {
    if (!data || typeof data !== "object") return false;
    const hasContent = ["subjects", "tasks", "projects", "workTasks", "monthlyGoals", "suggestions", "timetable", "otherTasks"].some(key => Array.isArray(data[key]) && data[key].length) || Boolean(data.annualNote || data.dashboardQuote);
    if (!hasContent) return true;
    try {
      const snapshots = this.allSnapshots(), owner = ownerKey(ownerUid), serialized = JSON.stringify(data);
      const previous = snapshots.find(item => ownerKey(item.ownerUid) === owner && JSON.stringify(item.data) === serialized);
      if (previous) return true;
      if (!force && snapshots.some(item => ownerKey(item.ownerUid) === owner && item.date === todayKey())) return true;
      snapshots.unshift({id: crypto.randomUUID(), ownerUid: owner, date: todayKey(), createdAt: new Date().toISOString(), reason, data: JSON.parse(serialized)});
      const retained = snapshots.filter(item => item.date >= retentionCutoff()).slice(0, 120);
      for (let size = retained.length; size >= 1; size = Math.floor(size / 2)) {
        try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(retained.slice(0, size))); return true; }
        catch { if (size === 1) return false; }
      }
    } catch {}
    return false;
  },
  allSnapshots() {
    try { const value = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || "[]"); return Array.isArray(value) ? value : []; }
    catch { return []; }
  },
  snapshots(ownerUid = null) {
    const owner = ownerKey(ownerUid);
    return this.allSnapshots().filter(item => ownerKey(item.ownerUid) === owner && item.date >= retentionCutoff());
  },
  adoptLegacySnapshots(ownerUid) {
    const snapshots = this.allSnapshots();
    let changed = false;
    for (const item of snapshots) if (item.ownerUid === undefined || item.ownerUid === null) { item.ownerUid = ownerUid; changed = true; }
    if (changed) { try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshots)); } catch {} }
  },
  restore(id, ownerUid = null) {
    const snapshot = this.snapshots(ownerUid).find(item => item.id === id);
    if (!snapshot) throw new Error("找不到還原點");
    const current = this.load();
    if (current && !this.backup(current, {ownerUid, force: true, reason: "before-restore"})) {
      throw new Error("無法保存目前資料，為保護資料已取消還原。請先匯出 JSON 或清出瀏覽器儲存空間後重試。");
    }
    localStorage.setItem(DATA_KEY, JSON.stringify(snapshot.data));
    return snapshot.data;
  },
  clear({clearSnapshots = false} = {}) { localStorage.removeItem(DATA_KEY); if (clearSnapshots) localStorage.removeItem(SNAPSHOT_KEY); }
};

export function validateBackup(value, {expectedUid} = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value) || value.schemaVersion !== 1) throw new Error("備份版本不相容");
  const ownerUid=value.ownerUid||value.userId||value.uid;
  if(expectedUid&&ownerUid&&ownerUid!==expectedUid)throw new Error("此備份屬於另一個 Google 帳號，不能匯入目前帳號。");
  const backup={...value};
  delete backup.ownerUid;delete backup.userId;delete backup.uid;delete backup.exportedAt;
  if (backup.timetable === undefined) backup.timetable = [];
  if (backup.otherTasks === undefined) backup.otherTasks = [];
  if (backup.dashboardQuote !== undefined && (typeof backup.dashboardQuote !== "string" || backup.dashboardQuote.length > 120)) throw new Error("勵志小語格式不正確");
  for (const key of ["subjects", "tasks", "projects", "workTasks", "monthlyGoals", "suggestions", "timetable", "otherTasks"]) {
    if (!Array.isArray(backup[key])) throw new Error(`備份資料缺少 ${key}`);
  }
  const ids = new Set();
  const claimId=(item,label)=>{
    if(!item||typeof item!=="object"||Array.isArray(item)||typeof item.id!=="string"||!item.id.trim()||ids.has(item.id))throw new Error(`${label}識別資料格式不正確`);
    ids.add(item.id);
  };
  const validDate = date => {
    if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
    const parsed=new Date(`${date}T00:00:00`);
    return !Number.isNaN(parsed.getTime())&&parsed.toLocaleDateString("sv-SE")===date;
  };
  for (const collection of ["subjects", "tasks", "projects", "workTasks", "monthlyGoals", "suggestions", "timetable", "otherTasks"]) {
    for (const item of backup[collection]) claimId(item,"備份內容");
  }
  for (const subject of backup.subjects) {
    if (typeof subject.name !== "string" || !subject.name.trim() || subject.name.length > 50 || !Array.isArray(subject.units) || !Array.isArray(subject.exams) || (subject.examDate&&!validDate(subject.examDate))) throw new Error("科目資料格式不正確");
    const validateUnits=units=>{for(const unit of units){claimId(unit,"單元");if(typeof unit.name!=="string"||!unit.name.trim()||unit.name.length>100||typeof unit.done!=="boolean"||(unit.children!==undefined&&!Array.isArray(unit.children)))throw new Error("單元資料格式不正確");if(unit.children)validateUnits(unit.children)}};
    validateUnits(subject.units);
    for (const exam of subject.exams){claimId(exam,"考試");const hasScore=exam.score!==undefined&&exam.score!==null&&exam.score!=='';if(typeof exam.name!=="string"||!exam.name.trim()||!validDate(exam.date)||!Number.isFinite(exam.maxScore)||exam.maxScore<=0||(hasScore&&(!Number.isFinite(exam.score)||exam.score<0||exam.score>exam.maxScore))||(exam.type!==undefined&&!['小考','大考','major','exam','quiz'].includes(String(exam.type).trim().toLowerCase()))||(exam.range!==undefined&&(typeof exam.range!=="string"||exam.range.length>200)))throw new Error("考試資料、分數或日期不合法");if(exam.type!==undefined){const legacyType=String(exam.type).trim().toLowerCase();if(['major','exam'].includes(legacyType))exam.type='大考';else if(legacyType==='quiz')exam.type='小考'} }
  }
  for (const project of backup.projects){
    if (typeof project.name !== "string" || !project.name.trim() || project.name.length > 60 || !Array.isArray(project.phases) || !Array.isArray(project.results) || (project.dueDate&&!validDate(project.dueDate))) throw new Error("工作項目資料格式不正確");
    for(const phase of project.phases){claimId(phase,"階段");if(typeof phase.name!=="string"||!phase.name.trim()||typeof phase.done!=="boolean")throw new Error("工作階段資料格式不正確")}
    for(const result of project.results){claimId(result,"成果");if(typeof result.name!=="string"||!result.name.trim()||result.name.length>120||!validDate(result.date)||(result.note!==undefined&&typeof result.note!=="string"))throw new Error("工作成果資料格式不正確")}
  }
  for (const task of [...backup.tasks, ...backup.workTasks]) {
    if (typeof task.title !== "string" || !task.title.trim() || task.title.length > 120 || !validDate(task.date) || typeof task.done!=="boolean") throw new Error("任務名稱、狀態或日期不合法");
    if (task.taskGroupId!==undefined&&(typeof task.taskGroupId!=="string"||!task.taskGroupId.trim()||task.taskGroupId.length>160)) throw new Error("任務分組資料格式不正確");
    if (task.daypart!==undefined&&!['unscheduled','morning','midday','evening'].includes(task.daypart)) throw new Error("任務時段資料不正確");
    if (task.daypartOrder!==undefined&&(!Number.isInteger(task.daypartOrder)||task.daypartOrder<0||task.daypartOrder>10000)) throw new Error("任務順序資料不正確");
    if (task.completedAt!==undefined&&!validDate(task.completedAt)) throw new Error("任務完成日期不合法");
    if (task.carriedOverFrom!==undefined&&!validDate(task.carriedOverFrom)) throw new Error("任務順延日期不合法");
  }
  for (const task of backup.suggestions) if (typeof task.title !== "string" || !task.title.trim() || task.title.length > 120 || !validDate(task.date)) throw new Error("建議任務名稱或日期不合法");
  for (const goal of backup.monthlyGoals) if (typeof goal.title !== "string" || !goal.title.trim() || !/^\d{4}-(0[1-9]|1[0-2])$/.test(goal.month) || !["study", "work"].includes(goal.mode)) throw new Error("月目標格式不正確");
  const validTime = time => typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  for (const item of backup.timetable) if (typeof item.title !== "string" || !item.title.trim() || item.title.length > 80 || !Number.isInteger(item.dayOfWeek) || item.dayOfWeek < 1 || item.dayOfWeek > 7 || !validTime(item.startTime) || !validTime(item.endTime) || item.startTime >= item.endTime || (item.location && item.location.length > 80) || (item.teacher && item.teacher.length > 60) || (item.note && item.note.length > 120)) throw new Error("課表課程資料不合法");
  for (const task of backup.otherTasks) {
    if (typeof task.title !== "string" || !task.title.trim() || task.title.length > 120 || typeof task.done !== "boolean" || (task.dueDate && !validDate(task.dueDate))) throw new Error("其他待辦資料格式不正確");
    if (task.daypart!==undefined&&!['unscheduled','morning','midday','evening'].includes(task.daypart)) throw new Error("其他待辦時段資料不正確");
    if (task.daypartOrder!==undefined&&(!Number.isInteger(task.daypartOrder)||task.daypartOrder<0||task.daypartOrder>10000)) throw new Error("其他待辦順序資料不正確");
    if (task.completedAt!==undefined&&!validDate(task.completedAt)) throw new Error("其他待辦完成日期不合法");
    if (task.carriedOverFrom!==undefined&&!validDate(task.carriedOverFrom)) throw new Error("其他待辦順延日期不合法");
  }
  return backup;
}
