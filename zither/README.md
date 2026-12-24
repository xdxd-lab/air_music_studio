# 弦上 · 觸控樂器

在專案根目錄執行 `python3 -m http.server 8080 --bind 127.0.0.1 --directory zither`，開啟 <http://127.0.0.1:8080/>。調低音量，在觸控螢幕用實體滑鼠按「開始演奏」或按 Enter，按 F 進入全螢幕。點一下撥弦，上下滑動可掃弦。「止音」清除所有聲部。

- 預設連線到本機 MTK WebSocket 7778，可用 `?port=17778` 換埠。只用滑鼠或原生觸控請加 `?port=0`。每次連線收到首個 frame 即停用演奏區 Pointer Events，到斷線才恢復。切換與止音可直接觸控。開始、全螢幕需要瀏覽器認可的操作。
- 依 [MTK 協定與網頁範例](https://github.com/xdxd-lab/multi_touch_kit/blob/main/docs/server-protocol.md) 換算座標。視窗模式保持 100% 縮放，勿停靠開發工具。全螢幕或缺失顯示器資料時以整個視口對應面板。
- 頁面會抑制捲動、縮放事件和選單，但無法阻擋系統桌面手勢。啟用 `--gestures` 時請先單指試玩。三至五指滑動可能切換桌面或開啟 Mission Control。需由使用者決定是否將試玩瀏覽器加入 `--gestures-exclude`。
- 固定力度，48 聲部。AudioWorklet 以分數延遲回授、自然衰減及軟限幅發聲。失焦、隱藏與 MTK 斷線會清除演奏狀態。

純邏輯檢查使用 `node --test zither/tests/*.test.mjs`。
