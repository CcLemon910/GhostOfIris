# 瞳靈：線上功能架設說明（Railway）

做好之後，大家打開同一個網址就能玩，可以：註冊登入、加好友、借好友的瞳靈出戰、雲端存檔、線上乾瞪眼、瞳靈對戰。
直接雙擊 `index.html` 還是可以玩，只是那時候是離線模式（沒有登入和好友）。

## 檔案說明

| 檔案 | 做什麼 |
|---|---|
| `server/server.js` | 伺服器：放遊戲網頁＋帳號、好友、對戰 |
| `server/store.js` | 存資料：有資料庫就存 PostgreSQL，沒有就先存在記憶體 |
| `package.json` | 告訴 Railway 要裝哪些套件、怎麼啟動（`npm start`） |
| `online.js` | 遊戲這邊的連線：登入狀態、邀請視窗、線上乾瞪眼、瞳靈對戰 |
| `account.js` | 帳號頁、好友頁 |
| `.gitignore` | 上傳 GitHub 時不要傳 `node_modules` |

---

## 一、先在自己電腦試（可以跳過）

1. 安裝 Node.js（https://nodejs.org ，選 LTS 版，一路下一步）。
2. 在 `瞳靈_demo` 資料夾空白處按右鍵 →「在終端機中開啟」。
3. 輸入下面兩行，每行按 Enter：
   ```
   npm install
   npm start
   ```
4. 看到「瞳靈伺服器啟動：http://localhost:3000」後，用瀏覽器打開 http://localhost:3000 。
5. 想測兩個人：再開一個「無痕視窗」打開同一個網址，註冊第二個帳號，互加好友。
6. 關掉：在終端機按 `Ctrl + C`。
   ※ 本機沒有資料庫，伺服器一關，帳號就會清空，這是正常的。

## 二、把資料夾放上 GitHub

1. 到 https://github.com/new 建一個新的 repository，名字例如 `tongling`，選 **Public** 或 **Private** 都可以，按 Create。
2. 在新 repo 的頁面按「uploading an existing file」。
3. 把 `瞳靈_demo` 資料夾**裡面的所有東西**（不是資料夾本身）拖進去，包含 `server` 和 `lib` 資料夾、`package.json`、`package-lock.json`、`.gitignore`。
   - 如果有 `node_modules` 資料夾（第一步跑過 `npm install` 才會有），**不要**拖。
   - `.gitignore` 是隱藏檔，Windows 檔案總管要在「檢視 → 顯示 → 隱藏的項目」打勾才看得到。沒傳也沒關係。
4. 按最下面的 Commit changes。

## 三、在 Railway 開伺服器

1. 到 https://railway.com 用 GitHub 帳號登入。
2. 按 **New Project** →「Deploy from GitHub repo」→ 選剛剛的 `tongling`。第一次會要你授權 Railway 讀取 GitHub，照著按允許。
3. 等它跑完（會自動 `npm install`、`npm start`）。

### 加資料庫
4. 在專案畫面按 **+ Create**（或右上角 **+ New**）→ **Database** → **PostgreSQL**，等它建好。

### 設定變數
5. 點遊戲的那個服務（名字是 `tongling`）→ **Variables** 分頁 → **New Variable**，加兩個：

| 名稱 | 值 |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}`（照打，Railway 會自動換成資料庫的位址） |
| `SESSION_SECRET` | 隨便打一長串英文數字，例如 `tongling-cc-2026-xxxxxxxx`（自己編，不要給別人看） |

6. 按 **Deploy**（或它會自動重新部署）。

### 拿到網址
7. 同一個服務 → **Settings** → **Networking** → **Generate Domain**，會得到像 `tongling-production.up.railway.app` 的網址。
8. 打開這個網址就是遊戲。它是 https，所以攝影機可以用。

### 怎麼確認成功
- 打開 `https://你的網址/api/health` 看到 `{"ok":true}` 就代表伺服器有在跑。
- 在服務的 **Deployments → View Logs** 看到「[store] 使用 PostgreSQL」代表資料庫接上了；如果看到「資料存在記憶體」，代表第 5 步的 `DATABASE_URL` 沒設好。

## 四、之後要改程式

改好檔案後，到 GitHub repo 再上傳一次（同名檔案會覆蓋），Railway 會自動重新部署，大約 1～2 分鐘。

## 五、費用

- Free 方案：每月有 $5 免費額度，不用綁卡，一段時間沒人用會休眠，第一次打開會比較慢。
- 報告當天：上台前先打開網址一次，把伺服器叫醒。

---

## 遊戲裡怎麼用

- **帳號**（封面右上第一顆）：註冊／登入。登入後會有自己的好友代碼。
  - 右邊點一張卡 = 借給好友的瞳靈。養大之後再點一次可以更新數值。
  - 上傳存檔／下載存檔：換電腦時用。
- **好友**：輸入朋友的代碼加好友，對方按「接受」就成為好友。
  - 借「○○」：下一場護城／地下城／遠征會多帶這張（只用一場）。
  - 乾瞪眼：雙方都按「準備好了」，倒數 3 秒後先眨眼的人輸。各自用自己的鏡頭偵測，只傳「眨眼了」給伺服器判定。
  - 瞳靈對戰：用**地下城的隊伍**。輪流行動：點自己的瞳靈，再點對手的瞳靈攻擊；或按「守護＋回血」；攢滿 3 點瞳光可以發瞳光砲打全體。每回合 25 秒，時間到會自動攻擊。
- 對方在線上時名字前面是綠點，對戰中不能邀請。

## 安全性說明（簡報可以提）

- 密碼用 scrypt 加鹽雜湊後才存進資料庫，伺服器不存明碼。
- 登入後拿到一個簽章過的 token，之後每次呼叫都檢查簽章。
- 對戰的傷害由伺服器計算，兩邊看到的結果一定一樣。
- 沒有「忘記密碼」功能，密碼要自己記好。
