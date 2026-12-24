const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('@vue/compiler-sfc');
const { strToU8, zipSync } = require('fflate');
const { After, Before, Then } = require('@cucumber/cucumber');
const { openCorePage } = require('../support/core-browser');
const { closeCoreContext, collectCoverage, instrumentSource } = require('../support/function-coverage');

Before({ tags: '@application-bootstrap', timeout: 60_000 }, async function ({ pickle }) {
  await closeCoreContext(this.coreContext);
  this.coreContext = undefined;
  this.startupErrors = [];
  this.startupRequests = [];
  this.owsMapRequests = [];
  const withPlugin = pickle.tags.some(tag => tag.name === '@startup-plugin');
  const withExternalLayers = pickle.tags.some(tag => tag.name === '@external-layer-workflows');
  const withAnnotations = pickle.tags.some(tag => tag.name === '@annotation-workflows');
  const withHeader = pickle.tags.some(tag => tag.name === '@header-workflows');
  const withThemes = pickle.tags.some(tag => tag.name === '@map-theme-workflows');
  const withLegendPanel = pickle.tags.some(tag => tag.name === '@legend-panel-workflow');
  const withGeocoding = pickle.tags.some(tag => tag.name === '@search-geocoding');
  const crs = { epsg: 'EPSG:3857', proj4: '', axisinverted: false, geographic: false };
  this.startupConfig = {
    id: 1, gid: 'qdjango:1', type: 'qdjango', name: 'Offline project',
    crs, extent: [-2000, -2000, 2000, 2000], initextent: [-500, -500, 500, 500],
    map_themes: { project: [], custom: [] }, context_base_legend: false,
    metadata: {}, relations: [], print: [], search: [], wms_use_layer_ids: true,
    wms_getmap_format: 'image/png', toc_layers_init_status: 'not_collapsed',
    layers: [{
      id: 'roads', name: 'roads', title: 'Road network', geometrytype: 'LineString',
      servertype: 'QGIS', source: { type: 'postgres' }, capabilities: 7, crs,
      styles: [{ name: 'default', current: true }],
      fields: [{ name: 'name', label: 'Name', type: 'varchar', show: true }],
      bbox: { minx: -100, miny: -100, maxx: 100, maxy: 100 },
      toc: true, checked: true, visible: true, exclude_from_legend: true, download_csv: true,
    }],
    layerstree: [{ name: 'Transport', expanded: true, checked: true, nodes: [{ id: 'roads', toc: true, checked: true }] }],
  };
  if (pickle.tags.some(tag => tag.name === '@ows-get')) this.startupConfig.ows_method = 'GET';
  if (pickle.tags.some(tag => tag.name === '@ows-post')) this.startupConfig.ows_method = 'POST';
  if (withLegendPanel) {
    for (const id of ['excluded-legend', 'included-legend']) {
      this.startupConfig.layers.push({
        id, name: id, geometrytype: undefined, servertype: 'QGIS',
        source: { type: 'wms', external: true, url: 'http://core.test/ows/', layer: id },
        crs, styles: [{ name: 'default', current: true }],
        checked: true, visible: true, exclude_from_legend: 'excluded-legend' === id,
      });
      this.startupConfig.layerstree[0].nodes.push({ id, toc: true, checked: true });
    }
  }
  if (withThemes) {
    this.startupConfig.map_themes.project.push({ theme: 'Quiet', styles: { roads: 'night' } });
    this.startupConfig.layers[0].styles.push({ name: 'night', current: false });
  }
  const { context, page } = await openCorePage(this.coreBrowser, 'index.prod.js', async page => {
    page.on('console', message => {
      if (['warning', 'error'].includes(message.type())) this.startupErrors.push(message.text());
    });
    page.on('pageerror', error => this.startupErrors.push(error.message));
    await page.route('http://core.test/static/client/**', route => {
      const root = path.resolve('src', 'static');
      const relative = decodeURIComponent(new URL(route.request().url()).pathname.slice('/static/client/'.length));
      const filename = path.resolve(root, ...relative.split('/'));
      assert.ok(filename.startsWith(root + path.sep));
      if (filename.endsWith('.js')) {
        return route.fulfill({ contentType: 'text/javascript', body: instrumentSource(filename) });
      }
      assert.ok(fs.existsSync(filename), `Missing local application asset: ${filename}`);
      return route.fulfill({ path: filename });
    });
    await page.route('http://core.test/node_modules/**', route => {
      const root = path.resolve('node_modules');
      const relative = decodeURIComponent(new URL(route.request().url()).pathname.slice('/node_modules/'.length));
      const filename = path.resolve(root, ...relative.split('/'));
      assert.ok(filename.startsWith(root + path.sep));
      return route.fulfill({ path: filename });
    });
    if (withHeader) {
      await page.route('http://core.test/static/img/flags/*.png', route => route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16"><rect width="24" height="16" fill="grey"/></svg>',
      }));
    }
    if (withThemes) {
      this.themeRequests = [];
      const themes = new Map([['Quiet', [{
        name: 'Transport', checked: true, expanded: false,
        nodes: [{ id: 'roads', name: 'roads', visible: false, expanded: true }],
      }]]]);
      await page.route('**/qdjango/api/prjtheme/1/**', route => {
        const request = route.request();
        const theme = decodeURIComponent(new URL(request.url()).pathname.split('/').filter(Boolean).at(-1));
        const method = request.method();
        const data = method === 'POST' ? request.postDataJSON() : undefined;
        this.themeRequests.push({ method, theme, data });
        if (method === 'POST') themes.set(theme, data.layerstree);
        if (method === 'DELETE') themes.delete(theme);
        assert.ok(['GET', 'POST', 'DELETE'].includes(method));
        if (method === 'GET') assert.ok(themes.has(theme), `Unknown theme requested: ${theme}`);
        return route.fulfill({ json: { result: true, ...(method === 'GET' ? { data: themes.get(theme) } : {}) } });
      });
      await page.route('**/vector/editorformstructure/qdjango/1/roads/', route => route.fulfill({
        json: { result: true, data: {} },
      }));
    }
    await page.route('https://unpkg.com/platform@1.3.6/platform.js', route => route.fulfill({
      contentType: 'text/javascript',
      body: 'window.platform = { name: "Chromium", version: "offline", os: { toString() { return "Test OS"; } } };',
    }));
    if (withPlugin) {
      await page.route('**/fixture/dependency.js', route => route.fulfill({
        contentType: 'text/javascript', body: 'window.pluginStartupOrder = ["dependency"];',
      }));
      await page.route('**/offline-plugin/js/plugin.js?*', route => route.fulfill({
        contentType: 'text/javascript',
        body: `
          window.pluginStartupOrder.push("plugin");
          const plugin = new g3w.Plugin({ name: "offline-plugin", config: { gid: "qdjango:1" } });
          plugin.registerPlugin("qdjango:1");
          plugin.setReady(true);
        `,
      }));
    }
    await page.route('**/api/config/**', route => route.fulfill({ json: this.startupConfig }));
    await page.route('**/ows/**', route => {
      const request = route.request();
      const params = new URLSearchParams(request.method() === 'POST'
        ? request.postData()
        : new URL(request.url()).search);
      this.startupRequests.push(Object.fromEntries(new URL(request.url()).searchParams));
      if (params.get('REQUEST') === 'GetMap') this.owsMapRequests.push(request.method());
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path d="M0 128H256" stroke="blue"/></svg>',
      });
    });
    await page.route('http://maps.test/**', route => route.fulfill({
      contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path d="M0 128H256" stroke="green"/></svg>',
    }));
    await page.route('**/fixture/wms-config/', route => {
      this.wmsConnectionRequest = route.request().postDataJSON();
      return route.fulfill({ json: {
        result: true, title: 'Local WMS', abstract: 'Offline transport and water',
        methods: { GetMap: { urls: [{ type: 'Get', url: 'http://maps.test/wms' }] } },
        layers: [
          { name: 'roads', title: 'Roads', abstract: 'Transport', crss: [{ epsg: 3857 }, { epsg: 4326 }] },
          { name: 'rivers', title: 'Rivers', abstract: 'Water', crss: [{ epsg: 3857 }] },
        ],
      } });
    });
    await page.evaluate(({ crs, extent, initextent, withPlugin, withExternalLayers, withAnnotations, withHeader, withThemes, withGeocoding }) => {
      Object.assign(initConfig, {
        id: 1, initproject: 'qdjango:1', crs, extent, initextent,
        projects: [{ id: 1, gid: 'qdjango:1', type: 'qdjango', name: 'Offline project', modified: 1, crs, extent, initextent }],
        user: { i18n: 'en', username: 'offline', is_staff: false, logout_url: '/fixture/logout/', ...(withThemes ? { id: 7 } : {}) },
        ...(withHeader ? {
          i18n: [['en', 'English'], ['it', 'Italiano']],
          header_custom_links: [{
            id: 'offline-help', type: 'modal', title: 'Offline help', text: 'Offline help',
            content: '<p>Local help content</p><button type="button" data-dismiss="modal">Close help</button>',
          }],
        } : {}),
        title: 'Offline maps', main_map_title: 'Local catalog', header_logo_img: 'g3wsuite_logo.png',
        mediaurl: '/static/client/images/', frontendurl: '/', version: 'v4.2.0',
        groups: [], macrogroups: [],
        plugins: withPlugin ? { 'offline-plugin': { jsscripts: ['/fixture/dependency.js'] } } : {},
        vendorkeys: {}, mapcontrols: {
          zoom: true, ...(withExternalLayers ? { addlayers: true } : {}),
          ...(withAnnotations ? { annotation: true } : {}),
          ...(withGeocoding ? { geocoding: { providers: {} } } : {}),
        },
        layout: { legend: {}, rightpanel: { width: 50, height: 50 } },
        interfaceowsurl: '/fixture/wms-config/',
      });
      document.querySelector('#app').outerHTML = '<app id="app"></app>';
    }, { ...this.startupConfig, withPlugin, withExternalLayers, withAnnotations, withHeader, withThemes, withGeocoding });
    await page.addStyleTag({ url: 'http://core.test/static/client/app.css' });
    const component = parse({
      source: fs.readFileSync(path.resolve('src', 'components', 'ModalAddLayer.vue'), 'utf8'),
    });
    await page.addStyleTag({ content: component.styles.map(style => style.content).join('\n') });
  });
  this.coreContext = context;
  this.corePage = page;
  page.setDefaultTimeout(10_000);
  await page.waitForFunction(() => g3wsdk.core.ApplicationService.complete || document.querySelector('.error-page'), null, { timeout: 15_000 });
});

