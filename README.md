# 词间 · CIJIAN READER

> 把一篇英语，读透一点。

给阅读理解练习用的移动端精读小工具。贴入 AI 生成的英语文章，点词查义、伸缩小词族，切到「句式」看分句和语法成分。它不是只做演示的静态页面；也**不是完整的人工语法分析器**，请不要把其中任何成分判断当作考试评分标准。

## 直接体验与上线

- **只想现在打开看**：解压「网页」包，用 Chrome / Edge 打开 **`打开词间.html`**（或「单文件版」独立下载）即可。这是为本地双击专门构建的一个 HTML：脚本、样式、字体、离线词典和词族都在同一个文件里，不经过 `file://` 的模块跨域限制，也不需要服务、联网、安装或启动命令。文件约 11.3 MB，首次加载比托管版稍慢。查询本地词典未收录的词仍需要在线翻译，只有这一项依赖网络。
- **只用网页**：打开仓库的 Pages 地址即可；它是纯静态站，无服务器进程、账户系统或数据库。交付的「网页」压缩包解压后可放到任何静态主机，打开其中的 `dist/index.html` 即可（或把 `dist` 目录单独交给 Netlify / Cloudflare Pages / Vercel 部署）。
- **不要把本地 `dist/index.html` 直接双击**：它是交给网页服务器托管的 ESM 构建，浏览器在 `file://` 下会拦截相邻脚本/样式。直接双击请用「打开词间.html」。托管源码不需要包含这个 11 MB 的文件；在本地跑 `npm run build:single` 可重新生成。
- **首次部署（约 3 分钟）**：在 GitHub 新建一个空仓库，把本项目全部源码推上去。打开仓库 `Settings → Pages → Build and deployment → Source`，选 **GitHub Actions**。在 `Actions` 页确认部署成功，Pages 页会给出 `https://你的用户名.github.io/仓库名/`。
- 仓库自带 [deploy.yml](.github/workflows/deploy.yml) 自动构建；每次向 `main` 或 `master` 推送，都会重新构建并部署；也可以在 Actions 页手动触发。若你的默认分支不叫这两个名字，把工作流 `branches` 里的名字改成实际分支。
- 本项目使用相对资源路径，放在账号主页仓库、项目子路径、自己的静态服务器都可以。完整的构建产物在 `dist/`；它不使用 SPA 路由重写，所有页面共用静态入口。
- 若仓库名恰好是 `你的用户名.github.io`，地址就是 `https://你的用户名.github.io/`。

工作流按官方 Pages 发布方式请求 `pages`、`id-token` 权限，Actions 默认允许这类权限；若账号策略有限制，在仓库 `Settings → Actions → General → Workflow permissions` 允许工作流运行即可。首次部署时 Pages 可能还没开启，工作流内置的 `configure-pages` 会自动处理。想使用 Netlify / Cloudflare Pages 时，构建命令 `npm run build`，发布目录 `dist`，无需服务端函数。

## 现在能做什么

| 功能 | 实际行为 |
| --- | --- |
| 粘贴与本地草稿 | 支持课文、段落、题号和选项文本，上限 60,000 字符；草稿自动留在当前浏览器。`Ctrl/Cmd + Enter` 可启动精读。 |
| 点词查义 | 约 5.8 万条精选词条内置在入口包里，打开页面后常用词可即时查。先看精简中文释义，需要时可展开更多词性和释义。 |
| 变形与词族 | 常见词形变化与少量派生、近义、反义关系来自本地词典数据。词族标签可继续点开查词。有关系的词才展示，不凑数。 |
| 在线补查 | 遇到本地未收录的词（或输入中的约定缩写），点击时请求免费 MyMemory 接口；成功结果暂存本机，后续点击先读缓存。在线接口偶发限流时会显示重试与设置入口。 |
| 自定义翻译服务 | 右下设置可填自建的 LibreTranslate 兼容接口，或你找到的免费翻译中转。请求只发送被点击的英文单词，不会发送文章。**没有预设任何密钥或私人服务器。** |
| 句式拆解 | 看颜色认主语、谓语、宾语、表语、宾补、状语、定语、连接词、非谓语；可点图例只看一种颜色。下方每张句卡整行可点，展开后按「分句 → 引导词 → 作用 → 成分」逐层查看。 |
| 单句精析 | 句式视图下点原文每句前的小编号，或在展开卡片里点「精析这一句」：宽屏在右侧打开单句面板，手机从底部滑出。面板只解析这一句：先列分句功能（主语从句、宾语从句、表语从句、定语从句、状语从句、同位语从句等），再拆每个分句的主谓宾、表定状补；可点色块在原文定位、切换上一句／下一句，`Esc` 关闭。 |
| 标点与短文信息 | 标点也可点，说明用途；词数和句数仅作阅读参考。 |
| 朗读 / 收藏 | 发音使用浏览器自带 speechSynthesis；收藏和草稿仅存在这台设备的 localStorage，清除站点数据会一起清空。 |

