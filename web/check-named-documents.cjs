const assert = require('node:assert/strict');
const fixtures = require('./fixtures/authoring-documents.json');

function bindingKeys(workspace) {
  const keys = new Set();
  function visit(node) {
    if (!node) return;
    for (const binding of Object.values(node.extraState?.bindings || {})) keys.add(binding.key);
    for (const input of Object.values(node.inputs || {})) {
      visit(input.block);
      visit(input.shadow);
    }
    visit(node.next?.block);
  }
  workspace.workspace.blocks.blocks.forEach(visit);
  return [...keys].sort();
}

async function checkNamedDocuments(page, group, inspect) {
  const documents = fixtures[group];
  assert.ok(documents.length);
  for (const expected of documents) {
    const names = expected.card.faces.map(face => face.name);
    async function checked() {
      await page.waitForFunction(({ names, layout }) => {
        const editor = window.cardBlocks;
        if (!editor?.valid()) return false;
        const card = editor.generated();
        return card.layout === layout && JSON.stringify(card.faces.map(face => face.name)) === JSON.stringify(names);
      }, { names, layout: expected.card.layout }, { timeout: 120000 });
      const actual = await page.evaluate(() => ({
        card: window.cardBlocks.generated(),
        document: window.cardBlocks.bindings.document(),
        saved: window.cardBlocks.savedWorkspace(),
      }));
      assert.deepEqual(actual.card, expected.card, names.join(' // '));
      assert.deepEqual(actual.document.bindings, expected.bindings, names.join(' // '));
      assert.deepEqual(actual.document.uses, expected.uses, names.join(' // '));
      return actual.saved;
    }

    await page.locator('#file').setInputFiles({
      name: 'current-document.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(expected)),
    });
    const saved = await checked();
    if (inspect) await inspect(page, names[0]);
    await page.evaluate(value => localStorage.setItem('mtgish.blockly.v1', JSON.stringify(value)), saved);
    await page.reload();
    assert.deepEqual(bindingKeys(await checked()), bindingKeys(saved));
  }
}

module.exports = { checkNamedDocuments };
