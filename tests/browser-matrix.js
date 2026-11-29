// Playwright CLI run-code --filename tests/browser-matrix.js
// Run after scripts/browser-checks.mjs on the isolated Web instance.
async page => {
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const results = [];
  await page.evaluate(() => {
    const fixture = document.querySelector("#genui-fixture");
    fixture.style.margin = "64px auto 16px";
    for (const child of [...fixture.children]) if (child.id !== "demo") child.remove();
  });
  await page.locator("#demo textarea").fill("");
  for (const [name, width, height, colorScheme] of [
    ["desktop-light", 1440, 1800, "light"], ["desktop-dark", 1440, 1800, "dark"],
    ["mobile-light", 390, 2000, "light"], ["mobile-dark", 390, 2000, "dark"]
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await page.waitForFunction(scheme => document.documentElement.style.colorScheme === scheme, colorScheme);
    await page.evaluate(async () => { document.activeElement?.blur(); await document.fonts.ready; });
    const root = page.locator("#demo .gui-root");
    const metrics = await root.evaluate(n => ({ width: n.clientWidth, contentWidth: n.scrollWidth, background: getComputedStyle(n).backgroundColor, color: getComputedStyle(n).color }));
    assert(metrics.contentWidth <= metrics.width + 1, `${name}: component overflow`);
    assert(metrics.background !== "rgba(0, 0, 0, 0)", `${name}: missing theme`);
    await root.screenshot({ path: `output/playwright/${name}.png` });
    results.push({ name, ...metrics });
  }
  await page.setViewportSize({ width: 1440, height: 1800 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.evaluate(() => { document.documentElement.lang = "en"; });
  await page.locator("#demo").getByRole("button", { name: "View source" }).waitFor();
  await page.evaluate(() => document.activeElement?.blur());
  await page.locator("#demo .gui-root").screenshot({ path: "output/playwright/desktop-en.png" });
  await page.evaluate(() => { document.documentElement.lang = "zh-CN"; });
  await page.locator("#demo").getByRole("button", { name: "查看原始内容" }).waitFor();
  const toggle = async method => page.evaluate(async method => {
    const rpc = async (method, params) => {
      const response = await fetch("/api/ch/v1/rpc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ method, params }) });
      const data = await response.json(); if (data.error) throw new Error(JSON.stringify(data.error)); return data.result;
    };
    const list = await rpc("codexhost/extensions/list", {});
    const result = await rpc(`codexhost/extensions/${method}`, { id: "genui", expectedRevision: list.configuration.revision });
    if (result.state !== "saved") throw new Error("Plugin toggle failed");
  }, method);
  await toggle("disable");
  await page.waitForFunction(() => document.querySelectorAll('[data-cx-web-ext-mount="genui"]').length === 0);
  assert(await page.locator("[data-cx-ext-genui-source]").count() === 0, "source marks leaked");
  assert(await page.locator("#demo pre").isVisible(), "disabled plugin hides source");
  assert(await page.locator("#demo .md-code-block").getAttribute("data-code-folded") === "true", "original folded state was not restored");
  await toggle("enable");
  await page.locator("#demo .gui-root").waitFor();
  assert(await page.locator("#demo .gui-root").count() === 1, "reenable duplicated root");
  return { screenshots: results, english: "passed", disableAndReenable: "passed" };
}