After({ tags: '@application-bootstrap' }, async function () {
  const canvasAdvisory = 'Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true. See: https://html.spec.whatwg.org/multipage/canvas.html#concept-canvas-will-read-frequently';
  assert.deepEqual(this.startupErrors.filter(message => message !== canvasAdvisory), [],
    'production startup must not hide failed requests or source errors');
});

Then('the sidebar offset is included in the map layout', async function () {
  const page = this.corePage;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => g3w.app.showSidebar());
  await page.waitForTimeout(400);
  await page.evaluate(() => g3w.app.resize());
  let bounds = await page.evaluate(() => ({
    sidebar: document.querySelector('.main-sidebar').getBoundingClientRect().toJSON(),
    header: document.querySelector('.navbar').getBoundingClientRect().toJSON(),
    control: document.querySelector('.sidebar-controls').getBoundingClientRect().toJSON(),
    margin: parseFloat(document.body.style.getPropertyValue('--ml')),
  }));
  assert.equal(bounds.sidebar.left, bounds.header.left);
  assert.equal(bounds.margin, bounds.sidebar.right);
  assert.ok(bounds.control.left >= bounds.sidebar.right, JSON.stringify(bounds));

  await page.evaluate(() => g3w.app.hideSidebar());
  await page.waitForTimeout(400);
  await page.evaluate(() => g3w.app.resize());
  assert.equal(await page.evaluate(() => parseFloat(document.body.style.getPropertyValue('--ml'))), 0);

  await page.setViewportSize({ width: 900, height: 900 });
  await page.evaluate(() => g3w.app.showSidebar());
  await page.waitForTimeout(400);
  await page.evaluate(() => g3w.app.resize());
  bounds = await page.evaluate(() => ({
    sidebar: document.querySelector('.main-sidebar').getBoundingClientRect().toJSON(),
    margin: parseFloat(document.body.style.getPropertyValue('--ml')),
  }));
  assert.equal(bounds.sidebar.left, 0);
  assert.equal(bounds.margin, bounds.sidebar.right);
});

Then('the right content margin is included in the map layout', async function () {
  const page = this.corePage;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => g3w.app.showSidebar());
  await page.waitForTimeout(400);
  await openContent(page, ['Results']);
  for (const full of [false, true]) {
    if (full) await page.locator('.action-button-resize').click();
    await page.waitForTimeout(400);
    const bounds = await page.evaluate(() => ({
      panel: document.querySelector('#g3w-content').getBoundingClientRect().toJSON(),
      sidebar: document.querySelector('.main-sidebar').getBoundingClientRect().toJSON(),
      launcher: document.querySelector('.sidebar-controls-launcher button').getBoundingClientRect().toJSON(),
      controls: document.querySelector('.g3w-map-controls.rv').getBoundingClientRect().toJSON(),
      padding: g3w.app.getMap().getView().padding[1],
    }));
    assert.ok(bounds.controls.right <= bounds.panel.left, JSON.stringify(bounds));
    assert.ok(bounds.panel.left >= bounds.sidebar.right, JSON.stringify(bounds));
    if (full) assert.equal(bounds.panel.left, bounds.launcher.right + 5, JSON.stringify(bounds));
    assert.equal(bounds.padding, 1440 - bounds.controls.left, JSON.stringify(bounds));
  }
  await page.locator('.action-button-resize').click();
  await page.waitForTimeout(400);
  const handle = await page.locator('#content-resizer').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 100);
  await page.mouse.down();
  await page.mouse.move(handle.x - 100, handle.y + 100);
  await page.waitForTimeout(100);
  const resized = await page.evaluate(() => ({
    panel: document.querySelector('#g3w-content').getBoundingClientRect().toJSON(),
    controls: document.querySelector('.g3w-map-controls.rv').getBoundingClientRect().toJSON(),
  }));
  assert.ok(resized.controls.right <= resized.panel.left, JSON.stringify(resized));
  await page.mouse.up();
  await page.setViewportSize({ width: 900, height: 900 });
  await page.waitForTimeout(400);
  const narrow = await page.evaluate(() => ({
    panel: document.querySelector('#g3w-content').getBoundingClientRect().toJSON(),
    controls: document.querySelector('.g3w-map-controls.rv').getBoundingClientRect().toJSON(),
  }));
  assert.ok(narrow.controls.right <= narrow.panel.left, JSON.stringify(narrow));
  await page.locator('.action-button-close').click();
  await page.waitForFunction(() => document.querySelector('#g3w-content').hidden);
  await page.waitForFunction(() => document.querySelector('.g3w-map-controls.rv').getBoundingClientRect().right === 895);
  assert.equal(await page.locator('.g3w-map-controls.rv').evaluate(el => el.getBoundingClientRect().right), 895);
});

Then('full-size content respects the desktop margins', async function () {
  const page = this.corePage;
  await page.setViewportSize({ width: 1440, height: 900 });
  await openContent(page, ['Results']);
  await page.evaluate(() => document.querySelector('#map').insertAdjacentHTML('beforeend', '<div class="ol-geocoder"><input type="search"></div>'));
  for (const height of [900, 550]) {
    await page.setViewportSize({ width: 1440, height });
    for (const sidebarOpen of [false, true]) {
      await page.evaluate(open => open ? g3w.app.showSidebar() : g3w.app.hideSidebar(), sidebarOpen);
      await page.waitForTimeout(400);
      await page.evaluate(() => g3w.app.resize());
      for (const split of ['h', 'v']) {
        await page.evaluate(async split => {
          g3w.state.split = split;
          g3w.state.contentsdata.at(-1).options.split = split;
          g3w.state.layout.app.rightpanel.width_100 = true;
          g3w.state.layout.app.rightpanel.height_100 = true;
          await g3w.app.resize();
        }, split);
        await page.waitForTimeout(400);
        const bounds = await page.evaluate(() => ({
          panel: document.querySelector('#g3w-content').getBoundingClientRect().toJSON(),
          header: document.querySelector('.navbar').getBoundingClientRect().toJSON(),
          sidebar: document.querySelector('.main-sidebar').getBoundingClientRect().toJSON(),
          controls: document.querySelector('.sidebar-controls').getBoundingClientRect().toJSON(),
          rightControls: document.querySelector('.g3w-map-controls.rv').getBoundingClientRect().toJSON(),
          mapControls: [...document.querySelectorAll('.ol-geocoder, .g3w-map-controls, .g3w-map-controls-left-bottom')].map(element => getComputedStyle(element).visibility),
          footer: document.querySelector('#map_footer').getBoundingClientRect().toJSON(),
          padding: g3w.app.getMap().getView().padding,
        }));
        if (split === 'h') assert.ok(bounds.rightControls.right <= bounds.panel.left, JSON.stringify(bounds));
        else assert.ok(bounds.panel.right < bounds.rightControls.left, JSON.stringify(bounds));
        assert.ok(bounds.panel.left >= bounds.controls.right + 5, JSON.stringify(bounds));
        if (sidebarOpen) assert.ok(bounds.panel.left > bounds.sidebar.right, JSON.stringify(bounds));
        assert.ok(bounds.panel.top >= bounds.header.bottom + (split === 'h' ? 10 : 4), JSON.stringify(bounds));
        assert.equal(bounds.panel.bottom, bounds.footer.top, JSON.stringify(bounds));
        assert.ok(bounds.mapControls.length >= 3, JSON.stringify(bounds));
        assert.ok(bounds.rightControls.height > 50, JSON.stringify(bounds));
        assert.equal(bounds.padding[split === 'h' ? 1 : 2], split === 'h' ? 1440 - bounds.rightControls.left : height - bounds.panel.top, JSON.stringify(bounds));
      }
    }
  }
  await page.evaluate(() => g3w.app.hideSidebar());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => g3w.app.resize());
  assert.equal(await page.locator('.ol-geocoder').evaluate(element => getComputedStyle(element).visibility), 'hidden');
});

