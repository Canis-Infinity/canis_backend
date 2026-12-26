# Self 私人狀態紀錄 API

前端位於同層 `self`，完整部署與使用說明見 `../self/README.md`（由 workspace 根目錄計）。

- 路徑 `/api/self`，資料使用既有 MongoDB 的 `self_*` collections。
- `npm run create-self-user` 互動建立／重設帳號。
- `POST /auth/register` 建立待核准帳號，成功後依設定寄送管理員通知。
- `POST /auth/login`、`POST /auth/logout`、`GET /auth/me`。
- `PATCH /auth/profile` 僅接受本人名稱 `{ name }`，去除前後空白後限 1–80 字，回傳 `{ name }`。
- `POST /auth/password` 接受 `{ currentPassword, newPassword, confirmPassword }`，新密碼至少 12 字元、最多 72 UTF-8 bytes，須與原密碼不同且確認一致。每帳號每 15 分鐘最多 10 次，超過回傳 429。成功回傳 `{ ok: true }` 並登出所有裝置。帳號與工作階段的 credentialVersion 缺值視為 0，首次改密碼時遞增，不需批次回填。
- 以上操作未登入回傳 401，欄位或原密碼錯誤回傳 422，改密碼時若帳號狀態或密碼同時變更則回傳 409。
- `GET /entries?page=1&limit=20&kind=mood&from=ISO&to=ISO&q=文字`：limit 1–100，回傳 entries/total/page/pages，刪除最後一頁後自動夾至有效頁碼。kind=journal 排除回診；stats=1 回傳完整篩選範圍的統計、最近 14 筆心情及下次回診，timezone 指定天數計算時區，today 指定下次回診的起始時間。
- `GET /entries` 支援 `sort=desc`（預設，時間由新到舊）與 `sort=asc`（時間由舊到新），依 occurredAt 與同方向的 _id 排序後分頁。
- `POST /entries`、`PUT /entries/:id`、`DELETE /entries/:id`；更新／刪除需傳 `version`。
- 支援 mood、sleep、body、medication、reflection、diet、appointment，欄位定義見 `src/self/validation.js`。
- `POST /images`：multipart 的 file 欄位，一次一張、5 MB 上限、JPEG/PNG/WebP；檢查 MIME 與檔頭。
- `GET /images/:id`：需要擁有者 session，不提供公開圖片連結。
- 寫入需 `X-Self-Request: 1`；JSON 或 multipart。瀏覽器透過 Next 同源代理。
- 登入 session 與持久 cookie 統一有效 7 天，與 debt／thrift 相同；「記住帳號」僅在瀏覽器保留電子郵件，不影響登入期限。以 token hash 儲存，HttpOnly / SameSite=Strict；HTTPS 透過代理轉送時設 Secure。
- 用藥資料為 `period`（morning/noon/evening/bedtime）、`status`（taken/skipped）、`reaction`。回診為 `session`（morning/afternoon/evening）、`number`、`questions`。舊藥名、用量與院所資訊可保留供既有紀錄相容，新增表單不使用。
- 索引在第一次請求及建立帳號時初始化，刪除 session 後立即失效。

Docker：`docker exec -it backend_canis_world npm run create-self-user`。

測試：`node node_modules/vitest/vitest.mjs run tests/self.test.js`，使用 MongoMemoryServer，不存取正式資料。

## PDF 列印引擎

`POST /api/self/report-pdf` 接收登入使用者的報表 HTML、CSS 與主題（JSON 請求總量最多 20 MB），後端只擷取文字、分類、統計與附件識別碼，由 PDFKit 以固定 A4 版型排版。CSS 與主題保留為相容欄位，不套用客戶端樣式。瀏覽器列印不受影響。此上限僅適用 PDF 匯出，一般 JSON API 仍為 2 MB；圖片由後端讀取，不計入請求大小，下載版不限制產出的 PDF 檔案大小。不執行 HTML 腳本或載入外部檔案，只透過資料庫讀取本人附件。每分鐘最多 5 次、最多兩個並行工作。每份報表在獨立工作執行緒產生，45 秒逾時。空內容、過深或過多標籤、無效圖片及逾時回傳 422。完成後不保存報表。

部署：`docker compose up -d --build --force-recreate`。無須 Chromium 或 SELF_CHROMIUM_PATH。字型及 SIL OFL 1.1 授權位於 src/self/fonts，來源為 [Noto Sans CJK TC Regular](https://github.com/notofonts/noto-cjk/tree/main/Sans/OTF/TraditionalChinese)。

## 心情十分制與飲食紀錄

新心情資料使用 `data.scale=10`，`score` 必須是 1–10 整數。舊的無 scale 資料按五級解讀；執行 `node scripts/migrate-self-moods.js`（Docker：`docker exec backend_canis_world node scripts/migrate-self-moods.js`）將 1/2/3/4/5 轉為 1/3/6/8/10，保留 `legacyScore` 並遞增版本防止舊編輯覆蓋，可安全重跑。日期、文字及附件不變。

登入和 GET /auth/me 的 user.reminders 為本人開啟的提醒陣列，舊帳號缺值視為空陣列。PATCH /settings/reminders 僅修改本人的單一提醒，傳入 `{"key":"morning","enabled":true}`，key 可為 morning、noon、evening、bedtime、mood、sleep、reflection、diet、body。回傳 `{"reminders":["morning"]}`，未登入回傳 401，格式錯誤回傳 422。

飲食使用 `meal`（breakfast/lunch/dinner/lateNight（宵夜）/snack/drink）、`food`、`appetite`（1–10 整數）；飲料也是餐別，新表單使用 food 記錄內容；舊 drinks 欄位相容保留，支援備註和圖片。

stats=1 同時回傳 appetiteCount 與 appetiteAverage，依符合篩選的 diet 紀錄計算，無飲食紀錄時分別為 0 與 null。

## 趨勢與圖片版本

GET /api/self/mood-trend 接受 from、to、period=day|week|month、timezone，最多 32 天；僅聚合目前帳號，day 按小時，其餘按日期輸出 key/score/count。
GET /api/self/images/:id?size=thumbnail|preview|original，縮圖 480px、預覽 1600px，WebP；不傳 size 維持原圖。所有版本均驗證 session 與 owner、no-store。舊圖按需產生衍生版本，不改寫原圖。
情緒新增可選 selfHarmUrge、suicideUrge（0–10 整數），selfHarmed、suicideAttempted（boolean）。缺少欄位代表未填寫，不能視為 0 或 false。

管理員核准註冊申請後，系統會寄送電子郵件到申請人的註冊信箱。恢復停用帳號時不會重寄。

`POST /api/self/report-pdf` 可選填 `delivery`，預設為 `download`。指定 `email` 時僅寄到目前登入者的信箱，PDF 以附件寄送。寄信服務接受後回傳 200 與 `{"sent":true}`，未設定或無法確認寄送時回傳 503。

寄信版優先取用本人圖片預覽，依圖片數量調整解析度並轉成 JPEG。為保留 Base64 編碼和信件標頭空間，附件上限為 28 MB。超過上限或寄信服務拒絕附件大小時回傳 422，提示縮短日期區間、取消包含圖片或改用下載。