### 句子分析的边界

`wink-nlp` + `wink-eng-lite-web-model` 做句切分、词性、原形与词形提示；`src/syntax.js` 的规则模型识别限定动词群与分句边界，并在每个分句内标注主语、宾语、表语、修饰语等。从句按它在整句中的作用命名：例如 `whether he will come` 在 `is uncertain` 前是**主语从句**，在 `wonder` 后是**宾语从句**，在 `The question is …` 后是**表语从句**。它针对常见句型做了回归测试，但完整英语语法远大于此：

- 简单主谓宾、常见主系表、进行/完成/被动、不定目的、多冠词定语、常见状语、常见疑问/祈使句较稳。
- 明确带引导词的主语、宾语、表语、定语、同位语与状语从句，可显示各自类型及句法作用。`that / whether / if` 按前面的动词或系动词区分；省略关系代词的定语从句、介词提前的 `in which` 等也覆盖了典型例句。
- 长句中的并列谓语、后置分词、分离式短语和特殊倒装有时只能作近似分组。部分主语从句、表语从句或分词短语会只标为「主语 / 表语 / 修饰语」而不逐一细分；界面始终有机器辅助提示。
- 句子卡片里某个词被归在「主语」块，是该词所在的整个短语属于主语，不代表它是主语中心词；例如 `the children playing in the park` 作为一个主语部分。点词时可见其词性和释义，不必到处套用中心词标签。

需要「每个词都零错误」的需求，应换成经人工标注或更大规模的依存句法模型，并对解析结果加人工校对。当前版本刻意选择离线、快速、可部署，优先忠实展示能判断与不能判断的部分，不冒充老师逐句批阅。

### 在线线路实测备注

MyMemory 单一个词查询不需要 API key，但匿名额度有限，本机或上游网络在不同时间可能收到 429。一次真实探测中带上示例 `de` 时曾返回「意外发现」/ serendipity 在线结果，随后相同线路又出现额度提示；因此 **没有任何一条公用免密钥线路能被承诺永久稳定**。代码按以下顺序工作：本地词典 → 当前站点缓存 → 可选自定义线路 → MyMemory。失败时保留原词，显示原因，不让查词卡死。

