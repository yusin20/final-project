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
  '年度目標怎麼安排每月進度？', '昨天未完成的任務會在哪裡？', '成績曲線怎麼用出來？',
  '今天待辦可以分早中晚嗎？', '怎麼拖曳調整今日待辦？'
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

function gradeScope(question, subjects) {
  const matching = subjects
    .filter(subject => question.includes(cleanQuestion(subject.name)))
    .sort((a, b) => cleanQuestion(b.name).length - cleanQuestion(a.name).length);
  if (matching.length) return {subjects: [matching[0]]};

  const scope = question
    .replace(/請問|想知道|想查|查一下|告訴我|我想看|看一下|我的|目前|最近|各科|各個科目|每科|每一科|所有|全部|這個|這科|那科|成績單|考試|考得|表現|趨勢|紀錄|記錄|成績|分數|幾分|多少|如何|怎麼樣|怎樣|有沒有|有|沒有|的|是|呢|嗎|一下|我/g, '');
  if (!scope) return {subjects};

  const partialMatches = subjects
    .filter(subject => cleanQuestion(subject.name).includes(scope) || scope.includes(cleanQuestion(subject.name)))
    .sort((a, b) => cleanQuestion(b.name).length - cleanQuestion(a.name).length);
  if (partialMatches.length) return {subjects: [partialMatches[0]]};
  return {missing: scope};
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
  '想請問','想問','想了解','想知道','介紹一下','跟我介紹','說明一下','怎麼加入','如何加入','怎麼查看','如何查看','怎麼看','如何看','怎麼打卡','如何打卡','在哪','哪裡','哪個頁面','功能說明','功能介紹','操作說明','教我用'
];
const featureOverviewIntents = [
  '有什麼功能','有哪些功能','哪些功能','有沒有功能','功能有哪些','功能有什麼','功能是什麼','功能介紹','功能說明','功能列表','功能清單','包含哪些功能','其他功能','各功能做什麼',
  '有哪些用途','有什麼用途','可以做什麼','能做什麼','可以幹嘛','能幹嘛','有什麼用'
];
const unavailableFeatureTerms = ['line推播','line通知','line','discord','telegram','手機推播','email提醒','email通知','電子郵件提醒','電子郵件通知','google日曆','googlecalendar','calendar','行事曆串接','自動排課','語音輸入','自訂科目顏色','自選科目顏色','自己選科目顏色','修改科目顏色','選擇科目顏色','分支單元','單元分支','子單元任務','章節子任務','課表分享','分享課表','其他待辦排入週計劃','其他待辦加入週計劃','其他待辦可以排入週計劃','其他事項排入週計劃','分享','多人共用','協作編輯'];
const featureOverviewTopics = [
  {keys:['課表','課程表','每週課程','固定課程'],answer:'課表是每週固定課程的時間表，可按星期一到日查看上課時段。每堂課可以新增、編輯或刪除，填課程名稱、星期、開始與結束時間，也能加科目、教室／地點、教師和備註；課程依時間排列，指定科目後會沿用科目顏色。操作：點「課表」→「新增課程」→ 填寫資料並儲存。'},
  {keys:['成績紀錄','成績記錄','成績曲線','成績趨勢','成績變化','考試成績','成績'],answer:'成績紀錄可新增小考或大考、填寫科目、日期與範圍；考後再編輯補上分數，並查看單科趨勢。總覽會列出每一場考試，當天仍保留倒數，隔天自動移除。'},
  {keys:['年度目標','年度計畫','年度計劃','年度回顧','年末回顧','年終回顧','月目標','每月進度','打卡'],answer:'年度目標可先記下每月想達成的事，例如「通過統計學期末考」，完成時直接勾選月目標打卡，不必先建立週任務。週任務完成進度會另外計算；年度頁會分別顯示月目標打卡和週任務，年末回顧也會列出完成的月目標。要移除月目標，於年度目標對應月份卡片按「刪除」；已安排的週任務會保留。'},
  {keys:['考試計畫','考試計劃','小考','大考','考試範圍','考試倒數','考試'],answer:'到「成績紀錄」或科目詳情新增小考／大考，設定科目、名稱、日期與範圍；考後編輯補上分數。總覽會列出所有尚未過期的考試，考試當天顯示「倒數 0 天」，隔天才移除。'},
  {keys:['早中晚','上午','早上','中午','下午','晚上','分時段','時段分區','待辦分區','拖曳待辦','拖移待辦','拖曳調整順序','拖移調整順序'],answer:'總覽的今日待辦分為「待安排、早上、下午、晚上」四區。抓住待辦左側把手或任務文字拖到目標區即可移動，也可調整同區順序；不方便拖曳時可用每筆待辦右側的「移至時段」選單。放開後會自動儲存。'},
  {keys:['週計劃','週計畫','週任務','任務安排'],answer:'週計劃按天列出學習與工作任務；已設定日期的其他待辦也會自動列在對應日期。學習任務會顯示科目與章節／單元完整路徑，週卡片依科目顏色區分。任務可設定日期、預計時間並連結月目標，同一任務可安排多天且每天分開完成。總覽今日待辦可分成待安排、早上、下午、晚上，拖曳可換時段或調整順序；也可產生建議，確認後再加入，昨天未完成的事項會順延並標示。'},
  {keys:['月計劃','月計畫','月曆','月目標'],answer:'月計劃可切換月份、設定月目標、查看已連結任務完成數。月曆依日期自動帶入目前模式的任務和其他待辦；學習模式也會把各科考試放在考試日期並用紅色標示，學習任務則沿用科目顏色。'},
  {keys:['科目內容','科目備註','科目佔比','各科佔比','出席率','出席計算','成績佔比'],answer:'每科都可以記錄自由備註：總覽點科目卡片 →「編輯」→ 在「科目內容／備註」多行輸入出席計算、各項成績佔比等內容 → 儲存。系統會保存文字，不會自動計算比例。'},
  {keys:['科目','章節','單元任務','單元','學習任務'],answer:'科目頁可建立科目、記錄科目內容／備註，新增單元並逐項勾選完成來追蹤進度。任務可關聯科目與章節／單元，今日清單會顯示章節名稱；單元底下的子任務或分支單元目前尚未提供。'},
  {keys:['工作規劃','工作項目','工作任務','工作成果','專案'],answer:'工作規劃可建立項目、拆成階段和任務、追蹤進度及期限。工作模式導覽的「工作成果」可集中新增、查看、編輯和刪除成果；也可進入單一項目詳情管理成果。'},
  {keys:['其他待辦','其他事項','生活待辦','個人待辦'],answer:'其他待辦可記錄生活或個人事項並設定預定日期。有日期的項目會自動顯示在月計劃月曆；到期日是今天時，也會出現在總覽今日清單，能拖進早上、下午或晚上。其他待辦目前不能排入週計劃。'},
  {keys:['通知中心','期限提醒','通知'],answer:'通知中心會依期限、考試和進度顯示系統內提醒；可點通知前往相關項目或標示已讀。系統不會發 Email 或手機推播。'},
  {keys:['設定','雲端同步','google登入','資料備份','json備份','還原點'],answer:'設定可管理 Google 登入與雲端同步、匯出／匯入 JSON 備份、還原每日快照，以及切換學習或工作規劃模式。'},
  {keys:['封存項目','封存科目','已封存項目','刪除封存','永久刪除封存'],answer:'在「設定」的「已封存項目」清單，可取消封存或永久刪除。永久刪除前會建立還原點，並一併移除該科目／工作項目的任務、月目標及考試或成果紀錄。'},
  {keys:['使用教學','操作教學','功能教學','教學'],answer:'使用教學以步驟和操作流程介紹登入、科目與單元、週計劃、未完成順延、課表、考試、年度目標、AI 問答、夜間模式和資料備份。'},
  {keys:['總覽','儀表板','首頁','主頁'],answer:'總覽集中顯示今日與本週待辦、科目／工作進度、考試倒數、成績變化和勵志小語，也可直接新增任務、科目和考試。'},
  {keys:['勵志小語','小語'],answer:'總覽上的勵志小語可以點擊編輯並自行輸入內容，儲存後會同步到帳號資料。'},
  {keys:['夜間模式','深色模式'],answer:'夜間模式可用畫面頂部按鈕切換日間與夜間外觀，設定會保存在目前裝置。'},
  {keys:['ai問答','ai助理','問ai'],answer:'AI 問答可查詢待辦、課表、成績與進度，也能介紹系統各頁功能和操作步驟。它是依規則運作的本機模擬服務，沒有連接外部 AI API。'}
];
const supportedFeatureTopics = [
  {keys:['科目內容','科目備註','科目佔比','各科佔比','出席率','出席計算','成績佔比'],answer:'修改科目內容：總覽點科目卡片 →「編輯」→ 在「科目內容／備註」輸入出席計算、成績佔比或其他內容 → 儲存。系統保存文字，不會自動計算比例。'},
  {keys:['年度目標','年度規劃','年度計畫','年目標','每月進度','年度回顧','年末回顧','一年結束','今年完成了什麼','幫我回顧','打卡'],answer:'年度目標操作：點「年度目標」→「新增月目標」→ 選科目／項目、月份並記下目標，例如「通過統計學期末考」。完成後直接勾選該月目標旁的打卡，不必先安排週任務；週任務可另外按「安排任務」規劃，兩種進度分開統計。要刪除目標，在年度目標該月份卡片按「刪除」；已排週任務會保留。'},
  {keys:['昨天未完成','未完成順延','任務順延','待辦順延','移到明天','加到明天','明天待辦','隔天待辦','自動順延'],answer:'未完成事項會在隔天重新開啟系統時順延到今天，並標示「昨天未完成」。可在總覽或「週計劃」查看學習／工作任務；有設定日期的「其他待辦」則在「其他待辦」頁查看。'},
  {keys:['課表','課程表','上課時間','每週課程'],answer:'課表操作：點側邊欄「課表」→「新增課程」→ 填課程名稱、星期、開始與結束時間；可再補地點、老師或備註。已建立的課程可在課表中編輯或刪除。'},
  {keys:['小考','大考','考試','測驗','段考','新增考試','考試日期'],answer:'新增考試：點「成績紀錄」或科目詳情 →「新增考試」→ 選科目、考試類型、名稱、日期與範圍 → 儲存。總覽會列出所有尚未過期的考試，考試當天顯示「倒數 0 天」，隔天才移除；考後可編輯補上分數。'},
  {keys:['其他待辦','個人待辦','生活待辦'],answer:'新增其他待辦：點側邊欄「其他待辦」→「新增待辦」→ 輸入事項與預計日期 → 儲存。完成後勾選；未完成且已到期的事項會順延並加上「昨天未完成」標籤。'},
  {keys:['勵志小語','小語','標語'],answer:'修改小語：回到「總覽」→ 點目前的小語文字 → 輸入新內容並儲存。'},
  {keys:['夜間模式','深色模式','黑暗模式'],answer:'切換夜間模式：點畫面頂部的「夜間」按鈕；再點一次即可切回日間，設定會保存在目前裝置。'},
  {keys:['成績曲線','成績趨勢圖','成績圖表','成績變化圖','成績變化','分數曲線','成績趨勢','曲線怎麼用','圖表怎麼用'],answer:'成績曲線會依考試紀錄自動產生：① 到「成績紀錄」新增考試，填科目、日期、得分與滿分。② 要比較多科，回到「總覽」的「成績變化」區，勾選要比較的科目；要看單科，留在「成績紀錄」並選擇科目。至少一筆紀錄會顯示資料點，兩筆以上才會連成曲線。'},
  {keys:['google登入','google帳號','選擇帳號','雲端備份','雲端同步','firebase','firestore'],answer:'Google 登入與雲端資料：點右上角 Google 登入；需要換帳號時先登出，再登入並在 Google 視窗選帳號。登入後規劃會同步至 Firestore；「匯出備份」可下載 JSON，「匯入還原」可預覽後合併或覆寫。'},
  {keys:['ai問答','ai助理','問ai','詢問ai'],answer:'AI 問答可查詢你的待辦、課表、成績與進度，也可以直接問功能怎麼操作。輸入問題送出；若我不確定你想問哪一類資料，會提供可以點選的問題選項。目前是依規劃資料回覆的本機模擬服務。'},
  {keys:['早中晚','上午','早上','中午','下午','晚上','分時段','時段分區','待辦分區','拖曳待辦','拖移待辦','拖曳調整順序','拖移調整順序'],answer:'總覽的今日待辦分為「待安排、早上、下午、晚上」四區。抓住待辦左側把手或任務文字拖到目標區即可移動，也可調整同區順序；不方便拖曳時可用每筆待辦右側的「移至時段」選單。放開後會自動儲存。'},
  {keys:['週計劃','周計劃','週計畫','周計畫','週任務','單元任務','安排任務','新增任務'],answer:'安排任務：點「週計劃」→「新增任務」→ 選科目、章節／單元、任務名稱與日期；按「＋ 新增日期」可排進多天，各日期分開勾選完成。週計劃任務會顯示科目和章節／單元完整路徑，卡片依科目顏色區分；有設定預定日期的其他待辦也會自動列入該週。總覽今日清單也會顯示路徑並可拖進早上、下午或晚上。'},
  {keys:['月計劃','月計畫','月曆','月目標'],answer:'查看月計劃：點「月計劃」，用月份選擇器或左右箭頭切換月份。月曆會依日期帶入學習／工作任務和有預定日期的其他待辦；學習模式也會把考試自動放到考試日期並標成紅色。按「新增月目標」可記下本月方向，再安排並連結週任務。'},
  {keys:['科目顏色','自訂科目顏色','自己選顏色','修改科目顏色','選擇科目顏色'],answer:'目前還未引入自行選擇科目顏色的功能；科目顏色由系統自動套用。'},
  {keys:['科目','章節','單元任務','單元','子單元','學習任務'],answer:'建立學習內容：在總覽新增科目，再點科目卡片進入詳情。在「章節與單元」新增單元並勾選完成追蹤進度。新增學習任務時可選所屬章節／單元，總覽今日清單會同時顯示章節名稱與任務細項。單元底下再新增子任務目前尚未提供。'},
  {keys:['工作規劃','工作項目','工作成果','專案'],answer:'建立工作規劃：切換到「工作規劃」模式 → 新增工作項目 → 在詳情新增階段與任務。可設定期限、排入週計劃；點導覽列「工作成果」可集中查看、記錄和管理成果。'},
  {keys:['通知中心','期限提醒'],answer:'點「通知中心」查看依期限、考試和進度產生的系統提醒；點通知可前往相關項目，也可標示已讀。通知不會發送 Email 或手機推播。'},
  {keys:['設定','資料備份','json備份','還原點'],answer:'點「設定」管理 Google 登入和雲端同步、匯出／匯入 JSON 備份，或還原每日快照。匯入可先預覽，再選擇合併或覆寫。'},
  {keys:['封存項目','封存科目','已封存項目','刪除封存','永久刪除封存'],answer:'取消封存或刪除項目：點「設定」→「已封存項目」→ 選「取消封存」或「刪除」。刪除會先建立還原點，並移除該項目相關任務、月目標及考試／成果紀錄。'},
  {keys:['使用教學','操作教學','功能教學'],answer:'點「使用教學」逐步查看登入、科目與單元、週計劃、考試、年度目標、AI 問答、夜間模式和備份的操作說明。'},
  {keys:['總覽','儀表板','首頁'],answer:'點「總覽」查看今日和本週待辦、科目／工作進度、考試倒數與成績變化，也可直接新增任務、科目或考試。'},
  {keys:['成績紀錄','考試成績','成績'],answer:'記錄成績：點「成績紀錄」→「新增考試」→ 選科目、輸入考試名稱、日期、得分與滿分 → 儲存。列表保留原始分數，圖表顯示百分比趨勢。'},
  {keys:['多天排程','多日排程','不只一天','同一項排好幾天','同一個任務排多天','任務排多天','多個日期','排兩天','排三天','排好幾天'],answer:'把同一項任務排入多天：在週計劃新增或編輯任務 →「安排日期」按「＋ 新增日期」→ 加入需要的日期 → 儲存。每個日期都有獨立的完成勾選，完成一天不會完成其他天。'},
  {keys:['拖曳排序','拖移排序','拖曳調整順序','拖移調整順序','拖拉排序','拖曳待辦','拖移待辦','拖動排序','拖動待辦'],answer:'調整今日待辦：在「總覽」把電腦游標抓住待辦左側把手或任務文字，拖到早上、下午、晚上或待安排區；也能在同一區調整順序。若拖曳不方便，可用待辦右側「移至時段」選單。放開後會自動保存；此分區只在總覽的今日待辦提供。'},
  {keys:['自訂科目顏色','自己選科目顏色','自己選顏色','修改科目顏色','選擇科目顏色'],answer:'目前還未引入自行選擇科目顏色的功能；科目顏色由系統自動套用。'},
  {keys:['分支單元','子單元','單元分支','單元下面再分','單元底下再分'],answer:'目前科目頁可新增單元並逐項追蹤完成；單元底下再拆子任務或分支單元的操作尚未提供。'},
  {keys:['其他待辦排進週計劃','其他待辦加入週計劃','其他待辦排入週計劃','其他待辦直接排入週計劃','其他事項排進週計劃'],answer:'其他待辦目前不能排入週計劃；設定預定日期後，項目會自動顯示在月計劃月曆。'},
  {keys:['其他待辦排到預定日期','其他待辦排入月計劃','其他待辦加入月計劃','其他事項排入月計劃','月計劃其他待辦'],answer:'其他待辦設定預定日期後會自動顯示在「月計劃」月曆：點「月計劃」並切換到該月份即可查看。'},
  {keys:['小時分鐘滾輪','小時跟分鐘滾輪','時間滾輪','滾輪選時間','預計時間用滾輪','預計時間'],answer:'新增或編輯任務時，在「預計時間」分別選小時與分鐘；手機可滑動滾輪調整。'},
  {keys:['月計劃','月計畫','月目標','月曆'],answer:'查看月計劃：點「月計劃」，用月份選擇器或左右箭頭切換月份。月曆依日期自動顯示學習／工作任務和有預定日期的其他待辦；學習模式也會帶入各科考試並以紅色標示。按「新增月目標」記下方向；按「新增任務」安排具體工作。'},
  {keys:['工作規劃','工作項目','工作成果','專案'],answer:'建立工作規劃：切換到「工作規劃」模式 → 新增工作項目 → 在詳情新增階段和任務。可設定期限、排入週計劃；點導覽列「工作成果」可集中查看、記錄和管理成果。'},
  {keys:['通知中心','期限提醒'],answer:'點「通知中心」查看依期限、考試和進度產生的提醒；點通知可前往相關項目，也可標示已讀。系統內通知不會發送 Email 或手機推播。'},
  {keys:['設定','資料備份','json備份','還原點'],answer:'點「設定」管理 Google 登入與雲端同步、匯出／匯入 JSON 備份或還原每日快照。匯入時可先預覽，再選擇合併或覆寫。'},
  {keys:['使用教學','操作教學','功能教學'],answer:'點「使用教學」依步驟閱讀登入、建立科目與單元、安排週計劃、考試、年度目標、AI 問答、夜間模式和資料備份的操作方式。'}
];

