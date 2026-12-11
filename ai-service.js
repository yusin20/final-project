const weekdayNames = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
const weekdayAliases = [
  [], ['星期一','週一','周一','禮拜一'], ['星期二','週二','周二','禮拜二'],
  ['星期三','週三','周三','禮拜三'], ['星期四','週四','周四','禮拜四'],
  ['星期五','週五','周五','禮拜五'], ['星期六','週六','周六','禮拜六'],
  ['星期日','星期天','週日','週天','周日','周天','禮拜日','禮拜天']
];
const questionSuggestions = [
  '我今天還有哪些待辦？', '這週還有什麼事情要完成？', '我星期一有什麼課？',
  '最近考試成績如何？', '各科目前進度如何？', '我的其他待辦有哪些？'
];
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
    const weekday = weekdayAliases.findIndex((names, index) => index > 0 && names.some(name => question.includes(name)));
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
  start.setDate(start.getDate() - offset + (hasAny(question, ['下週', '下星期', '下禮拜', '下周']) ? 7 : 0));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return [toIsoDate(start), toIsoDate(end)];
}

function taskListAnswer(items, heading) {
  if (!items.length) return `${heading}沒有未完成事項。`;
  const lines = items.slice(0, 8).map(item => `・${item.title}${item.owner ? `（${item.owner}）` : ''}${item.date ? `－${dateLabel(item.date)}` : ''}`);
  return `${heading}有 ${items.length} 項未完成：\n${lines.join('\n')}${items.length > lines.length ? `\n還有 ${items.length - lines.length} 項未列出。` : ''}`;
}

function requestedOwner(question, data) {
  const owners = [
    ...(data.subjects || []).filter(item => !item.archived),
    ...(data.projects || []).filter(item => !item.archived)
  ];
  return owners.find(owner => question.includes(cleanQuestion(owner.name))) || null;
}

function taskTimeframe(question) {
  if (hasAny(question, ['今天', '今日'])) return 'today';
  if (hasAny(question, ['明天', '明日'])) return 'tomorrow';
  if (hasAny(question, ['下週', '下星期', '下禮拜', '下周'])) return 'nextWeek';
  if (hasAny(question, ['本週', '這週', '這星期', '這禮拜', '本周', '這周', '週末', '周末'])) return 'thisWeek';
  return 'all';
}

function scopedTaskItems(items, owner) {
  if (!owner) return items;
  return items.filter(item => item.owner === owner.name);
}