Then('results and map controls adapt to split orientation, size and viewport', async function () {
  const page = this.corePage;
  await page.setViewportSize({ width: 1440, height: 550 });
  await openContent(page, ['Results']);
  await page.evaluate(() => g3w.app.showSidebar());
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const controls = document.querySelector('.g3w-map-controls.rv');
    controls.querySelector('.ol-toggler').classList.add('ungroup');
    for (let i = 0; i < 16; i++) {
      controls.insertAdjacentHTML('beforeend', '<div class="ol-control"><button type="button">Test</button></div>');
    }
  });
  await page.waitForTimeout(500);
  const controlLayout = await page.locator('.g3w-map-controls.rv').evaluate(el => ({
    width: el.offsetWidth, count: el.children.length, height: el.offsetHeight,
    maxHeight: getComputedStyle(el).maxHeight,
  }));
  assert.ok(controlLayout.width > 50, JSON.stringify(controlLayout));

  for (const width of [900, 1440]) {
    await page.setViewportSize({ width, height: 550 });
    for (const iframe of [false, true]) {
      for (const split of ['h', 'v']) {
        for (const full of [false, true]) {
          await page.evaluate(async ({ iframe, split, full }) => {
            document.body.classList.toggle('is-iframe', iframe);
            g3w.state.split = split;
            g3w.state.contentsdata.at(-1).options.split = split;
            g3w.state.layout.app.rightpanel.width_100 = full;
            g3w.state.layout.app.rightpanel.height_100 = full;
            await g3w.app.resize();
          }, { iframe, split, full });
          await page.waitForTimeout(400);
          const bounds = await page.evaluate(() => {
            const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
            const button = document.querySelector('.g3w-map-controls.rv button');
            const buttonRect = button.getBoundingClientRect();
            return {
              panel: rect('#g3w-content'),
              controls: rect('.g3w-map-controls.rv'),
              sidebar: rect('.main-sidebar'),
              launcher: rect('.sidebar-controls'),
              footer: rect('#map_footer'),
              padding: g3w.app.getMap().getView().padding,
              buttonAccessible: button.contains(document.elementFromPoint(buttonRect.x + buttonRect.width / 2, buttonRect.y + buttonRect.height / 2)),
            };
          });
          const details = JSON.stringify({ width, iframe, split, full, ...bounds });
          assert.ok(bounds.buttonAccessible, details);
          assert.ok(bounds.controls.bottom <= bounds.footer.top + 1, details);
          if (split === 'h') {
            assert.ok(bounds.controls.right <= bounds.panel.left + 1, details);
            assert.ok(bounds.controls.left >= bounds.sidebar.right - 1, details);
            if (full) assert.ok(bounds.controls.bottom <= bounds.launcher.top, details);
            assert.ok(Math.abs(bounds.padding[1] - (width - bounds.controls.left)) <= 1, details);
          } else {
            assert.ok(bounds.panel.right <= bounds.controls.left + 1, details);
            assert.ok(bounds.panel.left >= bounds.launcher.right, details);
            assert.ok(Math.abs(bounds.padding[2] - (550 - bounds.panel.top)) <= 1, details);
          }
        }
      }
    }
  }

  await page.evaluate(() => document.body.classList.remove('is-iframe'));
  await page.evaluate(() => document.querySelector('.ol-toggler').classList.remove('ungroup'));
  await page.waitForFunction(() => document.querySelector('.g3w-map-controls.rv').offsetWidth === 50);
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => {
    const panel = document.querySelector('#g3w-content').getBoundingClientRect();
    const controls = document.querySelector('.g3w-map-controls.rv').getBoundingClientRect();
    return panel.right <= controls.left;
  }));
  await page.evaluate(async () => {
    g3w.state.split = g3w.state.contentsdata.at(-1).options.split = 'h';
    g3w.state.layout.app.rightpanel.width_100 = true;
    await g3w.app.resize();
  });
  await page.waitForTimeout(400);
  const transitionGap = await page.evaluate(async () => {
    const panel = document.querySelector('#g3w-content');
    const controls = document.querySelector('.g3w-map-controls.rv');
    let minGap = Infinity;
    panel.querySelector('.action-button-resize').click();
    const start = performance.now();
    while (performance.now() - start < 400) {
      await new Promise(requestAnimationFrame);
      minGap = Math.min(minGap, panel.getBoundingClientRect().left - controls.getBoundingClientRect().right);
    }
    return minGap;
  });
  assert.ok(transitionGap >= -1, `Map controls overlapped the panel by ${-transitionGap}px`);
  for (const split of ['v', 'h']) {
    const overlap = await page.evaluate(async () => {
      const panel = document.querySelector('#g3w-content');
      const controls = document.querySelector('.g3w-map-controls.rv');
      let overlaps = false;
      panel.querySelector('.action-button-dock').click();
      const start = performance.now();
      while (performance.now() - start < 400) {
        await new Promise(requestAnimationFrame);
        const p = panel.getBoundingClientRect();
        const c = controls.getBoundingClientRect();
        overlaps ||= c.left < p.right - 1 && c.right > p.left + 1 && c.top < p.bottom - 1 && c.bottom > p.top + 1;
      }
      return overlaps;
    });
    assert.equal(overlap, false, `Map controls overlapped the panel while switching to split-${split}`);
  }
  for (const split of ['h', 'v']) {
    await page.evaluate(async split => {
      g3w.state.layout.app.rightpanel.width_100 = false;
      g3w.state.layout.app.rightpanel.height_100 = false;
      await g3w.app.showContent({ content: document.createElement('section'), title: 'Full', split, perc: 100 });
    }, split);
    await page.waitForTimeout(400);
    assert.equal(await page.locator('#g3w-content').evaluate(el => el.classList.contains('full-size')), true);
    await page.locator('.action-button-resize').click();
    assert.equal(await page.locator('#g3w-content').evaluate(el => el.classList.contains('full-size')), false);
    await page.locator('.action-button-resize').click();
    assert.equal(await page.locator('#g3w-content').evaluate(el => el.classList.contains('full-size')), true);
    await page.evaluate(async split => {
      await g3w.app.showContent({ content: document.createElement('section'), title: 'Full', split, perc: 100 });
    }, split);
    await page.waitForTimeout(400);
    const handle = await page.locator('#content-resizer').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      handle.x + handle.width / 2 + (split === 'h' ? 100 : 0),
      handle.y + handle.height / 2 + (split === 'v' ? 100 : 0),
    );
    await page.waitForTimeout(100);
    const dragging = await page.evaluate(() => ({
      full: document.querySelector('#g3w-content').classList.contains('full-size'),
      panel: document.querySelector('#g3w-content').getBoundingClientRect().toJSON(),
      controls: document.querySelector('.g3w-map-controls.rv').getBoundingClientRect().toJSON(),
      padding: g3w.app.getMap().getView().padding,
    }));
    assert.equal(dragging.full, false, JSON.stringify(dragging));
    if (split === 'h') assert.ok(dragging.controls.right <= dragging.panel.left + 1, JSON.stringify(dragging));
    else assert.ok(Math.abs(dragging.padding[2] - (550 - dragging.panel.top)) <= 1, JSON.stringify(dragging));
    await page.mouse.up();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => {
    await g3w.app.showContent({ content: document.createElement('section'), title: 'Full', split: 'h', perc: 100 });
  });
  assert.equal(await page.locator('.g3w-map-controls.rv').evaluate(el => getComputedStyle(el).visibility), 'hidden');
  await page.locator('.action-button-close').click();
  await page.waitForFunction(() => document.querySelector('#g3w-content').hidden);
  assert.equal(await page.locator('.g3w-map-controls.rv').evaluate(el => getComputedStyle(el).visibility), 'visible');
});

Then('the production application displays its project catalog and a ready map', async function () {
  const result = await this.corePage.evaluate(async () => {
    await g3w.app.isReady();
    await g3w.app.isMapReady();
    return {
      name: g3w.state.project.getName(), id: g3w.state.project.getGid(),
      layers: g3w.state.project.getLayers().map(layer => layer.getId()),
      catalog: document.querySelector('#g3w-menu').textContent,
      map: g3w.app.getMap() instanceof ol.Map,
      epsg: g3w.app.getEpsg(), spinner: !!document.querySelector('#startingspinner'),
    };
  });
  assert.equal(result.name, 'Offline project');
  assert.equal(result.id, 'qdjango:1');
  assert.deepEqual(result.layers, ['roads']);
  assert.match(result.catalog, /Road network/);
  assert.equal(result.map, true);
  assert.equal(result.epsg, 'EPSG:3857');
  assert.equal(result.spinner, false);
});