自建更稳的线路时，最省事的是免费开源的 [LibreTranslate](https://github.com/LibreTranslate/LibreTranslate) 或同构的服务，部署后设置英文到目标中文（如 `zh`），在词间的设置中填完整 `/translate` 地址。前端不传密钥。若使用云端函数/中转，返回兼容数据结构即可；推荐不要在仓库中提交服务商 token。不要把文章发送到不信任的第三方。

## 本地运行

本地命令行需要 Node.js `^20.19.0` 或 `>=22.12.0`（本次验证 Node 26）；只双击单文件 HTML 时不依赖 Node。浏览器建议近两年版本。

```bash
npm install
npm run dev        # 手机同 Wi-Fi 可用终端打印的局域网地址
npm run build      # 静态产物输出到 dist/
npm run build:single # 生成可双击的「打开词间.html」
npm run test:standalone # 以 file:// 打开并断网查词、看句式（先运行 build:single）
npm test           # 解析、词典、在线回退逻辑回归
npx playwright install chromium   # npm run test:ui 首次使用本地浏览器时才需要
npm run test:ui    # 需先 npx vite preview --host 127.0.0.1 --port 4173
node tests/site-check.mjs         # 在子目录静态托管下验证资源（先 build）
```

iPhone / Android 真机可本地访问 Vite 的局域网地址；Safari 的 `backdrop-filter`、`dvh` 和 `color-mix` 在较新版本可用。不支持 `color-mix` 的旧浏览器仍可点词，但句式高亮底色会不显示，需视为兼容降低。

## 设计与结构

视觉取自纸面书刊：奶油色纸页、墨绿文字、朱砂橙动词及少量芥末黄点缀；标题用自托管 Fraunces（拉丁字母）+ 系统宋体（中文），印刷纸感不等于牺牲移动清晰度。无外部字体、图片请求。夜间主题随系统初次选择，手动选择会被记住。移动端：首页篇幅紧凑，点词卡片从底部滑出，正文不被常驻栏遮住；平板/桌面：右侧为常驻释义栏。键盘可使用 Tab 和 Enter，Esc 关闭面板，尊重 `prefers-reduced-motion`。

```text
index.html                 入口
src/main.js                页面、阅读器、词卡、收藏
src/styles.css             响应式视觉与动作
src/icons.js               内联线性图标
src/analyzer.js            词性修正与语法入口
src/syntax.js              限定动词群、分句边界、从句类型与各分句成分
src/lexicon.js             双语查询、词族、在线回退与缓存
src/lexicon-data.json      已提交的精选离线词典
public/lexicon/relations.json  精简词族索引
public/fonts/              本地拉丁标题与界面字体子集
tools/build_lexicon.py     数据准备：ECDICT CSV → 词典 JSON
tools/build_relations.py   数据准备：WordNet 3.1 → 精简词族 JSON
tools/build_standalone.mjs  生成内嵌一切资源的本地单文件 HTML
tests/analyzer.test.js     无浏览器回归测试
tests/browser.mjs          手机、桌面、暗色、在线回退等浏览器脚本
tests/standalone.mjs       以 file:// 且断网实测单文件版
tests/site-check.mjs       子路径静态托管冒烟检查
.github/workflows/deploy.yml  GitHub Pages 自动部署
```

重新生成数据需要 Python 3、`npm install` 后 `tools/.cache/ecdict.csv`（从 [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT) 下载）和 `wordnet-db`。运行 `npm run assets` 后重新构建；不是部署的必要步骤，部署只依赖已提交的词典。

## 数据与许可

- [ECDICT](https://github.com/skywind3000/ECDICT)：免费英汉词典数据，MIT；仅打包经过筛选的词条，不附带完整大数据库，修改后的数据是清洗后的子集。发音音标为词典原始近似 ASCII 音标，非严格 IPA，浏览器朗读由系统语音合成。
- [WordNet](https://wordnet.princeton.edu/)（通过 `wordnet-db` 3.1.14 读取）：词族语义关系索引依据，WordNet license；精简后只展示有限条目。关联提示是词义级辅助，并非所有“近义”词都能无条件互替。
- [wink-nlp](https://github.com/winkjs/wink-nlp) 与 [wink-eng-lite-web-model](https://github.com/winkjs/wink-eng-lite-web-model)：MIT，本地英文词性/切分模型。
- Fraunces、DM Sans：SIL OFL，来自 `@fontsource-variable` 字体包。
- 在线补查用的 [MyMemory](https://mymemory.translated.net/) 是第三方免费翻译服务，非本项目自有，无 SLA；不保证准确性、可用性与配额。需要稳定生产使用时由使用者配置并自行承担对应条款。
- 其余源码为本项目原创。此仓库只做前端学习辅助；不收集账户、不上传文章，也不依赖任何隐藏统计数据。

**隐私与加载**：内置词典在入口包里，入口脚本约 9.4 MB（若托管主机使用 gzip，实际传输约 3.1 MB），CSS 约 51 KB，字体约 124 KB；词族索引约 1.7 MB（gzip 约 286 KB），点词后才加载并由浏览器缓存。刷新后的离线点词可用；首次加载站点仍需要网络，本版本未实现 Service Worker 安装离线。本地单文件版把以上资源全部嵌入，用 `file://` 打开即可完整点词与看句式，已实测零外部资源请求。
