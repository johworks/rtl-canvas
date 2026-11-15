// Run this function with a Playwright page already open on a fresh example project.
async (page) => {
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForSelector('[data-node="fifo"]');
  await page.locator("#fit").click();
  check(
    (await page.locator(".node:not(.ghost)").count()) === 3,
    "Expected 3 initial blocks",
  );
  await page.locator('[data-nav="checks"]').click();
  await page.locator('[data-boundary="fifo_unit"]').click();
  check(
    (await page.locator("#inspector").innerText()).includes("source_to_fifo"),
    "Unit boundary must show crossing connections",
  );
  await page.locator('[data-nav="library"]').click();
  await page.locator('[data-add="sink_def"]').click();
  await page.waitForSelector('[data-node="sink_1"]');
  // A second connection to an occupied interface must be rejected by shared validation.
  await page.locator("#connect-toggle").click();
  await page.locator("#from").selectOption("fifo.out");
  await page.locator("#to").selectOption("sink_1.in");
  await page.locator("#connect-form button").click();
  await page.waitForFunction(() =>
    document
      .querySelector("#message")
      .textContent.includes("MULTIPLE_CONNECTIONS"),
  );
  check(
    (await page.locator(".edge:not(.removed)").count()) === 2,
    "Rejected edit must not mutate graph",
  );
  await page.locator("#connect-close").click();
  const point = await page
    .locator('[data-edge="fifo_to_sink"]')
    .evaluate((path) => {
      const p = path.getPointAtLength(path.getTotalLength() / 2);
      const screen = new DOMPoint(p.x, p.y).matrixTransform(
        path.getScreenCTM(),
      );
      return { x: screen.x, y: screen.y };
    });
  await page.mouse.click(point.x, point.y);
  await page.locator('#edge-form select[name="to"]').selectOption("sink_1.in");
  await page.locator("#edge-form button").click();
  await page.waitForFunction(() =>
    document
      .querySelector("#changes")
      .textContent.includes("changed connections/fifo_to_sink"),
  );
  await page.locator('[data-node="fifo"]').click();
  await page.locator('#node-form input[name="label"]').fill("Elastic buffer");
  await page.locator("#node-form button").click();
  await page.waitForFunction(() =>
    document
      .querySelector('[data-node="fifo"]')
      .textContent.includes("Elastic buffer"),
  );
  const box = await page.locator('[data-node="fifo"]').boundingBox();
  await page.mouse.move(box.x + 80, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await page.locator("#save").click();
  await page.waitForFunction(
    () => document.querySelector("#save-state").textContent === "Saved locally",
  );
  await page.reload();
  await page.waitForSelector('[data-node="sink_1"]');
  check(
    (await page.locator('[data-node="fifo"]').textContent()).includes(
      "Elastic buffer",
    ),
    "Saved rename did not survive reload",
  );
  const stored = await page.evaluate(
    async () =>
      await (
        await fetch("/api/project", {
          headers: {
            "x-rtlcanvas-token": sessionStorage.getItem("rtlcanvas-token"),
            "x-rtlcanvas-project": new URLSearchParams(location.search).get("project") || "",
          },
        })
      ).json(),
  );
  check(
    stored.project.design.connections.find((c) => c.id === "fifo_to_sink").to
      .instance === "sink_1",
    "Connection edit not persisted",
  );
  check(
    stored.project.view.nodes.find((n) => n.instance === "fifo").y !== 160,
    "Drag not persisted",
  );
  const proposal = {
    format: "rtl-canvas-proposal",
    version: 0,
    id: "agent_layout",
    author: "smoke-test agent",
    title: "Move the sink",
    rationale: "Give the new sink more space.",
    base: stored.revision,
    operations: [{ op: "move", instance: "sink_1", x: 900, y: 340 }],
  };
  await page
    .locator("#proposal-file")
    .setInputFiles({
      name: "proposal.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(proposal)),
    });
  await page.waitForFunction(
    () =>
      document.querySelector("#review-title").textContent === "Move the sink",
  );
  check(
    (await page.locator("#rationale").innerText()).includes("smoke-test agent"),
    "Missing provenance",
  );
  check(
    (await page.locator("#changes").innerText()) === "Layout changed",
    "Layout proposal changed semantics",
  );
  await page.locator("#save").click();
  await page.waitForFunction(
    () => document.querySelector("#save-state").textContent === "Saved locally",
  );
  // Replaying an applied proposal must be rejected, not duplicate objects.
  await page
    .locator("#proposal-file")
    .setInputFiles({
      name: "stale.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(proposal)),
    });
  await page.waitForFunction(() =>
    document.querySelector("#message").textContent.includes("STALE_BASE"),
  );
  check(
    (await page.locator(".node:not(.ghost)").count()) === 4,
    "Stale proposal altered the graph",
  );
  await page.locator("#reload").click();
  await page.waitForFunction(
    () => document.querySelector("#message").textContent === "",
  );
  await page.setViewportSize({ width: 760, height: 1000 });
  await page.locator("#fit").click();
  check(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Narrow layout overflows",
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator("#fit").click();
  return {
    passed: true,
    checks: [
      "boundary crossings",
      "add block",
      "invalid connection rejection",
      "edit connection",
      "rename",
      "drag",
      "save/reload",
      "proposal preview and provenance",
      "layout-only diff",
      "stale proposal rejection",
      "narrow layout",
    ],
  };
}
