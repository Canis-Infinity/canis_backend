# Canis Den Backend

登入端點 `POST /api/user/login` 的 multipart 表單只接受 `username` 與 `password` 兩個文字欄位。每欄須小於 64 KiB，夾帶檔案、超過欄位數或解析失敗時回傳 HTTP 400。其他圖片上傳端點維持原有限制。

Canis Den / Dashboard 共用 API，沿用 `iistw.com/backend` 的 Express、Mongo/Mongoose、JWT、Vitest 技術棧。這份 canis-world backend 已改成只需要 MongoDB。

## 執行環境

使用 Node.js 20.19.0 以上，正式容器沿用 Node.js 24。Mongoose 9 搭配 MongoDB Node.js 驅動 7，整合測試使用 mongodb-memory-server 12 的隔離資料庫。

## Port

- Backend API: `7344`
- Container: `backend_canis_world`
- Frontend: `7342`
- Dashboard: `7343`

## 環境變數

先複製範例後填入正式 MongoDB 與 JWT secret：

```bash
cp .env.example .env
```

Compose 預設 CORS 已包含 `link.canis.world` 與 `dashboard.canis.world`。只有網域不同時才修改 `CORS_ORIGINS`。

聯絡表單會先寫入 MongoDB，再透過 Resend API 寄送管理員通知。請在 backend 的 `.env` 設定：

```bash
RESEND_API_KEY=re_xxxxx
NOTIFICATION_RESEND_API_KEY=re_yyyyy
SELF_FROM_EMAIL="Self <self@canis.world>"
DEBT_FROM_EMAIL="Debt <debt@canis.world>"
THRIFT_FROM_EMAIL="Thrift <thrift@canis.world>"
CONTACT_FROM_EMAIL="Canis Den <contact@canis.world>"
CONTACT_TO_EMAIL=admin@canis.world
REGISTRATION_TO_EMAIL=
NOTIFICATION_DOMAIN=canis.world
```

各寄件地址的網域必須先在 Resend 驗證。Resend 金鑰只放 backend，不要放在 canis-den 的公開環境變數。未設定 Resend 時聯絡資料仍會保存，`emailDelivery.status` 會記為 `skipped`。

### 註冊通知

聯絡表單使用 `RESEND_API_KEY`，三站通知（含回診摘要與訂單）使用 `NOTIFICATION_RESEND_API_KEY`。請分別設定有權使用對應寄件網域的金鑰。缺少金鑰時不會改用另一組。

註冊與審核通知依網站使用 `SELF_FROM_EMAIL`、`DEBT_FROM_EMAIL` 或 `THRIFT_FROM_EMAIL`。Self 回診摘要及 Thrift 訂單通知也使用各站的寄件人。若該站未設定寄件人，就不寄送，並記錄警告。`CONTACT_FROM_EMAIL` 僅供聯絡表單使用。

Self、Debt、Thrift 的公開註冊成功後，後端透過 Resend 寄送 HTML 通知，並附上純文字版本。設置 `REGISTRATION_TO_EMAIL` 為管理員的單一信箱，共用 `NOTIFICATION_RESEND_API_KEY`，不使用聯絡表單收件人作為備援。留空即停用。修改環境變數後在伺服器執行 `docker compose up -d --build backend` 更新容器設定。

通知包含站名、名稱、信箱、台灣時間與帳號狀態。無效或重複申請及管理腳本建立帳號不寄註冊通知。管理員核准註冊申請後，系統會寄送電子郵件到申請人的註冊信箱。恢復停用帳號時不會重寄。核准通知與 Self 報表寄送只需設定 Resend 金鑰與寄件人，不依賴管理員收件設定。通知不阻塞註冊，暫時性錯誤會使用同一識別碼重試一次，最終失敗會記錄站別及錯誤狀態。程序中止不會自動補寄。

註冊、核准、回診摘要與訂單通知採用響應式表格、行內樣式和台灣時間。設定 `NOTIFICATION_DOMAIN` 為三站共用的根網域（不含協定或路徑），即可顯示前往各站管理頁或核准後登入的 HTTPS 按鈕，仍需登入並通過權限檢查。未設定或格式無效時省略按鈕。

