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
  '年度目標怎麼安排每月進度？', '昨天未完成的任務會在哪裡？', '成績曲線怎麼用出來？'
];
const today = new Date().toLocaleDateString('sv-SE');

const dateLabel = date => date === today ? '今天' : date || '未設定日期';
const cleanQuestion = question => String(question || '').toLocaleLowerCase()
  .replace(/代辦/g,'待辦').replace(/周/g,'週').replace(/这/g,'這').replace(/课/g,'課').replace(/学/g,'學').replace(/习/g,'習')
  .replace(/计/g,'計').replace(/划/g,'劃').replace(/录/g,'錄').replace(/时/g,'時').replace(/标/g,'標').replace(/绩/g,'績').replace(/试/g,'試').replace(/终/g,'終').replace(/顾/g,'顧')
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

const featureHelpIntents = [
  '怎麼用','怎麼使用','如何使用','怎麼操作','如何操作','操作流程','在哪裡','在哪新增','哪裡新增','找不到',
  '怎麼新增','如何新增','怎麼加','如何加','怎麼編輯','如何編輯','怎麼刪除','如何刪除','怎麼安排','如何安排','怎麼設定','如何設定','功能在哪','課表在哪','年度目標在哪','考試在哪','其他待辦在哪','哪裡可以新增','去哪裡新增','去哪裡設定','有沒有功能',
  '怎麼排入','如何排入','排到預定日期','幫我排到','幫我新增','幫我加','怎麼拖曳','如何拖曳','怎麼拖動','如何拖動',
  '有這個功能嗎','有這項功能嗎','是否支援','支援嗎','是否能','可以讓',
  '希望有','希望可以','我想要','我想新增','想要新增','想新增','想加','新增一個功能','加一個功能',
  '想請問','怎麼加入','如何加入','怎麼查看','如何查看','功能說明','功能介紹','操作說明','教我用'
];
const featureOverviewIntents = [
  '有什麼功能','有哪些功能','哪些功能','有沒有功能','功能有哪些','功能有什麼','功能是什麼','功能介紹','功能說明','功能列表','功能清單','包含哪些功能','其他功能','各功能做什麼',
  '有哪些用途','有什麼用途','可以做什麼','能做什麼','可以幹嘛','能幹嘛','有什麼用'
];
const unavailableFeatureTerms = ['line推播','line通知','line','discord','telegram','手機推播','email通知','電子郵件通知','google日曆','googlecalendar','calendar','行事曆串接','自動排課','語音輸入'];
const featureOverviewTopics = [
  {keys:['課表','課程表','每週課程','固定課程'],answer:'課表是每週固定課程的時間表，可按星期一到日查看上課時段。每堂課可以新增、編輯或刪除，填課程名稱、星期、開始與結束時間，也能加科目、教室／地點、教師和備註；課程依時間排列，指定科目後會沿用科目顏色。操作：點「課表」→「新增課程」→ 填寫資料並儲存。'},
  {keys:['成績紀錄','成績記錄','成績曲線','成績趨勢','成績變化','考試成績','成績'],answer:'成績紀錄可新增考試日期、名稱、科目、得分和滿分，也能管理小考／大考計畫。系統會顯示單科趨勢；總覽可勾選科目比較成績。至少一筆顯示資料點，兩筆以上連成曲線。'},
  {keys:['年度目標','年度計畫','年度計劃','年度回顧','年末回顧','年終回顧','月目標','每月進度','打卡'],answer:'年度目標可安排每個月要完成的計畫，完成後打卡累積年度進度；年度結束後可回顧月份計畫、完成的週任務和考試成績／工作成果。'},
  {keys:['考試計畫','考試計劃','小考','大考','考試範圍','考試倒數'],answer:'考試計畫可自行新增小考或大考，記錄科目、名稱、日期和範圍；未來考試會顯示在總覽倒數，也會列入月計劃。考完後可到成績紀錄填分數。'},
  {keys:['週計劃','週計畫','週任務','任務安排'],answer:'週計劃按天列出學習、工作與其他待辦。任務可安排多個日期、選科目與單元、填預計小時／分鐘、拖曳調整順序；昨天未完成的事項會順延並標示。也可產生任務建議，確認後再加入。'},
  {keys:['月計劃','月計畫','月曆','月目標'],answer:'月計劃可切換月份檢視每天的任務、考試和其他待辦，也能設定月目標、查看完成進度和新增任務。'},
  {keys:['科目','章節','單元任務','單元','學習任務'],answer:'科目頁可建立科目、設定顏色與目標，並拆分章節、單元和單元任務。單元任務可排入週計劃，完成時更新單元和科目進度。'},
  {keys:['工作規劃','工作項目','工作任務','工作成果','專案'],answer:'工作規劃可建立項目、拆成階段和任務、追蹤進度及期限，並記錄工作成果。'},
  {keys:['其他待辦','其他事項','生活待辦','個人待辦'],answer:'其他待辦可記錄生活或個人事項並設定預定日期；儲存後會直接出現在該日的週計劃和月計劃。'},
  {keys:['通知中心','期限提醒','通知'],answer:'通知中心會依期限、考試和進度顯示系統內提醒；可點通知前往相關項目或標示已讀。系統不會發 Email 或手機推播。'},
  {keys:['設定','雲端同步','google登入','資料備份','json備份','還原點'],answer:'設定可管理 Google 登入與雲端同步、匯出／匯入 JSON 備份、還原每日快照，以及切換學習或工作規劃模式。'},
  {keys:['使用教學','操作教學','功能教學','教學'],answer:'使用教學以步驟和操作流程介紹登入、科目與單元、週計劃、未完成順延、課表、考試、年度目標、AI 問答、夜間模式和資料備份。'},
  {keys:['總覽','儀表板','首頁','主頁'],answer:'總覽集中顯示今日與本週待辦、科目／工作進度、考試倒數、成績變化和勵志小語，也可直接新增任務、科目和考試。'},
  {keys:['勵志小語','小語'],answer:'總覽上的勵志小語可以點擊編輯並自行輸入內容，儲存後會同步到帳號資料。'},
  {keys:['夜間模式','深色模式'],answer:'夜間模式可用畫面頂部按鈕切換日間與夜間外觀，設定會保存在目前裝置。'},
  {keys:['ai問答','ai助理','問ai'],answer:'AI 問答可查詢待辦、課表、成績與進度，也能介紹系統各頁功能和操作步驟。它是依規則運作的本機模擬服務，沒有連接外部 AI API。'}
];
const supportedFeatureTopics = [
  {keys:['年度目標','年度規劃','年度計畫','年目標','每月進度','年度回顧','年末回顧','一年結束','今年完成了什麼','幫我回顧','打卡'],answer:'年度目標操作：點「年度目標」→ 選科目或工作項目 →「新增月目標」→ 安排週任務 → 完成時勾選。年度目標頁會顯示每月打卡進度；年度結束後可查看完成任務與全年紀錄。'},
  {keys:['昨天未完成','未完成順延','任務順延','待辦順延','移到明天','加到明天','明天待辦','隔天待辦','自動順延'],answer:'未完成事項會在隔天重新開啟系統時順延到今天，並標示「昨天未完成」。可在總覽或「週計劃」查看學習／工作任務；有設定日期的「其他待辦」則在「其他待辦」頁查看。'},
  {keys:['課表','課程表','上課時間','每週課程'],answer:'課表操作：點側邊欄「課表」→「新增課程」→ 填課程名稱、星期、開始與結束時間；可再補地點、老師或備註。已建立的課程可在課表中編輯或刪除。'},
  {keys:['小考','大考','考試','測驗','段考','考試範圍','考試倒數','新增考試','考試日期'],answer:'新增考試：在總覽點「新增考試」，或開啟科目詳情後點「新增考試」→ 填考試名稱（小考／大考）、日期與範圍 → 儲存。查倒數到總覽查看；查看考試分數則到「成績紀錄」。'},
  {keys:['其他待辦','個人待辦','生活待辦'],answer:'新增其他待辦：點側邊欄「其他待辦」→「新增待辦」→ 輸入事項與預計日期 → 儲存。完成後勾選；未完成且已到期的事項會順延並加上「昨天未完成」標籤。'},
  {keys:['勵志小語','小語','標語'],answer:'修改小語：回到「總覽」→ 點目前的小語文字 → 輸入新內容並儲存。'},
  {keys:['夜間模式','深色模式','黑暗模式'],answer:'切換夜間模式：點畫面頂部的「夜間」按鈕；再點一次即可切回日間，設定會保存在目前裝置。'},
  {keys:['成績曲線','成績趨勢圖','成績圖表','成績變化圖','成績變化','分數曲線','成績趨勢','曲線怎麼用','圖表怎麼用'],answer:'成績曲線會依考試紀錄自動產生：① 到「成績紀錄」新增考試成績，填科目、日期、得分與滿分。② 要比較多科，回到「總覽」的「成績變化」區，勾選要比較的科目；要看單科，留在「成績紀錄」並選擇科目。至少一筆紀錄會顯示資料點，兩筆以上才會連成曲線。'},
  {keys:['google登入','google帳號','選擇帳號','雲端備份','雲端同步','firebase','firestore'],answer:'Google 登入與雲端資料：點右上角 Google 登入；需要換帳號時先登出，再登入並在 Google 視窗選帳號。登入後規劃會同步至 Firestore；「匯出備份」可下載 JSON，「匯入還原」可預覽後合併或覆寫。'},
  {keys:['ai問答','ai助理','問ai','詢問ai'],answer:'AI 問答可查詢你的待辦、課表、成績與進度，也可以直接問功能怎麼操作。輸入問題送出；若我不確定你想問哪一類資料，會提供可以點選的問題選項。目前是依規劃資料回覆的本機模擬服務。'},
  {keys:['週計劃','周計劃','週計畫','周計畫','週任務','單元任務','安排任務','新增任務'],answer:'安排任務：點「週計劃」→「新增任務」→ 選科目／工作項目、輸入任務名稱與日期 → 儲存。完成後勾選，進度會同步到月計劃與年度目標；已排入的單元任務可在科目詳情查看。'},
  {keys:['月計劃','月計畫','月曆','月目標'],answer:'查看月計劃：點「月計劃」，用月份選擇器或左右箭頭切換月份。按「新增月目標」記下本月方向；按「新增任務」安排具體事項。考試和有預定日期的其他待辦會一起出現在月曆。'},
  {keys:['科目顏色','自訂科目顏色','自己選顏色','修改科目顏色','選擇科目顏色'],answer:'設定科目顏色：新增科目時使用顏色選擇器；已建立的科目可點科目卡片 →「編輯」→ 更改顏色並儲存。週計劃的任務會顯示所屬科目顏色。'},
  {keys:['科目','章節','單元任務','單元','子單元','學習任務'],answer:'建立學習內容：在總覽新增科目，再點科目卡片進入詳情。在「章節與單元」新增單元或單元任務；單元任務可排入週計劃，完成會更新單元與科目進度。'},
  {keys:['工作規劃','工作項目','工作成果','專案'],answer:'建立工作規劃：切換到「工作規劃」模式 → 新增工作項目 → 在詳情新增階段與任務。可設定期限、排入週計劃，完成後記錄工作成果。'},
  {keys:['通知中心','期限提醒'],answer:'點「通知中心」查看依期限、考試和進度產生的系統提醒；點通知可前往相關項目，也可標示已讀。通知不會發送 Email 或手機推播。'},
  {keys:['設定','資料備份','json備份','還原點'],answer:'點「設定」管理 Google 登入和雲端同步、匯出／匯入 JSON 備份，或還原每日快照。匯入可先預覽，再選擇合併或覆寫。'},
  {keys:['使用教學','操作教學','功能教學'],answer:'點「使用教學」逐步查看登入、科目與單元、週計劃、考試、年度目標、AI 問答、夜間模式和備份的操作說明。'},
  {keys:['總覽','儀表板','首頁'],answer:'點「總覽」查看今日和本週待辦、科目／工作進度、考試倒數與成績變化，也可直接新增任務、科目或考試。'},
  {keys:['成績紀錄','考試成績','成績'],answer:'記錄成績：點「成績紀錄」→「新增考試成績」→ 選科目、輸入考試名稱、日期、得分與滿分 → 儲存。列表保留原始分數，圖表顯示百分比趨勢。'},
  {keys:['多天排程','多日排程','不只一天','同一項排好幾天','同一個任務排多天','任務排多天','多個日期','排兩天','排三天','排好幾天'],answer:'把同一項任務排入多天：在週計劃新增或編輯任務 →「安排日期」按「＋ 新增日期」→ 加入需要的日期 → 儲存。所選的每一天都會顯示這項任務。'},
  {keys:['拖曳排序','拖移排序','拖曳調整順序','拖移調整順序','拖拉排序','拖曳待辦','拖移待辦','拖動排序','拖動待辦'],answer:'調整同一天待辦順序：在總覽或週計劃按住項目左側的 ⠿ 把手，拖到想要的位置；手機可長按拖曳。順序會自動保存。'},
  {keys:['自訂科目顏色','自己選科目顏色','自己選顏色','修改科目顏色','選擇科目顏色'],answer:'設定科目顏色：新增科目時使用顏色選擇器；已建立的科目可點科目卡片 →「編輯」→ 更改顏色並儲存。'},
  {keys:['分支單元','子單元','單元分支','單元下面再分','單元底下再分'],answer:'新增單元任務：進入科目詳情，在「章節與單元」找到要拆分的單元，按旁邊的「新增單元任務」並輸入名稱。之後可排入週計劃；完成會更新單元進度。'},
  {keys:['其他待辦排進週計劃','其他待辦加入週計劃','其他待辦排入週計劃','其他待辦直接排入週計劃','其他事項排進週計劃','其他待辦排到預定日期','其他待辦排入月計劃','其他事項排入月計劃'],answer:'在「其他待辦」新增或編輯事項時設定預定日期並儲存，它會自動出現在該日的週計劃和月計劃。若尚未設定日期，可編輯待辦補上預定日期。'},
  {keys:['小時分鐘滾輪','小時跟分鐘滾輪','時間滾輪','滾輪選時間','預計時間用滾輪','預計時間'],answer:'新增或編輯任務時，在「預計時間」分別選小時與分鐘；手機可滑動滾輪調整。'},
  {keys:['月計劃','月計畫','月目標','月曆'],answer:'查看月計劃：點「月計劃」，用月份選擇器或左右箭頭切換月份。按「新增月目標」記下方向；按「新增任務」安排具體工作。考試和有預定日期的其他待辦會一起顯示。'},
  {keys:['工作規劃','工作項目','工作成果','專案'],answer:'建立工作規劃：切換到「工作規劃」模式 → 新增工作項目 → 在詳情新增階段和任務。可設定期限、排入週計劃，並記錄工作成果。'},
  {keys:['通知中心','期限提醒'],answer:'點「通知中心」查看依期限、考試和進度產生的提醒；點通知可前往相關項目，也可標示已讀。系統內通知不會發送 Email 或手機推播。'},
  {keys:['設定','資料備份','json備份','還原點'],answer:'點「設定」管理 Google 登入與雲端同步、匯出／匯入 JSON 備份或還原每日快照。匯入時可先預覽，再選擇合併或覆寫。'},
  {keys:['使用教學','操作教學','功能教學'],answer:'點「使用教學」依步驟閱讀登入、建立科目與單元、安排週計劃、考試、年度目標、AI 問答、夜間模式和資料備份的操作方式。'}
];

