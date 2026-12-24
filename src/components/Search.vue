<!--
  @file List saved searches and open the query builder.
  @since v3.7
-->

<template>
  <div
    id    = "g3w-search"
    class = "treeview-menu g3w-search g3w-tools menu-items"
  >
    <button
      v-if = "activePanel"
      type = "button"
      class = "search-back"
      :aria-label = "$t('back')"
      @click = "backToSearches"
    ><i class = "fas fa-chevron-left" aria-hidden = "true"></i>{{ $t('back') }}</button>

    <div v-show = "!activePanel" class = "search-list-view">
      <button
        type = "button"
        class = "search-advanced"
        @click.stop = "showQueryBuilderPanel"
      >
        <i aria-hidden = "true" class = "fas fa-calculator"></i>
        <span v-t = "'Advanced search'"></span>
      </button>

      <div class = "search-list" :class = "{ 'with-personal-searches': state.querybuildersearches.length }">
      <section class = "search-group search-group-project" aria-labelledby = "project-searches-title">
      <h3 id = "project-searches-title">{{ $t('Project searches') }}</h3>
      <p v-if = "!state.searches.length" class = "search-empty">
        <i class = "far fa-folder-open" aria-hidden = "true"></i>
        <span>{{ $t('No project searches available') }}</span>
      </p>
      <ul v-else>
        <li
          v-for    = "search in state.searches"
          :key     = "search.id || search.name"
          class    = "menu-item"
          @click   = "showPanel(search)"
          @keydown.enter.stop = "showPanel(search)"
          @keydown.space.stop.prevent = "showPanel(search)"
          role     = "button"
          tabindex = "0"
        >
          <i aria-hidden = "true" class = "far fa-circle"></i>
          <span>{{ search.name }}</span>
        </li>
      </ul>
      </section>

      <section v-if = "state.querybuildersearches.length" class = "search-group search-group-personal" aria-labelledby = "personal-searches-title">
      <h3 id = "personal-searches-title">{{ $t('Personal searches') }}</h3>
      <ul>
        <!-- ORIGINAL SOURCE: src/components/QueryBuilderSearch.vue@v3.9.3 -->
        <li
          v-for = "(search, i) in state.querybuildersearches"
          :key  = "search.id"
        >
          <div style = "position:relative" @click = "edit(search)">
            <div v-if = "search.qbloading" class = "bar-loader" style = "border: 0"></div>
            <div class = "search-tools">
              <button
                type           = "button"
                class          = "fas fa-trash"
                title          = "Delete"
                :aria-label    = "$t('delete')"
                data-placement = "bottom"
                @click.stop    = "remove(search, i)"
              ></button>
              <span>{{ search.name }}</span>
              <button
                type           = "button"
                class          = "fas fa-play"
                title          = "Run"
                :aria-label    = "$t('Run')"
                data-placement = "bottom"
                @click.stop    = "run(search)"
              ></button>
            </div>
          </div>
        </li>
      </ul>
      </section>
      </div>
    </div>
    <div v-show = "activePanel" ref = "panelHost" class = "search-panel-host"></div>
  </div>
</template>

<script>
import Panel                       from 'g3w-panel';
import ApplicationState            from 'g3w-state'
import GUI                         from 'g3w-app';
import { createFilterFromString }  from 'utils/createFilterFromString';
import { getCatalogLayerById }     from 'utils/getCatalogLayerById';

import vueComp                     from 'components/QueryBuilder.vue';
import { gettext as _ }            from 'g3w-i18n';

export default {

  /** @since 3.8.6 */
  name: 'search',

  data() {
    return {
      state: this.state || {},
      activePanel: null,
    };
  },

  methods: {
    /**@since 4.1.0  ORIGINAL SOURCE: src/g3w-app.js@v4.0.0*/
    showQueryBuilderPanel() {
      return this.openPanel(new Panel({
        title: _('Advanced search'),
        vueComponentObject: vueComp
      }));
    },

    showPanel(config = {}) {
      return this.openPanel(this.$options.service.showPanel(config));
    },

    async openPanel(panel) {
      await this.backToSearches();
      this.activePanel = panel;
      await this.$nextTick();
      return panel.mount(this.$refs.panelHost);
    },

    async backToSearches() {
      if (this.activePanel) {
        const panel = this.activePanel;
        this.activePanel = null;
        await panel.unmount();
      }
    },

    /**
     * ORIGINAL SOURCE: src/services/querybuilder.js@v3.9.3
     */
    async remove(search, index) {
      const ok = await GUI.confirm(_('Do you want delete it?'));

      if (!ok) {
        return;
      }

      const item     = window.localStorage.getItem('QUERYBUILDERSEARCHES');
      const items    = item ? JSON.parse(item) : undefined;
      const pid      = ApplicationState.project.getId();
      const searches = (items ? items[pid] || [] : []).filter(item => search.id !== item.id);

      if (searches.length) {
        items[pid] = searches;
      } else {
        delete items[pid];
      }

      try {
        if (Object.keys(items).length) {
          window.localStorage.setItem('QUERYBUILDERSEARCHES', JSON.stringify(items));
        } else {
          window.localStorage.removeItem('QUERYBUILDERSEARCHES');
        }
      } catch(e) {
        console.warn(e);
      }

      this.state.querybuildersearches.splice(index, 1); // remove item
    },

    edit(search) {
      const opts = {
        id:            search.id,
        name:          search.name,
        layerId:       search.layerId,
        filter:        search.filter,
        title:         _('Advanced search'),
        show:          true,
      };
      opts.internalPanel = new (Vue.extend(vueComp))({ options: opts });
      this.openPanel(new Panel({ ...opts, show: false, internalPanel: opts.internalPanel }));
    },

    /**
     * ORIGINAL SOURCE: src/services/querybuilder.js@v3.9.3
     */
    async run(search) {
      search.qbloading = true;
      try {
        const layer = getCatalogLayerById(search.layerId);
        await GUI.getData('search:features', {
          inputs: {
            layer,
            filter: createFilterFromString({ layer, filter: search.filter }),
            feature_count: 100,
          },
          outputs: true,
        });
      } catch(e) {
        console.warn(e);
        GUI.showUserMessage({ type: 'alert', message: 'An error occurs. Please check the query', autoclose: true });
      }
      search.qbloading = false;
    },

  },

};
</script>

