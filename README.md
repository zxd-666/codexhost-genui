# GenUI · 交互组件

在 codexhost Desktop 和 Web 的助手最终回复中显示可排序筛选的表格、柱状图、折线图和表单。表格与表单在本地运行，操作结果可填入当前会话输入框，检查后由用户发送。

同一份 ZIP 包含桌面端和 Web 入口。连接同一 Host 时安装一次即可。插件没有后台进程、npm 依赖或外部脚本。0.2.0 已在隔离 Web 实例验证；桌面端已通过模拟测试，尚未在真实客户端验收。详见[验收记录](VALIDATION.md)。

<img src="assets/preview-light.png" width="520" alt="浅色主题的指标、表格、图表和表单示例">

## 安装和使用

1. 在桌面端「设置 → 插件」或 Web「插件中心 → 导入插件 → 本地 .zip」导入 `genui-0.2.0.zip` 并启用。使用[正式发布包](https://github.com/zxd-666/codexhost-genui/releases/latest)时请核对版本，桌面端需要 0.2.0 或更高版本。
2. 回到会话，让 Agent 读取本目录的 [AGENT-GUIDE.md](AGENT-GUIDE.md)。安装 ZIP 本身不会给 Agent 自动增加提示词或 Skill。
3. 要求 Agent 按说明输出 `codex-ui`。例如：「按 GenUI 协议输出一个可筛选表格和选择分析范围的表单，示例数据要明确标注。」
4. 回复结束后，代码块显示为组件。点击「查看原始内容」可查看原 JSON，禁用插件后恢复普通代码块。

已安装旧版时，先在插件中心卸载旧版，再导入新版ZIP并启用。在 codexhost 0.59.0 的 Web 插件中心直接导入 ZIP 覆盖旧版会被拒绝。

让 Agent 读取已下载源码中的 `AGENT-GUIDE.md`，或使用以下引导语：

```text
读取 https://github.com/zxd-666/codexhost-genui/blob/main/AGENT-GUIDE.md，按照其中协议，用明确标注的示例数据演示表格、图表和表单。
```

完整示例在 [examples/demo.json](examples/demo.json)，将其放入 `codex-ui` Markdown 代码块即可。必须将 `"$schema": "codex-ui"` 放在根对象首字段；新版宿主可能不显示未知代码块语言，插件通过该字段识别。

### 交互行为

- 表格点击列标题在升序、降序、原顺序之间切换；筛选框对所有列做文本筛选。
- 图表支持单序列柱状图、折线图及负值，可展开完整图表数据；宽图在内部横向滚动。
- 表单支持文本、多行文本、下拉、单选、勾选、滑块与必填校验。一个代码块内的全部字段随操作一起回填。
- 「填入输入框」只作用于组件所属的当前主会话；有草稿、附件、正在生成或会话已切换时拒绝填入，不覆盖已有内容，不自动发送。
- Web 会展开折叠的历史代码块读取完整内容，停用时恢复原折叠状态。桌面端识别最终回复里的代码块，跳过用户消息和仍带有生成标记的内容。桌面端通过界面标记判断当前会话，发现多个可见输入框或会话标识冲突时不回填。
- 中英文系统文案跟随宿主语言；组件数据和模型提供的标签保留原文。颜色跟随宿主浅色和深色。
- 输入值只在本次组件挂载期间保留，不写入 Host 或浏览器存储；刷新、虚拟列表重新挂载、组件内容更新或语言切换后重置。
- 非法 JSON、超出限制或不支持的节点显示提示并保留原始内容；HTML 作为普通文字，不执行模型提供的代码。

## 开发与打包

在本目录运行：

```sh
node scripts/package.mjs
node --test tests/*.test.mjs
unzip -t releases/genui-0.2.0.zip
```

桌面扩展 API v1 要求同步调用 `define`。打包命令将 `desktop/adapter.mjs` 和共享模块合入 `desktop/index.js`，方便从源码目录直接安装。修改源文件后重新打包，勿直接编辑生成的脚本。两端共享 `web/style.css`。

ZIP 根为 `manifest.json`，同时包含 `desktop/index.js`、 `web/`、`shared/`、`assets/`、Agent 说明、示例、README 和验收记录。开发脚本、测试、临时数据与日志不打入包。版本与 ZIP 文件名、GitHub Release tag `v0.2.0` 保持一致。发布 Release 时同时上传唯一的插件 ZIP、`icon.png` 和清单声明的三张截图作为独立附件，图片字节须与 ZIP 内一致。

## 版本与验证

- 0.2.0：新增桌面端入口，与 Web 共用协议、组件、原文切换和草稿回填逻辑。
- 0.1.2：补齐公开仓库信息、市场截图与可复用的安装说明。运行代码与0.1.1相同。
- 0.1.1：增加张张设计规范样式的插件图标。
- 0.1.0：首版交互表格、图表、表单与当前会话草稿回填。

在0.1.1的真实会话试用中，用户确认组件显示、排序和筛选正常；滑块值8与文本备注完整回传，完成从模型生成组件到Agent接收用户反馈的闭环。自动测试和固定示例测试的范围另见验收记录；真实历史列表虚拟滚动和手机真机仍未覆盖。

## 插件图标

0.1.1 增加插件中心图标：浅绿圆角底座、白色界面面板与品牌绿点击指针，表示将回复内容变成交互界面。采用项目指定的《张张设计规范》产品族底座1.2配色，图形为Lucide风格、24单位网格线宽1.5。与提示词模板及DoThings使用相同的底座比例。

`assets/icon.svg` 为矢量源，`assets/icon.png` 为清单使用的256×256透明PNG。使用本机ImageMagick重新导出：`magick -background none assets/icon.svg assets/icon.png`。图标属于插件中心的应用标识，回复内组件仍跟随宿主配色。

## English

GenUI renders declarative JSON fences in final assistant replies on codexhost Desktop and Web. It supports local table sorting/filtering, bar/line charts, and forms. Action buttons fill an empty draft in the original active conversation; the user sends it manually. Install the ZIP in the plugin center, enable it, then ask your Agent to read `AGENT-GUIDE.md`. Plugin installation does not automatically teach Agents the protocol. Use a `codex-ui` fence whose root starts with `"$schema": "codex-ui"` and includes an `items` array.

Version 0.2.0 adds Desktop support. Install the local ZIP once per Host using Desktop settings or the Web plugin center. Check the version when using [Releases](https://github.com/zxd-666/codexhost-genui/releases/latest). If direct import fails with an older version installed, uninstall that version first. Read the [Agent guide](AGENT-GUIDE.md) before requesting components. Form values are transient. There are no runtime dependencies, remote assets or background services.

Run `node scripts/package.mjs` to refresh the classic Desktop entry from the shared ESM sources and create the ZIP. The Web runtime was tested on an isolated Host. Desktop checks used a browser fixture with simulated message markup and a paste handler. Native Desktop verification is pending. See [validation notes](VALIDATION.md).

Version 0.1.1 adds a pale green app icon with a white interface panel and a brand-green pointer, following the Zhangzhang design specification. The packaged icon is a 256×256 PNG; its SVG source is included.

Version 0.1.2 adds repository metadata, marketplace screenshots, and portable setup instructions without changing runtime code. A user-confirmed live conversation test on 0.1.1 covered rendering, sorting/filtering, slider and text values, draft insertion, and sending the result back to the Agent.

## 参考

组件协议和交互方式参考 [dsh-genui](https://github.com/omdsh-dev/dsh-genui)，采用原生 DOM 独立实现，没有打包原项目的 React 或图表引擎。上游使用 MIT 许可，见 [LICENSE](https://github.com/omdsh-dev/dsh-genui/blob/main/LICENSE)。插件接口以 [codexhost 官方扩展规范](https://github.com/BytePioneer-AI/codex-host/blob/main/.agents/skills/codexhost-add-desktop-extension/SKILL.md) 为准。
