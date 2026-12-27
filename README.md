# 日常帳本｜家庭共用（Google 雲端硬碟版）

純靜態網頁，可放在任何靜態主機上，預計用 GitHub Pages：https://zywu555.github.io/daily-ledger/。網頁本身不含任何帳目資料。

## 運作方式

- 用 Google 帳號登入，使用 Google Identity Services 的 token 流程。登入後，網頁用登入者自己的權杖，直接讀寫 Google 雲端硬碟。
- 資料位置：雲端硬碟「26 - 【AI 網站資料】/記帳」
  - 試算表「記帳」：
    - `帳目` 分頁：id, title, type, category, amount, date, person, project, invoice_number, receipt_photo, created_order, revision
    - `title` 最多 1000 字，可含換行：第一行店名，之後每行一項明細（可含數量與單價）。讀寫試算表時會保留 `\n`。
    - `專案` 分頁：id, name
    - `已忽略發票` 分頁：date, invoice
    - `發票同步` 分頁：給之後的 Apps Script 排程用
  - 資料夾「收據照片」：發票和收據照片，檔名是「日期_項目_記錄ID」。
- 權限由雲端硬碟的分享設定決定：只有被分享的帳號能讀寫。網頁另外比對受邀名單，名單存的是 email 的 SHA-256，見 `public/config.js`。
- 分類（餐飲、交通…）和記帳人（self / wife）寫在程式裡，跟原本的版本一樣。

## 設定

1. 在 `public/config.js` 填入 Google OAuth 用戶端 ID（`clientId`）。
2. 要新增受邀者，先執行 `printf %s 'name@gmail.com' | sha256sum`，再把結果加進 `allowedEmailHashes`，並在雲端硬碟把「記帳」資料夾分享給這個帳號。

## 本機測試

```sh
npx http-server public -p 8080   # 或任何靜態伺服器
npm test                         # 明細列解析單元測試
npm run build                    # 檢查前端腳本語法
```

Google OAuth 的「已授權的 JavaScript 來源」要加上 http://localhost:8080。

## 發票存摺（INVOS）自動入帳

原本由伺服器保存加密的唯讀金鑰，再呼叫 INVOS API 做自動入帳。靜態網頁沒辦法安全保存金鑰，而且瀏覽器通常也會被跨網域限制擋住，所以這個功能先關掉（「發票存摺」按鈕已隱藏）。

建議做法：在「記帳」試算表裡建立 Google Apps Script，金鑰放在 Script Properties，再設定每天執行的時間觸發器。觸發器呼叫 INVOS API，把新發票寫進 `帳目` 分頁，跳過 `已忽略發票`，結果記在 `發票同步` 分頁。這部分還沒實作，需要每位記帳人的 INVOS 唯讀金鑰。

## 已移除

- 已移除 Cloudflare Worker、D1 和 R2 後端，以及 ChatGPT 的 `/mcp` 同步工具和 ChatGPT Sites 設定。
- 已移除瀏覽器單機版 `static-local`。
