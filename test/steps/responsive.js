const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Then } = require('@cucumber/cucumber');

Then('the application shell matches the {string} screen profile', async function (profile) {
  const profiles = {
    desktop: {
      viewport: [1440, 900], touchPoints: 0, coarse: false, fine: true,
      mobileUserAgent: false, mobile: false, compact: false,
    },
    'touch-laptop': {
      viewport: [1280, 800], touchPoints: 10, coarse: false, fine: true,
      mobileUserAgent: false, mobile: false, compact: false,
    },
    tablet: {
      viewport: [1024, 1366], touchPoints: 10, coarse: true, fine: false,
      mobileUserAgent: false, mobile: true, compact: false,
    },
    phone: {
      viewport: [390, 844], touchPoints: 5, coarse: true, fine: false,
      mobileUserAgent: true, mobile: true, compact: true,
    },
  };
  const expected = profiles[profile];
  assert.ok(expected, `Unknown screen profile: ${profile}`);

  await this.corePage.setViewportSize({ width: expected.viewport[0], height: expected.viewport[1] });
  const css = fs.readFileSync(path.resolve('src/static/app.css'), 'utf8')
    .replace(/^@import.*$/gm, '');
  await this.corePage.addStyleTag({ content: css });
  const result = await this.corePage.evaluate(async config => {
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => config.touchPoints });
    Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: { mobile: config.mobileUserAgent } });
    window.matchMedia = query => ({
      matches: '(pointer: coarse)' === query ? config.coarse : '(any-pointer: fine)' === query && config.fine,
      addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
    });

    g3w.state.ismobile = isMobile.any;
    document.body.className = g3w.state.ismobile ? 'is-mobile' : '';
    document.querySelector('#fixture').innerHTML = `
      <nav class="navbar">
        <button type="button" class="navbar-toggler" hidden>Menu</button>
        <hgroup class="project_title"><h1>Test project</h1></hgroup>
        <ul class="nav-links" style="display:flex; list-style:none; padding:0; margin:0">
          <li><a href="#account">Account</a></li>
          <li><a href="#help">Help</a></li>
        </ul>
      </nav>
      <aside class="main-sidebar">
        <ul id="g3w-menu" class="sidebar-menu" role="menu" tabindex="0">
          <li id="legend" class="sidebar-item"><a href="#legend"><span class="treeview-label">Legend</span></a></li>
          <li id="metadata" class="sidebar-item"><a href="#metadata"><span class="treeview-label">Metadata</span></a></li>
        </ul>
      </aside>
    `;

    const toggler = document.querySelector('.navbar-toggler');
    const sidebar = document.querySelector('.main-sidebar');
    const navLinks = document.querySelector('.nav-links');
    let pointerType;
    toggler.addEventListener('pointerdown', event => { pointerType = event.pointerType; });
    toggler.addEventListener('click', () => g3w.app.toggleSidebar());
    const initial = {
      buttonDisplay: getComputedStyle(toggler).display,
      menuItems: document.querySelectorAll('#g3w-menu > li').length,
      mobileClass: document.body.classList.contains('is-mobile'),
      sidebarWidth: sidebar.getBoundingClientRect().width,
    };

    toggler.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, pointerType: config.touchPoints ? 'touch' : 'mouse',
    }));
    toggler.click();
    await new Promise(resolve => setTimeout(resolve, 350));
    const openedOnce = {
      open: document.body.classList.contains('sidebar-open'),
      collapsed: document.body.classList.contains('sidebar-collapse'),
      sidebarWidth: sidebar.getBoundingClientRect().width,
      sidebarLeft: sidebar.getBoundingClientRect().left,
      menuDirection: getComputedStyle(navLinks).flexDirection,
    };

    return {
      viewport: [window.innerWidth, window.innerHeight],
      touchPoints: navigator.maxTouchPoints,
      mobile: g3w.state.ismobile,
      pointerType,
      initial,
      openedOnce,
    };
  }, expected);

  if (expected.compact) {
    await this.corePage.locator('.navbar-toggler').press('Enter');
  } else {
    await this.corePage.evaluate(() => document.querySelector('.navbar-toggler').click());
  }
  await this.corePage.waitForTimeout(350);
  result.openedTwice = await this.corePage.evaluate(() => ({
    open: document.body.classList.contains('sidebar-open'),
    collapsed: document.body.classList.contains('sidebar-collapse'),
    menuDirection: getComputedStyle(document.querySelector('.nav-links')).flexDirection,
  }));

  assert.deepEqual(result.viewport, expected.viewport);
  assert.equal(result.touchPoints, expected.touchPoints);
  assert.equal(result.mobile, expected.mobile);
  assert.equal(result.initial.mobileClass, expected.mobile);
  assert.equal(result.pointerType, expected.touchPoints ? 'touch' : 'mouse');
  assert.equal(result.initial.menuItems, 2);
  assert.equal(result.initial.buttonDisplay, expected.compact ? 'block' : 'none');
  assert.equal(result.openedOnce.open, expected.compact);
  assert.equal(result.openedOnce.collapsed, !expected.compact);
  assert.equal(result.openedOnce.menuDirection, expected.compact ? 'column' : 'row');
  if (expected.compact) {
    assert.equal(result.openedOnce.sidebarWidth, expected.viewport[0]);
    assert.equal(result.openedOnce.sidebarLeft, 0);
  } else {
    assert.equal(result.openedOnce.sidebarWidth, 0);
  }
  assert.equal(result.openedTwice.open, !expected.compact);
  assert.equal(result.openedTwice.collapsed, expected.compact);
  assert.equal(result.openedTwice.menuDirection, expected.compact ? 'row' : 'row');
});
