<!--
  @file Render contextual actions for catalog items.
  @since v4.1.0
-->

<template>
  <ul
    v-if       = "context"
    ref        = "menu"
    class      = "context-menu"
    @mouseover = "showMenu"
    tabindex   = "-1"
    :style     = "{
      top:  top + 'px',
      left: left + 'px',
    }"
  >

    <!-- CUSTOM ITEMS -->
    <li
      v-for                     = "(item, i) in items"
      :key                      = "i"
      :role                     = "item.children ? null : 'button'"
      tabindex                  = "0"
      @click.prevent.stop       = "item.cbk && item.cbk($event)"
      @keydown.enter.prevent.stop = "item.cbk && item.cbk($event)"
      @keydown.space.prevent.stop = "item.cbk && item.cbk($event)"
      :style                    = "{ order: item.position }"
    >
      <i v-if = "item.children" class = "fas fa-chevron-right" style  = "position: absolute; right: 0; margin-top: 3px" aria-hidden="true"></i>
      <i v-if = "item.icon" :class = "$fa(item.icon)" aria-hidden="true"></i> {{ $t(item.label) }}
      <!--SUB MENU-->
      <ul v-if = "item.children" class = "sub-contex-menu">
        <li
          v-for                     = "(child, j) in item.children"
          role                      = "button"
          tabindex                  = "0"
          @click.stop               = "child.cbk"
          @keydown.enter.prevent.stop = "child.cbk"
          @keydown.space.prevent.stop = "child.cbk"
          :key                      = "j"
          style                     = "display: list-item;"
        >
          <span style = "font-weight: bold">{{ $t(child.label) }}</span>
        </li>
      </ul>
    </li>

    <!-- MENU NAME -->
    <li v-if="['project', 'layer'].includes(context)" class = "title g3w-long-text">
      <div v-if = "'project' === context">{{ ApplicationState.project.getName() }}</div>
      <div v-else-if="'layer' === context">
        {{ layer.title }}
        <div style = "font-weight: normal; font-size: 0.8em">
          {{ getGeometryType(layer.id, layer.external) }}
        </div>
      </div>
    </li>

    <!-- Layer Metadata -->
    <li
      v-if                = "'project' === context || hasMetadata(layer)"
      @click.prevent.stop = "showMetadata(layer && layer.id)"
    >
      <i class = "fas fa-info-circle"></i> {{ $t('Metadata') }}
      <ul
        v-if  = "layer && layer.metadata && layer.metadata.abstract"
        style = "border-radius: 0 3px 3px 0;"
        class = "sub-contex-menu"
      >
        <li class = "layer-menu-metadata-info" v-html = "layer.metadata.abstract"></li>
      </ul>
    </li>

    <!-- Layer Legend -->
    <li
      v-if                = "['project', 'layer'].includes(context) && layerstree.geolayer && !layerstree.exclude_from_legend && !layerstree.external"
      @click.prevent.stop = "showLegend"
    >
      <i class = "fas fa-list"></i> {{ $t('legend') }}
    </li>

    <!-- Embed map -->
    <li
      v-if                = "'project' === context && layerstree.root"
      @click.prevent.stop = "showEmbedModal"
    >
      <i class = "fa fa-share-alt"></i> {{ $t('Embed map') }}
    </li>

    <!-- LAYER MENU -->
    <template v-if = "'layer' === context">

      <!-- Zoom to Layer -->
      <li
        v-if                = "canZoom(layer)"
        @click.prevent.stop = "zoomToLayer(layer)"
      >
        <i class = "fas fa-search"></i> {{ $t('Zoom to Layer') }}
      </li>

      <!-- Attribute Table -->
      <li
        v-if                = "canOpenAttributeTable(layer)"
        @click.prevent.stop = "showAttributeTable(layer)"
      >
        <i aria-hidden = "true" class = "fas fa-list-alt"></i> {{ $t('Open Attribute Table') }}
      </li>

      <!-- Change z-index of ol layer. On top or button -->
      <li
        v-if = "isExternalLayer(layer) && false !== layer.geolayer"
      >
        <i class = "fa fa-sort"></i>
        {{ $t('layer_position.message') }} ({{ $t('layer_position.' + layer.position) }})
        <i class = "fas fa-chevron-right" style  = "position: absolute; right: 0; margin-top: 3px"></i>
        <ul class = "sub-contex-menu">
          <li
            v-for  = "position in ['top', 'bottom']"
            @click = "setLayerPosition(position)"
            style  = "display: list-item;"
          >
            <span
              v-if  = "position === layer.position"
              style = "font-size: 0.5em; margin-right: 3px;"
              class = "fas fa-circle"
            ></span>
            <span v-t = "'layer_position.' + position"></span>
          </li>
        </ul>
      </li>

      <!-- Styles menu -->
      <li
        v-if = "canShowStylesMenu(layer)"
      >
        <i class = "fas fa-palette"></i>
        {{ $t('Style') }} ({{ layer.styles.find(s => s.current).name.toLowerCase() }})
        <i class = "fas fa-chevron-right" style  = "position: absolute; right: 0; margin-top: 3px"></i>
        <ul class = "sub-contex-menu">
          <li
            v-for       = "style in layer.styles"
            @click.stop = "setLayerStyle(style.name)"
            :key        = "style.name"
            style       = "display: list-item;"
          >
            <span
              v-if  = "style.current"
              style = "font-size: 0.8em;"
              class = "fas fa-circle"
            ></span>
            {{ style.name + (layer.styles.length > 1 && style.name === layer.defaultstyle ? ` (${$t('default')})` : '') }}
          </li>
        </ul>
      </li>

      <!-- Opacity menu -->
      <li
        v-if = "canShowOpacityPicker(layer)"
      >
        <i class = "fas fa-sliders-h"></i>
        {{ $t('Opacity') }} ({{ isExternalVectorLayer(layer) ? layer.opacity : (layer.opacity / 100) }})
        <i class = "fas fa-chevron-right" style = "position: absolute; right: 0; margin-top: 3px"></i>
        <ul class = "sub-contex-menu">
          <li style = "display: list-item;">
            <input
              type    = "range"
              @change = "onLayerOpacity"
              v-model = "layer.opacity"
              min    = "0"
              :max   = "isExternalVectorLayer(layer) ? 1 : 100"
              :step  = "isExternalVectorLayer(layer) ? 0.01 : 1"
              :list  = "isExternalVectorLayer(layer) ? 'external-vector-opacity-markers' : 'opacity-markers'"
            >
            <datalist id ="opacity-markers" style ="display: flex; justify-content: space-between;">
              <option value = "0">0</option>
              <option value = "25">0.25</option>
              <option value = "50">0.50</option>
              <option value = "75">0.75</option>
              <option value = "100">1</option>
            </datalist>
            <datalist v-if = "isExternalVectorLayer(layer)" id = "external-vector-opacity-markers">
              <option>0</option>
              <option>0.25</option>
              <option>0.5</option>
              <option>0.75</option>
              <option>1</option>
            </datalist>
          </li>
        </ul>
      </li>

      <!-- Change opacity (external wms/tms layer) -->
      <li
        v-if = "isExternalImageLayer(layer)"
      >
        <i class = "fas fa-sliders-h"></i>
        {{ $t('Opacity') }} ({{ layer.opacity }})
        <i class = "fas fa-chevron-right" style = "position: absolute; right: 0; margin-top: 3px"></i>
        <ul class = "sub-contex-menu">
          <li style = "display: list-item;">
            <input
              type    = "range"
              @change = "onLayerOpacity"
              v-model = "layer.opacity"
              min     = "0"
              max     = "1"
              step    = "0.01"
              list    = "opacity-markers"
            >
            <datalist id = "opacity-markers" style = "display: flex; justify-content: space-between;">
              <option>0</option>
              <option>0.25</option>
              <option>0.50</option>
              <option>0.75</option>
              <option>1</option>
            </datalist>
          </li>
        </ul>
      </li>

      <!-- Color picker (external vector layer) -->
      <li
        v-if = "isExternalVectorLayer(layer)"
      >
        <i class = "fa fa-tint"></i>
        {{ $t('Color') }}
        <i    ref="layer_color" style  = "width: 10px;height: 10px;border-radius: 10px;position: absolute;right: 20px;margin-top: 4px;" :style="{ backgroundColor: layer.color.hex || layer.color }"></i>
        <i class = "fas fa-chevron-right" style = "position: absolute; right: 0; margin-top: 3px"></i>
        <ul class = "sub-contex-menu g3w-color-submenu">
          <li class="g3w-color-controls" @click.stop>
            <!-- Edits the active layer immediately: plane selects saturation/brightness; sliders select hue/opacity. -->
            <div class="g3w-color-picker" @click.stop>
              <div class="g3w-color-picker-heading">
                <span v-t="'Color'"></span>
                <output>{{ color.hex }}</output>
              </div>
              <div
                class                = "g3w-color-picker-plane"
                role                 = "application"
                tabindex             = "0"
                :aria-label          = "$t('Color')"
                :style               = "{ backgroundColor: hueColor }"
                @pointerdown.prevent = "onColorPlanePointerDown"
                @pointermove.prevent = "onColorPlanePointerMove"
                @keydown.stop        = "onColorPlaneKeydown"
              >
                <span
                  class  = "g3w-color-picker-indicator"
                  :style = "{ left: saturation * 100 + '%', top: (1 - brightness) * 100 + '%' }"
                ></span>
              </div>
              <input
                class       = "g3w-color-picker-hue"
                type        = "range"
                min         = "0"
                max         = "359"
                step        = "1"
                :value      = "hue"
                :aria-label = "$t('Color')"
                @input      = "onColorHueInput"
              >
              <label class="g3w-color-picker-label">
                <span v-t="'Opacity'"></span>
                <output>{{ Math.round(alpha * 100) }}%</output>
                <input
                  class       = "g3w-color-picker-opacity"
                  type        = "range"
                  min         = "0"
                  max         = "1"
                  step        = "0.01"
                  :value      = "alpha"
                  :aria-label = "$t('Opacity')"
                  @input      = "onColorOpacityInput"
                >
              </label>
            </div>
          </li>
        </ul>
      </li>

      <!-- Filters menu -->
      <li
        v-if = "canShowFiltersMenu(layer)"
      >
        <i class = "fas fa-filter"></i>
        {{ $t('Filters') }}
        <i class = "fas fa-chevron-right" style = "position: absolute; right: 0; margin-top: 3px"></i>
        <ul class = "sub-contex-menu">
          <li
            v-for       = "filter in layer.filters"
            :key        = "filter.fid"
            style       = "display: flex; justify-content: space-between; align-items: baseline"
            @click.stop = "setLayerFilter(filter)"
          >
            <span
              v-if  = "layer.filter.current && layer.filter.current.fid === filter.fid"
              style = "font-size: 0.5em; margin-right: 3px;justify-self: flex-start"
              class = "fas fa-circle"
            ></span>
            <span style = "margin-right: 5px;">{{ filter.name }}</span>
            <span
              @click.stop = "deleteFilter(filter.fid)"
              class       = "fas fa-trash skin-border-color"
              style       = "color: red; right: 0; padding-left: 10px; border-left: 2px solid;"
            ></span>
          </li>
        </ul>
      </li>

      <!-- Click to Download -->
      <li
        v-if                = "canDownload(layer.id) || isExternalVectorLayer(layer)"
        :disabled           = "ApplicationState.download"
        @click.prevent.stop = "showDownloadMenu(layer)"
      >
        <i aria-hidden = "true" class = "fas fa-download"></i>
        {{ $t('Export') }}
      </li>

    </template>

    <!-- Click to open G3W-ADMIN's project layers page -->
    <li v-if = "layers_url && 'layer' === context && !isExternalLayer(layer)">
      <a :href = "layers_url" target = "_blank" style = "color: initial">
        <!-- TODO: g3wtemplate.getFontClass('qgis') -->
        <i>
          <svg xmlns = "http://www.w3.org/2000/svg" xml:space = "preserve" viewBox = "0 0 32 32" style = "height: 14px; vertical-align: -1.5px; fill: currentColor;">
            <path d = "m17.61 17.63 4.36-.02-4-3.98h-4.36v4l4 4.45z"/>
            <path d = "m31.61 27.22-7.62-7.6-4.38.01v4.33l7.24 7.67h4.76z"/>
            <path d = "M18 25.18c-.68.16-1.17.2-1.9.2a9.77 9.77 0 0 1-9.68-9.88c0-5.57 4.4-9.78 9.68-9.78s9.48 4.2 9.48 9.78c0 .91-.15 1.96-.36 2.8l4.88 4.65a15 15 0 0 0 1.95-7.48C32.05 6.87 25.19.44 16 .44 6.86.44 0 6.84 0 15.47c0 8.68 6.86 15.2 16 15.2 2.36 0 4.23-.3 6.2-1.1L18 25.18z"/>
          </svg>
        </i>
        {{ $t('Layers settings') }}
        <i aria-hidden = "true" class = "fa fa-external-link-alt" style = "position: absolute; right: 0; margin-top: 3px"></i>
      </a>
    </li>

    <li v-if = "'map' === context"                                      @click = "copyCoords"><i class = "fas fa-map-pin"></i>{{ map_coords.map(c => c.toFixed(2)).join(', ') }}</li>
    <li v-if = "'map' === context"                                      @click = "queryCoords"><i class = "far fa-question-circle"></i>{{ $t("What’s here?") }}</li>
    <li v-if = "'map' === context"                                      @click = "zoomIn"><i class = "fas fa-search-plus"></i>{{ $t('Zoom in') }}</li>
    <li v-if = "'map' === context"                                      @click = "zoomOut"><i class = "fas fa-search-minus"></i>{{ $t('Zoom out') }}</li>
    <li v-if = "'map' === context"                                      @click = "zoomHome"><i class = "fas fa-home"></i>{{ $t('Fit map extent') }}</li>
    <li v-if = "'map' === context && initConfig.mapcontrols.screenshot" @click = "takeScreenshot"><i class = "fas fa-camera-retro"></i>{{ $t('Screen capture') }}</li>
    <li v-if = "'map' === context"                                      @click = "showEmbedModal"><i class = "fa fa-share-alt"></i>{{ $t('Embed map') }}</li>
    <li v-if = "'map' === context && initConfig.mapcontrols.streetview" @click = "showStreetView"><i class = "fas fa-street-view"></i>{{ $t('StreetView') }}</li>
    <li v-if = "'map' === context && initConfig.mapcontrols.annotation" @click = "showAnnotation"><i class = "fas fa-font"></i>{{ $t('Annotation') }}</li>
    <li v-if = "'map' === context"                                      @click = "showLegend"><i class = "fas fa-list"></i>{{ $t('legend') }}</li>

    <!-- Click to open G3W-ADMIN's project page -->
    <li v-if = "edit_url && ['project', 'map'].includes(context)">
      <a :href = "edit_url" @click.stop = "closeMenu" target = "_blank" style = "color: initial">
        <!-- TODO: g3wtemplate.getFontClass('qgis') -->
        <i>
          <svg xmlns = "http://www.w3.org/2000/svg" xml:space = "preserve" viewBox = "0 0 32 32" style = "height: 14px; vertical-align: -1.5px; fill: currentColor;">
            <path d = "m17.61 17.63 4.36-.02-4-3.98h-4.36v4l4 4.45z"/>
            <path d = "m31.61 27.22-7.62-7.6-4.38.01v4.33l7.24 7.67h4.76z"/>
            <path d = "M18 25.18c-.68.16-1.17.2-1.9.2a9.77 9.77 0 0 1-9.68-9.88c0-5.57 4.4-9.78 9.68-9.78s9.48 4.2 9.48 9.78c0 .91-.15 1.96-.36 2.8l4.88 4.65a15 15 0 0 0 1.95-7.48C32.05 6.87 25.19.44 16 .44 6.86.44 0 6.84 0 15.47c0 8.68 6.86 15.2 16 15.2 2.36 0 4.23-.3 6.2-1.1L18 25.18z"/>
          </svg>
        </i>
        {{ $t('Project settings') }}
        <i aria-hidden = "true" class = "fa fa-external-link-alt" style = "position: absolute; right: 0; margin-top: 3px"></i>
      </a>
    </li>

  </ul>