Then('tool messages avoid the header and remain draggable', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  for (const [width, height] of [[1440, 900], [390, 900], [320, 900], [320, 480]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => g3w.app.showUserMessage({ title: 'Query area' }));
    const tool = page.locator('.usermessage-tool');
    const bounds = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      return { tool: rect('.usermessage-tool'), logo: rect('.navbar-logo'), title: rect('.project_title'), map: rect('#map'), controls: rect('.sidebar-controls') };
    });
    assert.ok(bounds.tool.top >= Math.max(bounds.logo.bottom, bounds.title.bottom, bounds.map.top), JSON.stringify(bounds));
    assert.ok(Math.abs(bounds.tool.left - bounds.controls.left) < 1, JSON.stringify(bounds));
    assert.ok(bounds.tool.left >= 0 && bounds.tool.right <= width, JSON.stringify(bounds));
    const style = await tool.evaluate(element => {
      const close = element.querySelector('button[value="cancel"]');
      const button = getComputedStyle(close);
      const panel = getComputedStyle(element);
      return {
        panelRadius: panel.borderRadius,
        panelBorder: panel.borderTopColor,
        buttonRadius: button.borderRadius,
        buttonSize: [close.offsetWidth, close.offsetHeight],
      };
    });
    assert.deepEqual(style, {
      panelRadius: '16px',
      panelBorder: 'rgb(214, 224, 226)',
      buttonRadius: '12px',
      buttonSize: [44, 44],
    });
    const header = tool.locator('header');
    await header.focus();
    await header.press('ArrowDown');
    const dragged = await tool.boundingBox();
    assert.ok(Math.abs(dragged.y - bounds.tool.top - 10) < 1);
    assert.ok(Math.abs(dragged.width - bounds.tool.width) < 1);
    await tool.locator('button[value="cancel"]').click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => g3w.app.showSidebar());
  await page.waitForTimeout(400);
  await page.evaluate(() => g3w.app.showUserMessage({ title: 'Query area' }));
  const bounds = await page.evaluate(() => ({
    tool: document.querySelector('.usermessage-tool').getBoundingClientRect().toJSON(),
    sidebar: document.querySelector('.main-sidebar').getBoundingClientRect().toJSON(),
    controls: document.querySelector('.sidebar-controls').getBoundingClientRect().toJSON(),
    title: document.querySelector('.project_title').getBoundingClientRect().toJSON(),
  }));
  assert.ok(bounds.tool.left >= bounds.sidebar.right && Math.abs(bounds.tool.left - bounds.controls.left) < 1 && bounds.tool.top >= bounds.title.bottom, JSON.stringify(bounds));
});

async function clickSidebarControl(page, title) {
  const launcher = page.locator('.sidebar-controls-launcher button');
  if (await launcher.isVisible()) await launcher.click();
  await page.locator(`.sidebar-control-list button[data-i18n-title="${title}"]`).click();
}

Then('the search dialog opens from {string}', async function (location) {
  const page = this.corePage;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.cookie-button').click();
  await page.evaluate(() => g3w.app.isMapReady());
  const button = page.locator('.ol-geocoder button[value="project-search"]');
  const sidebarSearch = page.locator('.sidebar-control-list button[data-i18n-title="search"]');
  if (location === 'geocoding') {
    await button.waitFor({ state: 'visible' });
    assert.equal(await sidebarSearch.count(), 0);
    assert.equal(await button.evaluate(element => element === element.parentElement.firstElementChild), true);
    const layout = await button.evaluate(element => {
      const form = element.parentElement.querySelector('form');
      element.parentElement.style.transition = 'none';
      const buttonBounds = element.getBoundingClientRect();
      const formBounds = form.getBoundingClientRect();
      element.hidden = true;
      const widthWithoutButton = form.getBoundingClientRect().width;
      element.hidden = false;
      element.parentElement.style.transition = '';
      return { buttonRight: buttonBounds.right, formLeft: formBounds.left, formWidth: formBounds.width, widthWithoutButton };
    });
    assert.ok(layout.buttonRight < layout.formLeft, JSON.stringify(layout));
    assert.ok(Math.abs(layout.formWidth - layout.widthWithoutButton) < 1, JSON.stringify(layout));
    await button.focus();
    await button.press('Enter');
  } else {
    assert.equal(await button.count(), 0);
    assert.equal(await sidebarSearch.count(), 1);
    await clickSidebarControl(page, 'search');
  }
  const dialog = page.locator('.search-dialog');
  await dialog.waitFor({ state: 'visible' });
  assert.equal(await dialog.evaluate(element => element.matches(':modal')), true);
  assert.equal(await dialog.locator('#g3w-search .search-advanced').isVisible(), true);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  if (location === 'geocoding') {
    assert.equal(await button.evaluate(element => document.activeElement === element), true);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(400);
      const bounds = await button.boundingBox();
      const form = await page.locator('.ol-geocoder form').boundingBox();
      assert.ok(bounds && form && bounds.x >= 0 && bounds.width >= 24 && bounds.x + bounds.width < form.x && form.x + form.width <= width, JSON.stringify({ bounds, form }));
    }
    await button.click();
    await dialog.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
  }
});

Then('the tools launcher opens and dismisses the existing sidebar actions', async function () {
  const page = this.corePage;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.cookie-button').click();
  const launcher = page.locator('.sidebar-controls-launcher button');
  const menu = page.locator('#sidebar-control-menu');
  const layers = menu.locator('button[data-i18n-title="Layers"]');
  assert.equal(await menu.isVisible(), false);
  const bounds = await launcher.boundingBox();
  assert.ok(bounds.y > 800 && bounds.x < 100, JSON.stringify(bounds));
  await page.evaluate(() => g3w.state.plugins.push('fixture'));
  const loading = page.locator('.sidebar-plugin-loading');
  await loading.waitFor({ state: 'visible' });
  const loadingBounds = await loading.boundingBox();
  assert.ok(loadingBounds.y + loadingBounds.height < bounds.y, JSON.stringify({ bounds, loadingBounds }));
  assert.ok(Math.abs(loadingBounds.x - bounds.x) < 5, JSON.stringify({ bounds, loadingBounds }));
  await page.evaluate(() => g3w.state.plugins.splice(0));
  await launcher.press('Enter');
  assert.equal(await layers.isVisible(), true);
  assert.match(await layers.textContent(), /Layers/);
  await page.keyboard.press('Escape');
  assert.equal(await menu.isVisible(), false);
  assert.equal(await launcher.evaluate(element => document.activeElement === element), true);
  await launcher.click();
  await layers.click();
  assert.equal(await menu.isVisible(), false);
  assert.equal(await page.evaluate(() => g3w.app.isSidebarVisible()), true);
  await page.locator('.sidebar-section-actions .sidebar-close-button').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => !document.querySelector('.sidebar-controls-launcher'));
  assert.equal(await launcher.count(), 0);
  assert.equal(await layers.isVisible(), true);
  assert.equal(await menu.getAttribute('popover'), null);
});

Then('map requests and a coordinate query use {string}', async function (method) {
  const requests = [];
  await this.corePage.route('**/ows/**', route => {
    const request = route.request();
    const params = new URLSearchParams(request.method() === 'POST'
      ? request.postData()
      : new URL(request.url()).search);
    if (params.get('REQUEST') !== 'GetFeatureInfo') return route.fallback();
    requests.push({ method: request.method(), params: Object.fromEntries(params) });
    return route.fulfill({ json: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', id: 7, geometry: null, properties: { name: 'Example' } }],
    } });
  });
  const result = await this.corePage.evaluate(async () => {
    await g3w.app.isMapReady();
    const layer = g3w.state.project.getLayerById('roads');
    layer.setInfoFormat('application/json');
    const response = await g3w.app['getData/query:coordinates']({ coordinates: [0, 0], layerIds: ['roads'] });
    return {
      projectMethod: g3w.state.project.state.ows_method,
      layerMethod: layer.getOwsMethod(),
      features: response.data.map(({ features }) => features.map(feature => feature.get('name'))),
    };
  });
  assert.equal(result.projectMethod, method);
  assert.equal(result.layerMethod, method);
  assert.ok(this.owsMapRequests.length > 0, 'expected at least one GetMap request');
  assert.ok(this.owsMapRequests.every(actual => actual === method), `GetMap methods: ${this.owsMapRequests}`);
  assert.deepEqual(result.features, [['Example']]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, method);
  assert.equal(requests[0].params.SERVICE, 'WMS');
  assert.equal(requests[0].params.REQUEST, 'GetFeatureInfo');
  assert.equal(requests[0].params.QUERY_LAYERS, 'roads');
});

Then('the account logout sends a CSRF-protected POST and handles a {string} response', async function (outcome) {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await page.evaluate(() => { document.cookie = 'csrftoken=logout-token; path=/'; });
  const requests = [];
  await page.route('**/fixture/logout/', async route => {
    const request = route.request();
    requests.push({ method: request.method(), csrf: request.headers()['x-csrftoken'], body: request.postData() });
    if (outcome === 'successful') {
      collectCoverage(await page.evaluate(() => globalThis.__coverage__));
    }
    return route.fulfill({ status: outcome === 'successful' ? 200 : 503, body: '' });
  });
  await page.locator('#g3w-nav-account > a').click();
  const previousUrl = page.url();
  const reloadUrl = new URL(previousUrl);
  reloadUrl.hash = '';
  const reloads = [];
  await page.route(reloadUrl.href, route => {
    assert.equal(route.request().isNavigationRequest(), true);
    reloads.push(route.request().method());
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body><h1>Session ended</h1></body></html>',
    });
  });
  if (outcome === 'successful') {
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load' }),
      page.locator('.nav-logout').click(),
    ]);
    assert.equal(await page.locator('h1').textContent(), 'Session ended');
    assert.deepEqual(reloads, ['GET']);
    await page.close();
  } else {
    const [error] = await Promise.all([
      page.waitForEvent('console', { predicate: message => message.text().startsWith('Logout failed:') }),
      page.locator('.nav-logout').click(),
    ]);
    assert.match(error.text(), /^Logout failed: Error: Logout request failed: HTTP 503\b/);
    assert.deepEqual(this.startupErrors.slice().sort(), [
      error.text(),
      'Failed to load resource: the server responded with a status of 503 (Service Unavailable)',
    ].sort(), 'only the expected rejected-logout diagnostics are allowed');
    this.startupErrors.length = 0;
    assert.equal(page.url(), previousUrl);
    assert.deepEqual(reloads, []);
    assert.equal(await page.locator('.nav-logout').isVisible(), true);
  }
  assert.deepEqual(requests, [{ method: 'POST', csrf: 'logout-token', body: null }]);
});

