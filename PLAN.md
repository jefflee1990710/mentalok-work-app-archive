# WorkArchive

## 已實作
- 離線瀏覽 ZIP（儲存、Deflate）、普通 TAR、TGZ、TAR.GZ。SDK 只接受單副檔名，註冊 `.zip`、`.tar`、`.tgz`、`.gz`；宿主以 `.gz` 路由 `.tar.gz`，普通 gzip 非 TAR 拒絕開啟。安裝版用 `files.onOpen`、`pickOpen`，開發版瀏覽器可本機開檔。
- 封存輸入、展開、建立 ZIP 各限 8 MiB；單檔 2 MiB，含資料夾最多 512 項，深度 12。ZIP 核對兩組標頭、固定輸出及 CRC；gzip 用 1 KiB 輸入分段串流，驗證實際長度與 CRC，再預檢 TAR。拒絕危險路徑、連結、加密、ZIP64、資料描述符及延伸 TAR 標頭。不使用 Web Worker。
- 安裝版逐檔加入來源建立 ZIP，或將封存檔選取項目／全部重新打包，保留相對路徑、不保留空資料夾或原始屬性。解壓選取項目含子目錄，亦可全部解壓。使用者先審閱清單，再逐檔以 `pickSave` 選目的地，不自動建立目錄；取消即停止，已存檔保留。
- `active-view` 預設不分享。僅可見且持有宿主編輯權的視窗可主動分享 60 秒，每次使用新 token。停止、換檔、隱藏或關閉時撤銷。七個工具以空字串取得 token，非空 JSON 必須帶原 token。預設 `awaitEditor`，一次一筆；`busy` 稍後再試。可用 `async:true` 取得票券，10 秒內用 `result` 帶 token 和 ticket 讀一次，過期拒讀。
- `archive_info` 回傳格式、數量與大小；`list`、`search` 最多 10 項，`preview` 只讀 64 KiB 以內 UTF-8 文字開頭 512 個 UTF-16 單位。`extract`、`create_zip` 用 1–16 個穩定 ID 或 `all:true` 提交待確認操作，不接受目的路徑，回覆不代表已儲存。確認時及每次選擇目的地後重新驗證授權。
- 自有標籤支援 12 種語言，依 HTML lang 或瀏覽器語言；第三方檔案管理器未提供繁中、泰文、印尼文時用英文。建置生成 `icon.png` 及內附第三方授權的 `dist/THIRD-PARTY-NOTICES.txt`。

## 驗證
- `npm test`、`npm run typecheck`、`npm run build`、`npm run validate`；建置後以 `npm run smoke` 使用本機 Chrome 和記憶體 SDK 模擬宿主驗證確認流程。

## 後續
- Desktop 實機安裝與 `.tar.gz` 路由驗證。待 SDK 有資料夾授權再評估保留完整目錄的批次輸出。評估 ZIP 資料描述符與 PAX。
