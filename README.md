<p align="center">
  <img src="public/app-icon.png" width="112" height="112" alt="词间应用图标" />
</p>

<h1 align="center">词间 · CIJIAN READER</h1>

<p align="center"><strong>把一篇英语，读透一点。</strong></p>

<p align="center">给英语阅读理解练习用的在线精读小工具：把文章或题目粘进来，点单词看中文释义和词族，<br />再按颜色拆句子成分、分析从句。打开网页就能用，不用安装、不用注册。</p>

<p align="center"><a href="https://evan-fc.github.io/English-assimilate/"><strong>打开词间网页 →</strong></a></p>

![词间 · CIJIAN READER](public/og-cover.png)

## 在线体验

- 直接打开：https://evan-fc.github.io/English-assimilate/
- 免费、纯网页：无广告、无账户、无后端，文章只在你的浏览器里处理。

## 它能做什么

- **粘贴文章就能读**：支持课文、段落、阅读理解题和选项，最多 6 万字符；草稿自动保存在当前浏览器，`Ctrl / Cmd + Enter` 直接开始精读。
- **点词查中文释义**：内置约 5.8 万条英汉词典，点任意单词马上看音标、词性、中文释义；常见词形变化和词族（派生 / 近义 / 反义）也能一并看到。
- **查不到的词自动联网补查**：本地词典没收录的词会调用免费在线翻译；也可以在设置里填自己的 LibreTranslate 兼容接口。
- **句式拆解**：用不同颜色标出主语、谓语、宾语、表语、宾补、状语、定语、连接词、非谓语；点开句子卡片看分句结构。
- **单句精析**：点句子前的编号或「精析这一句」，单独拆解这一句的从句类型（主语从句、宾语从句、表语从句、定语从句、状语从句、同位语从句等）和各分句的句子成分。
- **标点也有解释**：点标点能看到它的作用说明。
- **朗读与收藏**：点一下用浏览器语音读出来；喜欢的文章可以收藏。
- **纸感界面**：日间 / 夜间主题，手机、平板、桌面都适配。

## 怎么用

1. 打开网页，把英语文章或题目粘贴到输入框，点「开始精读」；没有文章也可以先点「没有文章？读一篇示例」试试。
2. 阅读视图里，点任意单词看释义；点顶部「句式」切到句式视图看颜色标注。
3. 在句式视图点句子前的编号，或点句子卡片里的「精析这一句」，查看这一句的从句类型和成分拆分。

## 说明

- 句式和从句分析是程序自动标注，只作学习时的辅助参考，**不是人工批改，也不代表考试评分标准**；长难句偶尔可能有标注偏差，以老师讲解和语法书为准。
- 文章只在你的浏览器本地解析，不会上传服务器；草稿和收藏存在当前设备的浏览器里，清除站点数据会一起清空。
- 在线补查用的是第三方免费接口，偶尔会限流或暂时不可用；没有网络时，内置词典照样可以点词。

## 技术栈（简要）

- 纯前端静态网站：Vite + 原生 JavaScript，无后端、无数据库
- 英文分词与词性：wink-nlp、wink-eng-lite-web-model（在浏览器本地运行）
- 词典数据：ECDICT；词族数据：WordNet
- 自动部署：GitHub Actions → GitHub Pages

## 本地运行

需要 Node.js ≥ 20.19（或 ≥ 22.12）。

```bash
npm install
npm run dev            # 本地开发预览（同一 Wi-Fi 下手机也能访问）
npm run build          # 构建静态产物到 dist/
npm run build:single   # 生成可双击打开的离线单文件版「打开词间.html」
npm test               # 运行回归测试
```

## 目录结构

```text
index.html        入口页面
src/              源码（阅读器、词卡、句式分析、词典、样式）
public/           字体、图标、词族索引、分享封面
tests/            自动化测试
tools/            词典 / 词族数据与单文件版生成脚本
.github/          GitHub Actions 自动部署配置
```

## 数据来源与许可

- [ECDICT](https://github.com/skywind3000/ECDICT)（MIT）：英汉词典数据
- [WordNet](https://wordnet.princeton.edu/)：词族关系数据
- [wink-nlp](https://github.com/winkjs/wink-nlp)、[wink-eng-lite-web-model](https://github.com/winkjs/wink-eng-lite-web-model)（MIT）：英文分词与词性
- Fraunces、DM Sans（SIL OFL）：页面字体
- [MyMemory](https://mymemory.translated.net/)：在线翻译（第三方免费服务）
- 其余源码为本项目原创；完整许可证文本见 `THIRD_PARTY_LICENSES/`

---

如果「词间」对你的英语阅读有点帮助，欢迎点个 Star ⭐