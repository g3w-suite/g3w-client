<!--
  @file List saved searches and open the query builder.
  @since v3.7
-->

<template>
  <ul
    id    = "g3w-search"
    class = "treeview-menu g3w-search g3w-tools menu-items"
  >

    <!-- SAVED SEARCHES (from g3w-admin) -->
    <li
      v-for    = "search in state.searches"
      class               = "menu-item"
      @click              = "showPanel(search)"
      @keydown.enter.stop = "showPanel(search)"
      @keydown.space.stop.prevent = "showPanel(search)"
      role                = "button"
      tabindex            = "0"
      
    >
      <i aria-hidden = "true" class = "far fa-circle"></i>
      <span>{{ search.name }}</span>
    </li>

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
            data-placement = "bottom"
            @click.stop    = "remove(search, i)"
            style          = "color: red;margin-right: 5px;"
          ></button>
          <span>{{ search.name }}</span>
          <button
            type           = "button"
            class          = "fas fa-play"
            title          = "Run"
            data-placement = "bottom"
            @click.stop    = "run(search)"
            style          = "color: green;margin-left: auto;"
          ></button>
        </div>
      </div>
    </li>

    <!-- QUERY BUILDER -->
    <li
      class               = "menu-item"
      @click.stop         = "showQueryBuilderPanel"
      @keydown.enter.stop = "showQueryBuilderPanel"
      @keydown.space.stop.prevent = "showQueryBuilderPanel"
      role                = "button"
      tabindex            = "0"
    >
      <i aria-hidden = "true" class = "fas fa-calculator"></i>
      <span v-t = "'Advanced search'"></span>
    </li>

  </ul>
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
    };
  },

  methods: {
    /**@since 4.1.0  ORIGINAL SOURCE: src/g3w-app.js@v4.0.0*/
    showQueryBuilderPanel() {
      this.closeSearchDialog();
      GUI.closeContent();
      GUI.closeSideBar();
      return new Panel({
        title: _('Advanced search'),
        show: true,
        vueComponentObject: vueComp
      });
    },

    showPanel(config = {}) {
      this.closeSearchDialog();
      this.$options.service.showPanel(config);
    },

    closeSearchDialog() {
      this.$el.closest('.search-dialog')?.close();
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
      this.closeSearchDialog();
      const opts = {
        id:            search.id,
        name:          search.name,
        layerId:       search.layerId,
        filter:        search.filter,
        title:         _('Advanced search'),
        show:          true,
      };
      opts.internalPanel = new (Vue.extend(vueComp))({ options: opts });
      new Panel(opts);
    },

    /**
     * ORIGINAL SOURCE: src/services/querybuilder.js@v3.9.3
     */
    async run(search) {
      this.closeSearchDialog();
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
  gap: 4px;
  padding: 6px 10px 12px;
}
#g3w-search > li {
  display: flex;
  align-items: center;
  min-height: 40px;
  margin: 0 0 4px;
  padding: 6px 9px;
  border: 1px solid transparent;
  border-radius: 4px;
  background-color: hsl(from var(--bgcolor) h s calc(l + 4));
  transition: background-color .15s ease, border-color .15s ease;
}
#g3w-search > li:hover,
#g3w-search > li:focus-visible {
  border-color: hsl(from var(--skin-color) h s calc(l + 12));
  background-color: hsl(from var(--bgcolor) h s calc(l + 10));
}
#g3w-search > li:focus-visible {
  outline: 2px solid var(--skin-color);
  outline-offset: 1px;
}
#g3w-search > li > span {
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
#g3w-search li i {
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
  text-shadow: 0 2px 5px rgba(0,0,0,.3);
  flex: 0 0 24px;
  min-height: 24px;
  padding: 0;
  border: none;
  background-color: unset;
}

@media (prefers-reduced-motion: reduce) {
  #g3w-search > li { transition: none; }
}
</style>