# 二手商店 API

路徑 `/api/thrift`，前端透過 Next 同源代理存取。沿用 backend 的 `MONGODB_CONNECT`，不需要 replica set。

## 集合及隔離

- `thrift_users`：姓名、信箱、手機、聯繫方式、bcrypt 密碼雜湊、權限、啟停用狀態。
- `thrift_sessions`：雜湊 token、憑證版本、7 天 TTL；cookie 為 `thrift_session`，HttpOnly、SameSite=Strict、HTTPS Secure。
- `thrift_store`：商品、分類、訂單及重複送單紀錄。以版本比較交換進行整筆原子更新，支援單機 MongoDB，失敗不會部分扣庫存。
- `thrift_images`：JPEG／PNG／WebP binary 圖片，每張最多 12MB；與交易文件分離。

交易文件有 12MiB 安全上限，避免接近 MongoDB 16MiB 限制後產生不可預期錯誤。適用個人二手商店；容量增長時須安排封存或遷移，不宣稱為無上限商城架構。圖片、帳號及 session 不占交易文件容量。

## 帳號

```sh
npm run create-thrift-admin
# 容器內
docker compose exec backend npm run create-thrift-admin
```

一般會員註冊後為 `pending`，登入回傳 403。管理員以 `PATCH /api/thrift/admin/users/:id` 提交 `status: active` 和目前的 `version` 核准後即可登入。既有會員狀態不變。管理員可停用、重新啟用或刪除一般會員；管理員本身只能透過伺服器 CLI 管理。修改密碼或管理員重設後既有 session 失效。

## API

- `GET /catalog`：公開上架商品及分類。
- `GET /images/:id`：商品圖片。
- 公開註冊成功後依設定寄送管理員審核通知。管理員核准註冊申請後，系統會寄送電子郵件到申請人的註冊信箱。恢復停用帳號時不會重寄。
- `POST /auth/register|login|logout`、`GET /auth/me`、`PATCH /auth/profile`、`POST /auth/password`。
- `POST /checkout`：訪客／會員下單，body 為 customer、items、note、UUID key。
- `GET /orders`：僅本人會員訂單。
- `GET /order-link/:token`：256-bit 私密連結查詢，僅回傳品項／金額／狀態／時間。
- `GET /admin/data`：管理資料。
- `POST /admin/products|categories|orders`；`PUT|DELETE /admin/products|categories|orders/:id`。
- `PATCH|DELETE /admin/users/:id`。
- `POST /admin/images`：multipart 的 file 欄位，逐張上傳。

所有寫入都需 `X-Thrift-Request: 1`。Next 代理同時驗證 Origin／Host 與 Sec-Fetch-Site。後端可放在內網，不需對外直接暴露。私密訂單 token 在請求紀錄中遮蔽。

## 訂單與庫存

成立扣庫存，取消補回；重新啟用訂單時重新預留。修改既有品項保留原始單價，新加入品項使用目前單價。管理員編輯庫存、分類或訂單均帶 version，避免覆蓋併發操作。

### 商品建立者與新訂單通知

商品的 `createdBy` 由伺服器取自建立時的登入管理員，編輯時保留，不接受前端指定，也不包含在商品回應中。既有資料請先備份 `thrift_store`，部署新版後執行 `docker exec backend_canis_world node scripts/migrate-thrift-product-creators.js`。只適用於既有商品都屬於唯一啟用中的管理員的商店，若有多位管理員且需補值則停止。重跑不覆蓋已指定的建立者。回復時僅移除該次補值的欄位，保留後續訂單及庫存異動。

訪客、會員結帳或管理員代建訂單，成功寫入後依商品建立者分組寄信至各自的帳號信箱。每位仍為啟用中管理員的建立者只收到自己的品項、數量、金額、訂單編號和時間。未設定建立者或帳號已停用則略過並記錄警告，不寄給買家。相同送單 key 重送、庫存不足、編輯或取消不寄信。寄信沿用後端 Resend 金鑰與寄件者，失敗不回滾訂單。

商品軟刪除，訂單保留快照。刪除訂單前須先取消，刪除後保留送單 key 的防重紀錄。會員刪除不刪歷史訂單。沒有自動逾期取消，因保留期限未定。

## 驗證與備份

`npm test` 包含獨立帳號、權限、圖片驗證、併發下單、防重、庫存回復、訂單私密查詢、三層分類及既有專案迴歸測試。

備份既有 MongoDB 時包含上述四個集合即可。正式上線前備份資料。未引用圖片不會立即刪除，需定期依商品 images 引用清理；不要在使用者上傳尚未儲存期間直接清除新圖片。
