<!--
  @file Root application shell and primary navigation.
  @since v3.7
-->

<template>
  <div
    id         = "app"
    v-disabled = "ApplicationState.disabled"
  >

    <!-- NAVBAR TOP (MAIN MENU) -->
    <nav
      ref   = "navbar"
      class  = "navbar no-print"
      :class = "{ 'mobile-menu-open': mobileNavbarOpen }"
      style = "display: flex;justify-content: start; height: 50px;"
    >

      <div class = "navbar-brand-card" :class = "{ 'has-geocoding': geocodingAvailable }">
        <!-- LOGO -->
        <a
          v-if       = "logo_url"
          :href      = "initConfig.header_logo_link || urls.frontendurl || '#'"
          :target    = "initConfig.header_logo_link ? '_blank' : ''"
          class      = "navbar-logo"
          aria-label = "logo"
        >
          <img alt = "" :src = "logo_url" />
        </a>

        <hgroup class  = "project_title">
          <p class = "h2">{{ main_title }}</p>
          <h1>{{ project_title }}</h1>
        </hgroup>
      </div>

      <button type="button" class="navbar-toggler" hidden="" @click="toggleMobileNavbar">
        <i aria-hidden = "true" class = "fas fa-bars" ></i>
        <b style="margin-left: 8px;">MENU</b>
      </button>

      <!-- Share one navigation list between the desktop navbar and mobile modal. -->
      <dialog
        ref         = "mobileNavbarDialog"
        class       = "mobile-navbar-dialog"
        :open       = "!mobileViewport"
        :role       = "mobileViewport ? 'dialog' : 'none'"
        :aria-label = "mobileViewport ? $t('Menu') : undefined"
        @close      = "mobileNavbarOpen = false"
      >
        <nav :aria-label="$t('Menu')" @click="handleMobileMenuClick">
          <button
            v-if        = "mobileViewport"
            type        = "button"
            class       = "mobile-menu-close"
            :aria-label = "$t('close')"
            @click      = "closeMobileNavbar"
          ><i class="fas fa-times" aria-hidden="true"></i></button>

      <ul class = "nav-links" style = "display: flex; text-align: center;  white-space: nowrap; list-style: none; padding: 0; margin: 0;">

        <!-- CUSTOM LINKS -->
        <li
          :id     = "`g3w-nav-custom-links-${item.id}`"
          v-for  = "item in custom_links"
          :key   = "item.id"
          :style = "{ order: item.position }"
          :class = "`nav-${item.id}`"
        >
          <a
            :href          = "item.url || '#'"
            @click         = "onCustomItemClick($event, item)"
            :target        = "item.target"
            :title         = "item.i18n ? item.title : ('&nbsp;' + item.title + '&nbsp;')"
            data-placement = "bottom"
          >
            <i v-if     = "item.icon"  :class = "item.icon" aria-hidden="true"></i>
            <img v-if   = "item.img"   height = "20" :src  = "item.img" :title="item.img_title" :alt="item.img_title || ''" />
            <span v-if  = "item.i18n"  v-t    = "item.text || item.title || item.img_title" :hidden="item.text ? undefined : ''"></span>
            <span v-if  = "!item.i18n" v-html = "item.text || item.title || item.img_title" :hidden="item.text ? undefined : ''"></span>
          </a>
        </li>

        <!-- ACCOUNT -->
        <li
          id    = "g3w-nav-account"
          class = "nav-user dropdown"
        >
          <a
            href        = "#"
            class       = "dropdown-toggle"
            data-toggle = "dropdown"
          >
            <i class = "fas fa-user" aria-hidden="true"></i>
            <span v-if = "user">{{ user.username }}</span>
            <span v-else>{{ $t('sign_in') }}</span>
            <i class="triangle"></i>
          </a>

          <ul class = "dropdown-menu">
            <!-- USER NAME -->
            <li v-if = "user" class = "user-header">
              👋
              <span v-if="!user.first_name && !user.last_name">{{ user.username }}</span>
              <span v-else>{{ user.first_name }} {{ user.last_name }}</span>
            </li>

            <li class = "user-footer">
              
              <!-- LOGIN URL -->
              <a
                v-if         = "!user"
                href         = "#"
                :src         = "login_url"
                :data-toggle = "has_iframe_login ? 'modal'        : undefined"
                :data-target = "has_iframe_login ? '#modal-login' : undefined"
                class        = "nav-login btn btn-default btn-flat skin-color"
              >
                <b>{{ $t('sign_in') }}</b><i class = "fas fa-sign-in-alt" aria-hidden = "true"></i>
              </a>

              <!-- ADMIN URL -->
              <a
                v-if  = "user && user.admin_url"
                :href = "user.admin_url"
                class = "nav-admin btn btn-default btn-flat skin-color"
              >
                <b>Admin</b><i class="fas fa-cog" aria-hidden = "true"></i>
              </a>

              <!-- HOME URL -->
              <a
                v-if  = "urls.frontendurl"
                :href = "urls.frontendurl"
                class = "nav-home btn btn-default btn-flat skin-color"
              >
                <b>{{ $t('homepage') }}</b><i class="fas fa-home" aria-hidden = "true"></i>
              </a>

               <!-- LOGOUT URL -->
              <a
                v-if                = "user && user.logout_url"
                href                = "#"
                @click.prevent.stop = "logout(user.logout_url)"
                class               = "nav-logout btn btn-default btn-flat skin-color"
              >
                <b>{{ $t('Logout') }}</b><i class = "fas fa-sign-out-alt" aria-hidden = "true"></i>
              </a>

              <!-- SHARE URL -->
              <a
                href   = "#"
                @click = "showEmbedModal"
                class  = "nav-embedmap btn btn-default btn-flat skin-color"
              >
                <b>{{ $t('Embed map') }}</b><i class = "fa fa-share-alt" aria-hidden = "true"></i>
              </a>

              <!-- MAP SETTINGS -->
              <a
                href         = "#"
                @click.prevent = "showAccessibility"
                class        = "nav-map-settings btn btn-default btn-flat skin-color"
              >
                <b>{{ $t('Accessibility') }}</b><i class = "fas fa-universal-access" aria-hidden = "true"></i>
              </a>

              <!-- CHANGE MAP -->
              <a
                v-if   = "has_related_maps"
                href   = "#"
                @click = "openChangeMapMenu"
                class  = "nav-changemap btn btn-default btn-flat"
              >
                <b>{{ $t('changemap') }}</b><i class = "fas fa-map-marked-alt" aria-hidden = "true"></i>
              </a>

              <!-- ADD LAYER -->
              <a
                href   = "#"
                @click = "showaddLayerModal"
                class  = "nav-addlayer btn btn-default btn-flat"
              >
                <b>{{ $t('Add Layer') }}</b><i class="fas fa-cloud-download-alt" aria-hidden = "true"></i>
              </a>

            </li>
          </ul>
        </li>

        <!-- LANGUAGE SWITCHER -->
        <li 
          id    = "g3w-nav-language"
          v-if  = "languages" 
          class ="nav-lang"
        >
          <button type = "button" commandfor = "nav-lang-dialog" command = "show-modal" style = "display: flex; gap:5px; align-items: center;">
            <img :src = "urls.staticurl +'img/flags/' + language.toLowerCase() + '.png'" width = "24" height = "16" alt = "" />
            <span class="nav-lang-label">{{ languages.find(l => l[0] === language).at(1) }}</span>
          </button>
          <dialog 
            id     = "nav-lang-dialog" 
            @click = "$event.target === $event.target.closest('dialog') && $event.target.closest('dialog').close()"
          >
            <form method = "dialog" style = " display: grid;grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 10px; user-select: none;">
              <label
                v-for     = "lang in languages"
                :key      = "lang[0]"
                style     = "cursor:pointer; text-align: left;"
              >
                <input 
                  type    = "radio" 
                  :value  = "lang[0]" 
                  v-model = "language" 
                  @click  = "$event.target.closest('dialog').close()" 
                  style   = "pointer-events:none;"
                >
                <img 
                  :src   = "urls.staticurl +'img/flags/' + lang[0].toLowerCase() + '.png'" 
                  width  = "24" 
                  height = "16" 
                  :alt   = "lang[0].toLowerCase()" />
                <span style = "margin-left: 5px;">{{ lang[1] }}</span> 
              </label>
            </form>
          </dialog>
        </li>

      </ul>
        </nav>
      </dialog>

    </nav>

    <nav class="sidebar-controls no-print" :class="{ 'has-geocoding': initConfig.mapcontrols && initConfig.mapcontrols.geocoding, 'has-right-panel': has_panel }" :aria-label="$t('Tools')" v-disabled="disabled">
      <div v-if="!mobileViewport" class="ol-control sidebar-controls-launcher">
        <button type="button" popovertarget="sidebar-control-menu" :aria-label="$t('tools')">
          <i class="fas fa-toolbox" aria-hidden="true"></i>
        </button>
      </div>
      <div
        id="sidebar-control-menu"
        ref="sidebarControlMenu"
        class="sidebar-control-list"
        :popover="mobileViewport ? null : 'auto'"
      >
        <div
          v-for="item in sidebarControls"
          :key="item.id"
          class="sidebar-control-item"
        >
          <button
            type="button"
            :class="{ 'g3w-ol-toggled': item.open || (ApplicationState.sidebar.open && activeSidebarId === item.id) }"
            :aria-label="$t(item.title)"
            :aria-pressed="item.open || (ApplicationState.sidebar.open && activeSidebarId === item.id) ? 'true' : 'false'"
            :disabled="item.disabled || disabled || (panels.length > 0 && activeSidebarId !== item.id)"
            :data-i18n-title="item.title"
            data-placement="right"
            @click="activateSidebarControl(item.id)"
          >
            <i :class="item.icon" :style="{ color: item.iconColor }" aria-hidden="true"></i>
            <span v-if="!mobileViewport">{{ $t(item.title) }}</span>
          </button>
        </div>
      </div>
      <div :class="{ 'sidebar-plugin-loading': true, 'g3w-hide': 0 === ApplicationState.plugins.length }" role="status" aria-label="Loading plugins" data-i18n-title="Loading plugins" data-placement="right">
        <i class="fas fa-plug plugin-loading-icon" aria-hidden="true"></i>
      </div>
    </nav>

    <!-- SIDEBAR MENU -->
    <aside :class = "{ 'main-sidebar no-print': true, 'g3w-disabled': disabled }" :data-active-item="activeSidebarId">
      <div v-if="!panels.length" class="sidebar-section-actions">
        <h4 v-if="sidebarTitle" class="sidebar-control-title">{{ $t(sidebarTitle) }}</h4>
        <!-- Hide the sidebar without deactivating its selected control. -->
        <button
          v-if        = "mobileViewport"
          type        = "button"
          class       = "btn btn-outline sidebar-hide-button"
          :aria-label = "$t('Hide side panel')"
          :data-i18n-title = "'Hide side panel'"
          :disabled   = "disabled"
          @click      = "hideMobileSidebar"
        ><i class="fas fa-chevron-left" aria-hidden="true"></i></button>
        <button
          type="button"
          class="btn btn-outline sidebar-close-button"
          :aria-label="$t(ApplicationState.sidebar.tooltip_close || 'close')"
          :data-i18n-title="ApplicationState.sidebar.tooltip_close || 'close'"
          :disabled="disabled"
          @click="closeSidebar"
        ><i class="far fa-caret-square-left" aria-hidden="true"></i></button>
      </div>
      <!-- SIDEBAR CONTENT -->
      <div
        :hidden = "panels.length <= 0"
        class   = "sidebar-panel"
      >
        <div class="sidebar-panel-heading">
          <h4
            v-if  = "sidebarTitle"
            class = "sidebar-control-title"
          >{{ $t(sidebarTitle) }}</h4>

          <button
            v-if           = "panels.length > 1"
            type           = "button"
            @click         = "closePanel"
            :aria-label    = "$t('back')"
            :data-i18n-title = "'back'"
            :disabled      = "disabled || false === ApplicationState.sidebar.btn_close"
            data-placement = "left"
            class          = "btn btn-outline"
            style          = "margin-left: auto; margin-right: 1ch;"
          >
            <i 
              aria-hidden = "true"
              class       = "fas fa-chevron-left"
              :style = "{ opacity: ApplicationState.sidebar.btn_close ? '1' : '0.7', cursor: ApplicationState.sidebar.btn_close ? 'pointer' : 'not-allowed' }"
            ></i>
          </button>
          <button
            v-if           = "mobileViewport"
            type             = "button"
            class            = "btn btn-outline sidebar-hide-button"
            :aria-label      = "$t('Hide side panel')"
            :data-i18n-title = "'Hide side panel'"
            :disabled        = "disabled"
            @click           = "hideMobileSidebar"
          ><i class="fas fa-chevron-left" aria-hidden="true"></i></button>
          <button
            type="button"
            class="btn btn-outline sidebar-close-button"
            :aria-label="$t(ApplicationState.sidebar.tooltip_close || 'close')"
            :data-i18n-title="ApplicationState.sidebar.tooltip_close || 'close'"
            :disabled="disabled || false === ApplicationState.sidebar.btn_close"
            @click="closeSidebar"
          ><i class="far fa-caret-square-left" aria-hidden="true"></i></button>
        </div>

        <div
          id    = "sidebar-panel-placeholder"
          class = "sidebar-panel-placeholder"
        ></div>
      </div>

      <ul
        id                     = "g3w-menu"
        :hidden                = "!showmainpanel"
        class                  = "sidebar-menu"
        @click                 = "toggleSidebarItem"
        :class                 = "{ 'has-panel': panels.length > 0 }"
        @keydown.enter.capture = "rememberSidebarItem"
        role                   = "menu"
        tabindex               = "0"
      >

      <li id = "legend" class = "sidebar-item">
        <a
          href             = "#"
          @click.prevent   = "showLegendPanel"
          :data-i18n-title = "ApplicationState.sidebar.open ? '' : 'legend'"
          data-placement   = "right"
        >
          <i aria-hidden="true" class = "fas fa-list-alt" style = "color: #fff;"></i>
          <span class = "treeview-label">{{ $t('legend') }}</span>
        </a>
      </li>

      <li id = "metadata" class = "sidebar-item">
        <a
          href             = "#"
          data-toggle      = "modal"
          data-target      = "#modal-metadata"
          :data-i18n-title = "ApplicationState.sidebar.open ? '' : 'Metadata'"
          data-placement   = "right"
        >
          <i aria-hidden="true" class = "fas fa-file-code" style = "color: #fff;"></i>
          <span class = "treeview-label">{{ $t('Metadata') }}</span>
        </a>
      </li>

      <li id="catalog" :class="{ 'sidebar-item': true, 'selected': activeSidebarId === 'catalog' }">
        <a
          href             = "#"
          @click.prevent   = "showSidebar"
          :data-i18n-title = "ApplicationState.sidebar.open ? '' : 'Layers'"
          data-placement   = "right"
        >
          <i aria-hidden="true" class="far fa-map" style="color: rgb(1, 154, 76);"></i>
          <span class="treeview-label"> {{ $t('Layers') }}</span>
        </a>

        <!-- LAYER TREES -->
        <ul class = "tree-root">
          <catalog-tree
            v-for                      = "tree in ApplicationState.project.state.layerstree"
            :key                       = "tree.id"
            :layerstree                = "tree"
            :root                      = "true"
            :legendplace               = "ApplicationState.project.state.legend_position || 'tab'"
            :parent_mutually_exclusive = "false"
          />
        </ul>

        <!-- EXTERNAL LAYERS -->
        <ul
          v-if  = "ApplicationState.catalog.external.wms.length || ApplicationState.catalog.external.tms.length || ApplicationState.catalog.external.vector.length"
          class = "tree-root"
        >
          <li
            class               = "tree-item group"
            @click.stop         = "expandCollapseExternaLayers"
            @keydown.enter.stop = "expandCollapseExternaLayers"
            tabindex            = "0"
            role                = "button"
          >
            <button
              type        = "button"
              class       = "tree-toggler"
            >
              <i aria-hidden = "true" :class = "externalayers.collapsed ? 'fas fa-caret-right' : 'fas fa-caret-down'"></i>
              <span hidden>{{ $t('Enlarge / Reduce') }}</span>
            </button>
            <input
              type        = "checkbox"
              @click.stop = "toggleExternalLayers"
              v-model     = "externalayers.checked"
              role        = "button"
              aria-label  = "Show/Hide"
            />
            <span class="tree-node-title">{{ $t('EXTERNAL LAYERS') }}</span>
            <button
              type        = "button"
              @click.stop = "removeExternalLayers"
              title       = "Remove"
            >
              <i aria-hidden = "true" class = "fas fa-trash" style = "color: red;"></i>
            </button>
            <ul class="group">
              <catalog-tree
                v-show          = "!externalayers.collapsed"
                v-for           = "wms in ApplicationState.catalog.external.wms"
                :key            = "wms.id"
                :externallayers = "ApplicationState.catalog.external.wms"
                :layerstree     = "wms"
                @layerchecked   = "updateExternalLayersChecked"
              />
              <!-- @since 4.1.0 add tms layers -->
              <catalog-tree
                v-show          = "!externalayers.collapsed"
                v-for           = "tms in ApplicationState.catalog.external.tms"
                :key            = "tms.id"
                :externallayers = "ApplicationState.catalog.external.tms"
                :layerstree     = "tms"
                @layerchecked   = "updateExternalLayersChecked"
              />
              <catalog-tree
                v-show          = "!externalayers.collapsed"
                v-for           = "vector in ApplicationState.catalog.external.vector"
                :key            = "vector.id"
                :externallayers = "ApplicationState.catalog.external.vector"
                @layerchecked   = "updateExternalLayersChecked"
                :layerstree     = "vector"
              />
            </ul>
          </li>
        </ul>
      </li>

      <li
        v-if   = "has_related_maps && ApplicationState.sidebar.open"
        class  = "sidebar-footer"
        style  = "
          position: sticky;
          bottom: 0;
          background-color: var(--bgcolor);
          display: flex;
          text-align: center;
          color: #fff;
          border-top: 2px solid var(--skin-color);
          justify-content: space-around;
        "
      >
        <a
          href        = "#"
          @click.stop = "showaddLayerModal"
          style       = "border:none;"
        >
          <i class = "fas fa-layer-group" aria-hidden = "true"></i> <b>{{ $t('Add Layer') }}</b>
        </a>
        <a
          v-if        = "has_related_maps && !ApplicationState.iframe"
          href        = "#"
          @click.stop = "openChangeMapMenu"
          style       = "border:none;"
        >
          <i class = "fas fa-sync-alt" aria-hidden = "true"></i> <b>{{ $t('changemap') }}</b>
        </a>
      </li>

    </ul>

      <!-- TOGGLE BUTTON (sidebar menu) -->
      <a
        href           = "#"
        class          = "sidebar-aside-toggle"
        @click.prevent = "toggleSidebar"
        role           = "button"
        title          = "Sidebar menu"
        data-placement = "right"
      ></a>

    </aside>

    <!-- MAIN (content) -->
    <div v-if = "state.content.loading && 0 === state.contentsdata.length" class = "bar-loader" style = "border: 0; position: absolute; z-index: 1;"></div>
    
    <div id = "map" class = "g3w-map" @drop.prevent = "onDrop" @dragenter.prevent = "onDragEnter" @dragleave.prevent = "onDragLeave" @dragover.prevent>

      <div class = "drop-area" :hidden = "!dropAreaVisible">
        <div class="drop-area-panel" role="status" aria-live="polite">
          <i aria-hidden="true" class="fas fa-cloud-upload-alt"></i>
          <strong>{{ $t('Add your file here') }}</strong>
          <small v-if = "dropFileName" class = "drop-area-filename">{{ dropFileName }}</small>
          <small v-else class = "drop-area-formats">{{ dropSupportedFormats }}</small>
        </div>
      </div>

      <div id = "aria-live" role="status" aria-live="polite">
        <!-- OFFLINE -->
        <div :class = "{ 'g3w-hide': ApplicationState.online }" style = "color: #999">
          <i class = "fas fa-wifi" aria-hidden = "true"></i>
          <b style = "font-size: 0.4em">offline</b>
        </div>
        <!-- DOWNLOAD -->
        <div :class = "{ 'skin-color': true, 'g3w-hide': !ApplicationState.download }">
          <div class = "bar-loader" style = "border: 0" aria-label="downloading"></div>
          <i style = "padding:3px" class = "fas fa-download" aria-hidden = "true"></i>
          <b style = "font-size: 0.35em">download</b>
        </div>
        <!-- PLUGINS -->
        <div class="plugin-loading-indicator" :class = "{ 'g3w-hide': 0 === ApplicationState.plugins.length }" style = "color: #994b10">
          <div class = "bar-loader" style = "border: 0" aria-label="loading plugins"></div>
          <i class = "fas fa-cogs" aria-hidden = "true"></i>
          <b style = "font-size: 0.4em">plugins</b>
        </div>
      </div>

      <!-- COMMON MAP CONTROLS (zoom, querybypolygon, geoscreeenshot, ...) -->
      <div
        ref   = "g3w-map-controls"
        class = "g3w-map-controls rv"
        style = "display: flex"
      ></div>

      <!-- FIXME: add description -->
      <div
        v-if   = "ApplicationState.map_info"
        ref    = "g3w-map-info"
        id     = "g3w-map-info"
        :style = "ApplicationState.map_style"
      >
        {{ApplicationState.map_info}}
      </div>

      <!-- DIV that will contain marker on map -->
      <div style = "display: none;"><div id = "marker"></div></div>

      <!-- @since 3.8.0   -->
      <div class = "g3w-map-controls-left-bottom"></div>

    </div>

    <!-- Footer (bottom part) where scale and other component can be set -->
    <div id = "map_footer">

      <!-- MAP CREDITS -->
      <a
        href   = "https://g3wsuite.it/"
        style  = "margin-left: 5px; align-self: center;"
        target = "_blank"
        :title = "version"
      >
        <img
          height = "15"
          src    = "/static/client/images/g3wsuite_logo.png"
          alt    = ""
        />
        <span hidden>{{ version }}</span>
      </a>

      <div id="attribution-control"></div>

      <div style="margin-right: auto;"></div>

      <!-- MOUSE POSITION -->
      <div
        v-show = "mouse.visible"
        id     = "mouse-position-control"
      ></div>

      <!-- SWITCH COORDINATES  -->
      <button
        v-if           = "mouse.visible && mouse.switch_icon && !isMobile()"
        type           = "button"
        class          = "btn"
        :title         = "mouse.tooltip"
        data-placement = "top"
        @click.stop    = "switchMapsCoordinateTo4326"
        style          = "border-radius: 0;"
      >
        <i aria-hidden="true" class = "fas fa-mouse"></i>
        <span hidden>{{ $t(mouse.tooltip) }}</span>
      </button>

      <button
        type           = "button"
        class          = "btn"
        title          = "Copy share URL"
        data-placement = "top"
        @click.stop    = "showEmbedModal"
        style          = "border-radius: 0;"
      >
        <i aria-hidden="true" class = "fa fa-share-alt"></i>
        <span hidden>{{ $t('Copy share URL') }}</span>
      </button>

      <!-- SCALE CONTROL -->
      <div id = "scale-control"></div>

      <div
        v-if = "showmapunits"
        id   = "scale-line-units"
      >
        <select
          style   = "padding: 5px 2px; font-weight: bold; border:0; cursor: pointer"
          v-model = "ApplicationState.map_unit"
        >
          <option
            v-for     = "unit in state.mapunits"
            :value    = "unit"
            v-t       = "`scaleline_units.${unit}`"
            :selected = "ApplicationState.map_unit === unit"
            style     = "font-weight: bold"
          ></option>
        </select>

      </div>

    </div>

    <div
      id         = "g3w-content"
      :class     = "[`split-${state.split}`, { 'full-size': contentFullSize }]"
      class      = "g3w-content"
      :style     = "styles.content"
      v-disabled = "state.content.disabled"
      hidden
    >
      <div
        v-show          = "has_panel"
        id              = "content-resizer"
        @mousedown.stop = "onResize"
        :class          = "`split-${state.split}`"
      ></div>
      <nav
        v-if       = "breadcrumb.length > 1"
        class      = "content_breadcrumb"
        aria-label = "breadcrumb"
      >
        <ul>
          <li v-for = "(crumb, index) in breadcrumb" :key = "crumb">
            <button
              type          = "button"
              :aria-current = "index === breadcrumb.length - 1 ? 'page' : undefined"
              @click.stop   = "popContent(breadcrumb.length - index -1)"
            >{{ $t(crumb || '') }}</button>
          </li>
        </ul>
      </nav>
      <div
        v-if  = "(showtitle && contentTitle) || previousTitle || state.content.closable"
        class = "close-panel-block"
      >
        <button
          v-if        = "previousTitle"
          type        = "button"
          @click.stop = "popContent(1)"
          class       = "action-button action-button-back"
          style       = "font-size: 0.8em;"
        >
          <i aria-hidden = "true" class = "fas fa-chevron-circle-left"></i>
          <b>{{ $t('back') }}</b>
        </button>
        <div
          v-if   = "!previousTitle && showtitle && contentTitle"
          class  = "panel-title"
        >
          <b>{{ [(contentTitle.text ? contentTitle.title || '' : $t(contentTitle.title || '')), $t(contentTitle.post_title || '')].filter(Boolean).join(' ') }}</b>
        </div>
        <div
          class = "g3-content-header-action-tools"
        >
          <!-- Reopen the active tool's options without closing its content. -->
          <button
            v-if        = "mobileViewport && has_panel"
            type        = "button"
            class       = "btn btn-default mobile-show-sidebar"
            :aria-label = "$t('Show options')"
            :data-i18n-title = "'Show options'"
            @click      = "showSidebar"
          >
            <i class="fas fa-list" aria-hidden="true"></i>
            <span>{{ $t('Show options') }}</span>
          </button>
          <component v-for = "tool in state.content.headertools" :is = "tool"/>
          <button
            v-if           = "undefined !== state.split"
            type           = "button"
            :class         = "$fa(`resize-${state.split}`)"
            title          = "Enlarge / Reduce"
            data-placement = "bottom"
            class          = "action-button action-button-resize skin-color-dark"
            :aria-label    = "$t('Enlarge / Reduce')"
            @click         = "resizeFull"
          ></button>
          <button
            type             = "button"
            :style           = "{ transform: 'h' === state.split ? 'rotate(134deg)' : 'rotate(44deg)'}"
            :data-i18n-title = "'h' === state.split ? 'Dock to Bottom' : 'Dock to Right'"
            :aria-label     = "$t('h' === state.split ? 'Dock to Bottom' : 'Dock to Right')"
            data-placement   = "bottom"
            class            = "action-button action-button-dock skin-color-dark fa fa-external-link-alt"
            @click           = "splitContent"
          ></button>
          <button
            v-if           = "state.content.closable"
            type           = "button"
            @click         = "closeContent"
            title          = "close"
            :aria-label    = "$t('close')"
            data-placement = "bottom"
            class          = "action-button action-button-close skin-color-dark fas fa-times"
          ></button>
        </div>
      </div>
      <div v-if = "state.content.loading" class = "bar-loader" style = "border: 0"></div>
    </div>

    <!-- BACKOMP: for v4.1.x -->
    <div class = "content-wrapper"></div>


    <context-menu />

    <dialog
      v-if = "ApplicationState.project.state.layerstree[0].nodes.length"
      ref = "mapThemesDialog"
      class = "map-themes-dialog"
      aria-labelledby = "map-themes-title"
      data-tool-dialog
    >
      <header class = "map-themes-header">
        <i class = "far fa-eye" aria-hidden = "true"></i>
        <h2 id = "map-themes-title">{{ $t('THEME') }}</h2>
        <button
          type = "button"
          class = "dialog-close-button"
          :aria-label = "$t('close')"
          :data-i18n-title = "'close'"
          @click = "$refs.mapThemesDialog.close()"
        ><i class = "fas fa-times" aria-hidden = "true"></i></button>
      </header>
      <ul id = "g3w-themes">
        <li
          v-if = "(ApplicationState.project.state.map_themes.project || []).length > 0"
          id = "g3w-themes-project"
        >
          <ul>
            <li v-if = "is_staff">
              <h3 class = "project_map_theme">{{ $t('Project Themes') }}</h3>
            </li>
            <li class = "map-theme-list">
              <div
                v-for = "(map_theme, i) in ApplicationState.project.state.map_themes.project"
                :key = "map_theme.theme"
                class = "map-theme-row"
                :class = "{ 'is-selected': active_theme.theme === map_theme.theme }"
              >
                <label class = "map-theme-choice" :for = "`g3w-map_theme-${i}`">
                  <input type = "radio" name = "map-theme" :id = "`g3w-map_theme-${i}`" :value = "map_theme.theme" v-model = "active_theme.theme" />
                  <span>{{ map_theme.theme }}</span>
                </label>
              </div>
            </li>
          </ul>
        </li>
        <li v-if = "ApplicationState.logged" id = "g3w-themes-user">
          <ul>
            <li>
              <div class = "user_map_theme">
                <h3>{{ $t('User Themes') }}</h3>
                <button
                  type = "button"
                  :aria-label = "$t('add')"
                  :data-i18n-title = "'add'"
                  @click = "theme_dialog_open = !theme_dialog_open"
                  class = "map-theme-add"
                ><i aria-hidden = "true" class = "fas fa-plus"></i></button>
              </div>
            </li>
            <li class = "map-theme-list">
              <div
                v-for = "(map_theme, i) in ApplicationState.project.state.map_themes.custom"
                :key = "map_theme.theme"
                class = "map-theme-row"
                :class = "{ 'is-selected': active_theme.theme === map_theme.theme }"
              >
                <label class = "map-theme-choice" :for = "`g3w-map_theme-${i}-user`">
                  <input
                    type = "radio"
                    name = "map-theme"
                    :id = "`g3w-map_theme-${i}-user`"
                    :value = "map_theme.theme"
                    v-model = "active_theme.theme"
                  />
                  <span>{{ map_theme.theme }}</span>
                </label>
                <div class = "map-theme-actions">
                  <button
                    type = "button"
                    @click.stop = "updateTheme(map_theme.theme)"
                    class = "map-theme-action"
                    :aria-label = "$t('update') + ': ' + map_theme.theme"
                    :data-i18n-title = "'update'"
                    data-placement = "top"
                    :disabled = "active_theme.theme !== map_theme.theme"
                  ><i aria-hidden = "true" class = "far fa-save"></i></button>
                  <button
                    type = "button"
                    @click.stop = "deleteTheme(map_theme.theme)"
                    class = "map-theme-action map-theme-delete"
                    :aria-label = "$t('delete') + ': ' + map_theme.theme"
                    :data-i18n-title = "'delete'"
                    data-placement = "top"
                  ><i aria-hidden = "true" class = "far fa-trash-alt"></i></button>
                </div>
              </div>
            </li>
          </ul>
        </li>
      </ul>
    </dialog>

    <dialog
      ref = "bookmarksDialog"
      class = "map-themes-dialog bookmarks-dialog"
      aria-labelledby = "bookmarks-title"
      data-tool-dialog
      @close = "onBookmarksDialogClose"
    >
      <header class = "map-themes-header">
        <i class = "far fa-bookmark" aria-hidden = "true"></i>
        <h2 id = "bookmarks-title">{{ $t('Bookmarks') }}</h2>
        <button
          type = "button"
          class = "dialog-close-button"
          :aria-label = "$t('close')"
          :data-i18n-title = "'close'"
          @click = "$refs.bookmarksDialog.close()"
        ><i class = "fas fa-times" aria-hidden = "true"></i></button>
      </header>
      <div ref = "bookmarksContent"></div>
    </dialog>

    <dialog
      ref = "searchDialog"
      class = "map-themes-dialog search-dialog"
      aria-labelledby = "search-title"
      data-tool-dialog
      @close = "onSearchDialogClose"
    >
      <header class = "map-themes-header">
        <i class = "fas fa-search" aria-hidden = "true"></i>
        <h2 id = "search-title">{{ $t(ApplicationState.project.state.search_title || 'search') }}</h2>
        <button
          type = "button"
          class = "dialog-close-button"
          :aria-label = "$t('close')"
          :data-i18n-title = "'close'"
          @click = "$refs.searchDialog.close()"
        ><i class = "fas fa-times" aria-hidden = "true"></i></button>
      </header>
      <div ref = "searchContent"></div>
    </dialog>

    <!-- ADD NEW MAP THEME (FORM) -->
    <dialog ref = "add_map_theme" data-tool-dialog :aria-label = "$t('Name of new map theme')" @beforetoggle = "onBeforetoggleThemeDialog" @close = "onAddThemeClose">
      <div style="display: flex; justify-content: end; padding-top: 5px;">
        <button
          type        = "button"
          :aria-label = "$t('close')"
          @click.stop = "theme_dialog_open = false"
          class       = "dialog-close-button"
        ><i class = "fas fa-times" aria-hidden = "true"></i></button>
      </div>
      <form @submit.prevent = "saveTheme">
        <label for = "add-theme">{{ $t('Name of new map theme') }} *</label>
        <input id = "add-theme" type = "text" required class = "form-control" ref = "add_map_theme_input" v-model = "custom_theme_input" />
        <p v-if="custom_theme_invalid" class="g3w-long-text error-input-message" style = "margin: 0">{{ $t('Invalid or exiting name') }}</p>
        <button type = "submit" class = "btn btn-block btn-success" style = "margin-top: 20px;">{{ $t('add') }}</button>
      </form>
    </dialog>

    <!-- COOKIE BANNER -->
    <div v-if = "!state.cookie_accepted" class = "cookie-banner">
      <div>{{ $t('This website uses cookies to ensure you get the best experience on our website.') }}</div>
      <button class = "cookie-button" @click = "acceptCookie">{{ $t('Got It!') }}</button>
    </div>

    <!-- MODAL (FULL SCREEN) -->
    <div
      class           = "modal fade modal-fullscreen"
      id              = "modal-fullscreen"
      tabindex        = "-1"
      role            = "dialog"
      data-backdrop   = "static"
      data-keyboard   = "false"
      aria-labelledby = "modal-fullscreen"
      aria-hidden     = "true"
    ></div>

    <modal-login v-if = "!user && has_iframe_login" />
    <modal-addlayer />
    <modal-changemap />
    <modal-metadata />
    <modal-accessibility />
  </div>
