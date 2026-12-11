const weekdayNames = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
const today = new Date().toLocaleDateString('sv-SE');

const dateLabel = date => date === today ? '今天' : date || '未設定日期';
const cleanQuestion = question => String(question || '').toLocaleLowerCase().replace(/[\s，。？！、,.!?;；：:「」『』"'（）()【】]/g, '');
const hasAny = (question, phrases) => phrases.some(phrase => question.includes(phrase));
const toIsoDate = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;

function pendingItems(data) {
  const subjects = new Map((data.subjects || []).map(item => [item.id, item.name]));
  const projects = new Map((data.projects || []).map(item => [item.id, item.name]));
  return [
    ...(data.tasks || []).filter(item => !item.done).map(item => ({...item, owner: subjects.get(item.subjectId)})),
    ...(data.workTasks || []).filter(item => !item.done).map(item => ({...item, owner: projects.get(item.projectId)})),
    ...(data.otherTasks || []).filter(item => !item.done).map(item => ({...item, date: item.dueDate, owner: '其他事項'}))
  ];
}

function scheduleAnswer(question, data) {
  const lessons = [...(data.timetable || [])].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  let targetDay = null;
  let dayLabel = '';
  if (hasAny(question, ['今天', '今日'])) {
    const day = new Date(`${today}T00:00:00`).getDay();
    targetDay = day === 0 ? 7 : day;
    dayLabel = '今天';
  } else {
    const weekday = weekdayNames.findIndex((name, index) => index > 0 && question.includes(name));
    if (weekday > 0) {
      targetDay = weekday;
      dayLabel = weekdayNames[weekday];
    }
  }
  const selected = targetDay ? lessons.filter(item => Number(item.dayOfWeek) === targetDay) : lessons;
  if (!selected.length) return targetDay ? `${dayLabel}沒有排定課程。` : '目前還沒有課表資料。可以到「課表」新增每週課程。';
  const heading = targetDay ? `${dayLabel}有 ${selected.length} 堂課` : `你的每週課表有 ${selected.length} 堂課`;
  return `${heading}：\n${selected.slice(0, 10).map(item => `・${weekdayNames[item.dayOfWeek]} ${item.startTime}–${item.endTime} ${item.title}${item.location ? `（${item.location}）` : ''}`).join('\n')}${selected.length > 10 ? `\n還有 ${selected.length - 10} 堂課未列出。` : ''}`;
}

function dateRangeFor(question) {
  const start = new Date(`${today}T00:00:00`);
  const offset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - offset + (hasAny(question, ['下週', '下星期', '下禮拜']) ? 7 : 0));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return [toIsoDate(start), toIsoDate(end)];
}

function taskListAnswer(items, heading) {
  if (!items.length) return `${heading}沒有未完成事項。`;
  const lines = items.slice(0, 8).map(item => `・${item.title}${item.owner ? `（${item.owner}）` : ''}${item.date ? `－${dateLabel(item.date)}` : ''}`);
  return `${heading}有 ${items.length} 項未完成：\n${lines.join('\n')}${items.length > lines.length ? `\n還有 ${items.length - lines.length} 項未列出。` : ''}`;
}

function answerFor(question, data) {
  const q = cleanQuestion(question);
  const items = pendingItems(data);

  if (hasAny(q, ['課表', '課程表', '上課', '有課', '哪天上課', '幾點上課', '星期幾'])) {
    return scheduleAnswer(q, data);
  }

  if (hasAny(q, ['成績', '分數', '考試', '測驗', '考得如何', '考幾分'])) {
    const exams = (data.subjects || []).flatMap(subject => (subject.exams || []).map(exam => ({...exam, subject: subject.name}))).sort((a, b) => b.date.localeCompare(a.date));
    if (!exams.length) return '目前還沒有考試成績紀錄。新增科目後，可以在「成績紀錄」記下考試結果。';
    return `目前有 ${exams.length} 筆考試紀錄，最近的幾筆是：\n${exams.slice(0, 6).map(item => `・${item.subject}：${item.name} ${item.score}/${item.maxScore}（${item.date}）`).join('\n')}`;
  }

  const asksForTasks = hasAny(q, [
    '待辦', '任務', '要做', '該做', '做什麼', '做啥', '事情', '作業', '功課',
    '讀書', '複習', '未完成', '尚未完成', '還沒完成', '沒做完', '清單', '安排',
    '截止', '到期', '需要完成', '要完成', '有哪些事', '哪些事', '有什麼事',
    '什麼事', '還要做什麼', '有哪些要做', '有哪些事情', '哪些事情', 'todo', 'to do'
  ]);
  if (hasAny(q, ['其他待辦', '其他事項', '生活待辦', '個人待辦'])) {
    const other = (data.otherTasks || []).filter(item => !item.done).map(item => ({...item, date: item.dueDate, owner: ''}));
    return taskListAnswer(other, '其他待辦目前');
  }

  if (asksForTasks) {
    if (hasAny(q, ['今天', '今日'])) {
      return taskListAnswer(items.filter(item => item.date === today), '今天');
    }
    if (hasAny(q, ['本週', '這週', '這星期', '這禮拜', '下週', '下星期', '下禮拜'])) {
      const [first, last] = dateRangeFor(q);
      const weekly = items.filter(item => item.date && item.date >= first && item.date <= last);
      return taskListAnswer(weekly, hasAny(q, ['下週', '下星期', '下禮拜']) ? '下週' : '本週');
    }
    if (!items.length) return '目前沒有未完成的待辦。你可以到「週計劃」或「其他待辦」新增事項。';
    return taskListAnswer(items, '目前');
  }

  if (hasAny(q, ['進度', '規劃', '年度目標', '月目標', '科目', '各科', '學科', '學習狀況', '學習情況', '學得如何', '工作項目'])) {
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
  return '我目前可以整理待辦、今天或本週任務、每週課表、成績和學習進度。你可以換個說法再問，或直接點下方的常用問題。';
}

export const aiService = {
  async ask(question, data) {
    await new Promise(resolve => setTimeout(resolve, 250));
    return answerFor(question.trim(), data);
  }
};
