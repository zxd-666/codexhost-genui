import { fileURLToPath } from "node:url";
// Run with a fresh Playwright page. No Desktop connection or Host data required.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkDesktop(page) {
  const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url)));
  const zip = new URL(`../releases/genui-${manifest.version}.zip`, import.meta.url);
  const asset = name => execFileSync("unzip", ["-p", fileURLToPath(zip), name], { encoding: "utf8" });
  const demo = asset("examples/demo.json");
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(3000);
  await page.setContent(`<html lang="zh-CN"><style>html{color-scheme:light dark}body{max-width:750px;margin:auto;background:Canvas}</style>
    <main data-thread-find-target="conversation">
      <div data-local-conversation-final-assistant="true" id="answer"><div data-code-block data-language="codex-ui">
        <div data-code-block-controls>code</div><div data-code-block-source><pre><code></code></pre></div>
      </div></div>
      <div data-turn-response="answer" data-streaming="true" id="stream"><pre><code></code></pre></div>
      <div data-user-message-bubble><pre><code></code></pre></div>
      <div data-turn-response="activity"><pre><code></code></pre></div>
      <div data-turn-response="answer" id="plain"><pre><code>ordinary</code></pre></div>
      <div data-turn-response="answer" id="bad"><pre><code class="language-codex-ui">{</code></pre></div>
    </main>
    <div data-above-composer-conversation-id="one"></div>
    <div data-codex-composer-root><div data-codex-composer contenteditable="true" role="textbox"></div><button aria-label="Send">Send</button></div></html>`);
  await page.evaluate(source => {
    document.querySelectorAll("code:empty").forEach(n => n.textContent = source);
    const abort = new AbortController();
    window.sendCount = 0;
    document.querySelector('[aria-label="Send"]').onclick = () => window.sendCount++;
    document.querySelector("[data-codex-composer]").onpaste = event => {
      event.preventDefault();
      const paragraphs = event.clipboardData.getData("text/plain").split("\n").map(line => {
        const p = document.createElement("p"); p.textContent = line; return p;
      });
      event.currentTarget.replaceChildren(...paragraphs);
    };
    window.define = definition => {
      window.stopGenui = definition.activate({
        signal: abort.signal,
        dom: {
          mount(node, parent, position) { parent[position](node); },
          mark(node, name) { node.setAttribute("data-cx-genui-" + name, ""); },
          unmark(node, name) { node.removeAttribute("data-cx-genui-" + name); }
        }
      });
    };
    window.unloadPlugin = () => { window.stopGenui(); abort.abort(); };
  }, demo);
  await page.addStyleTag({ content: asset(manifest.desktop.style) });
  await page.addScriptTag({ content: asset(manifest.desktop.script) });
  const root = page.locator("#answer .gui-root");
  await root.waitFor();
  assert.equal(await page.locator(".gui-root").count(), 2);
  assert.equal(await page.locator("#bad .gui-error").count(), 1);
  assert(await page.locator("#bad code").isVisible());
  assert.equal(await root.locator("svg rect").count(), 4);
  const raw = page.locator("#answer code");
  assert(await raw.isHidden());
  await root.locator(".gui-source-button").click();
  assert(await raw.isVisible());
  await root.locator(".gui-source-button").click();
  await root.getByRole("button", { name: "订单数" }).click();
  assert.match(await root.locator("tbody tr").first().innerText(), /查验/u);
  await root.getByRole("searchbox").fill("查验");
  assert.equal(await root.locator("tbody tr").count(), 1);
  await root.getByRole("searchbox").fill("");
  await page.locator("#stream").evaluate(n => n.removeAttribute("data-streaming"));
  await page.locator("#stream .gui-root").waitFor();
  await page.locator("#stream code").evaluate(n => n.textContent = "ordinary");
  await page.locator("#stream .gui-root").waitFor({ state: "detached" });
  assert(await page.locator("#stream code").isVisible());
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    assert(await root.evaluate(n => n.scrollWidth <= n.clientWidth + 1 && getComputedStyle(n).backgroundColor !== "rgba(0, 0, 0, 0)"));
    await root.screenshot({ path: `output/playwright/desktop-fixture-${colorScheme}.png` });
  }
  const card = page.locator("[data-codex-composer-root]").first();
  const editor = card.locator("[contenteditable]");
  const submit = root.getByRole("button", { name: "继续分析" });
  const check = async text => {
    await submit.click();
    await root.locator(".gui-status").filter({ hasText: text }).waitFor();
  };
  await root.getByRole("combobox").selectOption("查验");
  await editor.fill("我的草稿");
  await check("草稿");
  assert.equal(await editor.innerText(), "我的草稿");
  await editor.fill("");
  await card.evaluate(n => n.insertAdjacentHTML("afterbegin", '<span data-composer-attachment-pill>file</span>'));
  await check("附件");
  await card.evaluate(n => n.querySelector("span").remove());
  await card.locator("button").evaluate(n => n.ariaLabel = "停止生成");
  await check("正在生成");
  await card.locator("button").evaluate(n => n.ariaLabel = "Send");
  await card.evaluate(n => n.after(n.cloneNode(true)));
  await check("没有找到");
  await card.evaluate(n => n.nextElementSibling.remove());
  await page.locator("[data-above-composer-conversation-id]").evaluate(n => n.dataset.aboveComposerConversationId = "two");
  await check("已切换");
  await page.evaluate(() => document.documentElement.lang = "en");
  await root.getByRole("button", { name: "View source" }).waitFor();
  await root.getByRole("combobox").selectOption("查验");
  await check("conversation changed");
  await page.evaluate(() => document.documentElement.lang = "zh-CN");
  await root.getByRole("button", { name: "查看原始内容" }).waitFor();
  await root.getByRole("combobox").selectOption("查验");
  assert.equal((await editor.innerText()).trim(), "");
  await page.locator("[data-above-composer-conversation-id]").evaluate(n => n.dataset.aboveComposerConversationId = "one");
  await check("已填入");
  assert.match(await editor.innerText(), /"service": "查验"/u);
  assert.equal(await page.evaluate(() => window.sendCount), 0);
  await page.evaluate(() => document.documentElement.lang = "en");
  await root.getByRole("button", { name: "View source" }).waitFor();
  await page.evaluate(() => window.unloadPlugin());
  assert.equal(await page.locator(".gui-desktop, [data-cx-genui-source], [data-cx-genui-show-source]").count(), 0);
  assert(await raw.isVisible());
  assert.deepEqual(errors, []);
}