</template>

<script>
import ApplicationState        from 'g3w-state';
import GUI                     from 'g3w-app';

import { getUniqueDomId }      from 'utils/getUniqueDomId';
import { sameOrigin }          from 'utils/sameOrigin';
import { waitFor }             from 'utils/waitFor';
import { XHR }                 from 'utils/XHR';
import { getCatalogLayerById } from 'utils/getCatalogLayerById';

import ContextMenu             from 'components/ContextMenu.vue';
import ModalLogin              from 'components/ModalLogin.vue';
import ModalAddlayer           from 'components/ModalAddLayer.vue';
import ModalChangemap          from 'components/ModalChangeMap.vue';
import ModalMetadata           from 'components/ModalMetadata.vue';
import ModalAccessibility      from 'components/ModalAccessibility.vue';
import CatalogTree             from 'components/CatalogTree.vue';
import { gettext as _ }        from 'g3w-i18n';

// Keep this list in sync with the accept attribute of #addcustomlayer.
const SUPPORTED_EXTERNAL_EXTENSIONS = new Set([
  'zip', 'geojson', 'json', 'kml', 'kmz', 'gpx', 'gml', 'csv',
]);

export default {

  /** @since 3.8.6 */
  name: 'app',

  data() {
    return {
      state:                 ApplicationState,
      GUI,
      ApplicationState,
      mobileNavbarOpen:      false,
      mobileViewport:        window.innerWidth < 768,
      geocodingAvailable:    false,
      language:              null,
      selected_sidebar:      'catalog',
      custom_links:          (window.initConfig.header_custom_links || []).concat(ApplicationState.navbaritems).filter(Boolean).map(l => Object.assign(l, { id: l.id || getUniqueDomId() })),
      mouse: {
        visible:     true,
        switch_icon: false,
        epsg_4326:   false,
        tooltip:     null,
      },
      externalayers:    {
        checked:   false,
        collapsed: false,
      },
      dropAreaVisible: false,
      dropDepth:       0,
      dropFileName:    '',
      // user themes
      active_theme:             ApplicationState.map_theme,
      custom_theme_input:       null,
      theme_dialog_open:        false,
    }
  },

  components: {
    ContextMenu,
    ModalLogin,
    ModalAddlayer,
    ModalChangemap,
    ModalMetadata,
    ModalAccessibility,
    CatalogTree,
  },

  computed: {

    activeSidebarId() {
      return ApplicationState.sidebar.components.find(component => component.getOpen())?.id || this.selected_sidebar;
    },

    sidebarTitle() {
      return (this.panels.length && ApplicationState.sidebar.title) || this.sidebarControls.find(item => item.id === this.activeSidebarId)?.title || '';
    },

    sidebarControls() {
      return [
        { id: 'legend', title: 'legend', icon: 'fas fa-list-alt' },
        { id: 'metadata', title: 'Metadata', icon: 'fas fa-file-code' },
        ...ApplicationState.sidebar.components.filter(component => component.visible && ('search' !== component.id || !this.geocodingAvailable)).map(component => ({
          id: component.id,
          title: String(component.title || component.id),
          icon: component.icon,
          iconColor: component.iconColor,
          disabled: component.disabled,
          open: component.getOpen(),
        })),
        ...(ApplicationState.project.state.layerstree[0].nodes.length ? [{ id: 'themes', title: 'THEME', icon: 'far fa-eye' }] : []),
        { id: 'catalog', title: 'Layers', icon: 'fas fa-layer-group', iconColor: 'rgb(1, 154, 76)' },
        { id: 'add-layer', title: 'Add Layer', icon: 'fas fa-cloud-download-alt' },
        ...(this.has_related_maps && !ApplicationState.iframe ? [{ id: 'change-map', title: 'changemap', icon: 'fas fa-map-marked-alt' }] : []),
      ];
    },

    dropSupportedFormats() {
      return [...SUPPORTED_EXTERNAL_EXTENSIONS].map(extension => `.${extension}`).join(' · ');
    },

    languages() {
      const languages = (Array.isArray(this.initConfig.i18n) && this.initConfig.i18n || []).sort((a, b) => a[0].localeCompare(b[0]));
      return languages.length > 1 && languages;
    },

    initConfig() {
      return window.initConfig;
    },

    urls() {
      return this.initConfig.urls;
    },

    logo_url() {
      const logo = ApplicationState.project.state.thumbnail || this.initConfig.header_logo_img;
      if (!logo) {
        return null;
      }
      return new URL(logo, new URL(this.initConfig.mediaurl || '/', window.location.origin)).href;
    },

    project_title() {
      return ApplicationState.project.getState().name;
    },

    user() {
      return this.initConfig?.user?.username ? this.initConfig.user : null;
    },

    login_url() {
      return this.initConfig.user.login_url;
    },

    /**
     * @since 3.11.0
     */
    has_iframe_login() {
      return this.login_url && ('/' === this.login_url[0] || sameOrigin(this.login_url, window.location.href));
    },

    /**
     * @returns {boolean} whether it should list any related projects or maps.
     *
     * @since 4.1.0
     */
    has_related_maps() {
      return (window.initConfig.macrogroups.length + window.initConfig.groups.length + window.initConfig.projects.length) > 1;
    },

    main_title() {
      const main_title = this.initConfig.main_map_title;
      const group_name = this.initConfig.title || this.initConfig.slug;
      return main_title ? `${main_title} - ${group_name}` : group_name;
    },

    breadcrumb() {
      return this.state.content.contentsdata.filter(cd => cd?.options?.title).map(cd => [cd.options.title, cd.options.post_title].filter(Boolean).flat().join(' ')).flat();
    },

    has_panel() {
      return this.state.content.contentsdata.length > 0;
    },

    showtitle() {
      if (this.state.content.contentsdata.length > 0) {
        const options = this.state.content.contentsdata.at(-1).options;
        if ( [true, false].includes(options.showtitle) ) {
          return options.showtitle 
        }
      }
      return true;
    },

    styles() {
      return {
        content: {
          width:  `${this.state.content.sizes.width}px`,
          height: `${this.state.content.sizes.height}px`,
        },
      }
    },

    contentFullSize() {
      const options = this.state.content.contentsdata.at(-1)?.options;
      const panel = this.state.layout[this.state.layout.__current].rightpanel;
      return 100 === options?.perc || panel['h' === (options?.split ?? this.state.split) ? 'width_100' : 'height_100'];
    },

    contentTitle() {
      if (this.state.content.contentsdata.length > 0) {
        return this.state.content.contentsdata.at(-1).options;
      }
    },

    previousTitle() {
      const title = (this.state.content.contentsdata.length > 1 && this.state.content.showgoback)
        //In case of no set title (ex. show form of feature - relation), show previous title
        ? this.state.content.contentsdata.at(-2).options.title || this.state.content.contentsdata.at(-3)?.options?.title?.[1]
        : null;
      return Array.isArray(title) ? title[1]: title;
    },

    title() {
      return ApplicationState.sidebar.title;
    },

    disabled() {
      return ApplicationState.sidebar.disabled;
    },

    panels() {
      return ApplicationState.sidebar.contentsdata;
    },

    showmainpanel() {
      return !this.panels.length;
    },

    version() {
      return `Powered by G3W-SUITE ${initConfig.version}`;
    },

    showmapunits() {
      return GUI.state.mapunits.length > 1;
    },

    /**
     * @since 4.1.0
     */
    is_staff() {
      return window.initConfig.user.is_staff;
    },

    custom_theme_invalid() {
      return this.custom_theme_input && this.ApplicationState.project.state.map_themes.project.concat(this.ApplicationState.project.state.map_themes.custom).find(({ theme }) => this.custom_theme_input.trim() === theme);
    },

  },

  methods: {

    toggleMobileNavbar() {
      const dialog = this.$refs.mobileNavbarDialog;
      if (this.mobileNavbarOpen) {
        dialog.close();
      } else {
        dialog.showModal();
        this.mobileNavbarOpen = true;
      }
    },

    hideMobileSidebar() {
      GUI.hideSidebar();
    },

    closeMobileNavbar() {
      if (this.mobileNavbarOpen) {
        this.$refs.mobileNavbarDialog.close();
      }
    },

    handleMobileMenuClick(event) {
      if (event.target.closest('.nav-links a:not(.dropdown-toggle)')) {
        this.closeMobileNavbar();
      }
    },

    updateMobileViewport() {
      const mobileViewport = window.innerWidth < 768;
      if (this.mobileViewport !== mobileViewport) {
        this.closeMobileNavbar();
        this.mobileViewport = mobileViewport;
      }
    },

    /**
     * @since 4.2.0 https://github.com/g3w-suite/g3w-client/issues/1007
     * @param url 
     */
    async logout(url) {
      try {
        const response = await fetch(url, {
          method:  'POST',
          headers: { 'X-CSRFToken': GUI.getCookie('csrftoken') },
        });
        if (!response.ok) {
          throw new Error(`Logout request failed: HTTP ${response.status}`);
        }
        window.location.reload();
      } catch(e) {
        console.error('Logout failed:', e);
      }
    },

    /**
     * @since 3.11.0
     */
    onCustomItemClick(e, item) {
      if (item.onclick) {
        e.preventDefault();
        return item.onclick();
      }

      if (!['modal', 'metadata'].includes(item.type)) {
        return;
      }

      e.preventDefault();
      if (item.target && 'modal' === item.type && document.querySelector(item.target)) {
        return $(item.target).modal('show');
      }

      if (item.target && 'metadata' === item.type && document.querySelector('#modal-metadata')) {
        $('#modal-metadata').modal('show');
        document.querySelector(`#modal-metadata a[href="${ item.target }"]`).click();
        return;
      }
      
      document.body.insertAdjacentHTML('beforeend', /* html */`
        <div id = "custom_modal" class = "modal fade" tabindex = "-1">
          <div class = "modal-dialog">
            <div class = "modal-content">${ item.content }</div>
          </div>
        </div>
      `);
      $('#custom_modal').modal('show');
      $('#custom_modal').on('hidden.bs.modal', () => document.querySelector('#custom_modal')?.remove?.());
    },

    async showEmbedModal() {
      await GUI.getPermalink(new URL(window.location.href), {});
    },

    /**
     * @since 4.1.0
     */
    showLegendPanel() {
      GUI.showLegendPanel();
    },

    /**
     * @since 3.11.0
     */
    showaddLayerModal() {
      $('#modal-addlayer').modal('show');
    },

    /**
     * @since 3.8.0
     */
    openChangeMapMenu() {
      $('#modal-changemap').modal('show');
    },

    showAccessibility() {
      $('#modal-accessibility').modal('show');
    },

    async closeContent() {
      const component = ApplicationState.sidebar.components.find(component => component.collapsible && component.getOpen());
      GUI.closeContent();
      if ('search' === component?.id) {
        await this.closeAllPanels();
        GUI.showSidebar();
      } else if (component) {
        GUI.hideSidebar();
      }
    },

    async popContent(size = 1) {
      // remove multiple elements from stack
      if (typeof size === 'number' && !isNaN(size) && size > 0) {
        while (size > 0) {
          await GUI.popContent();
          size--;
        }
      }
    },

    async onResize(e) {
      const sidebar    = document.querySelector('#g3w-content');

      const panel   = ApplicationState.layout[ApplicationState.layout.__current].rightpanel;
      let rect, dx, dy;

      this.state.content.disabled = true;

      // drag to exit "full-size" mode
      sidebar.classList.remove('full-size');
      panel.width_100 = false;
      panel.height_100 = false;
      if (100 === GUI.getCurrentContent().options.perc) {
        GUI.getCurrentContent().options.perc = 'h' === this.state.split ? panel.width : panel.height;
      }

      const mousemove = e => {
        e.preventDefault();
        rect = sidebar.getBoundingClientRect();

        dx   = e.pageX - rect.left - window.scrollX;
        dy   = e.pageY - rect.top - window.scrollY;

        const wrapper = document.querySelector('.content-wrapper');

        panel.width  = Math.min(Math.max(
          Math.round((200               / wrapper.clientWidth)  * 100),
          Math.round(((rect.width  -dx) / wrapper.clientWidth)  * 100),
        ), 90);

        panel.height = Math.min(Math.max(
          Math.round((200               / wrapper.clientHeight) * 100),
          Math.round(((rect.height -dy) / wrapper.clientHeight) * 100),
        ), 90);

        GUI.resize();
      };

      const mouseup = async () => {
        document.removeEventListener('mousemove', mousemove);
        if (!this.disabled && 'h' === this.state.split && panel.width > 65) {
          GUI.hideSidebar();
        }
        this.state.content.disabled = false;
        GUI.resize();
      };

      document.addEventListener('mousemove', mousemove);
      document.addEventListener('mouseup', mouseup, { once: true });
    },

    resizeFull() {
      const panel = ApplicationState.layout[ApplicationState.layout.__current].rightpanel;
      const dimension = 'h' === ApplicationState.split ? 'width' : 'height';
      const options = GUI.getCurrentContent().options;
      if (100 === options.perc) {
        options.perc = panel[dimension];
        panel[`${dimension}_100`] = false;
      } else {
        panel[`${dimension}_100`] = !panel[`${dimension}_100`];
      }
      GUI.resize();
    },

    /**
     * @sine 4.0.0
     */
    async splitContent(e) {
      document.body.classList.add('g3w-layout-switching');
      try {
        const split            = GUI.getCurrentContent().options.split;
        ApplicationState.split = GUI.getCurrentContent().options.split = 'v' === split ? 'h' : 'v';
        e.target.setAttribute('data-original-title', `Dock ${'h' === split ? 'right' : 'bottom'}`);
        await GUI.resize();
        // Commit the new layout before re-enabling transitions.
        document.body.getBoundingClientRect();
      } finally {
        document.body.classList.remove('g3w-layout-switching');
      }
    },

    closePanel() {
      GUI.closePanel();
    },

    async closeAllPanels() {
      ApplicationState.sidebar.title = null;
      while (ApplicationState.sidebar.contentsdata.length) {
        await GUI.closePanel();
      }
    },

    async closeSidebar() {
      if (ApplicationState.sidebar.disabled || (this.panels.length && false === ApplicationState.sidebar.btn_close)) {
        return;
      }
      const component = ApplicationState.sidebar.components.find(item => item.id === this.activeSidebarId);
      if (this.panels.length > 1 || (this.panels.length && 'search' === component?.id)) {
        await this.closePanel();
        GUI.showSidebar();
        return;
      }
      await this.closeAllPanels();
      if (component?.getOpen()) {
        component.click({ open: false });
      }
      GUI.hideSidebar();
    },

    /**
     * @since 3.11.0
     */
    toggleSidebar() {
      GUI.toggleSidebar();
    },

    /**
     * @since 4.1.0
     */
    showSidebar() {
      GUI.showSidebar();
    },

    /**
     * Capture the panel owner before child click handlers run, preserving it for nested panels.
     */
    rememberSidebarItem(e) {
      const item = e.target.closest('.sidebar-item');
      if (this.panels.length && document.body.classList.contains('sidebar-collapse') && item?.classList.contains('panel-active')) {
        e.preventDefault();
        e.stopPropagation();
        GUI.showSidebar();
        return;
      }
      if (0 === this.panels.length && item) {
        e.currentTarget.dataset.panelOwner = item.id;
      }
    },

    onBookmarksDialogClose() {
      const component = ApplicationState.sidebar.components.find(item => item.id === 'spatialbookmarks');
      component?.getInternalComponent()?.clearPreview?.();
      component?.setOpen(false);
    },

    onSearchDialogClose() {
      const component = ApplicationState.sidebar.components.find(item => item.id === 'search');
      component?.getInternalComponent()?.backToSearches?.();
      component?.setOpen(false);
    },

    openSearchDialog() {
      return this.selectSidebarItem('search');
    },

    activateSidebarControl(id) {
      if (!this.mobileViewport) {
        this.$refs.sidebarControlMenu.hidePopover();
        this.$el.querySelector('.sidebar-controls-launcher button').focus();
      }
      this.selectSidebarItem(id);
    },

    /** Open a control's command, modal or sidebar content without bypassing panel locks. */
    async selectSidebarItem(id) {
      const component = ApplicationState.sidebar.components.find(item => item.id === id);
      if (ApplicationState.sidebar.disabled || (this.panels.length && this.activeSidebarId !== id) || component?.disabled) {
        return;
      }
      if (this.panels.length && !GUI.isSidebarVisible()) {
        return GUI.showSidebar();
      }

      // Commands and modals do not replace the selected sidebar content.
      switch (id) {
        case 'add-layer': return this.showaddLayerModal();
        case 'change-map': return this.openChangeMapMenu();
        case 'metadata': return document.querySelector('#metadata > a').click();
        case 'themes': return GUI.showToolDialog(this.$refs.mapThemesDialog);
        case 'search':
          this.$refs.searchContent.appendChild(component.getInternalComponent().$el);
          GUI.hideSidebar();
          GUI.showToolDialog(this.$refs.searchDialog, { draggable: true });
          return component.setOpen(true);
        case 'spatialbookmarks':
          // Reuse the mounted component: its bookmark data and listeners stay intact.
          this.$refs.bookmarksContent.appendChild(component.getInternalComponent().$el);
          GUI.showToolDialog(this.$refs.bookmarksDialog, { draggable: true });
          return component.setOpen(true);
      }

      // A hidden sidebar is reopened; an already visible control is closed.
      if (component?.getOpen()) {
        return component.collapsible && !ApplicationState.sidebar.open ? GUI.showSidebar() : this.closeSidebar();
      }
      if (ApplicationState.sidebar.open && this.activeSidebarId === id) {
        return this.closeSidebar();
      }

      // Non-collapsible plugins (e.g. Print) manage their own window.
      if (component && !component.collapsible) {
        this.selected_sidebar = id;
        GUI.hideSidebar();
        return component.click({ open: true });
      }

      // Sidebar content replaces the previous control only after its panels close.
      await this.closeAllPanels();
      ApplicationState.sidebar.components.forEach(item => {
        if (item.getOpen() && item !== component) {
          item.click({ open: false });
        }
      });
      if (!component) {
        this.selected_sidebar = id;
      }
      GUI.showSidebar();
      if (component) {
        component.click({ open: true });
      } else if ('legend' === id) {
        this.showLegendPanel();
      }
    },

    toggleSidebarItem(e) {
      // Legacy sidebar headers use the same route as toolbar buttons; content clicks do not.
      const link = e.target.closest('.sidebar-item > a');
      if (link && ApplicationState.sidebar.components.some(component => component.id === link.parentElement.id)) {
        return this.selectSidebarItem(link.parentElement.id);
      }
    },

    /**
     * ORIGINAL SOURCE: src/components/Map.vue@4.0.0
     * 
     * @since 4.1.0
     */
    onDragEnter(e) {
      if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
      this.dropDepth += 1;
      this.dropAreaVisible = true;
      const file = e.dataTransfer.files?.[0] || Array.from(e.dataTransfer.items || []).find(item => 'file' === item.kind)?.getAsFile();
      if (file?.name) this.dropFileName = file.name;
    },

    onDragLeave(e) {
      if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
      this.dropDepth = Math.max(0, this.dropDepth - 1);
      if (!this.dropDepth) {
        this.dropAreaVisible = false;
        this.dropFileName = '';
      }
    },

    onDrop(e) {
      this.dropDepth       = 0;
      this.dropAreaVisible = false;
      this.dropFileName    = '';
      const file = e.dataTransfer?.files?.[0];
      if (file) this.openDroppedFile(file);
    },

    async openDroppedFile(file) {
      if (!file) return;
      const extension = file.name.split('.').at(-1).toLowerCase();
      if (!SUPPORTED_EXTERNAL_EXTENSIONS.has(extension)) {
        return;
      }
      if (GUI.getLayerByName(file.name)) {
        console.assert(!GUI.getLayerByName(file.name), `Unable to add layer: ${file.name}`);
        return;
      }

      setTimeout(() => console.assert(GUI.getLayerByName(file.name), `Unable to add layer: ${file.name}`), 2500);

      const q = document.querySelector.bind(document);
      const modal = q('#modal-addlayer');
      const vm = modal?.__vue__;
      // Delegate file injection to the modal so it always follows the real parser and reset flow.
      if (vm?.loadDroppedFile) {
        await vm.loadDroppedFile(file);
      } else {
        $('#modal-addlayer').modal('show');
        await waitFor(() => q('#modal-addlayer').__vue__?.loadDroppedFile, 1000);
        await q('#modal-addlayer').__vue__.loadDroppedFile(file);
      }
    },

    /**
     * ORIGINAL SOURCE: src/components/Map.vue@4.0.0
     * 
     * @since 4.1.0
     */
    switchMapsCoordinateTo4326() {
      this.mouse.epsg_4326 = !this.mouse.epsg_4326;
      GUI.getMapControl('mouseposition').dispatchEvent({
        type: 'change:epsg',
        epsg: this.mouse.epsg_4326 ? 'EPSG:4326' : GUI.getEpsg(),
      })
    },

    /**
     * @since 4.1.0
     */
    acceptCookie() {
      window.localStorage.setItem('cookie:accepted', true);
      this.state.cookie_accepted = true;
    },

    /**
     * @since 4.1.0
     */
    expandCollapseExternaLayers() {
      this.externalayers.collapsed = !this.externalayers.collapsed;
    },

    /**
     * @since 4.1.0
     */
    toggleExternalLayers() {
      this.externalayers.checked = !this.externalayers.checked;
      [
        ...(this.ApplicationState.catalog.external?.vector || []),
        ...(this.ApplicationState.catalog.external?.wms || []),
        ...(this.ApplicationState.catalog.external?.tms || []),
      ].filter(l => false !== l.geolayer).forEach(l => l.checked = this.externalayers.checked);
    },

    /**
     * @since 4.1.0 Remove external layers
     */
    removeExternalLayers() {
      [
        ...(this.ApplicationState.catalog.external?.vector || []),
        ...(this.ApplicationState.catalog.external?.wms || []),
        ...(this.ApplicationState.catalog.external?.tms || []),
      ].forEach(l =>  GUI.removeExternalLayer(l.name));
    },

    /**
     * @since 4.1.0
     */
    updateExternalLayersChecked() {
      const checked = [
        ...(ApplicationState.catalog.external?.vector || []),
        ...(ApplicationState.catalog.external?.wms || []),
        ...(ApplicationState.catalog.external?.tms || []),
      ].filter(l => false !== l.geolayer);
      this.externalayers.checked = !!(checked.length && checked.every(l => l.checked));
    },

    /**
     * get map Theme_configuration
     * 
     * @since 4.1.0
     */
    async getThemeConfig(theme_name) {
      // get map theme configuration from map_themes project config
      const config  = Object.values(ApplicationState.project.state.map_themes).flat().find(c => theme_name === c.theme);
      try {
        if (config && undefined === config.layerstree) {
          const { result, data } = await XHR.get({ url: `${ApplicationState.project.urls.map_themes}${theme_name}/` });
          if (result) {
            config.layerstree = data;
          }
        }
      } catch(e) {
        console.warn('Error while retreiving map theme configuration', e);
      }
      return config;
    },

    /**
     * Change view
     *
     * @fires GUI~layer-change-style
     * 
     * @since 4.1.0
     */
    async changeTheme(map_theme) {
      //in the case of save new custom map theme, no need to emit event
      //in case of remove custom map theme at moment se as default
      if (null === map_theme) {
        return;
      }

      GUI.closeContent();

      // change map theme
      this.ApplicationState.map_theme.change                    = true;  
      //set root group checked to true in order to show all layers in TOC   
      this.ApplicationState.project.state.layerstree[0].checked = true;

      const project  = ApplicationState.project;

      /** map theme config */
      const theme    = await this.getThemeConfig(map_theme);

      // create a chages need to apply map_theme changes to map and TOC
      const changes  = {}; // key is the layer id and object has style, visibility change (Boolean)
      const promises = [];
      const groups   = [];

      /**
       * Traverse current layerstree of TOC and get changes with the new one related to map_theme choose
       * 
       * @param themeTree new tree
       * @param layerstree   current tree
       */
      const traverse = (themeTree, layerstree, checked) => {
        themeTree
          .forEach((node, index) => {
            if (node.nodes) { 
              // case of a group
              groups.push({
                node,
                group: layerstree[index]
              });
              traverse(node.nodes, layerstree[index].nodes, checked && node.checked);
            } else {
              // case of layer
              node.style = theme.styles[node.id]; // set style from map_theme
              if (layerstree[index].checked !== node.visible) {
                changes[node.id] = {
                  visibility: true,
                  style:      false
                };
              }
              layerstree[index].checked = node.visible;
              // if it has a style settled
              if (node.style) {
                const promise = new Promise(resolve => {
                  const changeStyle = async node => {
                    if (undefined === changes[node.id]) {
                      changes[node.id] = {
                        visibility: false,
                        style:      false
                      }
                    }
                    changes[node.id].style = await project.getLayerById(node.id).changeCurrentStyle(node.style);
                    resolve();
                  };
                  changeStyle(node);
                });
                promises.push(promise);
              }
            }
        });
      };
      traverse(
        theme.layerstree,
        this.ApplicationState.project.state.layerstree?.[0]?.nodes,
      );

      await Promise.allSettled(promises);

      // all groups checked after layer checked so is set checked but not visible
      groups.forEach(({ group, node: { checked, expanded }}) => {
        group.checked  = checked;
        group.expanded = expanded;
      });

      // get all layers with styles
      const layers  = Object.keys(changes).filter(id => changes[id].style);
      const styles  = (await this.getThemeConfig(map_theme)).styles;

      // clear categories
      layers
        .filter(id => !changes[id].visible)
        .forEach(id => {
          const layer = getCatalogLayerById(id);
          layer.clearCategories();
          layer.change();
        });

      // apply styles on each layer
      layers.forEach(id => GUI.emit('layer-change-style', { layerId: id, style: styles[id] }));

      this.ApplicationState.map_theme.change = false;
    },

    /**
     * Create params for save or update custom map theme
     * 
     * @since 4.1.0
     * 
     * @private
     */
    getThemeParams() {
      const params   = { layerstree: [], styles: {} };
      const traverse = (nodes, tree) => {
        nodes.forEach(node => {
          const item = undefined !== node.id
            ? {                                           // a layer node
              id:       node.id,
              name:     node.name,
              visible:  node.visible,
              expanded: node.expanded,
            }
            : {                                           // a group node
              name:                 node.name,
              checked:              node.checked,
              expanded:             node.expanded,
              'mutually-exclusive': node['mutually-exclusive']
            };
          // handle recursion (group node)
          if (Array.isArray(node.nodes)) {
            item.nodes = [];
            traverse(node.nodes, item.nodes);
          }
          // set style of layer
          if (undefined !== node.id) {
            params.styles[node.id] = node.styles.find(s => s.current).name; // get current layer style
          }
          tree.push(item);
        });
      };

      // loop through child nodes
      traverse(this.ApplicationState.project.state.layerstree?.[0].nodes, params.layerstree);

      return params;
    },

    /**
     * Save current theme (layerstree state)
     * 
     * @since 4.1.0
     */
    async saveTheme() {
      if (this.custom_theme_invalid) {
        return;
      }
      const theme = this.custom_theme_input;
      // skip when no name provided 
      if (!theme) {
        return;
      }
      try {
        const params   = this.getThemeParams();
        const response = await XHR.post({
          url:         `${ApplicationState.project.urls.map_themes}${encodeURIComponent(theme)}/`,
          contentType: 'application/json',
          data:        JSON.stringify(params),
        });
        // handle server error
        if (!response.result) {
          throw response;
        }
        this.ApplicationState.project.state.map_themes.custom.push({ theme: this.custom_theme_input, styles: params.styles });
        // show a success add custom matp theme message to user
        GUI.showUserMessage({ type: 'success', message: 'Theme saved successfully', autoclose: true });
        // close dialog
        this.theme_dialog_open    = false;
        //set as current active name map theme
        this.active_theme.theme   = this.custom_theme_input;
        //need to wait watch
        await this.$nextTick();
        //set custom map theme value to null. Reset value
        this.custom_theme_input   = null;
      } catch(e) {
        console.warn(e);
        GUI.showUserMessage({ type: 'alert', message: e.error || 'server_error' });
      }
    },

    /**
     * @since 4.1.0
     */
    async updateTheme(theme) {
      // skip when no name provided
      if (!theme) {
        return;
      }
      try {
        const params   = this.getThemeParams();
        const response = await XHR.post({
          url:         `${ApplicationState.project.urls.map_themes}${encodeURIComponent(theme)}/`,
          contentType: 'application/json',
          data:        JSON.stringify(params),
        });
        // handle server error
        if (!response.result) {
          throw response;
        }
        // update custom map theme styles
        Object.assign(this.ApplicationState.project.state.map_themes.custom.find(mt => theme === mt.theme), {
          styles:     params.styles,
          layerstree: params.layerstree,
        });
        // show a success update map theme message to user
        GUI.showUserMessage({ type: 'success', message: 'Theme updated successfully', autoclose: true });
      } catch(e) {
        console.warn(e);
        GUI.showUserMessage({ type: 'alert', message: e.error || 'server_error' });
      }
    },

    /**
     * Remove map theme from custom themes
     * 
     * @since 4.1.0
     */
    async deleteTheme(theme) {
      const ok = await GUI.confirm(_('Do you want delete the theme?'));

      // skip when no confirm and no theme is passed
      if (!ok || !theme) {
        return;
      }

      try {
        const response = await (await fetch(`${ApplicationState.project.urls.map_themes}${encodeURIComponent(theme)}/`, {
          method: 'DELETE',
        })).json();
        // handle server error
        if (!response.result) {
          throw response;
        }
        this.ApplicationState.project.state.map_themes.custom = this.ApplicationState.project.state.map_themes.custom.filter(({ theme: t }) => t !== theme);
        // show a success message to user
        GUI.showUserMessage({ type: 'success', message: 'Theme deleted successfully', autoclose: true })
        // in the case of deleted current map theme set current theme to null
        if (theme === this.active_theme.theme) {
          this.active_theme.theme = null;
        }
      } catch(e) {
        console.warn(e);
        GUI.showUserMessage({ type: 'alert', message: e.error || 'server_error' });
      }
    },

    /**
     * @since 4.1.0
     */
    onBeforetoggleThemeDialog(e) {
      if ('closed' === e.newState) {
        this.theme_dialog_open = false;
      }
    },

    onAddThemeClose(event) {
      if ('replace' !== event.target.returnValue) {
        GUI.showToolDialog(this.$refs.mapThemesDialog);
      }
    },

  },

  watch: {

    language: {
      immediate: true,
      async handler(lang, plang) {
        // no language → fallback to "en"
        if (!lang) {
          _.register('en', (await import(`${initConfig.urls.clienturl}locales/en.js`)).default);
          return;
        }

        history.replaceState(null, null, window.location.pathname.split('/').map((part, index) => index === 1 ? lang : part).join('/') + window.location.search + window.location.hash);

        // lazy load i18n translations
        try {
          _.register(lang, (await import(`${initConfig.urls.clienturl}locales/${lang}.js`)).default);
        } catch(e) {
          GUI.showUserMessage({ type: 'warning', message: e.toString(), autoclose: true });
        }

        // wait for all plugins (loading).
        await waitFor(() => 0 === ApplicationState.plugins.length);

        ApplicationState.language = lang;

        // wait language change (some plugins may watch language change).
        await this.$nextTick();

        // retrieve plugins translations.
        const locale             = Object.keys(ApplicationState.locales[plang || lang] || {});
        const installed_plugins  = Object.keys(initConfig.plugins); // plugins provided by the server
        const i18n_plugins       = installed_plugins.filter(name => locale.find(k => k.includes(`plugins.${name}`)));

        // wait until all plugins have been translated
        await waitFor(() => {
          return i18n_plugins.length === i18n_plugins.filter(name => locale.find(key => key.startsWith(`plugins.${name}`))).length;
        });

        /** @since 4.0.0 */
        GUI.emit('i18n-ready', lang);
      },
    },

    /**
     * @since 4.1.0
     */
    'ApplicationState.catalog.external.vector': {
      immediate: true,
      handler() {
        this.updateExternalLayersChecked();
      },
    },

    /**
     * @since 4.1.0
     */
    'ApplicationState.catalog.external.wms': {
      immediate: true,
      handler() {
        this.updateExternalLayersChecked();
      },
    },

    /**
     * @since 4.1.0
     */
    'active_theme.theme': {
      immediate: false,
      handler(map_theme) {
        this.changeTheme(map_theme);
      }
    },

    /**
     * @since 4.1.0
     */
    async theme_dialog_open(bool) {
      this.custom_theme_input = null;
      if (bool) {
        GUI.showToolDialog(this.$refs.add_map_theme);
      } else {
        this.$refs.add_map_theme.close();
      }
    },

  },

  created() {
    this.language = this.initConfig.user.i18n;
  },

  async mounted() {

    window.addEventListener('resize', this.updateMobileViewport);
    GUI.on('open-search-dialog', this.openSearchDialog);

    document.body.appendChild(this.$el.querySelector('#modal-fullscreen'));

    //In case of sidebar collapssed by default
    if (window.innerWidth >= 768 || document.body.classList.contains('sidebar-collapse')) {
      //need sync with GUI state
      GUI.hideSidebar();
    }

    this.language = this.initConfig.user.i18n;

    await this.$nextTick();

    document.getElementById('startingspinner')?.remove();

    document.body.classList.toggle('is-mobile', this.isMobile());
    document.body.classList.toggle('is-iframe', ApplicationState.iframe);

    if (!ApplicationState.iframe) {
      document.body.classList.add('sidebar-mini');
    }

    this.crs = GUI.getCrs();

    await this.$nextTick();

    this.geocodingAvailable = !!GUI.getMapControl('geocoding');
    GUI.once('after:setupControls', () => {
      this.geocodingAvailable = !!GUI.getMapControl('geocoding');
      if (GUI.getMapControl('mouseposition')) {
        this.mouse.switch_icon = (
          GUI.getMapControl('mouseposition')
          && 'EPSG:4326' !== GUI.getEpsg()
        );
        this.mouse.tooltip = `ESPG ${GUI.getCrs().split(':')[1]} ↔ WGS84`;
      } else {
        this.mouse.visible = false;
      }
    });

    await this.$nextTick();
    
    // in case of dynamic legend
    if (ApplicationState.project.state.context_base_legend) {
      GUI.on('change-map-legend-params', () => { GUI.getLegendSrc(); });
    }
    
    if ('legend' === ApplicationState.project.state.catalog_tab) {
      GUI.showLegendPanel();
    }
  },

  beforeDestroy() {
    window.removeEventListener('resize', this.updateMobileViewport);
    GUI.off('open-search-dialog', this.openSearchDialog);
  },

};
</script>
