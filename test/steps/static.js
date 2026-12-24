const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Before, After, AfterAll, Then } = require('@cucumber/cucumber');
const { chromium } = require('playwright');
const esbuild = require('esbuild');
const { collectCoverage, coveragePlugin, instrumentSource } = require('../support/function-coverage');

const root = path.resolve(__dirname, '../..');
const staticDir = path.join(root, 'src', 'static');
const read = (...parts) => fs.readFileSync(path.join(staticDir, ...parts), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
let browser;

Before({ tags: '@static-resources' }, function ({ pickle }) {
  this.vmCoverages = [];
  this.assignedFiles = pickle.tags.map(tag => tag.name)
    .filter(tag => tag.startsWith('@covers:src/static/'))
    .map(tag => tag.slice('@covers:src/static/'.length));
});

Before({ tags: '@static-resources and @static-browser' }, async function () {
  if (!browser) browser = await chromium.launch();
  this.context = await browser.newContext({ serviceWorkers: 'block' });
  await this.context.route('**/*', route => route.abort());
  this.page = await this.context.newPage();
  await this.page.setContent('<!doctype html><html><body></body></html>');
});

After({ tags: '@static-resources' }, async function () {
  for (const coverage of this.vmCoverages) {
    collectCoverage(coverage);
  }
  if (this.context) await this.context.close();
});

AfterAll(async function () {
  if (browser) await browser.close();
  browser = undefined;
});

Then('each registered locale provides its expected sign-in and confirmation labels', async function () {
  const bundle = (await esbuild.build({
    entryPoints: [path.join(staticDir, 'locales', 'index.js')],
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent',
    plugins: [coveragePlugin],
  })).outputFiles[0].text;
  const module = { exports: {} };
  const sandbox = { module, exports: module.exports };
  vm.runInNewContext(bundle, sandbox);
  this.vmCoverages.push(sandbox.__coverage__);
  const locales = module.exports.default;
  const expected = {
    bg: ['Потвърждаване', 'Вход'], de: ['Bestätigen', 'Anmelden'],
    en: ['Confirm', 'Sign in'], es: ['Confirmar', 'Iniciar sesión'],
    fi: ['Vahvista', 'Kirjaudu sisään'], fr: ['Confirmer', 'Se connecter '],
    it: ['Conferma', 'Accedi'], pl: ['Potwierdź', 'Zalogować się'],
    pt: ['Confirmar', 'Aceder'], ro: ['Confirmă', 'Logare'],
    se: ['Bekräfta', 'Logga in'], uk: ['Підтвердити', 'Вхід']
  };
  assert.deepEqual(Object.keys(locales).sort(), Object.keys(expected).sort());
  for (const [locale, labels] of Object.entries(expected)) {
    assert.deepEqual([locales[locale].confirm, locales[locale].sign_in], labels, locale);
    assert.ok(typeof locales[locale].search === 'string' && locales[locale].search.trim(), locale);
  }
});

Then('the {string} provider handles an offline search', async function (name) {
  const calls = [];
  let response;
  let zoomed;
  let geomRequest;
  let injectedStyle;
  const config = { baseurl: '/client/', mapcontrols: { geocoding: { providers: { [name]: { toshow: { roads: ['ref', 'name'] } } } } } };
  const state = { vendorkeys: {}, project: { getId: () => 42 } };
  const layer = { id: 'roads' };
  const feature = { id: 7 };
  const sandbox = {
    window: { initConfig: config, location: { host: 'local.test' } },
    initConfig: config,
    document: {
      currentScript: { src: `https://local.test/${name}.js` },
      head: { insertAdjacentHTML: (position, html) => { injectedStyle = [position, html]; } }
    },
    URL,
    g3w: {
      state,
      utils: {
        XHR: { get: async request => { calls.push(plain(request)); return response; } },
        getCatalogLayerById: id => { assert.equal(id, 'roads'); return layer; }
      },
      app: {
        getData: async (method, options) => { geomRequest = { method, options }; return { data: [{ features: [feature] }] }; },
        zoomToFeatures: features => { zoomed = features; }
      }
    },
    ol: { extent: { containsXY: ([minX, minY, maxX, maxY], x, y) => x >= minX && x <= maxX && y >= minY && y <= maxY } }
  };
  vm.runInNewContext(instrumentSource(path.join(staticDir, 'geocoding-providers', `${name}.js`)), sandbox, { filename: `${name}.js` });
  this.vmCoverages.push(sandbox.__coverage__);
  const provider = config.mapcontrols.geocoding.providers[name];
  assert.equal(typeof provider.fetch, 'function');
  const opts = { url: 'https://example.test/search?key=url-key', query: 'Rome', extent: [10, 40, 20, 50], lang: 'it', limit: 3, icon: 'custom' };

  if (name === 'qes') {
    response = { results: [
      { layer_id: 'roads', feature_id: 7, layer_name: 'Roads', attributes: { ref: 'R1', name: 'Main' } },
      { layer_id: 'other', feature_id: 8, layer_name: 'Other', attributes: { name: 'Park' } }
    ] };
    const result = await provider.fetch(opts);
    assert.equal(provider.label, 'local.test');
    assert.deepEqual(calls, [{ url: '/client/qes/api/search/42/?q=Rome&in_bbox=10,40,20,50' }]);
    assert.deepEqual(plain(result), { provider: 'qes', icon: 'layer-group', results: [
      { layer_id: 'roads', feature_id: 7, name: 'R1<br/>Main', type: 'Roads' },
      { layer_id: 'other', feature_id: 8, name: 'Park', type: 'Other' }
    ] });
    await provider.fetch_geom(result.results[0]);
    assert.equal(geomRequest.method, 'search:fids');
    assert.equal(geomRequest.options.inputs.layer, layer);
    assert.deepEqual(plain(geomRequest.options.inputs.fids), [7]);
    assert.equal(geomRequest.options.outputs.show, true);
    assert.equal(zoomed[0], feature);
    assert.match(injectedStyle[1], /\.qes input\[type="checkbox"\].*display: none/);
    return;
  }

  await assert.rejects(provider.fetch());
  if (name === 'nominatim') {
    response = [
      { name: 'Inside', lon: '12', lat: '45', type: 'road', display_name: 'Main, Rome', address: { road: 'Main', town: 'Rome', country: 'Italy' } },
      { name: 'Outside', lon: '30', lat: '45', address: {} }
    ];
    const result = await provider.fetch(opts);
    assert.deepEqual(calls[0], { url: opts.url, params: { q: 'Rome', format: 'json', addressdetails: 1, limit: 3, viewbox: '10,40,20,50', bounded: 1 } });
    assert.equal(result.label, 'Nominatim (OSM)');
    assert.equal(result.icon, 'custom');
    assert.equal(result.results.length, 1);
    assert.deepEqual(plain(result.results[0].address), { name: '', road: 'Main', city: 'Rome', country: 'Italy', formatted: 'Main, Rome' });
    assert.equal(result.results[0].name, 'Inside');
    assert.equal(result.results[0].lon, '12');
    assert.equal(result.results[0].nominatim.name, 'Inside');
    return;
  }

  if (name === 'google') {
    response = { status: 'OK', results: [
      { geometry: { location: { lng: 12, lat: 45 } }, address_components: [
        { types: ['route'], long_name: 'Main' }, { types: ['locality'], long_name: 'Rome' }, { types: ['country'], long_name: 'Italy' }
      ], display_name: 'Main, Rome' },
      { geometry: { location: { lng: 30, lat: 45 } }, address_components: [] }
    ] };
    const result = await provider.fetch(opts);
    assert.deepEqual(calls[0], { url: opts.url, params: { address: 'Rome', bounds: '40,10,50,20', language: 'it', key: 'url-key' } });
    assert.equal(result.label, 'Google');
    assert.equal(result.icon, 'custom');
    assert.equal(result.results.length, 1);
    assert.deepEqual(plain(result.results[0].address), { name: 'Main', city: 'Rome', postcode: '', country: 'Italy', formatted: 'Main, Rome' });
    assert.equal(result.results[0].lon, 12);
    assert.equal(result.results[0].lat, 45);
    response = { status: 'ZERO_RESULTS' };
    assert.equal((await provider.fetch(opts)).results.length, 0);
    response = { status: 'REQUEST_DENIED' };
    await assert.rejects(provider.fetch(opts));
    const count = calls.length;
    await assert.rejects(provider.fetch(opts));
    assert.equal(calls.length, count);
    return;
  }

  const address = { addressLine: 'Main', postalCode: '00100', locality: 'Rome', adminDistrict: 'Lazio', countryRegion: 'Italy', formattedAddress: 'Main, Rome' };
  const addressKey = name === 'bing_places' ? 'Address' : 'address';
  response = { statusCode: 200, resourceSets: [{ resources: [
    { name: 'Inside', entityType: 'Road', point: { coordinates: [45, 12] }, [addressKey]: address },
    { name: 'Outside', point: { coordinates: [45, 30] } }
  ] }] };
  const result = await provider.fetch(opts);
  assert.deepEqual(calls[0], { url: opts.url, params: { query: 'Rome', userMapView: '40,10,50,20', key: 'url-key' } });
  assert.equal(result.provider, name);
  assert.equal(result.label, name === 'bing_places' ? 'Bing Places' : 'Bing Streets');
  assert.equal(result.icon, 'custom');
  assert.equal(result.results.length, 1);
  assert.deepEqual(plain(result.results[0].address), { road: 'Main', postcode: '00100', city: 'Rome', state: 'Lazio', country: 'Italy', formatted: 'Main, Rome' });
  assert.equal(result.results[0].name, 'Inside');
  assert.equal(result.results[0].lon, 12);
  assert.equal(result.results[0].lat, 45);
  assert.equal(result.results[0].bing.entityType, 'Road');
  response = { statusCode: 401 };
  assert.equal((await provider.fetch(opts)).results.length, 0);
  state.vendorkeys.bing = 'vendor-key';
  await provider.fetch(opts);
  assert.equal(calls.at(-1).params.key, undefined);
});

Then('all assigned {word}s decode and paint visible pixels', async function (type) {
  const extension = `.${type.toLowerCase()}`;
  const files = this.assignedFiles.filter(file => file.endsWith(extension));
  assert.ok(files.length > 0);
  for (const file of files) {
    const data = fs.readFileSync(path.join(staticDir, file)).toString('base64');
    const result = await this.page.evaluate(async ({ data, type }) => {
      const image = new Image();
      image.src = `data:image/${type === 'SVG' ? 'svg+xml' : 'png'};base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, 128, 128);
      const pixels = ctx.getImageData(0, 0, 128, 128).data;
      return { width: image.naturalWidth, height: image.naturalHeight, painted: pixels.some((value, i) => i % 4 === 3 && value > 0) };
    }, { data, type });
    assert.ok(result.width > 0 && result.height > 0 && result.painted, `${file}: ${JSON.stringify(result)}`);
  }
});

Then('each assigned font loads and changes the rendered text metrics', async function () {
  const files = this.assignedFiles.filter(file => file.endsWith('.woff2'));
  assert.equal(files.length, 8);
  for (const file of files) {
    const data = fs.readFileSync(path.join(staticDir, file)).toString('base64');
    const text = file.includes('-ext-') ? 'ĄąĘęŁłŃńŚśŹźŻż' : 'The quick brown fox 123';
    const metrics = await this.page.evaluate(async ({ data, text }) => {
      const face = new FontFace('TestFont', `url(data:font/woff2;base64,${data})`);
      await face.load();
      document.fonts.add(face);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.font = '32px monospace';
      const fallback = ctx.measureText(text).width;
      ctx.font = '32px TestFont, monospace';
      const actual = ctx.measureText(text).width;
      document.fonts.delete(face);
      return { status: face.status, fallback, actual };
    }, { data, text });
    assert.equal(metrics.status, 'loaded', file);
    assert.ok(Math.abs(metrics.actual - metrics.fallback) > 1, `${file}: ${JSON.stringify(metrics)}`);
  }
});

Then('the actual application stylesheet styles a sample interface', async function () {
  const css = read('app.css');
  await this.page.setContent(`<style>${css}</style><div class="content-wrapper"><button id="disabled" class="g3w-disabled">Disabled</button><span id="hidden" class="g3w-hide">Hidden</span></div><div class="skin-blue"><a id="link">Link</a><input id="check" type="checkbox"></div>`);
  const styles = await this.page.evaluate(() => {
    const style = id => getComputedStyle(document.getElementById(id));
    return {
      bodyMargin: getComputedStyle(document.body).margin,
      wrapperPosition: getComputedStyle(document.querySelector('.content-wrapper')).position,
      wrapperPointer: getComputedStyle(document.querySelector('.content-wrapper')).pointerEvents,
      disabledPointer: style('disabled').pointerEvents,
      disabledOpacity: style('disabled').opacity,
      hidden: style('hidden').display,
      link: style('link').color,
      accent: style('check').accentColor
    };
  });
  assert.deepEqual(styles, {
    bodyMargin: '0px', wrapperPosition: 'fixed', wrapperPointer: 'none',
    disabledPointer: 'none', disabledOpacity: '0.7', hidden: 'none',
    link: 'rgb(64, 145, 191)', accent: 'rgb(61, 145, 194)'
  });
});

Then('desktop search and the tools launcher stay clear of the header and sidebar', async function () {
  const css = read('app.css').replace(/^@import.*$/gm, '');
  const geocodingCss = read('map-controls', 'geocoding.js').match(/<style>([\s\S]*?)<\/style>/)[1];
  await this.page.setContent(`
    <style>${css}\n${geocodingCss}</style>
    <div id="app">
      <nav class="navbar" style="display:flex"><div class="navbar-brand-card has-geocoding"><a class="navbar-logo">Logo</a><hgroup class="project_title"><p class="h2">Demo</p><h1>Project</h1></hgroup></div></nav>
      <nav class="sidebar-controls has-geocoding"><div class="ol-control sidebar-controls-launcher"><button>Tools</button></div></nav>
      <aside class="main-sidebar"></aside>
      <div id="map"><div class="ol-overlaycontainer-stopevent" style="position:absolute;inset:0"><div class="ol-geocoder"><form><input type="search"><button value="search">Search</button></form></div></div><div class="g3w-map-controls rv"><div class="ol-control"><button>Zoom</button></div></div></div>
    </div>
  `);
  for (const height of [900, 550]) {
    await this.page.setViewportSize({ width: 1440, height });
    for (const sidebarWidth of [0, 350]) {
      await this.page.evaluate(width => {
        document.body.classList.toggle('sidebar-collapse', width === 0);
        document.body.style.setProperty('--mt', '46px');
        document.body.style.setProperty('--ml', `${width ? width + 10 : 0}px`);
      }, sidebarWidth);
      await this.page.waitForTimeout(350);
      const bounds = await this.page.evaluate(() => {
        const rect = selector => {
          const { top, bottom, left, right } = document.querySelector(selector).getBoundingClientRect();
          return { top, bottom, left, right };
        };
        return {
          header: rect('.navbar'),
          card: rect('.navbar-brand-card'),
          sidebar: rect('.main-sidebar'),
          control: rect('.sidebar-controls-launcher button'),
          geocoder: rect('.ol-geocoder'),
          search: rect('.ol-geocoder form'),
          zoom: rect('.g3w-map-controls button'),
        };
      });
      assert.ok(bounds.sidebar.top >= bounds.geocoder.bottom, JSON.stringify(bounds));
      assert.ok(bounds.control.top >= bounds.header.bottom, JSON.stringify(bounds));
      if (!sidebarWidth) assert.equal(bounds.control.left, bounds.header.left, JSON.stringify(bounds));
      if (sidebarWidth) {
        assert.equal(bounds.sidebar.left, bounds.header.left, JSON.stringify(bounds));
        assert.ok(bounds.control.left >= bounds.sidebar.right, JSON.stringify(bounds));
      }
      assert.ok(Math.abs(bounds.geocoder.top - bounds.card.bottom) <= 1, JSON.stringify(bounds));
      assert.ok(Math.abs(bounds.geocoder.left - bounds.card.left) <= 1, JSON.stringify(bounds));
      assert.ok(Math.abs(bounds.geocoder.right - bounds.card.right) <= 1, JSON.stringify(bounds));
      assert.ok(bounds.search.bottom < bounds.control.top, JSON.stringify(bounds));
      assert.ok(bounds.zoom.top >= bounds.header.bottom, JSON.stringify(bounds));
      await this.page.locator('.ol-geocoder input').click();
      assert.ok(await this.page.locator('.ol-geocoder input').evaluate(element => document.activeElement === element));
    }
  }
  await this.page.evaluate(() => document.body.classList.add('is-iframe'));
  assert.equal(await this.page.locator('.ol-geocoder').evaluate(element => getComputedStyle(element).position), 'static');
});

Then('the right content panel has space below the header', async function () {
  const css = read('app.css').replace(/^@import.*$/gm, '');
  await this.page.setContent(`
    <style>${css}</style>
    <nav class="navbar"></nav>
    <div id="g3w-content" class="g3w-content split-h" style="width: 500px; height: calc(100vh - 76px)">
      <div class="contents">Results</div>
    </div>
    <div id="map_footer">Map footer</div>
  `);
  await this.page.evaluate(() => {
    document.body.style.setProperty('--mt', '46px');
    document.body.style.setProperty('--content-right', '10px');
  });
  for (const width of [1000, 1440]) {
    for (const height of [550, 900]) {
      await this.page.setViewportSize({ width, height });
      const bounds = await this.page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
        return { navbar: rect('.navbar'), panel: rect('#g3w-content'), footer: rect('#map_footer') };
      });
      assert.ok(bounds.panel.top - bounds.navbar.bottom >= 10, JSON.stringify(bounds));
      assert.equal(bounds.panel.bottom, bounds.footer.top, JSON.stringify(bounds));
      assert.equal(bounds.panel.right, width - 10, JSON.stringify(bounds));
    }
  }
  await this.page.evaluate(() => {
    document.body.classList.add('is-iframe');
    document.body.style.setProperty('--content-right', '0px');
  });
  assert.equal(await this.page.locator('#g3w-content').evaluate(element => element.getBoundingClientRect().top), 0);
  assert.equal(await this.page.locator('#g3w-content').evaluate(element => element.getBoundingClientRect().right), 1440);
  await this.page.evaluate(() => document.body.classList.remove('is-iframe'));
  await this.page.setViewportSize({ width: 999, height: 900 });
  assert.equal(await this.page.locator('#g3w-content').evaluate(element => element.getBoundingClientRect().top), 50);
  assert.equal(await this.page.locator('#g3w-content').evaluate(element => element.getBoundingClientRect().right), 999);
});

Then('the sidebar and bottom controls leave the map footer unobstructed', async function () {
  const css = read('app.css').replace(/^@import.*$/gm, '');
  await this.page.setContent(`
    <style>${css}</style>
    <div id="app">
      <aside class="main-sidebar"><div style="height:2000px">Layers</div></aside>
      <div id="map"><div class="g3w-map-controls-left-bottom">
        <div class="ol-baselayer-control ol-control"><button>Base</button></div>
        <div class="ol-overviewmap ol-control"><button>Overview</button></div>
        <div class="ol-zoom-history ol-control"><button>History</button></div>
      </div></div>
      <div id="map_footer">Map footer</div>
    </div>
  `);
  for (const height of [550, 900]) {
    await this.page.setViewportSize({ width: 1440, height });
    let closedControls;
    for (const sidebarWidth of [0, 350]) {
      await this.page.evaluate(width => {
        document.body.classList.toggle('sidebar-collapse', width === 0);
        document.body.style.setProperty('--mt', '46px');
        document.body.style.setProperty('--ml', `${width ? width + 10 : 0}px`);
      }, sidebarWidth);
      await this.page.waitForTimeout(350);
      const bounds = await this.page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
        return {
          sidebar: rect('.main-sidebar'),
          footer: rect('#map_footer'),
          controls: [...document.querySelectorAll('.g3w-map-controls-left-bottom button')].map(button => button.getBoundingClientRect().toJSON()),
        };
      });
      assert.equal(bounds.footer.left, 0, JSON.stringify(bounds));
      assert.equal(bounds.footer.right, 1440, JSON.stringify(bounds));
      assert.equal(bounds.sidebar.bottom, bounds.footer.top, JSON.stringify(bounds));
      for (const [index, control] of bounds.controls.entries()) {
        assert.ok(control.left >= sidebarWidth + (sidebarWidth ? 10 : 0), JSON.stringify(bounds));
        assert.ok(control.bottom <= bounds.footer.top, JSON.stringify(bounds));
        if (closedControls) assert.ok(Math.abs(control.left - closedControls[index].left - 360) < 1, JSON.stringify(bounds));
      }
      if (!sidebarWidth) closedControls = bounds.controls;
    }
  }
  assert.ok(await this.page.locator('.main-sidebar').evaluate(element => element.scrollHeight > element.clientHeight));
});

Then('the desktop logo and project titles are clearly displayed', async function () {
  const css = read('app.css').replace(/^@import.*$/gm, '');
  const logo = fs.readFileSync(path.join(staticDir, 'images/g3wsuite_logo.png')).toString('base64');
  await this.page.setContent(`
    <style>${css}</style>
    <nav class="navbar" style="display:flex">
      <div class="navbar-brand-card">
        <a class="navbar-logo" href="#"><img alt="" src="data:image/png;base64,${logo}"></a>
        <hgroup class="project_title"><p class="h2">Demo 4.0</p><h1>Official demo Vers. 4.0</h1></hgroup>
      </div>
      <dialog class="mobile-navbar-dialog" open><nav><ul class="nav-links" style="display:flex;list-style:none;padding:0;margin:0">
        <li><a href="#">Maps</a></li><li><a href="#">Help</a></li><li><a href="#">Login</a></li>
      </ul></nav></dialog>
    </nav>
  `);
  for (const width of [1000, 1440]) {
    await this.page.setViewportSize({ width, height: 900 });
    const result = await this.page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      return {
        logo: rect('.navbar-logo img'), group: rect('.navbar-brand-card'),
        title: rect('.project_title .h2'), subtitle: rect('.project_title h1'),
        navigation: rect('.nav-links'),
        titleSize: parseFloat(getComputedStyle(document.querySelector('.project_title .h2')).fontSize),
        subtitleSize: parseFloat(getComputedStyle(document.querySelector('.project_title h1')).fontSize),
      };
    });
    assert.ok(result.logo.width >= 140, JSON.stringify(result));
    assert.ok(result.titleSize >= 18 && result.subtitleSize >= 16, JSON.stringify(result));
    assert.ok(result.title.bottom <= result.subtitle.top, JSON.stringify(result));
    assert.ok(result.title.top >= result.group.top && result.subtitle.bottom <= result.group.bottom, JSON.stringify(result));
    assert.ok(result.group.right <= result.navigation.left, JSON.stringify(result));
    assert.ok(result.navigation.right >= width - 12, JSON.stringify(result));
  }
  for (const skin of ['', 'skin-blue', 'skin-green', 'skin-red', 'skin-yellow', 'skin-purple', '#000000', '#ffffff']) {
    const result = await this.page.evaluate(skin => {
      document.body.className = skin;
      document.body.style.setProperty('--skin-color', skin.startsWith('#') ? skin : '');
      const cardStyle = getComputedStyle(document.querySelector('.navbar-brand-card'));
      return {
        titleColor: getComputedStyle(document.querySelector('.project_title .h2')).color,
        subtitleColor: getComputedStyle(document.querySelector('.project_title h1')).color,
        textShadows: [...document.querySelectorAll('.project_title > *')].map(element => getComputedStyle(element).textShadow),
        cardBorderTop: cardStyle.borderTopColor,
        cardBackgroundImage: cardStyle.backgroundImage,
      };
    }, skin);
    assert.match(result.cardBackgroundImage, /linear-gradient/, skin || 'default');
    assert.equal(result.titleColor, 'rgb(255, 255, 255)', skin || 'default');
    assert.equal(result.subtitleColor, 'rgba(255, 255, 255, 0.78)', skin || 'default');
    for (const shadow of result.textShadows) {
      assert.equal(shadow, 'none', skin || 'default');
    }
  }
});

Then('the static resource documentation identifies its upstream folder and available build commands', function () {
  const documentation = read('README.md');
  const link = documentation.match(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/);
  assert.ok(link, 'missing upstream link');
  assert.equal(link[1], '`g3w-admin/client/static/client`');
  assert.equal(link[2], 'https://github.com/g3w-suite/g3w-admin/tree/dev/g3w-admin/client/static/client');
  const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts;
  for (const command of ['build', 'dev']) {
    assert.ok(documentation.includes(`npm run ${command}`), `missing ${command} instructions`);
    assert.ok(scripts[command], `missing npm ${command} script`);
  }
  assert.match(documentation, /update\/test your local changes/i);
});
