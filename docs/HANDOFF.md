# Air-Music Studio 開發交接

這份交接保存《分析空中撥弦網站版》分享副本中可讀到的更名、Pages 部署及 v0.3 設計決策，並對照 2026-11-27 查到的 GitHub 程式與部署。v0.1、v0.2 的原始開發經過以庫內的版本快照、[版本紀錄](../CHANGELOG.md)和[相機測試筆記](TESTING.md)為依據。

原始工作對話可能刪除，因此另保存 [早期開發對話與設計決策存檔](history/2026-11-24-initial-development.md)；此歷史資料不取代當前版本基準。

## 2026-12-26 「弦上」目前版本 v0.1

- 修正 Safari 視窗模式的觸點位置。視窗在別台螢幕時，碰觸面板不發聲並提示移動視窗。換算在 `zither/input.mjs`，原因與已知限制見 [zither/README.md](../zither/README.md#v01-更新)。
- 2026-12-26 已用 Safari 27.2 在觸控面板上實測（視窗模式換位置、移回觸控螢幕、兩種全螢幕），結果正確。
- 待驗證：視窗在別台螢幕時的「位置不符」提示（實測沒看到）、Chrome 與 Firefox 在多螢幕下的 `screenY`、視窗失焦時的行為。下方 v0 的待驗證項目與已知差距仍然有效。

## 2026-12-26 新增觸控樂器「弦上」v0

- 程式在 [zither/](../zither/README.md)，與根目錄的 Air-Music Studio 沒有共用程式碼，也沒有修改正式入口。後續版本在該目錄繼續開發。
- 測試：在儲存庫根目錄執行 `node --test zither/tests/*.test.mjs`。
- 待驗證：手機與平板的原生多點觸控、從 HTTPS 網站連線到本機 MTK、觸碰到出聲的延遲。
- 已知差距：揚琴低、中音的拍頻比參考錄音弱。面板沒有壓力值，所以力度固定。揚琴未模擬變音槽，瑟的音高與柱位是試奏用的近似設定。

## 2026-12-13 最新交接與版本核對（以本節為準）

本次依使用者指示，先核對其他 AI／開發者已合併的成果，再補充交接資訊，不覆蓋任何較新的程式。檢查時 `main` 的程式基準為 **v0.4.5**（[d023a653](https://github.com/xdxd-lab/air_music_studio/commit/d023a6537ec7aa73af928a7041af7a20f1f7256c)，2026-11-27 UTC）。[Pages 部署紀錄](https://github.com/xdxd-lab/air_music_studio/actions/runs/46032508194)為 completed / success；本次沒有直接讀取正式站的 HTTP 回應。根目錄 index.html 與 v0.4.5 快照的 Git blob SHA 均為 `299b58b2f3df2c3d02b8f099d42aaf12971b56ef`，讀取內容亦相同。後續若 main 有更新，必須重新確認，不把本文件的 SHA 當永久固定基準。

### 原始使用者需求與目前狀態

- 名稱為 **Air-Music Studio**；外部 Air String 作品保留原名並致謝，見 [REFERENCES.md](../REFERENCES.md)。
- 一般 RGB 相機，雙手各 21 點；鏡像預設關閉、關節編號預設開啟。兩個全域按鈕（不限制左右手／不限制手指）均預設開啟，兩者獨立。例：右手中指規則可擴展為雙手中指、右手五指或雙手十指。未來適用的手勢功能應沿用共用規則；具有特殊物理／樂器意義的整手手勢或固定孔位另行說明，不假定所有功能都已套用。
- 保留同手多指獨立觸發，不能用全域同弦冷卻阻止不同手指發聲。v0.4 起 55 ms 同指同弦限制改為選用、預設關閉，撥弦音效預設開啟。
- C、D、E、F、G、A、Am、Dm、Em、G7、C7、D7、Bm 及 Open（標準調弦）仍在最新版 CHORDS；六條弦皆可發聲。預設 C。螢幕按鈕與空中選和弦同步，直式底部／橫式左方；選定後保持，140 ms 停留及 180 ms 間隔為原型值，待實測。
- 上述原始需求由本次對話、當前 HTML 與現有 README／架構文件對照；本次未發現需要以 v0.3 覆寫新版的理由。

### 其他開發者已合併成果（保留）

| 版本 | 變更 | 提交 |
| --- | --- | --- |
| v0.4 | 張掌止弦、搖韻、可選冷卻、氣聲曲笛 | [ee35927](https://github.com/xdxd-lab/air_music_studio/commit/ee359273ac109fda3ab56baac3eea8027b86ad66) |
| v0.4.1 | 新影格才推論與繪製、背景暫停、氣聲分析最佳化 | [3ff5c98](https://github.com/xdxd-lab/air_music_studio/commit/3ff5c985307e4bfd82afe9e4dff72b9d19cb5cd3) |
| v0.4.2 | 六孔多點觸控、曲笛與弦音切換 | [cd1d3e3](https://github.com/xdxd-lab/air_music_studio/commit/cd1d3e3f6e63b2326180dd67b779739f285a4dd3) |
| v0.4.3 | 張掌連續 500 ms 才止弦、頻譜和可調超吹門檻 | [f22ffa4](https://github.com/xdxd-lab/air_music_studio/commit/f22ffa4f8ae2bed5d7a16f53c2decdd1e16634a2)、[c8eac58](https://github.com/xdxd-lab/air_music_studio/commit/c8eac589a41de576bbbc0005c7ffb5f15daba377) |
| v0.4.4 | 實測色帶基準、前後鏡頭預選及長按防護 | [2f3ccdc](https://github.com/xdxd-lab/air_music_studio/commit/2f3ccdc3562b0fa89be1d3306f7ccc0abc3e77c3) |
| v0.4.5 | 預設螢幕按孔、相對實笛孔距、1/2–1/10 超吹門檻（預設 1/8）、曲笛／梆笛合成音色 | [d023a65](https://github.com/xdxd-lab/air_music_studio/commit/d023a6537ec7aa73af928a7041af7a20f1f7256c) |

曲笛麥克風須使用者手動啟用，氣聲控制音量與音區，指法決定基音；音色為合成近似，不是實錄或完整聲學模型。詳細設定與限制見 [FLUTE.md](FLUTE.md)。原型的歷史交接與原始設計保留於下方，歷史版本的預設與當前版本不同時，以當前程式和本節為準。

### 接手與驗收

- 先讀取最新分支、差異及未合併 PR；不要用歷史快照重建入口或覆蓋他人新功能。若需改程式，以最新 main 為父提交，保留快照、測試、參考文獻及歷史紀錄；遇到分支進一步更新，先重新比對再提交，不 force push。
- 目前已有 `tests/check_camera_presets.mjs`、`tests/check_dizi_timbre.mjs`、`tests/check_flute_register.mjs`、`tests/check_palm_mute.py`、`tests/check_touch_and_cooldown.mjs`。本次只核對檔案存在、版本與部署紀錄，未重新執行測試，也未進行實體相機、麥克風或演奏驗證。下次程式變更前後請執行相關回歸測試並記錄結果。
- 優先進行 [TESTING.md](TESTING.md) 與 [FLUTE.md](FLUTE.md) 實機驗收；測量延遲、誤觸、漏觸、手機吹氣頻譜及多點觸控。Drums、Keys、Synth、MIDI、動態弦等仍為後續構想，不宣稱完成。
- 本次提交只更新交接文件，沒有新增樂器、修改正式 HTML、改版號或重寫其他開發者成果。

## 歷史交接：v0.4.2 至張掌止弦草稿（已合併，非現行基準）

- 正式基準為 [v0.4.2](https://github.com/xdxd-lab/air_music_studio/releases/tag/v0.4.2)，提交 `cd1d3e3`。正式站仍由 GitHub 的 `main` 部署。本次工作以草稿 PR 交接，從分支的 [index.html](../index.html) 繼續。
- 此次準備好的修改只有張掌止弦。手掌須在弦區連續維持 500 ms 才止弦，候選期間仍允許正常撥弦。原有的約 100 ms 放開緩衝仍保留。掉失追蹤或手掌移出弦區會讓下一段停留重新計算。
- 使用者表示整體工作尚未完全改好。這次沒有收到其餘要改的項目細節，接手時依使用者接下來提供的要求繼續。請先查看 [驗收清單](TESTING.md) 與 [曲笛設計](FLUTE.md)。

### 本機驗證資料

- [張掌止弦重現程式](../tests/check_palm_mute.py) 從當前 HTML 載入手掌判定、止弦及手勢分流，以合成骨架和模擬時間驗證 499 / 500 ms 邊界、候選期間撥弦、追蹤中斷後重新計時，以及關閉止弦開關後恢復。在儲存庫根目錄執行 `python3 tests/check_palm_mute.py`。程式用 Node.js 或 macOS 的 JavaScriptCore，無需攝影機。
- v0.4.2 發布前的模擬覆蓋六孔排列、多指按住、移動與取消、半孔開關，以及停止曲笛後清除接觸並恢復弦音。左三孔閉、右三孔開的模擬基音為 C5，八度泛音為 C6。手機實際多點觸控、權限、切換後的演奏手感，以及新的 0.5 秒張掌判定仍待實機驗收。

## v0.3 以前版本與部署

| 版本 | GitHub 證據 | 保存內容 |
| --- | --- | --- |
| v0.1 | [HTML 快照](../versions/Air-Music_Studio_v0.1.html) | 雙手骨架、六弦越線與撥弦合成。 |
| v0.2 | [HTML 快照](../versions/Air-Music_Studio_v0.2.html)、[提交 f5ea7e0](https://github.com/xdxd-lab/air_music_studio/commit/f5ea7e001011b16fc66b5222d003058788d139b1)、[Pages 成功紀錄](https://github.com/xdxd-lab/air_music_studio/actions/runs/45371013539) | 相機單獨測試、相機與模型錯誤分階段回報、Air-Music Studio 更名及先行作品致謝。 |
| v0.3 | [HTML 快照](../versions/Air-Music_Studio_v0.3.html)、[提交 c68820b](https://github.com/xdxd-lab/air_music_studio/commit/c68820bd7074f7051b94de460f918e21c818dfc4)、[Pages 成功紀錄](https://github.com/xdxd-lab/air_music_studio/actions/runs/45381173185) | 分享副本最後提到的版本，也是當時 v0.3 交接所核對的程式版本。新增手別與手指規則、多指撥弦、和弦按鈕和空中選和弦。 |

當時 v0.3 的 [根目錄入口](../index.html)、版本快照及 [正式站](https://xdxd-lab.github.io/air_music_studio/) 回傳的 HTML 逐位元組相同。Pages 從 `main` 的根目錄部署。分享對話最後記載「部署進行中」，Actions 紀錄顯示已於 2026-11-24 完成。

專案使用 **Air-Music Studio** 名稱。[參考資料與致謝](../REFERENCES.md)保存外部作品的原名、作者與連結，並交代實際採用的技術、相機對照頁及更名調查找到的相關作品。

## v0.3 設計與程式對照

| 設計 | v0.3 實作 |
| --- | --- |
| 預設顯示 | 鏡像關閉。骨架、關節編號 0–20、空中選和弦及兩個解除限制開關開啟。相機與撥弦音效由使用者啟動。 |
| 手別與手指各自控制 | 兩個開關獨立，套用於撥弦與空中選和弦。例如基礎規則為右手中指時，依開關組合可得到右手中指、雙手中指、右手五指或雙手十指。兩個開關都關閉時，左手食指選和弦，撥弦預設右手食指，撥弦手可另選。未來手勢可沿用同一套規則。 |
| 同手的多個指尖可各自發聲 | 以追蹤到的手、指尖與琴弦分別記錄，同指同弦間隔 55 ms。不同指尖可在短時間撥動同一條弦。音訊壓縮器抑制疊加的尖峰。 |
| 螢幕和弦按鈕改變六弦頻率 | 預設 C，有 C、D、E、F、G、A、Am、Dm、Em、G7、C7、D7、Bm 與標準吉他調弦共 14 組。六條弦都可發聲，頻率以 A4 = 440 Hz 計算。可直接選擇並試聽六弦。換和弦只更新接下來的撥弦音高，先前發出的音繼續衰減。 |
| 空中選和弦後維持選擇 | 直式視窗的操作區在畫面底部，橫式在左方。指尖停留約 140 ms 選定，換和弦間隔至少 180 ms，移開後保留目前和弦。和弦區不觸發撥弦。螢幕、空中操作共用同一個和弦狀態。 |

分享對話的和弦示意以「標準調弦」展示。正式程式的初始選擇是 C，「標準調弦」保留為選項。三個時間值都是原型的起始值，手感待實測。

## 實機驗證與調校

- 優先在正式 HTTPS 網站以 Android Chrome 和桌面瀏覽器執行[驗收清單](TESTING.md)。先確認相機授權、前後鏡頭與停止釋放，再確認單手 21 點、雙手 42 點及手別與覆疊位置。另測試直橫切換、遮擋、背景恢復和 CDN 或模型載入失敗。
- 驗證兩個解除限制開關的四種組合、14 組六弦頻率、空中和弦的選擇與維持、和弦區隔離、同弦多指、上下掃弦、追蹤丟失後復原與靜止不誤觸。以前的 Android 截圖只證實獨立 WebRTC 對照頁可取得相機，以及下載的 v0.2 經 `content://` 開啟時被拒。
- 記錄裝置、瀏覽器、方向、影像解析度及模型 delegate。分別量測推論 FPS、動作到出聲的延遲、漏觸及誤觸，再評估 140 / 180 / 55 ms、越線閾值、遮擋時的追蹤連續性、手勢校準與掃弦手感。

## 尚未實作的構想

- **多樂器平台。** 以目前的 Strings（弦樂）作為第一個模組，規劃 Drums（打擊樂）、Keys（鍵盤樂器）與 Synth（合成器）。各模組共用雙手骨架追蹤、手勢規則和音訊引擎。v0.3 仍為單頁原型，模組拆分、共用介面與新增樂器尚待定義。
- **弦樂後續。** 可設定手勢閾值與校準、進一步調整撥弦速度及掃弦時序。探索以雙手捏合和拉伸建立動態琴弦，讓長度或張力影響音高，再處理放手與振動。現有固定六弦可作為比較基準，先用 2D／2.5D 的影像座標驗證。
- **進一步的音樂與效能功能。** 音階、MIDI、經使用者明確同意的錄音，以及 Web Worker／AudioWorklet 的效能研究。其他庫內路線見[工程架構](ARCHITECTURE.md#limits-and-roadmap)。
