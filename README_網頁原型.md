# 多維度進度規劃系統前端

依照《多維度進度規劃系統_最終系統規格書》製作的 HTML、CSS、JavaScript 前端。Firebase Web SDK 以瀏覽器 ES Modules 載入；Firebase 設定尚未填入時，會使用示範登入及本機資料。外部 AI 尚未連接。

## 開啟方式

在此資料夾執行 `python3 -m http.server 8000`，再開啟 `http://127.0.0.1:8000`。使用 ES Modules 的頁面不支援以 `file://` 直接開啟。

## GitHub Pages

專案已設定 GitHub Actions 自動部署。推送至 `main` 後會發布網站，網址為 `https://yusin20.github.io/final-project/`。首次部署完成後即可透過此網址瀏覽。

## Firebase Google 登入與 Firestore 設定

1. 在 [Firebase Console](https://console.firebase.google.com/) 建立或選取專案，新增一個 Web app。
2. 到「專案設定 → 一般 → 您的應用程式」，複製 Web app 設定中的 `apiKey`、`authDomain`、`projectId`、`appId`，填入 `firebase-config.js` 對應欄位。這些是瀏覽器端設定值，會隨網站公開；不要貼入服務帳戶 JSON、私密金鑰或 Admin SDK 憑證。
3. 在「Authentication → Sign-in method」啟用 Google，並在「Authentication → Settings → Authorized domains」加入 `yusin20.github.io`。本機測試時也加入 `localhost`。
4. 在 Firestore Database 建立資料庫，開啟「規則」頁面，貼上本專案 `firestore.rules` 的內容並發布。規則只允許已登入使用者讀寫自己的 `/users/{uid}` 文件。
5. 將更新推送至 `main`，等待 GitHub Actions 部署完成，再由 GitHub Pages 網址測試登入及同步。

登入後，系統會載入該 Google 帳號的 Firestore 資料，並透過即時監聽更新其他裝置的畫面；切回背景分頁時也會重新讀取。若即時連線中斷，系統會自動重新連線。後續每次同步會保留前一版，最多 50 份並提供還原（依資料容量可能較少）。空白內容會被阻止覆蓋已有雲端資料。Firestore 以單一使用者文件儲存規劃與歷史版本；瀏覽器也會保存依帳號分隔的本機快照。

Firebase Web 設定可公開，但 Firestore 安全性由 Authentication 與 `firestore.rules` 控制。不要使用測試模式規則，也不要將服務帳戶憑證放進此靜態網站。

## 模擬操作

- Firebase 尚未設定時，首次先選擇「學習規劃」或「工作規劃」，再按「模擬登入」進入示範空間；填入設定後會改用 Google 登入。
- 首頁切換規劃模式；可從總覽卡片或側欄開啟科目／工作項目詳情。
- 課表可按星期檢視固定課程，並新增、編輯或刪除課程、科目、時間、地點與備註。
- 建立與編輯年度目標、月目標、週任務、學習單元、工作階段、考試及工作成果；可封存或還原科目／項目。
- 每週建議與正式任務分開。建議須經接受才加入任務與進度，亦可先編輯後接受或略過。
- 通知依期限及進度即時計算，可標示已讀並前往相關項目。
- 設定頁提供近 60 天的本機還原點、最近最多 50 份雲端歷史版本（依資料容量可能較少）、JSON 匯出與版本檢查；匯入可預覽後覆寫或合併，匯入、清除和還原前會先保留目前版本。
- Firebase 尚未設定時，規劃資料保存在瀏覽器 `localStorage`；不同瀏覽器或裝置不會同步。設定 Firebase 並登入後會同步至該使用者的 Firestore 文件。

## 前端檔案

- `index.html`：頁面結構與導覽。
- `styles.css`：視覺樣式與響應式版面。
- `app.js`：頁面呈現、表單與操作流程。
- `data-service.js`：本機資料儲存、匯入驗證與每日模擬還原點。
- `mock-auth.js`：本機示範登入服務。
- `firebase-config.js`：Firebase Web app 公開設定值（需由專案管理者填入）。
- `firebase-client.js`、`firebase-auth.js`、`firebase-cloud.js`：Firebase 初始化、Google Authentication 與 Firestore 存取。
- `firestore.rules`：Firestore 使用者資料隔離規則，需在 Firebase Console 發布。

匯出檔含 `schemaVersion: 1`。本機快照只在原瀏覽器，保留 60 天；Google 登入後的雲端歷史版本可跨裝置還原。重要資料仍建議定期匯出 JSON，存放在裝置以外的位置。