<style scoped>
#g3w-search {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 6px 10px 12px;
}
.search-list-view {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.search-list {
  display: grid;
  flex: 1;
  grid-template-columns: 1fr;
  grid-template-rows: minmax(0, 1fr);
  gap: 16px;
  min-height: 0;
}
.search-list.with-personal-searches {
  grid-template-columns: minmax(0, 2fr) minmax(220px, 1fr);
}
.search-advanced {
  width: 100%;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}
.search-advanced:hover,
.search-advanced:focus-visible {
  border-color: hsl(from var(--skin-color) h s calc(l + 12));
  background-color: hsl(from var(--bgcolor) h s calc(l + 10));
}
.search-advanced:focus-visible {
  outline: 2px solid var(--skin-color);
  outline-offset: 1px;
}
.search-back {
  position: absolute;
  z-index: 2;
  top: 16px;
  right: 76px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 44px;
  margin: 0;
  padding: 6px 10px;
  border: 1px solid #aabcc1;
  border-radius: 6px;
  color: #245b67;
  background: #fff;
  font-weight: 700;
}
.search-panel-host {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
}
.search-group {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.search-group h3 {
  margin: 0 0 8px;
  padding-bottom: 7px;
  border-bottom: 1px solid #c9d6d9;
  color: #36505a;
  font-size: 1.25rem;
  font-weight: 700;
}
.search-group-personal {
  padding-left: 16px;
  border-left: 1px solid #d6e0e2;
}
.search-group ul {
  min-height: 0;
  margin: 0;
  padding: 0 6px 0 0;
  list-style: none;
  overflow-y: auto;
}
.search-group-project ul {
  display: block;
}
.search-empty {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 68px;
  margin: 0;
  padding: 14px;
  border: 1px dashed #b9c8cc;
  border-radius: 8px;
  color: #52666d;
  background: #f8fafb;
}
.search-empty i {
  width: auto;
  flex: 0 0 auto;
  color: #6f8b94;
  font-size: 1.8rem;
}
.search-group li,
.search-advanced {
  display: flex;
  align-items: center;
  min-height: 44px;
  margin: 0 0 4px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background-color: hsl(from var(--bgcolor) h s calc(l + 4));
  transition: background-color .15s ease, border-color .15s ease;
}
.search-advanced {
  margin-bottom: 16px;
  border-color: #aabcc1;
}
.search-group li:hover,
.search-group li:focus-visible {
  border-color: hsl(from var(--skin-color) h s calc(l + 12));
  background-color: hsl(from var(--bgcolor) h s calc(l + 10));
}
.search-group li:focus-visible {
  outline: 2px solid var(--skin-color);
  outline-offset: 1px;
}
.search-group li > span,
.search-advanced > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
li.menu-item {
  padding-right: 20px !important;
}
li.menu-item span {
  display: inline-flex;
  white-space: pre-wrap;
}
#g3w-search li i,
.search-advanced i {
  width: 20px;
  flex: 0 0 20px;
  color: var(--skin-color);
}
.search-tools {
  display:flex;
  align-items: center;
  width: 100%;
  gap: 6px;
}
.search-tools > span {
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.search-tools > button {
  flex: 0 0 24px;
  min-height: 24px;
  padding: 0;
  border: none;
  background-color: unset;
}
.search-tools > button.fa-trash { color: #b42318; }
.search-tools > button.fa-play  { margin-left: auto; color: #087443; }
@media (max-width: 767px) {
  .search-list.with-personal-searches { grid-template-columns: 1fr; grid-template-rows: repeat(2, minmax(0, 1fr)); }
  .search-group-personal { padding: 14px 0 0; border: 0; border-top: 1px solid #d6e0e2; }
}

@media (prefers-reduced-motion: reduce) {
  .search-group li,
  .search-advanced { transition: none; }
}
</style>