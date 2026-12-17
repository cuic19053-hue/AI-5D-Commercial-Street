# 永联商业街三维素材

街景使用 [Poly Haven 的免费素材](https://polyhaven.com/en/license) 和 [Kenney Car Kit](https://kenney.nl/assets/car-kit)，下列模型和贴图采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。素材已随 [street-assets.js](./street-assets.js) 一起打包，浏览器无需向素材站发起请求。

| 用途 | 原始素材 | 作者 |
| --- | --- | --- |
| 商铺二层窗框 | [Modular Urban Apartments Facade](https://polyhaven.com/a/modular_urban_apartments_facade) 中的 `window_centered_large_02`，去除原玻璃 | James Ray Cock |
| 外墙空调 | [Exterior Aircon Unit](https://polyhaven.com/a/exterior_aircon_unit) | Monsta3D |
| 店外桌椅 | [Outdoor Table Chair Set 01](https://polyhaven.com/a/outdoor_table_chair_set_01) | James Ray Cock |
| 门口立牌 | [Standing Chalkboard 01](https://polyhaven.com/a/standing_chalkboard_01) | ParzivalCG |
| 卷帘门 | [Rollershutter Door](https://polyhaven.com/a/rollershutter_door) | MP |
| 小轿车、厢式车、SUV 的轮组 | [Car Kit 3.1](https://opengameart.org/content/car-kit) 中的 `sedan`、`van`、`suv` | Kenney |
| 灰瓦屋面 | [Grey Roof 01](https://polyhaven.com/a/grey_roof_01) | Rob Tuytel |
| 车道 | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel |
| 人行道 | [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02) | Charlotte Baglioni |

[南街局部航拍](../examples/south-aerial.jpg) 是项目已有的形态参照，保留原图单独查看。建筑体量、山墙、停车带、绿化和招牌由项目代码构建。[车辆脚本](../scripts/vehicle.mjs) 使用三款原车的轮组，按场景比例重新构建车身、车窗、灯组及后视镜。照片、台账和应用代码不在上述 CC0 素材清单内。Three.js 另见 [MIT 许可](./THREE-LICENSE.txt)。

## 离线普通话旁白

[narration.js](./narration.js) 包含五段默认讲解和八段通用导语。使用 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) 与 [sherpa-onnx](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html) 在本地生成普通话音频，网页内只打包 MP3 和字幕切换时间。旁白单独制作，未纳入上方三维素材清单。

## 重新打包

只有更换素材时才需执行。开发环境需要 Node.js、可由脚本导入的 `three@0.180.0` 以及命令行工具 `cwebp`。输入文件可以放在项目外。

1. 从上表下载五个 Poly Haven 模型的 glTF 1K 版本。把每个模型的 `.gltf`、`.bin` 和贴图目录中用到的 `*_diff_1k.jpg` 放到输入目录根部，保留文件名。脚本按这些版本的节点名和材质顺序提取部件。
2. 将三份路面及屋面的 1K Diffuse JPG 分别保存为 `asphalt_02.jpg`、`concrete_pavement_02.jpg`、`grey_roof_01.jpg`。
3. 将 [Car Kit 3.1 压缩包](https://opengameart.org/sites/default/files/kenney_car-kit_3.1.zip) 解压到同一输入目录，保留 `Models/OBJ format/` 层级。
4. 在 `yl-leasing/` 下运行以下命令。脚本统一各部件坐标、量化顶点数据、拆分车漆和固定配色，将基础色贴图压缩为 WebP，生成本地资源包。

```sh
node scripts/pack-street.mjs /path/to/input
```

运行 [浏览器回归](../scripts/browser-smoke.mjs) 可检查离线贴图解码、模型实例、时间轴、选铺和档案联动。