Then('the account accessibility action updates preferences through native controls', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await page.locator('#g3w-nav-account > a').click();
  await page.locator('.nav-map-settings').click();
  const dialog = page.locator('#modal-accessibility');
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByLabel('High contrast', { exact: true }).check();
  await dialog.getByLabel('Reduce animations', { exact: true }).check();
  assert.deepEqual(await page.evaluate(() => ({
    contrast: localStorage.getItem('map:accessibility:high_contrast'),
    motion: localStorage.getItem('map:accessibility:reduced_motion'),
    color: document.body.style.getPropertyValue('--skin-color'),
  })), { contrast: 'true', motion: 'true', color: '#212c31' });
  await dialog.getByRole('button', { name: 'Restore defaults', exact: true }).click();
  assert.deepEqual(await page.evaluate(() => ({
    contrast: localStorage.getItem('map:accessibility:high_contrast'),
    motion: localStorage.getItem('map:accessibility:reduced_motion'),
  })), { contrast: null, motion: null });
  await dialog.locator('header').getByRole('button', { name: 'Close', exact: true }).click();
  assert.equal(await dialog.evaluate(element => element.open), false);
});

Then('a custom header link opens its modal and removes it on native dismissal', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  const link = page.locator('#g3w-nav-custom-links-offline-help a');
  await link.click();
  assert.equal(await page.locator('#custom_modal p').textContent(), 'Local help content');
  assert.equal(await page.locator('#custom_modal').isVisible(), true);
  await page.getByRole('button', { name: 'Close help', exact: true }).click();
  await page.locator('#custom_modal').waitFor({ state: 'detached' });
  await link.click();
  assert.equal(await page.locator('#custom_modal').count(), 1);
  await page.getByRole('button', { name: 'Close help', exact: true }).click();
  await page.locator('#custom_modal').waitFor({ state: 'detached' });
});

Then('the language picker updates Vue state and translations through its radio input', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await page.locator('#g3w-nav-language > button').click();
  const dialog = page.locator('#nav-lang-dialog');
  await dialog.waitFor({ state: 'visible' });
  await dialog.locator('label').filter({ hasText: 'Italiano' }).click();
  await page.waitForFunction(() => g3w.state.language === 'it');
  assert.equal(await dialog.evaluate(element => element.open), false);
  assert.equal(await dialog.locator('input[value="it"]').isChecked(), true);
  assert.match(await page.locator('#g3w-nav-language > button').textContent(), /Italiano/);
  assert.equal(new URL(page.url()).pathname, '/it');
  await page.locator('#g3w-nav-account > a').click();
  assert.match(await page.locator('.nav-map-settings').textContent(), /Accessibilit\u00e0/);
});

Then('the production registry filters real spatial and nonspatial layers', async function () {
  const result = await this.corePage.evaluate(() => {
    const project = g3w.state.project;
    const layer = (id, config) => new g3w.Layer({
      id, name: id, title: id, geometrytype: 'Point', servertype: 'QGIS',
      source: { type: 'postgres' }, capabilities: 7,
      fields: [{ name: 'name', label: 'Name', type: 'varchar', show: true }],
      styles: [{ name: 'default', current: true }],
      crs: { epsg: 'EPSG:3857' }, projection: project.getProjection(),
      checked: false, visible: false, ...config,
    }, { project });
    project.addLayers([
      layer('notes', { geometrytype: 'NoGeometry', capabilities: 0 }),
      layer('places', { hidden: true }),
    ]);
    const ids = (filter, options) => project.getLayers(filter, options).map(layer => layer.getId());
    const filters = {
      all: ids(null), ids: ids({ IDS: ['roads', 'places'] }),
      scalarId: ids({ IDS: 'notes' }), queryable: ids({ QUERYABLE: true }),
      notQueryable: ids({ QUERYABLE: false }), filterable: ids({ FILTERABLE: true }),
      editable: ids({ EDITABLE: true }), visible: ids({ VISIBLE: true }),
      spatial: ids({ GEOLAYER: true }), table: ids({ GEOLAYER: false }),
      vector: ids({ VECTORLAYER: true }), hidden: ids({ HIDDEN: true }),
      enabled: ids({ DISABLED: false }), server: ids({ SERVERTYPE: 'QGIS' }),
      otherServer: ids({ SERVERTYPE: 'WMS' }), bases: Object.keys(project.getBaseLayers()),
      printable: ids({ PRINTABLE: { scale: 1000 } }),
      toc: ids({ GEOLAYER: true }, { TOC_ORDER: true }),
      noSelection: ids({ SELECTED_OR_ALL: true }),
    };
    project.selectLayer('places', true);
    filters.selected = ids({ SELECTED: true });
    filters.notSelected = ids({ SELECTED: false });
    filters.selectedOrAll = ids({ SELECTED_OR_ALL: true });
    project.selectLayer('places', false);
    filters.cleared = ids({ SELECTED_OR_ALL: true });
    return filters;
  });
  assert.deepEqual(result, {
    all: ['roads', 'notes', 'places'], ids: ['roads', 'places'], scalarId: ['notes'],
    queryable: ['roads', 'places'], notQueryable: ['notes'], filterable: ['roads', 'places'],
    editable: ['roads', 'places'], visible: ['roads'], spatial: ['roads', 'places'],
    table: ['notes'], vector: [], hidden: ['places'],
    enabled: ['roads', 'notes', 'places'], server: ['roads', 'notes', 'places'],
    otherServer: [], bases: [], printable: ['roads'], toc: ['roads'],
    noSelection: ['roads', 'notes', 'places'], selected: ['places'],
    notSelected: ['roads', 'notes'], selectedOrAll: ['places'], cleared: ['roads', 'notes', 'places'],
  });
});

Then('the production project exposes its configuration and removes registered layers', async function () {
  const result = await this.corePage.evaluate(() => {
    const project = g3w.state.project;
    const roads = project.getLayerByName('roads');
    const metadata = {
      identity: [project.getId(), project.getType(), project.getGid(), project.getName()],
      crs: project.getCrs(), extent: project.getExtent(), initial: project.getInitExtent(),
      attributes: project.getLayerAttributes('roads').map(field => field.name),
      label: project.getLayerAttributeLabel('roads', 'name'),
      spatial: project.getGeoLayers().map(layer => layer.getId()),
      configs: project.getConfigLayers().map(layer => layer.id),
      withDownloads: project.getConfigLayers({ key: 'download_csv' }).map(layer => layer.id),
      withoutMissingProperty: project.getConfigLayers({ key: 'doesNotExist' }).length,
      sameState: project.getState() === project.state,
      print: project.getPrint(), relations: project.getRelations(),
      missingRelation: project.getRelationById('missing') === undefined,
      tree: project.getLayersTree()[0].nodes[0].name,
      tolerance: project.getQueryPointTolerance(), featurecount: project.getUrl('featurecount'),
    };
    document.querySelector('#app').__vue__.$root.$destroy();
    project.removeLayer(roads);
    metadata.afterRemove = project.getLayers().length;
    project.addLayer(roads);
    metadata.afterAdd = project.getLayers().map(layer => layer.getId());
    project.removeLayers();
    metadata.afterClear = project.getLayers().length;
    project.removeLayersTree();
    metadata.treeAfterClear = project.getLayersTree().length;
    const options = { ...project.config, wmsUrl: '/fixture/ows/' };
    project.setOptions(options);
    metadata.wms = project.getWmsUrl();
    return metadata;
  });
  assert.deepEqual(result, {
    identity: [1, 'qdjango', 'qdjango:1', 'Offline project'], crs: 'EPSG:3857',
    extent: [-2000, -2000, 2000, 2000], initial: [-500, -500, 500, 500],
    attributes: ['name'], label: 'Name', spatial: ['roads'], configs: ['roads'],
    withDownloads: ['roads'], withoutMissingProperty: 0, sameState: true,
    print: [], relations: [], missingRelation: true, tree: 'Transport',
    tolerance: { unit: 'pixel', value: 10 }, featurecount: '/vector/featurecount/qdjango/1/',
    afterRemove: 0, afterAdd: ['roads'], afterClear: 0, treeAfterClear: 0, wms: '/fixture/ows/',
  });
});

