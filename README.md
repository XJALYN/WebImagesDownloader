# 网页图片采集器 WebImagesDownloader

[![Chrome Extension](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](https://github.com/XJALYN/WebImagesDownloader)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](https://github.com/XJALYN/WebImagesDownloader/blob/main/LICENSE)

一款 Chrome 浏览器扩展（Manifest V3），自动扫描当前网页中的所有图片资源，支持筛选、多选、批量下载、复制链接与导出 JSON/CSV。

- **项目主页**：[https://xjalyn.github.io/WebImagesDownloader/](https://xjalyn.github.io/WebImagesDownloader/)
- **代码仓库**：[https://github.com/XJALYN/WebImagesDownloader](https://github.com/XJALYN/WebImagesDownloader)

## 截图

> 将截图放入 `docs/screenshots/` 后替换下方占位图。

| 扫描面板 | 筛选与批量操作 |
|:---:|:---:|
| ![扫描面板占位图](docs/screenshots/popup-scan.png) | ![筛选与批量操作占位图](docs/screenshots/popup-filter.png) |

## 功能特性

- **全面扫描**：识别 `<img>`、`<picture>` / `<source>`、CSS `background-image`、懒加载属性（`data-src`、`data-lazy-src` 等）、`srcset`（自动选取最高分辨率）、视频 poster、网站 favicon
- **详细信息**：缩略图预览、尺寸、文件大小（同源可获取）、URL、alt 文本、来源类型
- **灵活筛选**：按最小宽/高、格式（PNG / JPG / WebP / GIF / SVG）、同源/跨域、关键词（URL 或 alt）过滤
- **排序**：按尺寸或 URL 排序
- **批量操作**：全选/取消、多选下载、复制 URL、导出 JSON / CSV
- **重新扫描**：一键刷新当前页面图片列表
- **角标计数**：扩展图标显示当前页面图片数量
- **偏好记忆**：筛选条件自动保存到本地

## 安装方法

### 从源码加载（开发者模式）

1. 克隆仓库：

   ```bash
   git clone https://github.com/XJALYN/WebImagesDownloader.git
   cd WebImagesDownloader
   ```

2. 打开 Chrome，访问 `chrome://extensions/`
3. 右上角开启 **开发者模式**
4. 点击 **加载已解压的扩展程序**，选择包含 `manifest.json` 的项目根目录
5. 安装成功后，工具栏会出现扩展图标

### 使用方法

1. 打开任意网页（不支持 `chrome://`、`chrome-extension://`、`edge://` 等浏览器内部页面）
2. 点击扩展图标，弹出扫描面板
3. 等待自动扫描完成，浏览图片列表
4. 使用筛选栏缩小范围，勾选需要的图片
5. 点击 **下载选中**、**复制 URL** 或 **JSON / CSV** 导出

## 技术栈

| 类别 | 技术 |
|------|------|
| 平台 | Chrome Extension Manifest V3 |
| 背景脚本 | Service Worker（`background.js`，ES Module） |
| 页面注入 | Content Script（按需注入 `content.js`） |
| 用户界面 | 原生 HTML / CSS / JavaScript（Popup） |
| 存储 | `chrome.storage.local` |
| 下载 | `chrome.downloads` API |
| 设计风格 | Vercel Style — 黑白灰极简、Geist / Inter 字体 |

## 项目结构

```
WebImagesDownloader/
├── manifest.json       # 扩展配置（Manifest V3）
├── background.js       # Service Worker：下载、角标、偏好存储
├── content.js          # 内容脚本：页面图片扫描
├── popup/
│   ├── popup.html      # 弹出面板
│   ├── popup.css       # 样式
│   └── popup.js        # 面板逻辑
├── icons/              # 扩展图标（16 / 48 / 128 px）
├── index.html          # GitHub Pages 项目主页
└── README.md
```

## 权限说明

| 权限 | 用途 |
|------|------|
| `activeTab` | 在用户点击扩展图标时访问当前标签页 |
| `scripting` | 向当前页面注入内容脚本进行扫描 |
| `downloads` | 批量下载选中的图片 |
| `storage` | 保存筛选偏好设置 |
| `tabs` | 读取当前标签页 URL 和标题 |

## 已知限制

### CORS 跨域限制

- **跨域图片**无法在内容脚本中通过 `fetch` 读取文件大小或像素数据
- **跨域缩略图**可能无法在弹出面板中预览（显示「跨域预览受限」），但 URL 仍可复制和下载
- **下载功能**不受 CORS 限制，`chrome.downloads` 可直接下载跨域图片 URL

### 其他限制

- 无法在浏览器内部页面使用
- CSS 背景图无法直接获取 DOM 元素尺寸，需加载后探测
- 部分动态加载（滚动后才出现）的图片需先滚动页面再点击 **重新扫描**
- SVG 外链图片的尺寸探测可能不准确
- `data:` URI 图片支持扫描和下载，但体积较大时可能影响性能

## 开发说明

弹出面板采用 **Vercel Style** 设计系统：黑白灰极简配色、Geist / Inter 字体、精确边框与适度圆角，适合开发者工具场景。

修改代码后，在 `chrome://extensions/` 页面点击扩展的 **重新加载** 即可测试。

## 版本历史

- **v1.0.0** — 初始版本：扫描、筛选、批量下载、导出

## 许可证

本项目采用 [MIT License](https://github.com/XJALYN/WebImagesDownloader/blob/main/LICENSE) 开源。

## 相关链接

- [项目主页（GitHub Pages）](https://xjalyn.github.io/WebImagesDownloader/)
- [README](https://github.com/XJALYN/WebImagesDownloader/blob/main/README.md)
- [Issues](https://github.com/XJALYN/WebImagesDownloader/issues)
- [GitHub Pages 设置](https://github.com/XJALYN/WebImagesDownloader/settings/pages)
