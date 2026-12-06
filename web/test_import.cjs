const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

let browser;
(async () => {
  const input = process.argv[2] || resolve(__dirname, '../build/index.html');
  const url = /^https?:/.test(input) ? input : pathToFileURL(resolve(input)).href;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const ready = () => page.waitForFunction(() => window.cardBlocks?.valid(), null, { timeout: 120000 });
  await page.goto(url, { timeout: 120000 });
  await ready();

  const { card, workspace, document } = await page.evaluate(() => {
    const editor = window.cardBlocks;
    return { card: editor.generated(), workspace: editor.savedWorkspace(), document: editor.bindings.document() };
  });
  const before = await page.evaluate(() => window.cardBlocks.encode(window.cardBlocks.generated()));
  async function rejectImport(value, expectedError) {
    await page.locator('#file').setInputFiles({
      name: 'unsupported.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)),
    });
    await page.waitForFunction(error => document.getElementById('notice').textContent.includes(error), expectedError);
    assert.equal(await page.evaluate(() => window.cardBlocks.encode(window.cardBlocks.generated())), before);
  }

  await rejectImport({ ...card, unexpected: true }, 'unknown');
  await rejectImport({ ...card, schema_version: card.schema_version - 1 }, 'Expected Oracle IR schema');
  await rejectImport({ ...document, version: 1 }, 'Expected authoring document version 2');
  await rejectImport({
    ...document, card: { ...card, schema_version: card.schema_version - 1 },
  }, 'Expected Oracle IR schema');
  const olderWorkspace = { ...workspace, schema: workspace.schema - 1 };
  await rejectImport(olderWorkspace, 'Unsupported saved-workspace schema');

  const depth = await page.evaluate(async () => {
    const editor = window.cardBlocks;
    const ir = editor.blank(true);
    const operation = ir.faces[0].abilities[0].args.body.instructions[0].args.operation;
    for (let i = 0; i < 65; i++) {
      operation.args.amount = {
        kind: 'Add', args: [operation.args.amount, { kind: 'Constant', args: 0 }],
      };
    }
    return {
      good: await editor.validateIR(editor.encode(ir)),
      tooDeep: await editor.validateIR('['.repeat(256) + ']'.repeat(256)),
    };
  });
  assert.equal(depth.good.valid, true, depth.good.error);
  assert.equal(depth.tooDeep.valid, false);
  assert.match(depth.tooDeep.error, /255 levels/);

  await page.evaluate(value => localStorage.setItem('mtgish.blockly.v1', JSON.stringify(value)), olderWorkspace);
  await page.reload();
  await ready();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('mtgish.blockly.v1')));
  assert.deepEqual(await saved(), olderWorkspace);
  await page.locator('#new-card').click();
  await page.waitForFunction(() => window.cardBlocks.valid()
    && JSON.parse(localStorage.getItem('mtgish.blockly.v1')).schema === window.cardBlocks.schema.version);
  assert.deepEqual(errors, []);
  await browser.close();
})().catch(async error => {
  console.error(error);
  if (browser) await browser.close();
  process.exitCode = 1;
});