function featureHelpAnswer(question) {
  const q=cleanQuestion(question);
  const topic=featureOverviewTopics.find(item=>hasAny(q,item.keys));
  const asksCapability=/(是否有|是否能|是否可以|能否|可否|能不能|可不可以|可以.{1,12}嗎|能.{1,12}嗎)/.test(q)||/(?:有沒有|是否有|有).{0,8}(功能|欄位|選項|提醒|通知|同步|匯出|匯入|老師|教師|教室|地點|備註|科目|顏色|新增|編輯|刪除|考試|小考|大考)(?:嗎|呢)?/.test(q);
  const asksForHelp=hasAny(q,featureHelpIntents)||hasAny(q,featureOverviewIntents)||hasAny(q,['功能說明','操作說明','教我用','教我操作','如何操作'])||asksCapability;
  const asksOtherTodoWeekly=hasAny(q,['其他待辦','其他事項','個人待辦'])&&hasAny(q,['週計劃','週計畫'])&&hasAny(q,['排','加入','顯示','出現','自動']);
  const asksForCurrentData=hasAny(q,['今天','今日','明天','明日','本週','這週','下週','幾點','第幾堂','幾堂課','有哪些課','有什麼課','成績多少','分數','有哪些小考','小考有哪些','哪些小考','有哪些大考','大考有哪些','哪些大考','近期考試','倒數中的考試','目前進度','這科進度','我的待辦','今天待辦','還有哪些待辦','有哪些待辦','有什麼待辦','待辦有哪些','有哪些任務','待辦清單'])||weekdayAliases.some(names=>names.some(name=>q.includes(name)))||(hasAny(q,['上午','早上','早晨','中午','下午','晚上','傍晚'])&&hasAny(q,['待辦','任務','清單','有什麼','有哪些'])&&!hasAny(q,['功能','怎麼用','如何使用','怎麼操作','如何操作']));
  if(asksForCurrentData&&!asksForHelp)return null;
  const asksForOverview=hasAny(q,featureOverviewIntents)||/(有什麼|有哪些|功能|用途).{0,8}(功能|用途|項目|內容|是什麼)/.test(q)||(topic&&/(功能|用途|可以做|能做|做什麼|幹嘛|提供|支援)/.test(q)&&!/(怎麼|如何|操作流程|用法|教我|在哪裡|新增|設定|建立|填寫)/.test(q))||(topic&&/(有什麼|有哪些|是什麼)/.test(q));
  if(asksForOverview){
    if(asksOtherTodoWeekly||hasAny(q,unavailableFeatureTerms))return {text:'目前還未引入你詢問的這項功能。'};
    if(topic)return {text:topic.answer};
    if(!hasAny(q,['系統','網站','平台','全部功能','所有功能','整體功能','每個頁面','各頁功能','還有什麼功能','其他功能'])&&!['有哪些功能','有什麼功能','功能有哪些','功能有什麼','目前有哪些功能','目前有什麼功能'].includes(q))return {text:'目前還未引入你詢問的這項功能。'};
    return {text:'目前系統有總覽、週計劃、月計劃、年度目標與回顧、科目與單元進度、課表、考試成績、其他待辦、通知中心、AI 問答、夜間模式、Google 雲端同步和 JSON 備份。請告訴我想了解哪一頁，我會列出該頁實際提供的操作；目前沒有的功能會明確說尚未引入。'};
  }
  if(!asksForHelp)return null;
  if(asksOtherTodoWeekly||hasAny(q,unavailableFeatureTerms))return {text:'目前還未引入你詢問的這項功能。'};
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
  const asksForExamSchedule=hasAny(q,['倒數','近期考試','即將到來的考試','考試清單','有哪些小考','小考有哪些','哪些小考','有哪些大考','大考有哪些','哪些大考'])&&!hasAny(q,['成績','分數','幾分']);
  if(asksForExamSchedule){
    const preferredType=hasAny(q,['小考'])?'小考':hasAny(q,['大考'])?'大考':'';
    const exams=(data.subjects||[]).filter(subject=>!subject.archived).flatMap(subject=>(subject.exams||[]).filter(exam=>exam.date>=today&&(!preferredType||(exam.type||(/大考|段考|期中|期末/.test(exam.name)?'大考':'小考'))===preferredType)).map(exam=>({subject,exam}))).sort((a,b)=>a.exam.date.localeCompare(b.exam.date));
    return exams.length?`目前倒數中的考試：\n${exams.map(({subject,exam})=>`・${subject.name}：${exam.type||(/大考|段考|期中|期末/.test(exam.name)?'大考':'小考')} ${exam.name}（${exam.date}${exam.range?`，範圍：${exam.range}`:''}，倒數 ${Math.max(0,Math.ceil((new Date(`${exam.date}T00:00:00`)-new Date(`${today}T00:00:00`))/86400000))} 天）`).join('\n')}\n每場未過期考試都會列出，考試當天顯示倒數 0 天，隔天自動移除。`:'目前沒有倒數中的考試。';
  }

  if (hasAny(q, ['成績', '分數', '幾分', '考試', '測驗', '段考', '考得如何', '考幾分', '考得好嗎', '考得怎樣'])) {
    const availableSubjects = (data.subjects || []).filter(subject => !subject.archived);
    const scope = gradeScope(q, availableSubjects);
    if (scope.missing) return `目前找不到「${scope.missing}」這個科目的成績。請確認科目名稱，或詢問「各科成績」。`;
    const subjects = scope.subjects;
    const exams = subjects.flatMap(subject => (subject.exams || []).filter(exam=>exam.score!==null&&exam.score!==undefined&&exam.score!==''&&Number.isFinite(Number(exam.score))).map(exam => ({...exam, subject: subject.name}))).sort((a, b) => b.date.localeCompare(a.date));
    if (!exams.length) return subjects.length === 1
      ? `${subjects[0].name}目前還沒有考試成績紀錄。可以到「成績紀錄」選擇這個科目並新增考試結果。`
      : '目前還沒有考試成績紀錄。新增科目後，可以在「成績紀錄」記下考試結果。';
    return `目前有 ${exams.length} 筆已填分數的考試紀錄，最近的幾筆是：\n${exams.slice(0, 6).map(item => `・${item.subject}：${item.name} ${item.score}/${item.maxScore}（${item.date}）`).join('\n')}`;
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

  const daypartQuestion=[
    {keys:['上午','早上','早晨'],value:'morning',label:'今天上午'},
    {keys:['中午','下午'],value:'midday',label:'今天下午'},
    {keys:['晚上','傍晚'],value:'evening',label:'今天晚上'},
    {keys:['待安排'],value:'unscheduled',label:'今天待安排'}
  ].find(part=>hasAny(q,part.keys));
  if(daypartQuestion&&hasAny(q,['待辦','任務','要做','事情'])){
    const selected=items.filter(item=>item.date===today&&(item.daypart||'unscheduled')===daypartQuestion.value);
    return taskListAnswer(selected,daypartQuestion.label);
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
