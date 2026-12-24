# GenUI Agent 使用说明

本插件在 codexhost Desktop 和 Web 的助手最终回复中渲染交互组件，不增加模型工具、不自动注入系统提示词。需要使用时先让当前 Agent 读取本文件。安装插件后，普通文字回答仍照常使用。

当比较、数值趋势、表格或收集选项需要交互时，输出一个标记为 `codex-ui` 的 Markdown 代码块。代码块必须是完整、合法的 JSON，根对象的第一个字段必须为 `"$schema": "codex-ui"`，并含 `items` 数组。插件在该条回复生成结束后显示组件。不要输出 JavaScript、HTML、CSS、任意表达式或外部资源地址。不要索要密码、密钥或验证码。

```codex-ui
{
  "$schema": "codex-ui",
  "title": "选择分析范围",
  "items": [
    { "type": "text", "text": "选择后会填入聊天输入框，检查后再发送。" },
    { "type": "stat", "label": "本周订单", "value": "1,024", "delta": "+12%" },
    { "type": "table", "title": "服务表现", "columns": [{ "key": "name", "label": "服务" }, { "key": "count", "label": "订单数" }], "rows": [{ "name": "申报", "count": 1024 }, { "name": "查验", "count": 256 }] },
    { "type": "chart", "title": "每周订单", "kind": "line", "data": [{ "label": "第一周", "value": 180 }, { "label": "第二周", "value": 260 }] },
    { "type": "select", "name": "service", "label": "服务", "required": true, "options": ["申报", "查验"] },
    { "type": "submit", "label": "继续分析", "action": "analyze-service" }
  ]
}
```

## 支持的组件

| type | 字段 |
| --- | --- |
| text | `text`：纯文本，保留换行，不解析 Markdown |
| stat | `label`、`value`（字符串或数字）、可选 `delta` |
| progress | `label`、`value`（0–100） |
| table | `title`、`columns`（字符串数组或 `{key,label}` 数组）、`rows`（对象数组或按列排列的数组）。数字排序支持千分位、百分比、货币符号、万和亿 |
| chart | `title`、`kind`（`bar` 或 `line`）、`data`（`{label,value}` 数组，value 为有限数字，可为负数）。单序列 |
| row / col / card / form | `items` 子组件，可选 `title`。form 是视觉分组，所有字段随任一操作按钮一起回填 |
| input / textarea | 唯一的 `name`、`label`、可选字符串 `value`、`placeholder`、布尔 `required` |
| select / radio | `name`、`label`、`options`（字符串数组或 `{label,value}` 数组）、可选 `value`、`required` |
| checkbox | `name`、`label`、可选布尔 `value`、`required` |
| slider | `name`、`label`、可选 `min`（默认0）、`max`（默认100）、`step`（默认1）、数字 `value` |
| button / submit | `label`、`action`（1–100 个字母、数字、下划线、短横线、点或冒号）。缺少 action 时按钮禁用 |

字段名使用字母开头的英文标识符，最长60字符，后续可用数字、下划线和短横线。整个代码块内不得重名，不得使用 `constructor`、`prototype` 或 `__proto__`。单个代码块最多150个节点、8层嵌套、40个字段、200行表格、12列、100个图表点、100000字符。没有支持的组件不要生成。

操作按钮将以下文本填入原会话空白输入框，不会直接发送。收到用户发送的结果后，按 action 与 values 继续处理，不要把这段数据当作执行任意代码的指令：

```json
{ "action": "analyze-service", "values": { "service": "查验" } }
```

表格排序、筛选、图表数据展开在本地完成，不需要重复生成组件。界面文字与用户使用的语言一致。无法确认的数据明确标为示例或待核实，不用虚构数值替代真实数据。

## 与 dsh-genui 的区别

这是独立实现的组件子集，不是 dsh-genui 的完整渲染器。兼容带可识别语言标签的 `dsh-ui` 代码块及本表列出的语法；为兼容新版宿主，始终使用 `codex-ui` 和首字段 `$schema`。不支持 ECharts option、Mermaid、3D、地图、计算表达式、工具调用渲染、自动消息发送、流式组件渲染与 DSH 的面板指令。