Then('native catalog actions update layer visibility selection and map bounds', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await clickSidebarControl(page, 'Layers');
  const node = title => page.locator('.tree-node-title').filter({ hasText: title }).locator('..');
  const visible = () => page.evaluate(() => g3w.state.project.getLayerById('roads').isVisible());
  const road = node('Road network');
  const group = node('Transport');
  await road.locator(':scope > input[type="checkbox"]').click();
  assert.equal(await visible(), false);
  await road.locator(':scope > input[type="checkbox"]').click();
  assert.equal(await visible(), true);
  await group.locator(':scope > input[type="checkbox"]').click();
  assert.equal(await visible(), false);
  await group.locator(':scope > input[type="checkbox"]').click();
  assert.equal(await visible(), true);
  await group.locator(':scope > .tree-toggler').click();
  assert.equal(await road.isVisible(), false);
  await group.locator(':scope > .tree-toggler').click();
  assert.equal(await road.isVisible(), true);
  await road.locator(':scope > .tree-node-title').click();
  await page.waitForFunction(() => g3w.state.project.getLayerById('roads').isSelected());
  await road.locator(':scope > .tree-node-title').dblclick();
  await page.waitForFunction(() => g3w.app.getMap().getView().getResolution() < 5);
  assert.equal(await page.evaluate(() => {
    const map = g3w.app.getMap();
    return ol.extent.containsExtent(map.getView().calculateExtent(map.getSize()), [-100, -100, 100, 100]);
  }), true);
  await page.evaluate(() => { g3w.state.sidebar.components.splice(0); });
  assert.equal(await road.isVisible(), true);
});

async function openContent(page, titles) {
  await page.evaluate(async titles => {
    for (const [index, title] of titles.entries()) {
      const content = document.createElement('section');
      content.dataset.fixtureContent = title;
      content.textContent = title;
      await g3w.app[index ? 'pushContent' : 'showContent']({
        content, title, text: true, perc: 50, split: 'h',
      });
    }
  }, titles);
}

Then('native content controls navigate back and close the production content stack', async function () {
  const page = this.corePage;
  await openContent(page, ['First', 'Second', 'Third']);
  assert.equal(await page.evaluate(() => g3w.app.getContentLength()), 3);
  await page.locator('.content_breadcrumb button').first().click();
  await page.waitForFunction(() => g3w.app.getContentLength() === 1);
  assert.equal(await page.locator('[data-fixture-content]').textContent(), 'First');
  await openContent(page, ['Replacement', 'Detail']);
  await page.locator('.action-button-back').click();
  await page.waitForFunction(() => g3w.app.getContentLength() === 1);
  assert.equal(await page.locator('[data-fixture-content]').textContent(), 'Replacement');
  await page.locator('.action-button-close').click();
  await page.waitForFunction(() => g3w.app.getContentLength() === 0 && document.querySelector('#g3w-content').hidden);
  assert.equal(await page.locator('[data-fixture-content]').count(), 0);
  assert.deepEqual(await page.evaluate(() => g3w.state.content.sizes), { width: 0, height: 0 });
});

Then('native content controls dock enlarge and drag the production panel', async function () {
  const page = this.corePage;
  await openContent(page, ['Resizable']);
  await page.locator('.action-button-resize').click();
  assert.equal(await page.evaluate(() => g3w.state.layout.app.rightpanel.width_100), true);
  await page.locator('.action-button-resize').click();
  assert.equal(await page.evaluate(() => g3w.state.layout.app.rightpanel.width_100), false);
  await page.locator('.action-button-dock').click();
  assert.equal(await page.evaluate(() => g3w.state.split), 'v');
  await page.locator('.action-button-resize').click();
  assert.equal(await page.evaluate(() => g3w.state.layout.app.rightpanel.height_100), true);
  await page.locator('.action-button-resize').click();
  const handle = page.locator('#content-resizer');
  const overlap = await page.evaluate(() => {
    const panel = document.querySelector('#g3w-content');
    const panelRect = panel.getBoundingClientRect();
    const launcher = document.querySelector('.sidebar-controls-launcher button').getBoundingClientRect();
    const point = { x: launcher.left + launcher.width / 2, y: launcher.top + launcher.height / 2 };
    return {
      panelLeft: panelRect.left,
      launcherRight: launcher.right,
      covered: panelRect.left <= point.x && panelRect.right >= point.x && panelRect.top <= point.y && panelRect.bottom >= point.y,
    };
  });
  assert.equal(overlap.covered, false, JSON.stringify(overlap));
  assert.ok(overlap.panelLeft > overlap.launcherRight, JSON.stringify(overlap));
  await handle.hover();
  const box = await handle.boundingBox();
  assert.ok(box, 'visible content must expose its resize handle');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => g3w.state.content.disabled);
  await page.mouse.move(box.x + box.width / 2, box.y - 60, { steps: 4 });
  await page.mouse.up();
  const resized = await page.evaluate(() => ({
    height: g3w.state.layout.app.rightpanel.height,
    disabled: g3w.state.content.disabled, full: g3w.state.layout.app.rightpanel.height_100,
  }));
  assert.ok(resized.height > 50 && resized.height <= 90, JSON.stringify(resized));
  assert.equal(resized.disabled, false);
  assert.equal(resized.full, false);
  await page.locator('.action-button-dock').click();
  assert.equal(await page.evaluate(() => g3w.state.split), 'h');
  await page.locator('.cookie-button').click();
  await clickSidebarControl(page, 'Layers');
  assert.equal(await page.evaluate(() => g3w.app.isSidebarVisible()), true);
  await page.locator('.sidebar-section-actions .sidebar-close-button').click();
  assert.equal(await page.evaluate(() => g3w.app.isSidebarVisible()), false);
});

Then('the production application reacts to browser offline and online events', async function () {
  const result = await this.corePage.evaluate(() => {
    window.dispatchEvent(new Event('offline'));
    const offline = g3w.state.online;
    window.dispatchEvent(new Event('online'));
    return { offline, online: g3w.state.online };
  });
  assert.deepEqual(result, { offline: false, online: true });
});

Then('a project theme radio lazily applies nested visibility and layer styles', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await clickSidebarControl(page, 'THEME');
  await page.getByLabel('Quiet', { exact: true }).check();
  await page.waitForFunction(() => g3w.state.map_theme.theme === 'Quiet' &&
    !g3w.state.map_theme.change && g3w.state.project.getLayerById('roads').getCurrentStyle().name === 'night');
  assert.deepEqual(await page.evaluate(() => {
    const group = g3w.state.project.state.layerstree[0].nodes[0];
    return {
      theme: g3w.state.map_theme.theme, group: group.name, checked: group.checked, expanded: group.expanded,
      visible: g3w.state.project.getLayerById('roads').isVisible(),
    };
  }), { theme: 'Quiet', group: 'Transport', checked: true, expanded: false, visible: false });
  assert.deepEqual(this.themeRequests.map(({ method, theme }) => ({ method, theme })), [{ method: 'GET', theme: 'Quiet' }]);
});

Then('an authenticated user creates updates and deletes a map theme through Vue controls', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await clickSidebarControl(page, 'THEME');
  const add = page.locator('#g3w-themes-user button');
  await add.click();
  const dialog = page.locator('dialog').filter({ has: page.locator('#add-theme') });
  await dialog.waitFor({ state: 'visible' });
  await dialog.locator('#add-theme').fill('Quiet');
  await dialog.locator('button[type="submit"]').click();
  assert.equal(await dialog.locator('.error-input-message').isVisible(), true);
  assert.equal(this.themeRequests.length, 0, 'a duplicate name must not be sent to the server');
  await dialog.locator('#add-theme').fill('Personal view');
  await dialog.locator('button[type="submit"]').click();
  await page.waitForFunction(() => g3w.state.map_theme.theme === 'Personal view' && !g3w.state.map_theme.change);
  assert.equal(await dialog.evaluate(element => element.open), false);
  const row = page.locator('#g3w-themes-user .map-theme-row').filter({ hasText: 'Personal view' });
  assert.equal(await row.locator('input').isChecked(), true);
  await page.locator('dialog[aria-labelledby="map-themes-title"] header button').click();
  await clickSidebarControl(page, 'Layers');
  const group = page.locator('.tree-node-title').filter({ hasText: 'Transport' }).locator('..');
  await group.locator(':scope > .tree-toggler').click();
  assert.equal(await page.evaluate(() => g3w.state.project.state.layerstree[0].nodes[0].expanded), false,
    'the catalog group must be collapsed before updating its saved theme');
  await clickSidebarControl(page, 'THEME');
  await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST' && response.url().includes('/prjtheme/')),
    row.locator('.map-theme-action').first().click(),
  ]);
  await page.waitForFunction(() => !!g3w.state.project.state.map_themes.custom[0].layerstree);
  const posts = this.themeRequests.filter(request => request.method === 'POST');
  assert.equal(posts.length, 2);
  assert.ok(posts.every(request => request.theme === 'Personal view'));
  assert.deepEqual(posts.map(request => request.data.styles), [{ roads: 'default' }, { roads: 'default' }]);
  assert.deepEqual(posts.map(request => request.data.layerstree[0].expanded), [true, false]);
  assert.ok(posts.every(request => request.data.layerstree[0].nodes[0].visible));
  await row.locator('.map-theme-action').last().click();
  await page.locator('dialog[open] button[value="no"]').click();
  assert.equal(await row.count(), 1);
  assert.equal(this.themeRequests.filter(request => request.method === 'DELETE').length, 0);
  await row.locator('.map-theme-action').last().click();
  await page.locator('dialog[open] button[value="yes"]').click();
  await page.waitForFunction(() => g3w.state.project.state.map_themes.custom.length === 0 && g3w.state.map_theme.theme === null);
  assert.equal(await row.count(), 0);
  assert.equal(this.themeRequests.filter(request => request.method === 'DELETE').length, 1);
  await add.click();
  assert.equal(await dialog.locator('#add-theme').inputValue(), '');
  await dialog.locator('button[type="button"]').click();
  assert.equal(await dialog.evaluate(element => element.open), false);
});

