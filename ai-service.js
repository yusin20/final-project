const weekdayNames = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
const today = new Date().toLocaleDateString('sv-SE');

const dateLabel = date => date === today ? '今天' : date || '未設定日期';

function pendingItems(data) {
  const subjects = new Map((data.subjects || []).map(item => [item.id, item.name]));
  const projects = new Map((data.projects || []).map(item => [item.id, item.name]));
  return [
    ...(data.tasks || []).filter(item => !item.done).map(item => ({...item, owner: subjects.get(item.subjectId)})),
    ...(data.workTasks || []).filter(item => !item.done).map(item => ({...item, owner: projects.get(item.projectId)})),
    ...(data.otherTasks || []).filter(item => !item.done).map(item => ({...item, date: item.dueDate, owner: '其他事項'}))
  ];
}

function answerFor(question, data) {
  const items = pendingItems(data);
  if (/今天|今日/.test(question)) {
    const todaysItems = items.filter(item => item.date === today);
    if (!todaysItems.length) return '今天沒有排定的未完成事項。若有臨時要記錄的事情，可以新增到「其他待辦」。';
    return `今天有 ${todaysItems.length} 項待完成：\n${todaysItems.map(item => `・${item.title}${item.owner ? `（${item.owner}）` : ''}`).join('\n')}`;
  }
  if (/待辦|任務|todo/i.test(question)) {
    if (!items.length) return '目前沒有未完成的待辦。你可以到「週計劃」或「其他待辦」新增事項。';
    const lines = items.slice(0, 8).map(item => `・${item.title}${item.owner ? `（${item.owner}）` : ''}－${dateLabel(item.date)}`);
    return `目前有 ${items.length} 項未完成：\n${lines.join('\n')}${items.length > lines.length ? `\n還有 ${items.length - lines.length} 項未列出。` : ''}`;
  }
  if (/課表|上課|哪天有課/.test(question)) {
    const lessons = [...(data.timetable || [])].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
    if (!lessons.length) return '目前還沒有課表資料。可以到「課表」新增每週課程。';
    return `你的每週課表有 ${lessons.length} 堂課：\n${lessons.slice(0, 10).map(item => `・${weekdayNames[item.dayOfWeek]} ${item.startTime}–${item.endTime} ${item.title}${item.location ? `（${item.location}）` : ''}`).join('\n')}`;
  }
  if (/成績|考試|分數/.test(question)) {
    const exams = (data.subjects || []).flatMap(subject => (subject.exams || []).map(exam => ({...exam, subject: subject.name}))).sort((a, b) => b.date.localeCompare(a.date));
    if (!exams.length) return '目前還沒有考試成績紀錄。新增科目後，可以在「成績紀錄」記下考試結果。';
    return `目前有 ${exams.length} 筆考試紀錄，最近的幾筆是：\n${exams.slice(0, 6).map(item => `・${item.subject}：${item.name} ${item.score}/${item.maxScore}（${item.date}）`).join('\n')}`;
  }
  if (/進度|完成|規劃/.test(question)) {
    const subjects = (data.subjects || []).filter(item => !item.archived);
    const projects = (data.projects || []).filter(item => !item.archived);
    if (!subjects.length && !projects.length) return '目前規劃是空白的。新增科目或工作項目後，我就能根據進度幫你整理。';
    const lines = [
      ...subjects.map(item => {
        const total = item.units?.length || 0;
        const done = item.units?.filter(unit => unit.done).length || 0;
        return `・${item.name}：${total ? `${done}/${total} 單元（${Math.round(done / total * 100)}%）` : '尚未設定單元'}`;
      }),
      ...projects.map(item => {
        const tasks = (data.workTasks || []).filter(task => task.projectId === item.id);
        const done = tasks.filter(task => task.done).length;
        return `・${item.name}：${tasks.length ? `${done}/${tasks.length} 項工作完成` : '尚未安排工作'}`;
      })
    ];
    return `目前有 ${subjects.length} 個科目和 ${projects.length} 個工作項目：\n${lines.join('\n')}\n另有 ${items.length} 項待辦尚未完成。`;
  }
  if (!items.length && !(data.subjects || []).length && !(data.projects || []).length && !(data.timetable || []).length) {
    return '目前還沒有規劃資料。你可以先新增科目、課表、週任務或其他待辦，再問我相關內容。';
  }
  return `我目前能根據你的規劃資料整理待辦、課表、成績和進度。目前有 ${items.length} 項未完成待辦。你可以直接問「我還有哪些待辦？」或「我的課表是什麼？」`;
}

export const aiService = {
  async ask(question, data) {
    await new Promise(resolve => setTimeout(resolve, 350));
    return answerFor(question.trim(), data);
  }
};