function recommendationAnswer(items, owner, timeframe) {
  let candidates = scopedTaskItems(items, owner);
  let period = '';
  if (timeframe === 'today') {
    candidates = candidates.filter(item => item.date === today);
    period = '今天';
  } else if (timeframe === 'tomorrow') {
    const date = new Date(`${today}T00:00:00`);
    date.setDate(date.getDate() + 1);
    candidates = candidates.filter(item => item.date === toIsoDate(date));
    period = '明天';
  } else if (timeframe === 'thisWeek' || timeframe === 'nextWeek') {
    const [first, last] = dateRangeFor(timeframe === 'nextWeek' ? '下週' : '本週');
    candidates = candidates.filter(item => item.date && item.date >= first && item.date <= last);
    period = timeframe === 'nextWeek' ? '下週' : '本週';
  }
  candidates.sort((a, b) => (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'));
  if (!candidates.length) return `${period ? `${period}目前` : '目前'}沒有未完成事項。可以先到週計劃新增一個小任務。`;
  const first = candidates[0];
  const second = candidates[1];
  const label = period ? `${period}建議先做` : '建議先做';
  const date = first.date ? `（${first.date < today ? '已逾期，' : ''}${dateLabel(first.date)}）` : '';
  return `${label}：${first.title}${first.owner ? `（${first.owner}）` : ''}${date}。${second ? `接著可以做「${second.title}」${second.date ? `（${dateLabel(second.date)}）` : ''}。` : '完成後再回來安排下一項。'}`;
}

function answerFor(question, data) {
  const q = cleanQuestion(question);
  const items = pendingItems(data);

  const mentionsWeekday = weekdayAliases.some(names => names.some(name => q.includes(name)));
  if (hasAny(q, ['課表', '課程表', '上課', '有課', '哪天上課', '幾點上課', '星期幾', '空堂', '第幾堂', '幾堂', '堂課', '什麼課', '哪堂課']) || (mentionsWeekday && hasAny(q, ['課', '上學', '空堂']))) {
    return scheduleAnswer(q, data);
  }

  const owner = requestedOwner(q, data);

  if (hasAny(q, ['成績', '分數', '幾分', '考試', '測驗', '段考', '考得如何', '考幾分', '考得好嗎', '考得怎樣'])) {
    const subjects = (data.subjects || []).filter(subject => !owner || subject.id === owner.id);
    const exams = subjects.flatMap(subject => (subject.exams || []).map(exam => ({...exam, subject: subject.name}))).sort((a, b) => b.date.localeCompare(a.date));
    if (!exams.length) return '目前還沒有考試成績紀錄。新增科目後，可以在「成績紀錄」記下考試結果。';
    return `目前有 ${exams.length} 筆考試紀錄，最近的幾筆是：\n${exams.slice(0, 6).map(item => `・${item.subject}：${item.type?`${item.type==='quiz'?'小考':'大考'} `:''}${item.name} ${item.score}/${item.maxScore}（${item.date}）`).join('\n')}`;
  }

  const asksForTasks = hasAny(q, [
    '待辦', '任務', '要做', '該做', '做什麼', '做啥', '事情', '作業', '功課',
    '還要', '還剩', '剩下', '要交', '該交', '準備什麼', '沒做完', '未完成',
    '尚未完成', '還沒完成', '清單', '安排', '截止', '到期', '需要完成', '要完成',
    '有哪些事', '哪些事', '有什麼事', '什麼事', '還有什麼', '還有多少',
    '有哪些要做', '有哪些事情', '哪些事情', 'todo', 'to do'
  ]);
  if (hasAny(q, ['其他待辦', '其他事項', '生活待辦', '個人待辦'])) {
    const other = (data.otherTasks || []).filter(item => !item.done).map(item => ({...item, date: item.dueDate, owner: ''}));
    return taskListAnswer(other, '其他待辦目前');
  }

  const asksForRecommendation = hasAny(q, ['建議', '推薦', '比較好', '先做什麼', '先做哪個', '先做哪一個', '優先', '可以做什麼', '我能做什麼', '下一步', '應該先']);
  if (asksForRecommendation) {
    return recommendationAnswer(items, owner, taskTimeframe(q));
  }

  if (asksForTasks) {
    const scoped = scopedTaskItems(items, owner);
    const timeframe = taskTimeframe(q);
    if (timeframe === 'today') {
      return taskListAnswer(scoped.filter(item => item.date === today), owner ? `${owner.name}今天` : '今天');
    }
    if (timeframe === 'tomorrow') {
      const tomorrow = new Date(`${today}T00:00:00`);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return taskListAnswer(scoped.filter(item => item.date === toIsoDate(tomorrow)), owner ? `${owner.name}明天` : '明天');
    }
    if (timeframe === 'thisWeek' || timeframe === 'nextWeek') {
      const [first, last] = dateRangeFor(q);
      const weekly = scoped.filter(item => item.date && item.date >= first && item.date <= last);
      const label = timeframe === 'nextWeek' ? '下週' : '本週';
      return taskListAnswer(weekly, owner ? `${owner.name}${label}` : label);
    }
    if (!scoped.length) return owner ? `${owner.name}目前沒有未完成事項。` : '目前沒有未完成的待辦。你可以到「週計劃」或「其他待辦」新增事項。';
    return taskListAnswer(scoped, owner ? `${owner.name}目前` : '目前');
  }

  if (hasAny(q, ['進度', '規劃', '年度目標', '月目標', '科目', '各科', '學科', '學習狀況', '學習情況', '學得如何', '學到哪', '讀到哪', '完成多少', '工作項目', '加強', '落後', '怎麼樣', '怎樣', '表現']) || (owner && hasAny(q, ['如何', '怎麼了', '狀況', '情況']))) {
    const subjects = (data.subjects || []).filter(item => !item.archived && (!owner || item.id === owner.id));
    const projects = (data.projects || []).filter(item => !item.archived && (!owner || item.id === owner.id));
    if (!subjects.length && !projects.length) return '目前規劃是空白的。新增科目或工作項目後，我就能根據進度幫你整理。';
    const lines = [
      ...subjects.map(item => {
        const progressUnits = (item.units || []).flatMap(unit => Array.isArray(unit.children) && unit.children.length ? unit.children : [unit]);
        const total = progressUnits.length;
        const done = progressUnits.filter(unit => unit.done).length;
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

  const text = !items.length && !(data.subjects || []).length && !(data.projects || []).length && !(data.timetable || []).length
    ? '目前還沒有規劃資料。你可以先新增科目、課表、週任務或其他待辦，再問我相關內容。'
    : '我還不確定你想查哪一類資料。可以點下面的問題選項，或試著補上「今天／本週」、「課表」、「成績」、「進度」或科目名稱。';
  return {text, suggestions: questionSuggestions};
}

export const aiService = {
  async ask(question, data) {
    await new Promise(resolve => setTimeout(resolve, 250));
    const result = answerFor(question.trim(), data);
    return typeof result === 'string' ? {text: result, suggestions: []} : result;
  }
};
