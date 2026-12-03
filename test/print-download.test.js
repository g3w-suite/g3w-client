const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/static/map-controls/screenshot.js'), 'utf8');

function setup(fetch) {
  const sidebar = [];
  const saved = [];
  const warnings = [];
  const app = {
    setupControl: {},
    disableSideBar: disabled => sidebar.push(disabled),
    getComponent: () => null,
    addComponent: () => {},
  };
  const g3w = {
    constants: {},
    state: { project: { getPrint: () => [], getName: () => 'Print map' } },
    app,
    utils: { saveBlob: (blob, name) => saved.push({ blob, name }) },
    Component: class {},
  };
  const download = vm.runInNewContext(`${source}\nvueComp.methods.downloadImage`, {
    g3w,
    initConfig: { mapcontrols: {} },
    window: { initConfig: { user: {} } },
    document: { head: { insertAdjacentHTML() {} } },
    Vue: { extend: () => class {} },
    console: { warn: error => warnings.push(error.message) },
    fetch,
  });
  return { download, sidebar, saved, warnings };
}

for (const format of ['png', 'jpg', 'svg']) {
  test(`print download preserves ${format} bytes and filename`, async () => {
    const blob = new Blob([`original ${format} bytes`]);
    const { download, sidebar, saved, warnings } = setup(async () => new Response(blob));
    const state = {
      format, url: 'https://example.test/print', downloading: false,
      $refs: { dialog: { close() { state.closed = true; } } },
    };

    await download.call(state, { preventDefault() {}, stopPropagation() {} });

    assert.equal(saved[0].name, `Print map.${format}`);
    assert.deepEqual(Buffer.from(await saved[0].blob.arrayBuffer()), Buffer.from(await blob.arrayBuffer()));
    assert.deepEqual(sidebar, [true, false]);
    assert.equal(state.downloading, false);
    assert.equal(state.closed, true);
    assert.deepEqual(warnings, []);
  });
}

test('failed print download restores controls without closing the preview', async () => {
  const { download, sidebar, saved, warnings } = setup(async () => new Response('', {
    status: 500,
    statusText: 'Internal Server Error',
  }));
  const state = {
    format: 'jpg', url: 'https://example.test/print', downloading: false,
    $refs: { dialog: { close() { state.closed = true; } } },
  };

  await download.call(state, { preventDefault() {}, stopPropagation() {} });

  assert.deepEqual(saved, []);
  assert.deepEqual(sidebar, [true, false]);
  assert.equal(state.downloading, false);
  assert.equal(state.closed, undefined);
  assert.deepEqual(warnings, ['Internal Server Error']);
});