Then('sidebar panel ownership reacts to nested panels and native back and close actions', async function () {
  const page = this.corePage;
  await page.setViewportSize({ width: 600, height: 900 });
  await page.locator('.cookie-button').click();
  const legend = page.locator('.sidebar-controls button[data-i18n-title="legend"]');
  await legend.click();
  await page.locator('.sidebar-panel').waitFor({ state: 'visible' });
  await page.waitForFunction(() => g3w.state.sidebar.contentsdata.length === 1);
  assert.equal(await page.locator('.sidebar-controls button[data-i18n-title="Metadata"]').isDisabled(), true);
  await page.locator('.sidebar-panel .sidebar-hide-button').click();
  await legend.click();
  assert.equal(await page.evaluate(() => g3w.state.sidebar.contentsdata.length), 1);
  assert.equal(await page.evaluate(() => g3w.app.isSidebarVisible()), true);
  await page.evaluate(async () => {
    await g3w.app.showPanel(new g3w.Panel({
      id: 'nested-details', title: 'Details',
      vueComponentObject: { template: '<section id="nested-details">Nested details</section>' },
    }));
  });
  assert.equal(await page.locator('#nested-details').isVisible(), true);
  assert.equal(await page.locator('#legend-panel').evaluate(element => element.style.display), 'none');
  await page.locator('.sidebar-panel button:is([title="back"], [data-i18n-title="back"])').click();
  await page.waitForFunction(() => g3w.state.sidebar.contentsdata.length === 1);
  assert.equal(await page.locator('#nested-details').count(), 0);
  assert.equal(await page.locator('#legend-panel').evaluate(element => element.style.display), 'block');
  await page.locator('.sidebar-panel button[data-i18n-title="close"]').click();
  await page.waitForFunction(() => g3w.state.sidebar.contentsdata.length === 0);
  assert.equal(await page.locator('#legend-panel').count(), 0);
  assert.equal(await page.locator('.sidebar-controls button[data-i18n-title="Metadata"]').isEnabled(), true);
});

Then('the legend panel shows only layers allowed by project configuration', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await clickSidebarControl(page, 'legend');
  await page.locator('#legend-panel').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('#legend-panel img[src]'));
  const layers = await page.locator('#legend-panel img').evaluateAll(images =>
    images.map(image => new URL(image.src).searchParams.get('LAYER'))
  );
  assert.deepEqual(layers, ['included-legend']);
});

Then('the production loader initializes a local plugin after its dependency', async function () {
  const result = await this.corePage.evaluate(async () => {
    const plugin = g3w.app.getPlugin('offline-plugin');
    return {
      order: window.pluginStartupOrder,
      ready: await plugin.isReady(),
      loading: g3w.state.plugins.slice(),
      name: plugin.getName(),
    };
  });
  assert.deepEqual(result, { order: ['dependency', 'plugin'], ready: true, loading: [], name: 'offline-plugin' });
});

async function openLayerDialog(page, type) {
  await page.locator('.ol-addlayer button').click();
  await page.locator('#modal-addlayer').waitFor({ state: 'visible' });
  await page.locator('#add-layer-type').selectOption(type);
}

async function uploadLayer(page, name, data) {
  await page.locator('#addcustomlayer input[type="file"]').setInputFiles({
    name, mimeType: 'application/octet-stream',
    buffer: Buffer.isBuffer(data) ? data : Buffer.from(data),
  });
  await page.waitForFunction(() => document.querySelector('#modal-addlayer').__vue__.ol_layer !== null);
}

async function submitLayer(page, name) {
  await page.locator('#modal-addlayer menu .btn-success').click();
  await page.waitForFunction(name => g3w.app.getLayerByName(name) && !document.querySelector('#modal-addlayer').open, name);
}

