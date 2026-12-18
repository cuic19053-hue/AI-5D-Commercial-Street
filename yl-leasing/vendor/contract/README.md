# 合同文件读取组件

下载版从相对路径按需加载两个脚本。[文件读取逻辑](../../contract-import.js)在浏览器中读取 PDF 的文字层，对扫描页和图片执行 OCR。文件不发送到远端，只有经办人发起联网识别时才提交原文框中的文字。OCR 是本地文字转录，后续的条款提取和人工复核仍沿用原流程。

| 组件 | 版本及来源 | 用途 |
| --- | --- | --- |
| [PDF.js](https://github.com/mozilla/pdf.js) | `pdfjs-dist@6.5.438` | PDF 文字提取、中文字符映射、页面渲染与图像解码 |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | `onnxruntime-web@1.31.1` | 浏览器内单线程 WebAssembly 推理 |
| [paddleocr.js](https://github.com/x3zvawq/paddleocr.js) | `paddleocr@1.2.1` | 排序、文字区域裁切与识别解码 |
| [PP-OCRv5 mobile](https://github.com/PaddlePaddle/PaddleOCR) | [pdfmarkdown-ppocrv5-models 1.0.0](https://www.npmjs.com/package/pdfmarkdown-ppocrv5-models) | 检测模型、识别模型与配套字典 |

[PDF.js、字体、解码器与模型许可](./PDF-OCR-LICENSES.txt) · [运行库许可及第三方声明](./RUNTIME-LICENSES.txt)

## 维护时重新打包

评审和日常使用不需要安装依赖。更新组件时，在项目根目录执行以下命令。脚本将发布包中的模块、字典和模型压缩编码为相对路径可加载的普通脚本，供直接双击文件时使用。

```sh
deps="$(mktemp -d)"
npm install --prefix "$deps" --ignore-scripts --save-exact pdfjs-dist@6.5.438 onnxruntime-web@1.31.1 paddleocr@1.2.1 pdfmarkdown-ppocrv5-models@1.0.0
node yl-leasing/scripts/pack-contract.mjs "$deps/node_modules"
```

更新依赖时一并核对运行库许可及第三方声明，检查文字层、扫描页、JPG、PNG 的导入结果和最终请求内容。仅使用示例目录中的合成材料。