Thrift 新訂單也會透過同一寄件服務通知各商品建立者，收件人依商品歸屬決定。部署與既有商品遷移見 [Thrift 說明](docs/thrift.md)。

Dashboard 上傳的頭像會保存至 `public/uploads/profile`，Docker compose 已將整個 `public` 目錄掛載到主機，因此重建 container 不會遺失圖片。

MongoDB / 可選 MySQL 建置方式請看 [docs/database.md](./docs/database.md)。

Linux Server 預設與參考專案相同使用 host network：

```bash
MONGODB_CONNECT="mongodb://127.0.0.1:27017/canis_world"
```

Backend 在 Linux Server 預設與參考專案相同使用 host network，並連接專屬的 `mongodb://127.0.0.1:27017/canis_world`。舊的 `BACKEND_NETWORK_MODE` 與 `MONGODB_CONNECT_OVERRIDE` 已不再生效；Docker Desktop 本機才以 `CANIS_BACKEND_NETWORK_MODE=bridge` 覆蓋 network。

## 後台帳號

後台帳號密碼存放在 MongoDB 的 `users` collection，密碼會用 bcrypt hash，不會以明文存在 `.env`。

第一次建立管理員請使用一次性 CLI：

```bash
npm run create-admin
```

從 Windows 主機直接執行時，腳本會把 `host.docker.internal` 轉為 `127.0.0.1`；在 container 內則使用 Compose 提供的連線位址。

也可以直接在已啟動的 backend container 內建立：

```powershell
docker exec -it backend_canis_world node scripts/create-admin.js
```

也可以用參數建立或更新帳號：

```bash
npm run create-admin -- --username=canis22788 --email=admin@canis.world --lastName=Canis --firstName=Admin --mobile=0900000000
```

若需指定其他 MongoDB，可加上 `--mongo-uri=mongodb://...`。密碼不要放在參數中，讓腳本互動提示輸入，避免留在 shell history。

不建議把 `--password=...` 放在指令中，避免留下 shell history；省略 password 時 script 會提示輸入。

`/api/user/register` 預設關閉。若臨時需要開放 API 註冊，才把 `.env` 設成 `ALLOW_REGISTRATION=true`。

## Docker

```bash
docker compose up -d --build
```

`/healthz` 是程序存活檢查；`/readyz` 只有在 MongoDB 已連線時才回傳 200。初次連線失敗時 backend 會每 5 秒自動重試。

## 驗證

```bash
npm test
```


## Self 註冊申請（2026-11-27）

- 登入頁提供申請註冊，填寫名稱、電子郵件、密碼及確認密碼；與 debt 相同，需管理員核准後才能登入。
- 管理員於 self「帳號審核」核准、拒絕或停用帳號；停用會撤銷登入階段。管理員不因此取得其他使用者紀錄。
- 首次部署需先執行 backend 的 `node scripts/migrate-self-registration.js`：既有伺服器建立帳號保留核准狀態，最早建立的既有帳號設為管理員；重跑不重設既有審核結果。之後才重啟後端開放註冊。

## 正式映像維護

使用 Docker BuildKit 與 Node.js 24 多階段建置。開發與更新相依套件沿用 npm，只提交 package-lock.json。Docker 以固定摘要的 Bun 1.5.0 讀取 npm 鎖檔，使用 --frozen-lockfile 與 --ignore-scripts 安裝，不執行相依套件的安裝腳本。僅安裝正式依賴。正式容器不包含 Bun。更新程式後執行 `docker compose up -d --build`。更新基底時核對 Dockerfile 的版本及 SHA-256，執行 `docker compose build --pull --no-cache` 再執行 `docker compose up -d`，確保 Alpine 安全更新重新套用。正式映像不含 npm，請在有 npm 的建置環境執行 `npm audit`。

僅掛載主機的 `public` 目錄以保留上傳檔。部署後驗證 `/healthz`、`/readyz` 及 PDFKit 中文報表匯出。