</template>

<script>
  import ApplicationState        from 'g3w-state';
  import GUI                     from 'g3w-app';
  import { colorFromHsv }        from 'utils/colorFromHsv';
  import { colorToHsv }          from 'utils/colorToHsv';
  import { getCatalogLayerById } from 'utils/getCatalogLayerById';
  import { copyUrl }             from 'utils/copyUrl';
  import { normalizeEpsg }       from 'utils/normalizeEpsg';
  import { gettext as _ }        from 'g3w-i18n';
  
  import Table                   from 'components/Table.vue';


  /**
   * @see https://www.w3schools.com/howto/howto_js_draggable.asp 
   */
  function dragElement(menu, onPositionChange) {
    const el = menu.querySelector('li.title');
    if (!el || menu._drag) {
      return;
    } else {
      menu._drag = true;
    }
    let x2 = 0, y2 = 0, x1 = 0, y1 = 0;
    el.addEventListener('mousedown', function(e) {
      // skip dragging on form elements
      if (['.select2-container', 'button', 'select', 'input', 'textarea', 'x-select'].some(i => e.target.closest(i))) {
        return;
      }
      e.preventDefault();
      x1 = e.clientX;
      y1 = e.clientY;
      document.addEventListener('mouseup', mouseUp);
      document.addEventListener('mousemove', mouseMove);
    });
    function mouseUp() {
      document.removeEventListener('mouseup', mouseUp);
      document.removeEventListener('mousemove', mouseMove);
    }
    function mouseMove(e) {
      e.preventDefault();
      x2 = x1 - e.clientX;
      y2 = y1 - e.clientY;
      x1 = e.clientX;
      y1 = e.clientY;
      if (menu.style.marginLeft) { x2 -= parseInt(menu.style.marginLeft); menu.style.marginLeft = null; }
      if (menu.style.marginTop)  { y2 -= parseInt(menu.style.marginTop);  menu.style.marginTop  = null; }
      const top  = menu.offsetTop - y2;
      const left = menu.offsetLeft - x2;
      menu.style.top  = top + "px";
      menu.style.left = left + "px";
      onPositionChange({ top, left });
    }
  }

  export default {
    name: 'context-menu',

    props: {
      external: {
        type: Object
      }
    },

    data() {
      return {
        ApplicationState,
        layerstree:       null,
        layer:            null,
        top:              0,
        left:             0,
        context:          null,
        map_coords:       [],
        items:            [], /**@since 4.1.0 store custom items add from plugins/custom.js */
        hue:              0,
        saturation:       0,
        brightness:       1,
        alpha:            1,
      };
    },

    computed: {

      /** Current selection in the color object format used by layer styles. */
      color() {
        return colorFromHsv(this.hue, this.saturation, this.brightness, this.alpha);
      },

      /** Fully saturated hue used as the plane's background. */
      hueColor() {
        return colorFromHsv(this.hue, 1, 1).hex;
      },

      edit_url() {
        return ApplicationState.project.getState().edit_url;
      },

      layers_url() {
        return ApplicationState.project.getState().layers_url;
      },

      initConfig() {
        return window.initConfig;
      },

    },

    watch: {

      // Keep the controls aligned when the active layer or its color changes.
      'layer.color': {
        deep: true,
        handler(value) {
          if (!value) {
            return;
          }
          this.syncColorPicker(value);
        },
      },

    },

    methods: {

      /**
       * @since 3.10.0
       */
       async onShowContextMenu(e, layerstree) {
        this.closeMenu();

        this.layerstree = layerstree;

        await this.$nextTick();

        this.left   = e.x;
        this.top    = e.y;

        const layer = !layerstree?.nodes && layerstree; // check for "layer" or "group"
        this.layer  = layer || null;

        // click on catalog tree (node)
        if (!!layer) {
          this.context = 'layer';
        }

        // click on catalog tree (root)
        if (layerstree && !layer) {
          this.context = 'project';
        }

        // click on canvas (map)
        if (!layerstree && !layer) {
          this.context = 'map'; 
        }

        /**
         * @since 4.1.0 custom context menu items
         * 
         * Example: Single item addition
         * ```js
         * GUI.on('map:context-menu', menu => {
         *   menu.items.push({
         *     icon: 'pencil',
         *     label: 'TEST',
         *     cbk: () => alert('Test'),
         *     position: 0,
         *   });
         * });
         * ```
         * Example : Item with children (sub menu)
         * ```js
         * GUI.on('layer:context-menu', menu => {
         *   menu.items.push({
         *     icon: 'pencil',
         *     label: 'TEST CHILDREN',
         *     children: [{ label: 'Child 1', cbk: () => alert('child 1') }],
         *     position: 100,
         *   });
         * });
         * ```
         */
        GUI.emit(`${this.context}:context-menu`, this);

        await this.$nextTick();

        // open menu at catalog entry
        if (['layer','project'].includes(this.context)) {
          this.top = e.target.getBoundingClientRect().top - this.$refs.menu.clientHeight + (e.target.clientHeight / 2);
        }

        // handle context menu on mobile
        if (window.innerWidth < 767) {
          this.left = (window.innerWidth / 2) - (this.$refs.menu.clientWidth / 2);
          this.top  = (window.innerHeight / 2) - (this.$refs.menu.clientHeight / 2);
        }

        dragElement(this.$refs.menu, ({ top, left }) => {
          this.top  = top;
          this.left = left;
        });

        const rect = this.$refs.menu.getBoundingClientRect();

        const viewportMargin = 8;
        this.left = Math.max(viewportMargin, Math.min(this.left, window.innerWidth - rect.width - viewportMargin));
        this.top  = Math.max(viewportMargin, Math.min(this.top, window.innerHeight - rect.height - viewportMargin));
      },

      showDownloadMenu(layer) {
        GUI.downloadFeatures({ layer });
        this.closeMenu();
      },

      /**
       * @param { string } menu
       */
      closeMenu() {
        this.context      = null;
        this.items.length = 0;
        this.layerstree   = null;
      },

      /** Synchronize the HSV controls, parsing legacy CSS colors when needed. */
      syncColorPicker(value) {
        let color = value;
        if (!value.rgba) {
          const context = document.createElement('canvas').getContext('2d');
          context.fillStyle = value.hex || value;
          const normalized = context.fillStyle;
          const values = normalized.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0];
          let [red, green, blue] = values;

          if (normalized.startsWith('#')) {
            [red, green, blue] = normalized.slice(1).match(/../g).map(channel => Number.parseInt(channel, 16));
          }

          const alpha = value.a ?? values[3] ?? 1;
          const hex = `#${[red, green, blue].map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
          color = { hex, rgba: { r: red, g: green, b: blue, a: alpha }, a: alpha };
        }
        if (!color) {
          return;
        }
        Object.assign(this, colorToHsv(color), { alpha: color.rgba?.a ?? color.a });
      },

      /** Store the current selection and apply it to the active map layer. */
      emitColor() {
        this.layer.color = this.color;
        this.applyLayerColor();
      },

      onColorPlanePointerDown(event) {
        event.currentTarget.setPointerCapture(event.pointerId);
        this.updateColorPlane(event);
      },

      /** Continue updating the plane while a pointer button is held. */
      onColorPlanePointerMove(event) {
        if (event.buttons) {
          this.updateColorPlane(event);
        }
      },

      /** Map pointer coordinates to saturation and brightness, clamped to the plane. */
      updateColorPlane(event) {
        const bounds = event.currentTarget.getBoundingClientRect();
        this.saturation = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
        this.brightness = 1 - Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));
        this.emitColor();
      },

      /** Adjust saturation or brightness by two percent with the arrow keys. */
      onColorPlaneKeydown(event) {
        const movement = {
          ArrowLeft:  [-0.02, 0],
          ArrowRight: [ 0.02, 0],
          ArrowUp:    [0,  0.02],
          ArrowDown:  [0, -0.02],
        }[event.key];

        if (!movement) {
          return;
        }

        event.preventDefault();
        this.saturation = Math.min(1, Math.max(0, this.saturation + movement[0]));
        this.brightness = Math.min(1, Math.max(0, this.brightness + movement[1]));
        this.emitColor();
      },

      /** Apply the hue slider's degree value while preserving saturation and brightness. */
      onColorHueInput(event) {
        this.hue = Number(event.target.value);
        this.emitColor();
      },

      /** Apply the opacity slider while preserving the selected HSV color. */
      onColorOpacityInput(event) {
        this.alpha = Number(event.target.value);
        this.emitColor();
      },

      applyLayerColor() {
        this.$refs.layer_color.style.backgroundColor = this.layer.color.hex;
        const layer              = GUI.getLayerByName(this.layer.name || '');
        const style              = layer.getStyle();
        style._g3w_options.color = this.layer.color;
        layer.setStyle(style);
      },

      /**
       * @param { string } format
       * @param { string } layerId
       * 
       * @since 3.11.0
       */
      canDownload(layerId) {
        // exclude pdf format. It is used only for single feature download
        return getCatalogLayerById(layerId)?.getDownloadFormats()?.filter(f => 'pdf' !== f)?.length;
      },

      /**
       * @param { 'top', 'bottom' } position 
       */
      setLayerPosition(position) {
        if (position !== this.layer.position) {
          this.layer.position = position;
          const layer = GUI.getLayerById(this.layer.id);
          layer.setZIndex(({ top: GUI.layersCount, bottom: 0 })[position]);
          layer.set('position', position);
          this.closeMenu();
        }
      },

      /**
       * @TODO refactor this, almost the same as: `CatalogTree.vue::zoomToLayer(layer))`
       *
       * @FIXME add description
       *
       * @param layer
       */
      zoomToLayer(layer) {
        try {
          let bbox = [layer.bbox.minx, layer.bbox.miny, layer.bbox.maxx, layer.bbox.maxy];
          const epsg = normalizeEpsg(layer.crs || layer.epsg) || GUI.getEpsg();
          bbox = epsg === GUI.getEpsg() ? bbox : ol.proj.transformExtent(bbox, epsg, GUI.getEpsg());
          const geometry = ol.extent.containsExtent(ApplicationState.project.state.extent, bbox) ? bbox : ApplicationState.project.state.extent;
          const view = GUI.getMap().getView();
          view.animate(
            { duration: 200, center:     view.getCenter() },
            { duration: 200, resolution: view.getResolution() }
          );
          view.fit(geometry);
        } catch(e) {
          console.warn(e);
          GUI.showUserMessage({
            type:        'alert',
            message:     `${e.message}`,
            textMessage: true,
          })
        }
        this.closeMenu();
      },
      
      /**
       * @TODO refactor this, almost the same as: `CatalogTree.vue::canZoom(layer))`
       *
       * Check if layer has bbox property
       *
       * @param layer
       */
      canZoom(layer) {
        return (layer.bbox && [layer.bbox.minx, layer.bbox.miny, layer.bbox.maxx, layer.bbox.maxy].find(coord => coord > 0));
      },

      getGeometryType(layerId, external=false) {
        const layer = external ? ApplicationState.catalog.external.vector.find(l => layerId === l.id) : getCatalogLayerById(layerId);
        if (layer) {
          const type = external ? layer.geometryType : layer.config.geometrytype;
          return layer && 'NoGeometry' !== type && type || '';
        }
        return '';
      },

      showAttributeTable(layer) {
        if (layer.projectLayer) {
          getCatalogLayerById(layer.id).openAttributeTable();
        } else {
          this.openExternalAttributeTable(layer);
        }
        this.closeMenu();
      },

      /**
       * Open attribute table of an external vector layer (client side data)
       *
       * @since 4.1.0
       */
      openExternalAttributeTable(layer) {
        const features = GUI.getLayerByName(layer.name).getSource().getFeatures();
        //get feature properties excluding geometry and undefined keys
        const geometryFields = layer.geolayer
          ? new Set(features.map(f => f.getGeometryName()).filter(Boolean))
          : new Set();
        const props = f => Object.fromEntries(
          Object.entries(f.getProperties()).filter(([key]) => 'undefined' !== key && !geometryFields.has(key))
        );
        const headers  = [...new Set(features.flatMap(f => Object.keys(props(f))))].map(name => ({ name, label: name }));
        const text     = v => String(v ?? '').toLowerCase();
        // Table's field renderer uses v-html, so escape values only after filtering and sorting.
        const plainText = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const geojson  = new ol.format.GeoJSON();
        let pageLength;

        new (Vue.extend(Table))({
          layer: {
            state: {
              id:        layer.id,
              geolayer:  layer.geolayer,
              filter:    { active: false, pagination: false, current: null },
              selection: { active: false, fids: new Set() },
            },
            getId:                       () => layer.id,
            getTitle:                    () => layer.title,
            isGeoLayer:                  () => false,
            getTableHeaders:             () => headers,
            getRelations:                () => ({ getArray: () => [] }),
            hasRelations:                () => false,
            getAttributeTablePageLength: () => pageLength,
            setAttributeTablePageLength: l => pageLength = l,
            isSelected:                  () => false,
            clearSelectionFids()         {},
            toggleToken()                {},
            on()                         {},
            off()                        {},
            async getDataTable({ field, search, ordering, page = 1, page_size } = {}) {
              let rows = features.map(f => ({ id: f.getId(), properties: props(f), feature: f }));
              if (search) {
                rows = rows.filter(r => Object.values(r.properties).some(v => text(v).includes(text(search))));
              }
              // column filters: "name|ilike|value|AND,name2|ilike|value2"
              (field ? field.split('|AND,') : []).forEach(cond => {
                const [name, value] = cond.replace(/\|AND$/, '').split('|ilike|');
                rows = rows.filter(r => text(r.properties[name]).includes(text(value)));
              });
              if (ordering) {
                const desc = ordering.startsWith('-');
                const name = desc ? ordering.slice(1) : ordering;
                rows.sort((a, b) => String(a.properties[name] ?? '').localeCompare(String(b.properties[name] ?? ''), undefined, { numeric: true }) * (desc ? -1 : 1));
              }
              const start = (page - 1) * Number(page_size || rows.length);
              return {
                count:    rows.length,
                features: (page_size ? rows.slice(start, start + Number(page_size)) : rows).map(({ id, properties, feature }) => ({
                  id,
                  properties: Object.fromEntries(Object.entries(properties).map(([name, value]) => [name, plainText(value)])),
                  geometry: feature.getGeometry() && geojson.writeGeometryObject(feature.getGeometry()),
                })),
              };
            },
          },
        });
      },

      async showMetadata(layerId){
        this.closeMenu();
        $('#modal-metadata').modal('show');
        if (layerId) {
          setTimeout(() => {
            document.querySelector('#modal-metadata [href="#metadata_layers"]').click();
            setTimeout(() => {
              //close all open details eventually
              document.querySelectorAll('#metadata_layers summary').forEach(s => s.parentElement.removeAttribute('open'));
              const dom = document.querySelector(`summary:has(+ ul a[href="#layer_general_${layerId}"])`);
              //skin when no layer is found on layers metadata tab
              if (!dom) {
                return;
              }
              dom.scrollIntoView();
              //click if only is no open tab
              if (!dom.parentElement.hasAttribute('open')) {
                dom.click();
              }
            });
          });
        } else {
          setTimeout(() => {
            document.querySelector('#modal-metadata [href="#metadata_general"]').click();
          });
        }
      },

      async setLayerStyle(style) {
        try {
          //change layer style
          await getCatalogLayerById(this.layer.id).changeStyle(style);
          ApplicationState.map_theme.theme = null; // @since 4.0.7 on group or layer change , set map_theme null
        } catch (e) {
          console.warn(e);
        }
        this.closeMenu();
      },

      /**
       * Set current filter
       *
       * @param filter
       *
       * @since 3.9.0
       */
      async setLayerFilter(filter) {
        const changed = (
          null === this.layer.filter.current ||
          filter.fid !== this.layer.filter.current.fid 
        );
        const layer = getCatalogLayerById(this.layer.id);
        if (changed) {
          await layer.applyToken(filter);
        } else {
          await layer.deleteToken();
        }
        layer.change();
        this.closeMenu();
      },

      /**
       * Delete filter from saved filters
       *
       * @param fid
       *
       * @returns { Promise<void> }
       *
       * @since 3.9.0
       */
      async deleteFilter(fid) {
        const layer  = getCatalogLayerById(this.layer.id);
        // No found catalog layer
        if (!layer) { return }
        const change = fid === this.layer.fid;
        await layer.deleteToken(fid);
        if (change) { layer.change() }
        this.closeMenu();
      },

      /**
       * Context menu: toggle "styles" submenu handling its correct horizontal and vertical alignment
       * 
       * @param { string } menu
       * @param { HTMLElement } target
       */
      async showMenu(e) {
        const li = e.target.closest('li');
        const ul = li && li.querySelector('ul');
        if (ul) {
          const menuRect = this.$refs.menu.getBoundingClientRect();
          const itemRect = li.getBoundingClientRect();
          const maxHeight = window.innerHeight - 16;
          const colorSubmenu = ul.classList.contains('g3w-color-submenu');
          ul.style.position = 'fixed';
          ul.style.maxHeight = colorSubmenu ? 'none' : `${maxHeight}px`;
          ul.style.left = `${menuRect.right - 2}px`;
          if (menuRect.right + ul.offsetWidth > window.innerWidth - 8) {
            ul.style.left = `${menuRect.left - ul.offsetWidth + 2}px`;
          }
          ul.style.top = `${Math.max(8, Math.min(itemRect.top, window.innerHeight - ul.offsetHeight - 8))}px`;
          ul.style.bottom = 'auto';
          ul.style.marginTop = '-5px';

          if (colorSubmenu) {
            ul.style.overflowY = 'visible';
            return;
          }

          ul.style.overflowY = 'auto';
        }
      },

      /**
       * @since 3.10.0
       */
      canOpenAttributeTable(layer) {
        return layer.openattributetable;
      },

      /**
       * @since 3.10.0
       */
      isExternalLayer(layer) {
        return !layer.projectLayer;
      },

      /**
       * @since 4.1.0
       */
      isExternalImageLayer(layer) {
        return !layer.projectLayer && ['wms', 'tms'].includes(layer._type);
      },

      /**
       * @since 3.8.3
       */
      isExternalVectorLayer(layer) {
        return !layer.projectLayer && 'vector' === layer._type && false !== layer.geolayer;
      },

      /**
       * @since 3.8.3
       */
      canShowStylesMenu(layer) {
        return layer?.styles?.length > 1;
      },

      /**
       * @returns { boolean } whether it can show filters menu
       *
       * @since 3.9.0
       */
      canShowFiltersMenu(layer) {
        return layer?.filters?.length > 0;
      },

      /**
       * @since 3.8.3
       */
      hasMetadata(layer) {
        return layer?.metadata;
      },

      /**
       * @since 3.8.3
       */
      canShowOpacityPicker(layer) {
        return layer.geolayer && layer.visible;
      },

      /**
       * @param {{ id:? string, value: number }}
       * 
       * @fires GUI~layer-change-opacity since 4.1.0
       * 
       * @since 3.11.0
       */
      onLayerOpacity() {
        if (this.isExternalImageLayer(this.layer) || this.isExternalVectorLayer(this.layer)) {
           GUI.getLayerById(this.layer.id)?.setOpacity(Number(this.layer.opacity));
        } else {
          getCatalogLayerById(this.layer.id)?.change?.();
        }

      },

      /**
       * @since 4.1.0
       */
      async copyCoords() {
        this.closeMenu();
        const map    = GUI.getMap();
        const view   = map.getView();
        view.animate({ center: this.map_coords, zoom: view.getZoom(), duration: 200 });
        copyUrl(this.map_coords.join(', '));
      },

      /**
       * @since 4.1.0
       */
      async queryCoords() {
        this.closeMenu();
        try {
          const project = ApplicationState.project;
          await GUI.getData('query:coordinates', {
            inputs: {
              coordinates:           this.map_coords,
              feature_count:         project.state.feature_count || 5,
              query_point_tolerance: project.getQueryPointTolerance(),
              multilayers:           [].concat(project.state.querymultilayers).includes(this.name),
            }
          });
        } catch(e) {
          console.warn('Error running spatial query: ', e)
        }
      },

      /**
       * @since 4.1.0
       */
      zoomIn() {
        this.closeMenu();
        const map    = GUI.getMap();
        const view   = map.getView();
        view.animate({ center: this.map_coords, zoom: view.getZoom() + 1, duration: 200 });
      },

      /**
       * @since 4.1.0
       */
      zoomOut() {
        this.closeMenu();
        const map    = GUI.getMap();
        const view   = map.getView();
        view.animate({ center: this.map_coords, zoom: view.getZoom() - 1, duration: 200 });
      },

      /**
       * @since 4.1.0
       */
      zoomHome() {
        this.closeMenu();
        const map = GUI.getMap();
        const view = map.getView();
        const extent = GUI.project.state.extent;
        view.fit(extent, { duration: 200 });
      },

      /**
       * @since 4.1.0
       */
      showStreetView() {
        this.closeMenu();
        GUI.getMapControl('streetview').showStreetView(this.map_coords);
      },

      /**
       * @since 4.1.0
       */
      showAnnotation() {
        this.closeMenu();
        GUI.getMapControl('annotation').toggle();
      },

      /**
       * @since 4.1.0
       */
      showLegend() {
        this.closeMenu();
        GUI.showLegendPanel();
      },

      /**
       * @since 4.1.0
       */
      takeScreenshot() {
        this.closeMenu();
        GUI.getMapControl('screenshot').toggle(true);
      },

      /**
       * @since 4.1.0
       */
      async showEmbedModal() {
        this.closeMenu();
        await GUI.getPermalink(new URL(window.location.href), {});
      },

    },

    /**
     * @listens GUI~context-menu
     */
    async created() {

      GUI.on('context-menu', this.onShowContextMenu);
      
      // auto-close context menu on Esc key
      document.addEventListener('keyup', e => {
        if ('Escape' === e.key) {
          this.closeMenu();
        }
      });

      // auto-close context menu when clicking outside
      document.addEventListener('click', e => {
        if (this.context && !this.$el.contains(e.target)) {
          e.stopPropagation();
          this.closeMenu();
        }
      }, true);

      await GUI.isReady();
      await GUI.isMapReady()

      // handle click on map
      GUI.getMap().on(['singleclick', 'contextmenu'], e => {
        const ctx  = 'contextmenu' == e.type;
        const ctrl = GUI.getCurrentToggledMapControl();
        // avoid conflict with measure control (right click to undo last added vertex)
        if ('measure' === ctrl?.name || false === GUI.getMap().get('can_show_context_menu')) {
          return;
        }
        // suppress built-in context menu (from browser)
        if (ctx) {
          e.preventDefault();
        }
        // show our custom context menu
        if (ctx || !ctrl) {
          this.map_coords = GUI.getMap().getCoordinateFromPixel([e.pixel[0], e.pixel[1]]);
          GUI.emit('context-menu', e.originalEvent);
        }
      });
    
    },


  };
</script>

<style scoped>
.g3w-color-picker                         { display: grid; gap: 8px; width: 100%; color: #263238; }
.g3w-color-picker-heading                 { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 600; }
.g3w-color-picker-label                   { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 6px 8px; margin: 0; font-weight: 600; }
.g3w-color-picker output                  { color: #53636b; font: 12px monospace; }
.g3w-color-picker-plane                   { position: relative; aspect-ratio: 2 / 1; overflow: hidden; border-radius: 3px; cursor: crosshair; touch-action: none; background-image: linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent); }
.g3w-color-picker-plane:focus-visible     { outline: 2px solid var(--skin-focus); outline-offset: 2px; }
.g3w-color-picker-indicator               { position: absolute; width: 14px; height: 14px; border: 2px solid #fff; border-radius: 50%; box-shadow: 0 0 0 1px #1e292e, 0 1px 3px #0008; transform: translate(-50%, -50%); pointer-events: none; }
.g3w-color-picker input[type="range"]     { grid-column: 1 / -1; width: 100%; margin: 0; cursor: pointer; }
.g3w-color-picker-hue                     { height: 14px; border-radius: 7px; appearance: none; background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
.g3w-color-picker-hue::-webkit-slider-thumb { width: 18px; height: 18px; border: 2px solid #fff; border-radius: 50%; appearance: none; background: #fff; box-shadow: 0 1px 4px #0008; }
.g3w-color-picker-hue::-moz-range-thumb   { width: 14px; height: 14px; border: 2px solid #fff; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px #0008; }
.g3w-color-picker-opacity                 { accent-color: var(--skin-color); }
</style>