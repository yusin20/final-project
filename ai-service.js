const weekdayNames = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
const weekdayAliases = [
  [], ['星期一','週一','周一','禮拜一'], ['星期二','週二','周二','禮拜二'],
  ['星期三','週三','周三','禮拜三'], ['星期四','週四','周四','禮拜四'],
  ['星期五','週五','周五','禮拜五'], ['星期六','週六','周六','禮拜六'],
  ['星期日','星期天','週日','週天','周日','周天','禮拜日','禮拜天']
];
const questionSuggestions = [
  '我今天還有哪些待辦？', '這週還有什麼事情要完成？', '我星期一有什麼課？',
  '最近考試成績如何？', '各科目前進度如何？', '我的其他待辦有哪些？',
  '成績曲線怎麼用出來？'
];
const today = new Date().toLocaleDateString('sv-SE');

const dateLabel = date => date === today ? '今天' : date || '未設定日期';
const cleanQuestion = question => String(question || '').toLocaleLowerCase()
  .replace(/代辦/g,'待辦').replace(/周/g,'週').replace(/课/g,'課')
  .replace(/怎么/g,'怎麼').replace(/有什么|有甚麼/g,'有什麼')
  .replace(/[\s，。？！、,.!?;；：:「」『』"'（）()【】]/g, '');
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

const featureHelpPhrases = [
  '怎麼用','怎麼使用','如何使用','怎麼操作','如何操作','操作流程','怎麼新增','如何新增',
  '怎麼安排','如何安排','怎麼設定','如何設定','怎麼排','如何排','怎麼建立','如何建立',
  '怎麼顯示','如何顯示','怎麼看','如何看','怎麼產生','如何產生','怎麼填','如何填','用法','在哪裡','找不到','功能在哪','教我用','教我操作',
  '功能介紹','功能說明','功能在哪','有沒有功能'
];
const featureRequestPhrases = ['我想要','我想新增','想新增','希望有','幫我加','幫我新增'];
const featureOverviewPhrases = [
  '有什麼功能','有哪些功能','哪些功能','有沒有功能','功能有哪些','功能有什麼','功能是什麼','功能介紹','功能說明','功能包含','功能列表','功能清單','包含哪些功能','包含什麼功能','功能是啥',
  '有啥功能','支援哪些功能','提供哪些功能','提供什麼功能','支援什麼功能','有甚麼功能'
];
const featureOverviewTopics = [
  {keys:['課表','課程表','固定課程','上課時間'],answer:'課表是每週固定課程的時間表，可按星期一到日查看課程時段。你可以新增、編輯或刪除課程；每堂課可填課程名稱、星期、開始與結束時間，也可加對應科目、教室／地點、教師和備註。課程會依日期與時間排列；若已選科目，課程卡片會使用該科目的顏色。操作流程：課表 →「＋ 新增課程」→ 填寫資料 → 儲存。'},
  {keys:['成績曲線','成績趨勢圖','成績圖表','成績變化圖','成績變化','分數曲線','成績趨勢'],answer:'成績紀錄可記下各科考試日期、名稱、分數和滿分；系統會依紀錄顯示成績變化，可在總覽比較所選科目，也能在成績紀錄查看單科。至少一筆會顯示資料點，兩筆以上才會連成曲線。'},
  {keys:['年度回顧','年末回顧','年度目標','每月計畫','月份計畫','打卡','年度規劃'],answer:'年度目標可安排每個月要完成的計畫，完成後打卡並累積今年的進度；年度結束時可回顧已完成的計畫、週任務和考試成績／工作成果。'},
  {keys:['小考','大考','考試計畫','考試計劃','考試倒數','考試範圍','新增考試'],answer:'考試功能可自行新增小考或大考，記錄科目、名稱、日期和考試範圍；未來考試會顯示在總覽倒數，也會加入月計劃。考完後可到成績紀錄輸入分數。'},
  {keys:['多天','多日','週計劃','週計畫','月計劃','單元任務','拖曳排序','預計時間'],answer:'週計劃可把科目與單元任務排到多個日期、設定小時和分鐘的預計時間、拖曳調整每天的順序；其他待辦會依預定日期加入計劃，昨天未完成的事項會順延並標示。'},
  {keys:['其他待辦','其他事項','生活待辦','個人待辦'],answer:'其他待辦可記錄生活或個人事項並設定預定日期；儲存後會直接出現在該日的週計劃和月計劃。'},
  {keys:['勵志小語','小語','標語'],answer:'總覽上的勵志小語可以點開自行編輯，儲存後會顯示在總覽並同步到帳號資料。'},
  {keys:['夜間模式','深色模式','黑暗模式'],answer:'夜間模式可用畫面頂部的按鈕切換日間與夜間外觀，系統會記住這台裝置上次選擇的模式。'},
  {keys:['google登入','google帳號','選擇帳號','雲端備份','雲端同步','firestore'],answer:'登入 Google 後，規劃資料會同步到自己的帳號；設定頁可匯出或匯入 JSON 備份。'},
  {keys:['ai問答','ai助理','ai'],answer:'AI 問答可依你的規劃資料查詢待辦、課表、成績和學習進度，也能介紹系統功能、提供操作步驟。這是本機模擬助理，不連接外部 AI API。'}
];
const featureHelpTopics = [
  {keys:['成績曲線','成績趨勢圖','成績圖表','成績變化圖','成績變化','分數曲線','成績趨勢','曲線'],answer:'成績曲線會依考試紀錄自動產生：① 到「成績紀錄」新增考試成績，填科目、日期、得分與滿分。② 要比較多科，回到「總覽」的「成績變化」區，勾選要比較的科目；要看單科，留在「成績紀錄」並選擇科目。至少一筆紀錄會顯示資料點，兩筆以上才會連成曲線。'},
  {keys:['年度回顧','年末回顧','年度目標','每月計畫','月份計畫','打卡','年度規劃'],answer:'年度目標操作：點「年度目標」→ 在對應月份按「＋ 安排」→ 輸入當月計畫並儲存 → 完成後勾選打卡。上方會更新完成進度，已完成項目會列出；年度結束後可查看週任務及考試成績／工作成果回顧。'},
  {keys:['昨天未完成','未完成順延','自動順延','順延到今天','移到明天','隔天待辦'],answer:'昨天未完成的學習任務、工作任務與其他待辦，會在隔天自動順延到今天，並標示「昨天未完成」。在「週計劃」或總覽可以查看並勾選完成。'},
  {keys:['多天','多日','多個日期','不只一天','好幾天','不同天','新增日期'],answer:'同一項任務可排入多天：到「週計劃」新增或編輯任務 → 在「安排日期」按「＋ 新增日期」加入每一天 → 設定科目／單元和預計時間 → 儲存。任務會在所選日期的週計劃與月計劃出現。'},
  {keys:['預計時間','小時分鐘','小時和分鐘','時間滾輪','滾輪'],answer:'設定預計時間：新增或編輯任務時，在「預計時間」分別選小時和分鐘；手機上可滑動滾輪選擇。'},
  {keys:['拖曳排序','拖移排序','調整順序','拖曳待辦','拖動待辦','任務順序','待辦順序'],answer:'調整同一天任務順序：到「週計劃」或總覽今日清單，按住任務左側的 ⠿ 把手拖到新位置。手機可長按拖曳；也可選取把手後按鍵盤上下方向鍵。順序會自動保存。'},
  {keys:['分支單元','子單元','單元任務','章節任務','單元下','單元底下'],answer:'新增單元任務：進入科目詳情，在「章節與單元」找到要拆分的單元，按旁邊的「新增單元任務」並輸入名稱。之後可按「排入週計劃」安排日期；完成任務會同步單元進度。'},
  {keys:['科目顏色','科目色彩','選顏色','選擇顏色','修改顏色','更改顏色'],answer:'設定科目顏色：新增科目時使用「科目顏色」選擇器；已建立的科目則點科目卡片 →「編輯」→ 更改顏色並儲存。'},
  {keys:['其他待辦','其他事項','生活待辦','個人待辦'],answer:'新增其他待辦：點「其他待辦」→「新增待辦」→ 輸入事項與預定日期 → 儲存。設定日期後，待辦會自動出現在該日的週計劃和月計劃。'},
  {keys:['小考','大考','考試計畫','考試計劃','考試倒數','考試範圍','新增考試'],answer:'新增考試計畫：在總覽考試區、成績紀錄的「考試計畫」，或科目詳情按「新增考試計畫」→ 選科目與小考／大考 → 填名稱、日期和範圍 → 儲存。未來考試會出現在總覽倒數；考完後到「成績紀錄」新增分數。'},
  {keys:['課表','課程表','固定課程','上課時間'],answer:'新增課表課程：點「課表」→「＋ 新增課程」→ 填課程名稱、星期、開始與結束時間；可選擇對應科目，也可補教室／地點、教師和備註，再儲存。要修改或刪除，點課程上的編輯或刪除按鈕。'},
  {keys:['勵志小語','小語','標語'],answer:'修改勵志小語：回到「總覽」→ 點小語文字 → 修改內容並儲存。'},
  {keys:['夜間模式','深色模式','黑暗模式'],answer:'切換夜間模式：點畫面頂部的「夜間」按鈕；再點一次即可切回日間，設定會保存在目前裝置。'},
  {keys:['google登入','google帳號','選擇帳號','雲端備份','雲端同步','firestore'],answer:'Google 登入與備份：點右上角 Google 登入；換帳號時先登出，再登入並在 Google 視窗選帳號。登入後資料會同步到該帳號。匯出或匯入 JSON 備份，可在「設定」中操作。'}
];

function featureHelpAnswer(question) {
  const q=cleanQuestion(question);
  const hasFeatureTopic=featureOverviewTopics.some(item=>hasAny(q,item.keys));
  const asksForOverview=hasAny(q,featureOverviewPhrases)||/(有什麼|有哪些|功能|用途).{0,8}(功能|用途|項目|內容|是什麼|可以做什麼)/.test(q)||(hasFeatureTopic&&/(有哪些用途|有什麼用途|有什麼用|可以做什麼|可以做啥|可以幹嘛|能做什麼|能做啥|能幹嘛|做什麼|幹嘛)/.test(q));
  if(asksForOverview){
    const topic=featureOverviewTopics.find(item=>hasAny(q,item.keys));
    if(topic)return {text:topic.answer};
    return {text:'目前系統有課表、週計劃與月計劃、年度目標與年末回顧、單元任務、考試倒數與範圍、成績紀錄與曲線、其他待辦、Google 雲端同步、JSON 備份和夜間模式。你可以說「課表有哪些功能」或指定一個功能，我會列出操作方式。'};
  }
  const capabilityDetail='功能|欄位|選項|提醒|通知|同步|匯出|匯入|點名|列印|老師|教師|教室|地點|備註|科目|顏色|新增|編輯|刪除|考試|小考|大考|作業|每週|星期';
  const timetableContext=hasAny(q,['課表','課程表']);
  const capabilityMarker=/(是否能|是否可以|能否|可否|能不能|可不可以|可以.{1,10}嗎|能.{1,10}嗎|支援嗎)/.test(q)||new RegExp(`(?:有沒有|是否有|有).{0,8}(${capabilityDetail})`).test(q)||(timetableContext&&/可以.{0,12}(新增|編輯|刪除|設定|填|選|安排|查看|同步|雲端|匯出|匯入|備份|提醒|通知)/.test(q));
  const asksCapability=capabilityMarker;
  const asksScheduleData=hasAny(q,['今天','今日','明天','明日','星期一','星期二','星期三','星期四','星期五','星期六','星期日','星期天','週一','週二','週三','週四','週五','週六','週日','週天','禮拜','有課','哪天','幾點','幾堂','堂課','什麼課','哪堂課']);
  if(asksScheduleData&&!capabilityMarker&&hasAny(q,['課表','課程表','上課','課']))return null;
  const explicitFeatureRequest=hasAny(q,featureRequestPhrases);
  const asksForHelp=hasAny(q,featureHelpPhrases)||asksCapability||explicitFeatureRequest||/(有什麼|有哪些|可以.{0,6}(嗎|呢)|能.{0,6}(嗎|呢)).{0,12}(功能|曲線|圖表|提醒|通知|同步|多日|多天|順延|拖曳|分支|顏色|回顧|打卡|小考|大考|備份)/.test(q);
  if(!asksForHelp)return null;
  const topic=featureHelpTopics.find(item=>hasAny(q,item.keys));
  if(asksCapability&&hasAny(q,['課表','課程表'])){
    if(hasAny(q,['行事曆','日曆','calendar','提醒','通知','列印','點名','附件','作業','考試','小考','大考']))return {text:'目前課表沒有行事曆串接、課程提醒或點名等功能；課表用來安排每週固定課程。考試請到「考試計畫」新增。'};
    if(hasAny(q,['同步','雲端','google','firestore']))return {text:'可以。登入 Google 後，課表會和其他規劃資料一起同步到你的雲端帳號。'};
    if(hasAny(q,['csv','excel','試算表']))return {text:'目前沒有 CSV 或 Excel 格式的課表匯出；可以在「設定」匯出包含課表的 JSON 備份。'};
    if(hasAny(q,['匯出','匯入','備份']))return {text:'可以透過「設定」匯出或匯入 JSON 備份；備份包含課表和其他規劃資料。'};
    if(hasAny(q,['老師','教師']))return {text:'有。新增或編輯課程時可以填「教師」；點課表上的課程按「編」即可修改。'};
    if(hasAny(q,['教室','地點']))return {text:'有。新增或編輯課程時可以填「教室／地點」，有填寫時會顯示在課表課程卡片上。'};
    if(hasAny(q,['備註']))return {text:'有。新增或編輯課程時可以填寫備註；內容會顯示在課表課程卡片上。'};
    if(hasAny(q,['科目']))return {text:'有。課程可選擇對應科目；選了科目後，課表會沿用該科目的顏色。'};
    if(hasAny(q,['顏色','色彩']))return {text:'課表課程會沿用所選科目的顏色；先到科目編輯顏色，再把課程對應到該科目。課程本身沒有獨立的顏色選擇器。'};
    return {text:featureOverviewTopics[0].answer};
  }
  if(hasAny(q,['課表','課程表'])&&hasAny(q,['在哪裡','找不到','怎麼看','如何看','怎麼查看','如何查看','怎麼用','如何使用','用法'])&&!hasAny(q,['新增','建立','加入','編輯','修改','刪除','填寫','排課']))return {text:'查看課表：點左側「課表」，就能看到星期一到日的每週課程時段。要新增課程，按「＋ 新增課程」；要修改或刪除，按課程卡片上的「編」或「×」。'};
  if(topic)return {text:topic.answer};
  if(explicitFeatureRequest||asksCapability||hasAny(q,['通知','提醒','同步','匯出','匯入','點名','列印']))return {text:'目前還未引入你詢問的這項功能。'};
  return null;
}

function answerFor(question, data) {
  const q = cleanQuestion(question);
  const featureHelp = featureHelpAnswer(q);
  if (featureHelp) return featureHelp;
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
