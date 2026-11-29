# 車城國小｜地圖紀念品產生器

輸入名稱與姓名，預覽四色地圖並下載 Bambu Studio 3MF。

- [開啟地圖紀念品產生器](https://st887105.github.io/checheng-map-generator/)
- 網站來源為 `main` 分支的 `docs/`。

## 行政區地圖版型（v1.1）

- [行政區版型與共界拼接](https://st887105.github.io/checheng-map-generator/districts/)。車城鄉、恆春鎮、社皮村各有空白版、設計版及學校版 SVG 預覽。
- `docs/districts/district-templates.json` 記錄版型、行政區代碼、經緯度（經度在前）、學校資料來源及共界鄰區。擴充時加入區域記錄與預覽 SVG；同區新增學校可在學校記錄提供對應的 `preview` 路徑。
- 拼接 STL 為 4 mm 平底單色測試件，同組共界資料與比例一致，各內縮 0.20 mm。維持原始比例匯入切片器。尚未安排實機試印；四色版與 V51 桌座配合待建模。
- 網頁在手機會改為單欄。新頁沿用 Pages 的 `main /docs` 發布來源，公開展示的是模板資產及學校公開校址。若版型載入失敗，請重新整理並檢查同目錄 JSON 和 SVG 是否部署完整。

### 補強版（v1.2）

車城兩段細長邊加寬，三地尖角圓化。單件補強底板最長邊 80 mm，厚 4 mm，吊孔直徑 3.6 mm；拼接件厚 4 mm，保留原共界與 0.40 mm 名義間隙。測點厚度、尺寸與下載路徑可由 `docs/districts/district-templates.json` 查閱。以原尺寸匯入切片器，PLA 可先用 A1 或 X2D 的 0.4 mm 噴嘴試印。