function featureHelpAnswer(question) {
  const q=cleanQuestion(question);
  const topic=featureOverviewTopics.find(item=>hasAny(q,item.keys));
  const asksForOverview=hasAny(q,featureOverviewIntents)||/(有什麼|有哪些|功能|用途).{0,8}(功能|用途|項目|內容|是什麼)/.test(q)||(topic&&/(功能|用途|可以做|能做|做什麼|幹嘛|提供|支援)/.test(q)&&!/(怎麼|如何|操作流程|用法|教我|在哪裡|新增|設定|建立|填寫)/.test(q));
  if(asksForOverview){
    if(hasAny(q,unavailableFeatureTerms))return {text:'目前還未引入你詢問的這項功能。'};
    if(topic)return {text:topic.answer};
    return {text:'目前系統包含總覽、週計劃、月計劃、年度目標與回顧、科目與單元任務、課表、考試與成績、其他待辦、通知中心、AI 問答、夜間模式、Google 雲端同步和 JSON 備份。可以指定其中一頁，像「月計劃有哪些功能？」我會介紹細節。'};
  }
  const asksCapability=/(是否有|是否能|是否可以|能否|可否|能不能|可不可以|可以.{1,12}嗎|能.{1,12}嗎)/.test(q)||/(?:有沒有|是否有|有).{0,8}(功能|欄位|選項|提醒|通知|同步|匯出|匯入|老師|教師|教室|地點|備註|科目|顏色|新增|編輯|刪除|考試|小考|大考)(?:嗎|呢)?/.test(q);
  const asksForHelp=hasAny(q,featureHelpIntents)||hasAny(q,['功能說明','操作說明','教我用','教我操作','如何操作'])||asksCapability;
  if(!asksForHelp)return null;
  if(hasAny(q,unavailableFeatureTerms))return {text:'目前還未引入你詢問的這項功能。'};
  const available=supportedFeatureTopics.find(item=>hasAny(q,item.keys));
  if(available)return {text:available.answer};
  return {text:'目前還未引入你詢問的這項功能。你可以說出功能名稱，我會依照系統目前已有的功能提供操作方式。'};
}

function answerFor(question, data) {
  const q = cleanQuestion(question);
  const featureHelp = featureHelpAnswer(q);
  if(featureHelp)return featureHelp;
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
    return `目前有 ${exams.length} 筆考試紀錄，最近的幾筆是：\n${exams.slice(0, 6).map(item => `・${item.subject}：${item.name} ${item.score}/${item.maxScore}（${item.date}）`).join('\n')}`;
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
