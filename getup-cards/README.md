# GET UP PROTOCOL・證件卡／拍立得 展示元件

給程式組員串接用。兩個元件都是純 HTML + JavaScript，不需要安裝任何套件，可以用 iframe 嵌進現有的網頁介面，再用程式把每位體驗者的文字和剪影圖片送進去。

```
getup-cards/
├─ idcard/index.html      證件卡（正反面翻轉、紫色全身剪影可拖曳轉身、背面電路掃光）
├─ polaroid/index.html    拍立得（正面三格照片、背面雷射銀箔＋電路流光）
├─ samples/               測試用剪影圖片（去背 PNG）
└─ demo.html              串接範例：兩個 iframe ＋ 送資料按鈕
```

## 一、執行方式（重要）

請用本機伺服器開啟，不要直接雙擊 HTML。剪影圖片要先被讀成像素，瀏覽器在 `file://` 底下會擋掉這個動作。

```bash
cd getup-cards
python3 -m http.server 8000      # 或 npx serve
# 開 http://localhost:8000/demo.html
```

剪影圖片如果放在別的網域，該網域要允許 CORS（`Access-Control-Allow-Origin`）。最簡單的做法是和元件放在同一個伺服器上。

## 二、嵌入

```html
<iframe src="idcard/index.html?embed=1"   style="border:0;background:transparent"></iframe>
<iframe src="polaroid/index.html?embed=1" style="border:0;background:transparent"></iframe>
```

| 網址參數 | 作用 |
|---|---|
| `embed=1` | 只顯示卡片本身：隱藏標題、按鈕和說明，背景透明 |
| `face=front` / `face=back` | 開啟時顯示正面或背面 |
| `auto=0` | 關閉自動旋轉展示 |
| `data=<JSON>` | 直接帶入資料（JSON 要 URL encode） |

## 三、送資料的三種方式

1. **postMessage**（用 iframe 時建議這個）
   ```js
   iframe.contentWindow.postMessage({type:'getup:set', data:{...}}, '*');
   iframe.contentWindow.postMessage({type:'getup:flip', face:'back'}, '*');   // front / back / 不填＝翻面
   iframe.contentWindow.postMessage({type:'getup:auto', on:false}, '*');      // 開關自動展示
   ```
2. **直接呼叫**（同一個頁面或同網域）
   `GetUpCard.set({...})`、`GetUpPolaroid.set({...})`、`.flip('back')`、`.auto(false)`；證件卡另有 `.spin()`，讓紫色剪影轉一圈。
3. **網址參數**：`?data=` 後面接 URL encode 過的 JSON。

`set()` 是部分更新：只送要換的欄位，其他欄位會保留原樣。

## 四、證件卡欄位（GetUpCard）

| 欄位 | 型別 | 預設 | 位置 |
|---|---|---|---|
| `name` | 字串 | `OSPREY` | 正面左下大字（描邊字） |
| `title` | 字串 | `PASS CARD` | 正面右上標題 |
| `rows` | `[[標籤, 值], ×3]` | `[['STYLE','OSPREY-01'],…]` | 正面三列資訊 |
| `cta` | 字串 | `GET UP !` | 正面右下大字 |
| `bust` | 圖片網址 | 示意剪影 | 正面綠色照片區的半身剪影 |
| `body` | 圖片網址 | 3D 骨架示意 | 正面紫色全身剪影；拖曳時以水平縮放模擬轉身 |
| `backTitle` | 字串 | `GET UP !` | 背面左下大字 |
| `meta` | 字串陣列（`''`＝空行） | 編號／專案／場地 | 背面右上說明文字 |
| `tags` | 陣列：`'#伸展'` 或 `{text, accent:true}` | 6 個標籤 | 背面標籤（`accent` 為紫框） |
| `stamp` / `stampNo` | 字串 | `ACCESS GRANTED` / `NO. 0114-027` | 背面右下 |
| `silhouetteMode` | `alpha` / `dark` / `light` | `alpha` | 剪影辨識方式，見第六節 |

送 `body:null` 會換回 3D 骨架示意。文字比預設長的時候，會自動水平壓縮，不會超出版面。

## 五、拍立得欄位（GetUpPolaroid）

| 欄位 | 型別 | 預設 | 位置 |
|---|---|---|---|
| `title1` / `title2` | 字串 | `GET UP` / `PROTOCOL_01` | 正面左上主標 |
| `sub` | 字串陣列 ×3 | `KAOHSIUNG  CG ARK`… | 正面副標三行 |
| `slogan` | 字串陣列 ×2 | `SMALL STRETCH` / `BIG RELEASE` | 正面底部標語 |
| `photos` | 圖片網址陣列 ×3 | 隨機示意姿勢 | 三格照片的剪影，會轉成像素格；`null` 為該格改回示意 |
| `labels` | `[{tag, name, time}] ×3` | `F01/03`、姿勢名、`T+00:08` | 每格照片上的紫色標記（可只填其中幾項） |
| `backNote` | 字串陣列 | `MOTION CAPTURE` / `RECORD × 3` | 背面左上 |
| `backBig` | 字串陣列 | `get` / `up` | 背面大字 |
| `backName` / `backFoot` | 字串 | `指令協定` / `REC 0114-027 · 2027.01.14` | 背面底部 |
| `silhouetteMode` | 同上 | `alpha` | |

## 六、剪影圖片規格

- **建議**：去背 PNG（透明背景），人物不透明。`silhouetteMode:'alpha'`
- **沒有去背時**：深色人物配淺色背景用 `'dark'`，淺色人物配深色背景用 `'light'`。
- 圖片會依比例置中、底部對齊，再縮成像素格，所以原圖解析度不必很高，約 300～600 px 高就夠。
  - 證件卡半身：48 × 56 格
  - 證件卡全身：24 × 54 格
  - 拍立得每格：40 × 60 格
- 剪影顏色固定照設計規範：證件卡半身用 #242522、全身用 #7E4EE7，拍立得用 #242522 疊在 #D8FF02 底上。

## 七、範例

```js
card.postMessage({type:'getup:set', data:{
  name:'KESTREL',
  rows:[['STYLE','KESTREL-07'],['ZONE','LANE 02'],['RANK','AGENT']],
  bust:'/captures/0031_bust.png',
  body:'/captures/0031_body.png',
  stampNo:'NO. 0114-031'
}}, '*');

pol.postMessage({type:'getup:set', data:{
  title2:'PROTOCOL_07',
  photos:['/captures/0031_1.png','/captures/0031_2.png','/captures/0031_3.png'],
  labels:[{name:'REACH'},{name:'SIDE'},{name:'RELEASE'}],
  backFoot:'REC 0114-031 · 2027.01.14'
}}, '*');
```

## 八、字體與離線

字體 Cubic 11（Regular／Bold）已附在各元件的 `fonts/` 資料夾，展場不需要網路。Cubic 11 Bold 是依像素格模擬加粗的版本。