Then('the map drop area opens the file dialog for a dropped CSV', async function () {
  const page = this.corePage;
  await page.evaluate(() => {
    const target = document.querySelector('#map');
    const data = new DataTransfer();
    data.items.add(new File(['x,y,name\n10,20,Station'], 'dropped.csv', { type: 'text/csv' }));
    target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await page.waitForFunction(() => !document.querySelector('#map .drop-area').hidden);
  await page.evaluate(() => {
    const target = document.querySelector('#map');
    const child = target.querySelector('.drop-area-panel');
    const data = new DataTransfer();
    data.items.add(new File(['x,y,name\n10,20,Station'], 'dropped.csv', { type: 'text/csv' }));
    child.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: data }));
    child.dispatchEvent(new DragEvent('dragleave', { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await page.waitForFunction(() => !document.querySelector('#map .drop-area').hidden);
  await page.evaluate(() => {
    const target = document.querySelector('#map');
    const data = new DataTransfer();
    data.items.add(new File(['x,y,name\n10,20,Station'], 'dropped.csv', { type: 'text/csv' }));
    target.dispatchEvent(new DragEvent('dragleave', { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await page.waitForFunction(() => document.querySelector('#map .drop-area').hidden);

  await page.evaluate(() => {
    const target = document.querySelector('#map');
    const data = new DataTransfer();
    data.items.add(new File(['x,y,name\n10,20,Station'], 'dropped.csv', { type: 'text/csv' }));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await page.waitForFunction(() => document.querySelector('#modal-addlayer')?.open);
  await page.waitForFunction(() => document.querySelector('#modal-addlayer').__vue__.file_type === 'csv');
  const result = await page.evaluate(async () => {
    const vm = document.querySelector('#modal-addlayer').__vue__;
    await vm.fetchWMS('http://invalid.test');
    return {
      type: document.querySelector('#add-layer-type').value,
      name: vm.layer_name,
      wmsBlocked: 'file' === vm.layer_type && '' === vm.error_message,
    };
  });
  assert.equal(result.type, 'file');
  assert.equal(result.name, 'dropped.csv');
  assert.equal(result.wmsBlocked, true);

  await page.evaluate(() => document.querySelector('#modal-addlayer').__vue__.close());
  await page.evaluate(() => {
    const target = document.querySelector('#map');
    const data = new DataTransfer();
    data.items.add(new File(['unsupported'], 'notes.txt', { type: 'text/plain' }));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  });
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#modal-addlayer').evaluate(dialog => dialog.open), false);
});

Then('external catalog group controls react to imported layers and remove them together', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  for (const name of ['first.geojson', 'second.geojson']) {
    await openLayerDialog(page, 'file');
    await uploadLayer(page, name, JSON.stringify({
      type: 'FeatureCollection', features: [{
        type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: [10, 20] },
      }],
    }));
    await submitLayer(page, name);
  }
  await clickSidebarControl(page, 'Layers');
  const group = page.locator('#catalog > ul.tree-root').last().locator(':scope > li');
  const first = group.locator('.tree-node-title').filter({ hasText: 'first.geojson' });
  await group.locator(':scope > .tree-toggler').click();
  assert.equal(await first.isVisible(), false);
  await group.press('Enter');
  assert.equal(await first.isVisible(), true);
  const checkbox = group.locator(':scope > input[type="checkbox"]');
  await checkbox.click();
  await page.waitForFunction(() => g3w.state.catalog.external.vector.every(layer => !layer.checked) &&
    ['first.geojson', 'second.geojson'].every(name => !g3w.app.getLayerByName(name).getVisible()));
  await checkbox.click();
  await page.waitForFunction(() => g3w.state.catalog.external.vector.every(layer => layer.checked) &&
    ['first.geojson', 'second.geojson'].every(name => g3w.app.getLayerByName(name).getVisible()));
  await group.locator(':scope > button:not(.tree-toggler)').click();
  await page.waitForFunction(() => g3w.state.catalog.external.vector.length === 0);
  assert.deepEqual(await page.evaluate(() => ['first.geojson', 'second.geojson'].map(name =>
    !!g3w.app.getLayerByName(name))), [false, false]);
});

Then('the production add-layer dialog imports styles and removes a GeoJSON layer', async function () {
  const page = this.corePage;
  await page.locator('.cookie-button').click();
  await openLayerDialog(page, 'file');
  await uploadLayer(page, 'places.geojson', JSON.stringify({
    type: 'FeatureCollection', features: [{
      type: 'Feature', properties: { name: 'Station' }, geometry: { type: 'Point', coordinates: [10, 20] },
    }],
  }));
  await page.locator('#g3w-select-field-layer').selectOption('name');
  const plane = page.locator('#modal-addlayer .g3w-color-picker-plane');
  await plane.click({ position: { x: 40, y: 30 } });
  await plane.press('ArrowRight');
  await plane.press('ArrowUp');
  await page.locator('#modal-addlayer .g3w-color-picker-hue').fill('120');
  await page.locator('#modal-addlayer .g3w-color-picker-opacity').fill('0.5');
  const color = await page.locator('#modal-addlayer .g3w-color-picker-heading output').textContent();
  await submitLayer(page, 'places.geojson');
  const result = await page.evaluate(() => {
    const layer = g3w.app.getLayerByName('places.geojson');
    const feature = layer.getSource().getFeatures()[0];
    const style = layer.getStyleFunction()(feature);
    return {
      geometry: feature.getGeometry().getCoordinates(), label: style.getText().getText(),
      color: ol.color.asArray(style.getImage().getFill().getColor()),
      catalog: document.querySelector('#g3w-menu').textContent,
    };
  });
  assert.deepEqual(result.geometry, [10, 20]);
  assert.equal(result.label, 'Station');
  assert.equal(result.color[3], 0.5);
  assert.notEqual(color, '#194d33');
  assert.match(result.catalog, /places.geojson/);
  await clickSidebarControl(page, 'Layers');
  await page.mouse.move(600, 500);
  const node = page.locator('.tree-node-title').filter({ hasText: 'places.geojson' }).locator('..');
  await node.locator(':scope > input[type="checkbox"]').click();
  assert.equal(await page.evaluate(() => g3w.app.getLayerByName('places.geojson').getVisible()), false);
  await node.locator(':scope > button[title="Remove"]').click();
  await page.waitForFunction(() => !g3w.app.getLayerByName('places.geojson'));
});

Then('the production add-layer dialog imports valid CSV rows and reports invalid coordinates', async function () {
  const page = this.corePage;
  await openLayerDialog(page, 'file');
  await uploadLayer(page, 'points.csv', 'x,y,name\n10,20,"Main, station"\nbad,30,Invalid\n40,50,Depot');
  assert.match(await page.locator('#csv_parse_errors').textContent(), /\[2\][\s\S]*bad[\s\S]*30[\s\S]*Invalid/);
  assert.match(await page.locator('#addcustomlayer').textContent(), /points.csv/);
  await submitLayer(page, 'points.csv');
  const result = await page.evaluate(() => g3w.app.getLayerByName('points.csv').getSource().getFeatures()
    .map(feature => ({ name: feature.get('name'), coordinates: feature.getGeometry().getCoordinates() })));
  assert.deepEqual(result, [
    { name: 'Main, station', coordinates: [10, 20] }, { name: 'Depot', coordinates: [40, 50] },
  ]);
});

Then('the production add-layer dialog preserves duplicate CSV headers and allows clearing WKT', async function () {
  const page = this.corePage;
  const name = 'duplicate-headers.csv';
  await openLayerDialog(page, 'file');
  await uploadLayer(page, name, 'id,id,WKT,x,y\nfirst,second,POINT (10 20),10,20');
  const wkt = page.locator('#g3w-select-wkt-field');
  assert.equal(await wkt.inputValue(), 'WKT');
  await wkt.selectOption({ label: '---' });
  await page.waitForFunction(() => document.querySelector('#modal-addlayer').__vue__.ol_layer !== null);
  assert.equal(await wkt.count(), 1);
  assert.equal(await wkt.inputValue(), '');
  assert.equal(await page.locator('#g3w-select-x-field').inputValue(), 'x');
  await submitLayer(page, name);
  const result = await page.evaluate(name => {
    const feature = g3w.app.getLayerByName(name).getSource().getFeatures()[0];
    return {
      first: feature.get('id'),
      second: feature.get('id_2'),
      coordinates: feature.getGeometry().getCoordinates(),
    };
  }, name);
  assert.deepEqual(result, {
    first: 'first',
    second: 'second',
    coordinates: [10, 20],
  });
});

Then('the production add-layer dialog imports a geometryless CSV as an alphanumeric table', async function () {
  const page = this.corePage;
  const name = 'Sommarioni_Forgaria.csv';
  const csv = [
    'Mappale;Map_Real;Possessore;Toponimo;Qualita;Superficie_mq;Note',
    '1;1;Costa Antonio qm Giovanni Maria Livellario di Savorgnano Antonio qm Carlo;Bearzo sotto Case;Ronco;390;',
    '2;2;Lenarduzzi Pietro qm Giovanni Livellario di Savorgnano Antonio qm Carlo;Bearzo sotto Case;Ronco;1.150;',
    '3;3;Lenarduzzi Simone qm Giovanni Livellario di Savorgnano Antonio qm Carlo;Bearzo sotto Case;Orto;660;',
  ].join('\n');
  await openLayerDialog(page, 'file');
  await uploadLayer(page, name, csv);
  assert.equal(await page.locator('#g3w-select-separator').inputValue(), ';');
  await page.waitForFunction(() => document.querySelector('#modal-addlayer').__vue__.ol_layer !== null);
  assert.equal(await page.locator('#projection-layer').count(), 0);
  await submitLayer(page, name);
  const result = await page.evaluate(name => {
    const layer = g3w.app.getLayerByName(name);
    const catalogLayer = g3w.state.catalog.external.vector.find(entry => entry.name === name);
    return {
      geolayer: catalogLayer?.geolayer,
      geometryType: catalogLayer?.geometryType,
      queryable: catalogLayer?.isQueryable?.(),
      features: layer.getSource().getFeatures().map(feature => ({
        geometry: feature.getGeometry(),
        properties: feature.getProperties(),
      })),
    };
  }, name);
  assert.equal(typeof result.geolayer, 'boolean');
  assert.equal(result.geolayer, false);
  assert.equal(result.geometryType, 'NoGeometry');
  assert.equal(result.queryable, false);
  assert.equal(result.features.length, 3);
  assert.ok(result.features.every(feature => feature.geometry === undefined));
  assert.deepEqual(Object.keys(result.features[0].properties), [
    'Mappale', 'Map_Real', 'Possessore', 'Toponimo', 'Qualita', 'Superficie_mq', 'Note',
  ]);
  assert.equal(result.features[0].properties.Toponimo, 'Bearzo sotto Case');
});

Then('the production add-layer dialog imports a local KMZ archive', async function () {
  const page = this.corePage;
  await openLayerDialog(page, 'file');
  const kml = '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>Station</name><styleUrl>#pin</styleUrl><Point><coordinates>1,2</coordinates></Point></Placemark></Document></kml>';
  await uploadLayer(page, 'station.kmz', Buffer.from(zipSync({ 'folder/doc.kml': strToU8(kml) })));
  await submitLayer(page, 'station.kmz');
  const result = await page.evaluate(() => {
    const feature = g3w.app.getLayerByName('station.kmz').getSource().getFeatures()[0];
    return {
      coordinates: ol.proj.toLonLat(feature.getGeometry().getCoordinates()),
      name: feature.get('name'), hasStyleUrl: feature.get('styleUrl') !== undefined,
    };
  });
  assert.ok(Math.abs(result.coordinates[0] - 1) < 1e-8);
  assert.ok(Math.abs(result.coordinates[1] - 2) < 1e-8);
  assert.equal(result.name, 'Station');
  assert.equal(result.hasStyleUrl, false);
});

Then('the production add-layer dialog selects WMS layers and remembers its connection', async function () {
  const page = this.corePage;
  await openLayerDialog(page, 'wms');
  await page.locator('#add_wms_url').fill('http://maps.test/wms');
  await page.locator('#add_wms_name').fill('Local service');
  await page.locator('#modal-addlayer').getByRole('button', { name: 'Connect', exact: true }).click();
  await page.locator('#g3w-wms-layers').fill('transport');
  assert.equal(await page.locator('#modal-addlayer tbody tr').count(), 1);
  const all = page.locator('#modal-addlayer thead input[type="checkbox"]');
  await all.check();
  await page.locator('#g3w-wms-layers').fill('');
  assert.equal(await page.locator('#modal-addlayer tbody tr').count(), 2);
  await all.check();
  assert.equal(await page.locator('#modal-addlayer tbody input:checked').count(), 2);
  await all.uncheck();
  assert.equal(await page.locator('#modal-addlayer tbody input:checked').count(), 0);
  await page.locator('#modal-addlayer tbody tr').filter({ hasText: 'Roads' }).click();
  await page.locator('#g3w-wms-layer-name').fill('External roads');
  await submitLayer(page, 'External roads');
  const result = await page.evaluate(() => ({
    layers: g3w.app.getLayerByName('External roads').getSource().getParams().LAYERS,
    saved: g3w.app.getLocalStorage('externallayers'),
  }));
  assert.deepEqual(this.wmsConnectionRequest, { url: 'http://maps.test/wms', service: 'wms' });
  assert.deepEqual(result.layers, ['roads']);
  assert.equal(result.saved.data[0].name, 'External roads');
  assert.equal(result.saved.urls[0].id, 'Local service');
  await openLayerDialog(page, 'wms');
  await page.locator('#modal-addlayer i[title="Remove"]').click();
  assert.deepEqual(await page.evaluate(() => g3w.app.getLocalStorage('externallayers').urls), []);
  await page.locator('#modal-addlayer menu button[value="cancel"]').click();
});

Then('the production add-layer dialog loads a TMS layer and persists its opacity', async function () {
  const page = this.corePage;
  await openLayerDialog(page, 'tms');
  await page.locator('#add_tms_url').fill('http://maps.test/tiles/{z}/{x}/{y}.png');
  await page.locator('#add_tms_name').fill('Local tiles');
  await page.locator('#g3w-tms-opacity').fill('0.6');
  await submitLayer(page, 'Local tiles');
  const result = await page.evaluate(() => {
    const layer = g3w.app.getLayerByName('Local tiles');
    const original = layer.getOpacity();
    layer.setOpacity(0.3);
    layer.setVisible(false);
    return {
      original, stored: g3w.app.getLocalStorage('externallayers').data.find(layer => layer.name === 'Local tiles'),
    };
  });
  assert.equal(result.original, 0.6);
  assert.equal(result.stored.opacity, 0.3);
  assert.equal(result.stored.visible, false);
  assert.equal(result.stored.type, 'tms');
});
