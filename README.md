# 全自動個人清倉機票日曆看板（Auto Clearance Flight Calendar）

建立一個**完全自動化、免手動貼資料、免費託管**的個人清倉機票日曆看板。透過 GitHub Actions 定時抓取台灣各大旅行社的「計畫機票／清倉機票」公開頁面，交由 **Gemini 2.5 Flash Structured Output** 過濾純機票並結構化，同步至 Cloudflare KV，打開網頁就能一眼看到每天有哪些低價機票與是否卡到台灣連假。

## 系統架構

```text
GitHub Actions (台灣時間 08:00 / 13:00 / 19:00 / 23:00)
        │
        ▼
Python 蒐集引擎 (Playwright + Gemini 2.5 Flash)
  • 讀取 config/sources.yaml → 抓取乾淨含連結文本
  • Gemini Structured Output → 過濾純機票 / 拆多日期 / 推算跨年
  • 去重、降價偵測、24h 容錯保留、清除過期資料
        │
        ├──▶ 命中 config/alerts.yaml → Telegram / Discord 低價推播
        │
        ▼ POST /api/sync (X-Sync-Secret)
Cloudflare Pages Functions + KV (FLIGHTS_KV)
        │
        ▼ GET /api/flights (本機自動降級讀 /data/flights.json)
React 19 + Vite + Tailwind CSS 日曆看板
```

## 快速開始（本機預覽前端）

Windows PowerShell 只需執行：

```powershell
cd c:\Users\111\Desktop\Antigravity-sandbox\auto-clearance-flight-calendar
npm.cmd install
npm.cmd run dev
```

瀏覽器打開 `http://localhost:5173` 即可看到完整日曆看板（預設載入 `public/data/flights.json` 示範資料）。

## 本機執行真實爬蟲（`--local`）

需先安裝 Python 3.11+：

```powershell
python -m pip install -r scripts\requirements.txt
python -m playwright install chromium

# 執行單元測試（不需網路與 API Key）
python -m pytest scripts\tests\test_collector.py

# 設定 Gemini API Key 後抓取真實網頁並覆寫 public/data/flights.json
$env:GEMINI_API_KEY="你的_GOOGLE_AI_STUDIO_KEY"
python scripts\run_collector.py --local
```

其他常用參數：
- `--only-source kkday_planned`：僅測試單一來源
- `--dry-run`：執行解析與比價摘要，不寫入檔案也不推送
- `--skip-notify`：略過 Telegram / Discord 推播

## 自訂來源與推播規則

- **新增／調整旅行社網站**：編輯 [config/sources.yaml](config/sources.yaml)（不需改程式）。
- **調整低價推播門檻**：編輯 [config/alerts.yaml](config/alerts.yaml)。
- **個人網頁神價門檻高亮、收藏與隱藏**：直接於網頁操作，資料儲存於瀏覽器 `LocalStorage`，不會被自動同步覆蓋。

## 免費雲端部署步驟（Cloudflare Pages + GitHub Actions）

### 1. 推上 GitHub 私人／公開 Repository
建立一個 GitHub Repository（例如 `auto-clearance-flight-calendar`），將本專案所有檔案 push 到 `main` 分支（確認 `.env` 已被 `.gitignore` 忽略）。

### 2. 建立 Cloudflare Pages 與 `FLIGHTS_KV`
1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Storage & Databases → KV** → 建立 Namespace，命名為 **`FLIGHTS_KV`**，記下產生的 **ID**。
2. 建議先更新 `wrangler.toml` 中的 `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`（或於下一步直接在後台綁定）。
3. 前往 **Workers & Pages → Create → Pages → Connect to Git**，選擇你的 Repository：
   - **Framework preset**：`Vite`
   - **Build command**：`npm run build`
   - **Build output directory**：`dist`
4. 部署完成後記下你的網址（例如 `https://your-site.pages.dev`）。
5. 進入該 Pages 專案 → **Settings → Functions → KV namespace bindings**：
   - Variable name：`FLIGHTS_KV`
   - KV namespace：選擇剛剛建立的 `FLIGHTS_KV`
6. 進入 **Settings → Environment variables → Production**，新增以下加密變數（Secrets）：
   - `SYNC_SECRET`：自訂一組長隨機字串（建議 32 碼以上）
   - *(選用：啟用網頁「立即手動觸發更新」按鈕)*
     - `TRIGGER_PIN`：你在網頁輸入的簡易驗證碼（例如 `202699`）
     - `GITHUB_PAT`：於 GitHub **Settings → Developer settings → Fine-grained tokens** 建立，僅授權此 repo 的 **Actions: Read and write**
     - `GITHUB_REPO`：格式為 `你的帳號/倉庫名稱`
     - `GITHUB_BRANCH`：`main`（預設）
7. 設定完成後於 Deployments 點擊 **Retry deployment** 讓新環境變數與 KV 綁定生效。

### 3. 設定 GitHub Actions Secrets
進入你的 GitHub Repository → **Settings → Secrets and variables → Actions → New repository secret**，新增：

| Secret 名稱 | 必填 | 說明 |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | ✅ | 前往 Google AI Studio 免費申請 |
| `SYNC_ENDPOINT` | ✅ | `https://你的網址.pages.dev/api/sync` |
| `SYNC_SECRET` | ✅ | 必須與 Cloudflare Pages 的 `SYNC_SECRET` 完全相同 |
| `TELEGRAM_BOT_TOKEN` | 選填 | Telegram Bot API Token |
| `TELEGRAM_CHAT_ID` | 選填 | 接收推播的 Telegram Chat ID |
| `DISCORD_WEBHOOK_URL` | 選填 | Discord 頻道 Webhook 網址 |

### 4. 首次手動執行測試
進入 GitHub Repository → **Actions → Auto Collect Clearance Flights → Run workflow**。完成後重整你的 Cloudflare Pages 網頁，右上角狀態膠囊會顯示最新同步時間並切換為 **Cloudflare KV 即時 API**！

## 後端 API 端點

| 方法與路徑 | 驗證方式 | 功能說明 |
| :--- | :--- | :--- |
| `GET /api/flights` | 公開 | 從 `FLIGHTS_KV` 讀取 `latest_payload`（快取 60 秒）；若 KV 空白則回 404，前端自動降級讀 `/data/flights.json` |
| `POST /api/sync` | Header `X-Sync-Secret` | 供 GitHub Actions 寫入驗證後的最新 `FlightPayload` 快照 |
| `POST /api/trigger` | Header `X-Trigger-Pin` | 呼叫 GitHub REST API 觸發 `collect-flights.yml` 之 `workflow_dispatch` |

## 常用開發指令

```powershell
npm.cmd run dev        # 啟動本機開發伺服器
npm.cmd run typecheck  # 檢查前端 + Cloudflare Functions 型別
npm.cmd test           # 執行 Vitest 單元測試
npm.cmd run build      # 建置正式版 dist/
```
