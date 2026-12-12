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

export function validateBackup(value) {
  if (!value || typeof value !== "object" || value.schemaVersion !== 1) throw new Error("備份版本不相容");
  if (value.timetable === undefined) value.timetable = [];
  if (value.otherTasks === undefined) value.otherTasks = [];
  if (value.annualPlans === undefined) value.annualPlans = [];
  if (value.taskOrderByDate === undefined) value.taskOrderByDate = {};
  if (!value.taskOrderByDate || typeof value.taskOrderByDate !== "object" || Array.isArray(value.taskOrderByDate)) throw new Error("每日任務順序格式不正確");
  for (const subject of value.subjects || []) if (subject && subject.plannedExams === undefined) subject.plannedExams = [];
  if (value.dashboardQuote !== undefined && (typeof value.dashboardQuote !== "string" || value.dashboardQuote.length > 120)) throw new Error("勵志小語格式不正確");
  for (const key of ["subjects", "tasks", "projects", "workTasks", "monthlyGoals", "annualPlans", "suggestions", "timetable", "otherTasks"]) {
    if (!Array.isArray(value[key])) throw new Error(`備份資料缺少 ${key}`);
  }
  const ids = new Set();
  const validDate = date => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00`));
  for (const collection of ["subjects", "tasks", "projects", "workTasks", "monthlyGoals", "annualPlans", "suggestions", "timetable"]) {
    for (const item of value[collection]) {
      if (!item || typeof item !== "object" || typeof item.id !== "string" || ids.has(item.id)) throw new Error("備份內容格式不正確");
      ids.add(item.id);
    }
  }
  for (const plan of value.annualPlans) {
    if (!plan || !["study", "work"].includes(plan.mode) || !Number.isInteger(plan.year) || plan.year < 2000 || plan.year > 2100 || !Number.isInteger(plan.month) || plan.month < 1 || plan.month > 12 || typeof plan.title !== "string" || !plan.title.trim() || plan.title.length > 120 || typeof plan.done !== "boolean" || (plan.completedAt !== undefined && !validDate(plan.completedAt))) throw new Error("年度月份計畫格式不正確");
  }
  const unitIds = new Set();
  const unitOwners = new Map();
  const validateUnits = (units, allowBranches = true, ownerId = "") => {
    for (const unit of units) {
      if (!unit || typeof unit.id !== "string" || !unit.id || unitIds.has(unit.id) || typeof unit.name !== "string" || !unit.name.trim() || unit.name.length > 100 || typeof unit.done !== "boolean") throw new Error("單元資料格式不正確");
      unitIds.add(unit.id);
      unitOwners.set(unit.id, ownerId);
      if (unit.children !== undefined) {
        if (!allowBranches || !Array.isArray(unit.children)) throw new Error("單元任務格式不正確");
        validateUnits(unit.children, false, ownerId);
      }
    }
  };
  for (const subject of value.subjects) {
    if (typeof subject.name !== "string" || subject.name.length > 50 || !Array.isArray(subject.units) || !Array.isArray(subject.exams)) throw new Error("科目資料格式不正確");
    if (subject.examType !== undefined && !["", "quiz", "major"].includes(subject.examType)) throw new Error("考試類型不正確");
    if (!Array.isArray(subject.plannedExams)) throw new Error("考試計畫格式不正確");
    for (const plan of subject.plannedExams) {
      if (!plan || typeof plan.id !== "string" || !plan.id || ids.has(plan.id) || typeof plan.name !== "string" || !plan.name.trim() || plan.name.length > 100 || !validDate(plan.date) || !["quiz", "major"].includes(plan.type) || typeof plan.scope !== "string" || !plan.scope.trim() || plan.scope.length > 500) throw new Error("考試計畫資料不正確");
      ids.add(plan.id);
    }
    validateUnits(subject.units, true, subject.id);
    for (const exam of subject.exams) if (typeof exam.name !== "string" || !validDate(exam.date) || !Number.isFinite(exam.score) || !Number.isFinite(exam.maxScore) || exam.maxScore <= 0 || exam.score < 0 || exam.score > exam.maxScore || (exam.type !== undefined && !["quiz", "major"].includes(exam.type))) throw new Error("考試分數、類型或日期不合法");
  }
  for (const task of value.tasks) {
    if (task.unitId !== undefined && (typeof task.unitId !== "string" || unitOwners.get(task.unitId) !== task.subjectId)) throw new Error("週任務對應的單元不正確");
    if (task.topicUnitId !== undefined && (typeof task.topicUnitId !== "string" || unitOwners.get(task.topicUnitId) !== task.subjectId)) throw new Error("週任務所屬單元不正確");
  }
  for (const project of value.projects) if (typeof project.name !== "string" || project.name.length > 60 || !Array.isArray(project.phases) || !Array.isArray(project.results)) throw new Error("工作項目資料格式不正確");
  for (const task of [...value.tasks, ...value.workTasks, ...value.suggestions]) {
    if (typeof task.title !== "string" || task.title.length > 120 || !validDate(task.date)) throw new Error("任務名稱或日期不合法");
    if (task.scheduleDates !== undefined && (!Array.isArray(task.scheduleDates) || task.scheduleDates.some(date => !validDate(date)))) throw new Error("任務排程日期格式不正確");
  }
  for (const [date, order] of Object.entries(value.taskOrderByDate)) {
    if (!validDate(date) || !Array.isArray(order) || order.some(key => typeof key !== "string" || !key || key.length > 200) || new Set(order).size !== order.length) throw new Error("每日任務順序格式不正確");
  }
  for (const goal of value.monthlyGoals) if (typeof goal.title !== "string" || !/^\d{4}-\d{2}$/.test(goal.month) || !["study", "work"].includes(goal.mode)) throw new Error("月目標格式不正確");
  const validTime = time => typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  for (const item of value.timetable) if (typeof item.title !== "string" || !item.title.trim() || item.title.length > 80 || !Number.isInteger(item.dayOfWeek) || item.dayOfWeek < 1 || item.dayOfWeek > 7 || !validTime(item.startTime) || !validTime(item.endTime) || item.startTime >= item.endTime || (item.location && item.location.length > 80) || (item.teacher && item.teacher.length > 60) || (item.note && item.note.length > 120)) throw new Error("課表課程資料不合法");
  for (const task of value.otherTasks) if (typeof task.title !== "string" || !task.title.trim() || task.title.length > 120 || typeof task.done !== "boolean" || (task.dueDate && !validDate(task.dueDate))) throw new Error("其他待辦資料格式不正確");
  return value;
}
