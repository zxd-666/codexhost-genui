// node scripts/browser-checks.mjs (injects the packaged demo into this template)
// Run on an authenticated, isolated localhost:4410 blank conversation, with
// the packaged plugin enabled. Does not send messages or modify transcripts.
async (page) => {
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const reports = [];
  const check = async (name, fn) => { await fn(); reports.push(name); };
  await page.evaluate(async () => {
    document.querySelector("#genui-fixture")?.remove();
    const asset = performance.getEntriesByType("resource").map(n => n.name).find(s => s.includes("/assets/genui/") && s.endsWith("/web/index.mjs"));
    if (!asset) throw new Error("Installed plugin module not loaded");
    const demo = __GENUI_DEMO__;
    const region = document.querySelector('[data-cx-region="conversation"]');
    const fixture = document.createElement("section"); fixture.id = "genui-fixture";
    fixture.style.cssText = "position:relative;z-index:2;margin:16px auto;max-width:760px;width:calc(100% - 32px);";
    // Reproduce the host's public CodeBlock DOM, including its folded preview.
    window.genuiFixture = (id, source, { folded = false, streaming = false, kind = "assistant-step", language = "代码" } = {}) => {
      const row = document.createElement("div"); row.dataset.chatFlowKind = kind; row.dataset.chatAnchorKey = id;
      const response = document.createElement("div"); if (streaming) response.dataset.streaming = "true";
      const block = document.createElement("div"); block.className = "md-code-block"; block.dataset.codeFolded = String(folded);
      const banner = document.createElement("div"); banner.dataset.codeBlockBanner = ""; const label = document.createElement("span"); label.textContent = language; banner.append(label);
      const content = document.createElement("div"); content.dataset.codeBlockContent = "";
      const pre = document.createElement("pre"), code = document.createElement("code"); code.textContent = folded ? source.split("\n").slice(0, 8).join("\n") : source; pre.append(code); content.append(pre); block.append(banner, content);
      if (folded) { const controls = document.createElement("div"), toggle = document.createElement("button"); controls.dataset.codeBlockControls = ""; toggle.dataset.codeFoldToggle = ""; toggle.type = "button"; toggle.textContent = "展开全部"; toggle.onclick = () => { const isFolded = block.dataset.codeFolded === "true"; block.dataset.codeFolded = String(!isFolded); code.textContent = isFolded ? source : source.split("\n").slice(0, 8).join("\n"); }; controls.append(toggle); block.append(controls); }
      response.append(block); row.append(response); fixture.append(row); row.id = id; return row;
    };
    region.prepend(fixture);
    window.genuiFixture("demo", JSON.stringify(demo, null, 2), { folded: true });
  });
  const demo = page.locator("#demo");
  await check("folded history expands and renders installed demo", async () => {
    await demo.locator(".gui-root").waitFor();
    assert(await demo.locator(".gui-stat-value").first().textContent() === "1,024", "stat missing");
    assert(await demo.locator("svg.gui-chart rect").count() === 4, "bar chart missing");
    assert(await demo.locator("[data-code-block-content]").isHidden(), "raw source not hidden");
  });
  await check("local table sorting, filtering and reset", async () => {
    const header = demo.getByRole("button", { name: "订单数" });
    await header.click(); assert((await demo.locator("tbody tr").first().innerText()).includes("查验"), "numeric ascending wrong");
    await header.click(); assert((await demo.locator("tbody tr").first().innerText()).includes("申报"), "descending wrong");
    await header.click(); assert((await demo.locator("tbody tr").last().innerText()).includes("放行"), "original order lost");
    await demo.getByRole("searchbox").fill("查验"); assert(await demo.locator("tbody tr").count() === 1, "filter failed");
    await demo.getByRole("searchbox").fill("no-match"); assert((await demo.locator("tbody").textContent()).includes("没有匹配"), "empty state missing");
    await demo.getByRole("searchbox").fill("");
  });
  await check("required fields block actions; real native draft receives structured values", async () => {
    const input = page.locator("[data-composer-input]");
    assert(!(await input.innerText()).trim(), "Start with an empty isolated draft");
    const button = demo.getByRole("button", { name: "继续分析" });
    await button.click(); assert(!(await input.innerText()).trim(), "required select bypassed");
    await demo.getByRole("combobox").selectOption("查验");
    await demo.getByRole("textbox", { name: "关注的问题" }).fill("完成率偏低的原因");
    await button.click();
    await page.waitForFunction(() => document.querySelector("[data-composer-input]")?.innerText.includes('"analyze-service"'));
    await page.waitForFunction(() => document.querySelector("#demo .gui-status")?.textContent.includes("已填入"));
    const draft = await input.innerText(); assert(draft.includes('"service": "查验"') && draft.includes('"days": 7'), "wrong form values");
    assert((await demo.locator(".gui-status").innerText()).includes("已填入"), "insertion incorrectly reported failure");
    await button.click();
    await page.waitForFunction(() => document.querySelector("#demo .gui-status")?.textContent.includes("草稿"));
    assert(await input.innerText() === draft, "existing draft was overwritten");
    assert((await demo.locator(".gui-status").innerText()).includes("草稿"), "draft protection missing");
    await input.focus(); await page.keyboard.press("Meta+A"); await page.keyboard.press("Backspace");
  });
  await check("source toggle preserves source content", async () => {
    await demo.getByRole("button", { name: "查看原始内容" }).click(); assert(await demo.locator("[data-code-block-content]").isVisible(), "source not shown");
    await demo.getByRole("button", { name: "收起原始内容" }).click(); assert(await demo.locator("[data-code-block-content]").isHidden(), "source not hidden");
  });
  await page.evaluate(() => {
    window.genuiFixture("bad", '{"$schema":"codex-ui","items":[{"type":"script"}]}');
    window.genuiFixture("user", '{"$schema":"codex-ui","items":[{"type":"text","text":"user content"}]}', { kind: "user-message" });
    window.genuiFixture("stream", '{"$schema":"codex-ui","items":[{"type":"text","text":"stream done"}]}', { streaming: true });
    window.genuiFixture("unsafe", '{"$schema":"codex-ui","items":[{"type":"text","text":"<img src=x onerror=alert(1)>"}]}');
    window.genuiFixture("negative", '{"$schema":"codex-ui","items":[{"type":"chart","kind":"line","data":[{"label":"A","value":-10},{"label":"B","value":0},{"label":"C","value":20}]}]}');
  });
  await check("invalid blocks preserve original; user and streaming messages ignored; HTML stays text", async () => {
    await page.locator("#bad .gui-error").waitFor();
    assert(await page.locator("#bad pre").isVisible(), "invalid source hidden");
    assert(await page.locator("#user .gui-root").count() === 0, "user content taken over");
    assert(await page.locator("#stream .gui-root").count() === 0, "streaming content taken over");
    assert(await page.locator("#unsafe .gui-root img").count() === 0, "HTML executed");
    assert((await page.locator("#unsafe p.gui-text").textContent()).includes("<img"), "plain text lost");
    await page.locator("#negative svg.gui-chart").waitFor();
    assert(await page.locator("#negative .gui-line").count() === 1, "negative line chart missing");
    await page.evaluate(() => document.querySelector("#stream [data-streaming]").removeAttribute("data-streaming"));
    await page.locator("#stream p.gui-text").waitFor();
  });
  await check("locale changes translate system copy", async () => {
    await page.evaluate(() => { window.genuiOriginalLang = document.documentElement.lang; document.documentElement.lang = "en"; });
    await demo.getByRole("button", { name: "View source" }).waitFor();
    await page.evaluate(() => { document.documentElement.lang = window.genuiOriginalLang; });
    await demo.getByRole("button", { name: "查看原始内容" }).waitFor();
  });
  await check("duplicate scans keep form input and do not duplicate roots", async () => {
    await demo.getByRole("textbox", { name: "关注的问题" }).fill("keep me");
    await page.evaluate(() => { const e = document.createElement("span"); document.querySelector("#genui-fixture").append(e); e.textContent = "mutation"; e.remove(); });
    assert(await demo.locator(".gui-root").count() === 1, "duplicate root");
    assert(await demo.getByRole("textbox", { name: "关注的问题" }).inputValue() === "keep me", "input reset by observer");
  });
  await check("host remount of plugin container recovers; removed messages release mounts", async () => {
    await demo.locator('[data-cx-web-ext-mount="genui"]').evaluate(n => n.remove());
    await demo.locator(".gui-root").waitFor();
    assert(await demo.locator(".gui-root").count() === 1, "host removed container was not repaired");
    await page.locator("#unsafe").evaluate(n => n.remove());
    assert(await page.locator("#unsafe .gui-root").count() === 0, "removed message retained UI");
  });
  await page.evaluate(() => window.genuiFixture("fields", JSON.stringify({ $schema: "codex-ui", items: [
    { type: "input", name: "subject", label: "主题", required: true },
    { type: "radio", name: "scope", label: "范围", required: true, options: ["本周", "本月"] },
    { type: "checkbox", name: "confirm", label: "已核对", required: true },
    { type: "button", label: "确认选择", action: "choose" }, { type: "button", label: "无操作" }
  ] })));
  await check("text, radio and checkbox values are collected with native validation", async () => {
    const controls = page.locator("#fields");
    await controls.getByRole("textbox", { name: "主题" }).fill("核对");
    await controls.getByRole("radio", { name: "本月" }).check();
    await controls.getByRole("button", { name: "确认选择" }).click();
    assert(!(await page.locator("[data-composer-input]").innerText()).trim(), "required checkbox bypassed");
    await controls.getByRole("checkbox", { name: "已核对" }).check();
    assert(await controls.getByRole("button", { name: "无操作" }).isDisabled(), "empty action allowed");
    await controls.getByRole("button", { name: "确认选择" }).click();
    await page.waitForFunction(() => document.querySelector("#fields .gui-status")?.textContent.includes("已填入"));
    const input = page.locator("[data-composer-input]");
    const draft = await input.innerText();
    assert(draft.includes('"confirm": true') && draft.includes('"scope": "本月"') && draft.includes('"subject": "核对"'), "wrong field values");
    await input.focus(); await page.keyboard.press("Meta+A"); await page.keyboard.press("Backspace");
  });
  return { passed: reports.length, checks: reports };
}
