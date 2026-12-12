const DATA_KEY = "multi_progress_planner_v1";
const SNAPSHOT_KEY = "multi_progress_planner_snapshots_v1";
const todayKey = () => new Date().toLocaleDateString("sv-SE");

export const dataService = {
  initialize(data) {
    if (!this.load()) localStorage.setItem(DATA_KEY, JSON.stringify(data));
  },
  load() {
    try { return JSON.parse(localStorage.getItem(DATA_KEY) || "null"); }
    catch { return null; }
  },
  save(data) {
    const current = this.load();
    if (current) {
      const snapshots = this.snapshots();
      const today = todayKey();
      if (!snapshots.some(item => item.date === today)) {
        snapshots.unshift({ id: crypto.randomUUID(), date: today, createdAt: new Date().toISOString(), data: current });
        localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshots.filter(item => item.date >= new Date(Date.now() - 30 * 86400000).toLocaleDateString("sv-SE"))));
      }
    }
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
  },
  snapshots() {
    try { return JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || "[]"); }
    catch { return []; }
  },
  restore(id) {
    const snapshot = this.snapshots().find(item => item.id === id);
    if (!snapshot) throw new Error("找不到還原點");
    const current = this.load();
    const snapshots = this.snapshots();
    if (current && !snapshots.some(item => item.date === todayKey())) {
      snapshots.unshift({ id: crypto.randomUUID(), date: todayKey(), createdAt: new Date().toISOString(), data: current });
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshots.filter(item => item.date >= new Date(Date.now() - 30 * 86400000).toLocaleDateString("sv-SE"))));
    }
    localStorage.setItem(DATA_KEY, JSON.stringify(snapshot.data));
    return snapshot.data;
  },
  clear() { localStorage.removeItem(DATA_KEY); localStorage.removeItem(SNAPSHOT_KEY); }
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
    for (const exam of subject.exams){claimId(exam,"考試");if (typeof exam.name !== "string" || !exam.name.trim() || !validDate(exam.date) || !Number.isFinite(exam.score) || !Number.isFinite(exam.maxScore) || exam.maxScore <= 0 || exam.score < 0 || exam.score > exam.maxScore) throw new Error("考試分數或日期不合法")}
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
