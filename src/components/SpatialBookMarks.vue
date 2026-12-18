<!--
  @file List and navigate to spatial bookmarks.
  @since v3.8
-->

<template>
  <ul
    id     = "g3w-spatial-bookmarks"
    class  = "treeview-menu menu-items"
  >

    <template v-if = "!showaddform">
    <!-- BOOKMARS LIST -->
    <li v-if = "is_staff" class = "content-bookmarks" style = "display: flex; justify-content: space-between; background: transparent; border-radius: 0;cursor: unset;">
      <span>{{ $t('Project Bookmarks') }}</span>
      <a
        :href           = "`https://docs.qgis.org/3.34/${lang}/docs/user_manual/map_views/map_view.html#bookmarking-extents-on-the-map`"
        target          = "_blank"
        :aria-label     = "$t('QGIS Docs')"
        data-i18n-title = "QGIS Docs"
        data-placement  = "right"
        style           = "padding: 5px 0;"
      >
        <i aria-hidden = "true" class = "fa fa-external-link-alt"></i>
      </a>
    </li>

    <template v-for = "bookmark in project_bookmarks">
      <li v-if = "bookmark.nodes">
        <details>
          <summary>{{ bookmark.name }}</summary>
          <ul class = "bookmark-group-items">
            <li v-for = "node in bookmark.nodes"
              @click.stop         = "gotoSpatialBookmark(node)"
              @mouseenter          = "previewBookmark(node)"
              @mouseleave          = "clearPreview"
              @focus.self          = "previewBookmark(node)"
              @blur.self           = "clearPreview"
              @keydown.enter.self.stop = "gotoSpatialBookmark(node)"
              @keydown.space.self.prevent.stop = "gotoSpatialBookmark(node)"
              class               = "spatial-bookmark"
              role                = "button"
              tabindex            = "0"
            >
              <i class = "fas fa-bookmark" aria-hidden = "true" style = "margin-right: 5px; font-size: 0.7em;"></i>
              <span class = "g3w-long-text">{{ node.name }}</span>
              <button
                type           = "button"
                @click.stop    = "shareBookmark(node)" 
                title          = "Share via link"
                :aria-label    = "$t('Share via link')"
                data-placement = "top"
                style          = "margin-left: auto; padding: 5px;"
                class          = "map-theme-action"
              >
                <i aria-hidden="true" class = "fa fa-share-alt"></i>
              </button>
            </li>
          </ul>
        </details>
      </li>
      <li v-else
        @click.stop         = "gotoSpatialBookmark(bookmark)"
        @mouseenter          = "previewBookmark(bookmark)"
        @mouseleave          = "clearPreview"
        @focus.self          = "previewBookmark(bookmark)"
        @blur.self           = "clearPreview"
        @keydown.enter.self.stop = "gotoSpatialBookmark(bookmark)"
        @keydown.space.self.prevent.stop = "gotoSpatialBookmark(bookmark)"
        class               = "spatial-bookmark"
        role                = "button"
        tabindex            = "0"
      >
        <i class = "fas fa-bookmark" aria-hidden = "true" style = "margin-right: 5px; font-size: 0.7em;"></i>
        <span class  = "g3w-long-text">{{ bookmark.name }}</span>
        <button
          type           = "button"
          @click.stop    = "shareBookmark(bookmark)" 
          title          = "Share via link"
          :aria-label    = "$t('Share via link')"
          data-placement = "top"
          class          = "map-theme-action"
          style          = "margin-left: auto; padding: 5px;"
        >
          <i aria-hidden="true" class = "fa fa-share-alt"></i>
        </button>
      </li>
    </template>

    <li
      class = "content-bookmarks"
      style = "display: flex; justify-content: space-between; align-items: center; background: transparent; border-radius: 0;cursor: unset;"
    >
      <span>{{ $t('User Bookmarks') }}</span>
      <button
        type        = "button"
        title       = "add"
        :aria-label = "$t('add')"
        @click.stop = "showAddForm"
        ref         = "add_bookmark_button"
        class       = "map-theme-add"
        style       = "padding: 5px; font-size: 1.2em;"
      >
        <i aria-hidden="true" class = "fas fa-plus-square"></i>
      </button>
    </li>

    <li
      v-for               = "bookmark in user_bookmarks"
      @click.stop         = "gotoSpatialBookmark(bookmark)"
      @mouseenter          = "previewBookmark(bookmark)"
      @mouseleave          = "clearPreview"
      @focus.self          = "previewBookmark(bookmark)"
      @blur.self           = "clearPreview"
      @keydown.enter.self.stop = "gotoSpatialBookmark(bookmark)"
      @keydown.space.self.prevent.stop = "gotoSpatialBookmark(bookmark)"
      class               = "spatial-bookmark"
      role                = "button"
      tabindex            = "0"
    >
      <i class = "fas fa-bookmark" aria-hidden = "true" style = "margin-right: 5px; font-size: 0.7em;"></i>
      <span class = "g3w-long-text">{{ bookmark.name }}</span>
      <button
        type           = "button"
        @click.stop    = "shareBookmark(bookmark)"
        title          = "Share via link"
        :aria-label    = "$t('Share via link')"
        data-placement = "top"
        style          = "margin-left: auto; margin-right: 5px; padding: 5px;"
        class          = "map-theme-action"
      >
        <i aria-hidden="true" class = "fa fa-share-alt"></i>
      </button>

      <button
        type            = "button"
        @click.stop     = "removeBookMark(bookmark.id)" 
        title           = "Delete"
        :aria-label     = "$t('delete')"
        data-placement  = "top"
        class           = "map-theme-action map-theme-delete"
        style           = "padding: 5px;"
      >
        <i aria-hidden="true" class = "fas fa-trash"></i>
      </button>
    </li>
    </template>

    <li v-else class = "add-bookmark-form">
      <button type = "button" class = "bookmark-back" @click = "closeAddForm">
        <i class = "fas fa-chevron-left" aria-hidden = "true"></i> {{ $t('back') }}
      </button>
      <form @submit.prevent = "addBookMark">
        <label for = "add-bookmark">{{ $t('Name of new spatial bookmark') }} *</label>
        <input id = "add-bookmark" type = "text" required class = "form-control" ref="add_bookmark_input" v-model = "addbookmarkinput" />
        <div class = "add-bookmark-actions">
          <button type = "submit" class = "btn btn-success">{{ $t('add') }}</button>
        </div>
      </form>
    </li>

  </ul>
</template>

<script>
  import ApplicationState   from 'g3w-state'
  import GUI                from 'g3w-app';
  import { getUniqueDomId } from 'utils/getUniqueDomId';
  import { normalizeEpsg }  from 'utils/normalizeEpsg';
  import { gettext as _ }   from 'g3w-i18n';

    export default {

    /** @since 3.8.6 */
    name: 'spatial-bookmarks',

    data() {
      const gid             = ApplicationState.project.getId();
      const SAVED_BOOKMARKS = JSON.parse(window.localStorage.getItem('SPATIALBOOKMARKS') || '{}');
      SAVED_BOOKMARKS[gid]  = SAVED_BOOKMARKS[gid] || [];
      window.localStorage.setItem('SPATIALBOOKMARKS', JSON.stringify(SAVED_BOOKMARKS || '{}'));

      return {

        /**
         * true = show add dialog menu
         */
        showaddform: false,

        /**
         * spatial bookmarks saved on current QGIS project
         * 
         * bookmark is an array of Object with follow structure:
         * {
         *   name: <String> Unique identifier of spatial bootmark,
         *   removable: <Boolean> true if set in QGIS project, false if add by user on G3W-SUITE application,
         *   extent: <Array> Contain the map bbox coordinates
         * }
         */

        project_bookmarks: ApplicationState.project.state.bookmarks || [],

        user_bookmarks: SAVED_BOOKMARKS[gid],

        addbookmarkinput: null,

        previewToken: 0,
      }
    },

    computed: {

      /** @since 3.10.0 */
      is_staff() {
        return window.initConfig.user.is_staff;
      },

      /** @since 3.10.0  */
      lang() {
        return ApplicationState.language;
      },

    },

    methods: {

      /**
       * @param bookmark @since 4.1.0
       */
      async shareBookmark({ extent, crs }) {
        await this.gotoSpatialBookmark({ extent, crs });
        GUI.getPermalink(new URL(window.location.href), {});
      },

      addBookMark() {
        this.user_bookmarks.push({
          id:        getUniqueDomId(),
          name:      this.addbookmarkinput,
          extent:    GUI.getMapExtent(),
          removable: true,
          crs:       ApplicationState.project.state.crs
        });

        this.saveUserBookMarks();
        this.closeAddForm();
      },

      removeBookMark(id) {
        this.clearPreview();
        this.user_bookmarks = this.user_bookmarks.filter(b => id !== b.id);
        this.saveUserBookMarks();
      },

      saveUserBookMarks() {
        const gid             = ApplicationState.project.getId();
        const SAVED_BOOKMARKS = JSON.parse(window.localStorage.getItem('SPATIALBOOKMARKS') || '{}');
        SAVED_BOOKMARKS[gid]  = this.user_bookmarks || [];
        window.localStorage.setItem('SPATIALBOOKMARKS', JSON.stringify(SAVED_BOOKMARKS || '{}'));
      },

      async showAddForm() {
        this.addbookmarkinput = null;
        this.showaddform      = true;
        await this.$nextTick();
        this.$refs.add_bookmark_input?.focus();
      },

      async closeAddForm() {
        this.showaddform = false;
        await this.$nextTick();
        this.$refs.add_bookmark_button?.focus();
      },

      async getBookmarkExtent({ extent, crs }) {
        if (normalizeEpsg(crs) === GUI.getEpsg()) {
          return extent;
        }
        const projection = await ApplicationState.projections.set(crs);
        return ol.proj.transformExtent(extent, projection, GUI.getProjection());
      },

      async previewBookmark(bookmark) {
        const token  = ++this.previewToken;
        const extent = await this.getBookmarkExtent(bookmark);
        if (token === this.previewToken) {
          GUI.highlight(ol.geom.Polygon.fromExtent(extent), { zoom: false, duration: Infinity });
        }
      },

      clearPreview() {
        this.previewToken++;
        GUI.highlight(false);
      },

      async gotoSpatialBookmark({ extent, crs }) {
        this.clearPreview();
        this.$el.closest('.bookmarks-dialog')?.close();
        // automatically hide sidebar on mobile
        if (window.innerWidth < 767) {
          GUI.hideSidebar();
        }
        // make use of `force: true` parameter to get resolution from computed `extent`
        await GUI.zoomToExtent(await this.getBookmarkExtent({ extent, crs }), { force: true });
      },

    },

    created() {
      this.$on('close', () => {
        this.showaddform = false;
        this.clearPreview();
      });
    },

    beforeDestroy() {
      this.clearPreview();
    },

  };
</script>

<style>
  .content-bookmarks {
    font-weight: bold;
    color: inherit;
    padding: 5px;
    border-bottom: 1px solid #52636b;
    margin-bottom: 2px;
  }

  .bookmarks-dialog #g3w-spatial-bookmarks,
  .bookmarks-dialog #g3w-spatial-bookmarks ul {
    display: block;
    padding: 0;
    margin: 0;
    list-style: none;
  }

  .bookmarks-dialog #g3w-spatial-bookmarks {
    color: #263238;
  }

  .bookmarks-dialog .content-bookmarks {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 16px 0 8px;
    padding: 8px 10px;
    border: 0;
    border-radius: 8px;
    color: #36505a;
    background: #edf3f4 !important;
  }

  .bookmarks-dialog .content-bookmarks:first-child {
    margin-top: 0;
  }

  .bookmarks-dialog details {
    margin: 0 0 10px;
    overflow: hidden;
    border: 1px solid #d6e0e2;
    border-radius: 8px;
    background: #fff;
  }

  .bookmarks-dialog .bookmark-group-items {
    padding: 10px 8px 2px !important;
  }

  .bookmarks-dialog summary {
    padding: 12px 14px !important;
    color: #263238;
    background: #f4f7f8;
    cursor: pointer;
  }

  .spatial-bookmark {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    justify-content: space-between;
    padding: 8px 10px !important;
  }

  .bookmarks-dialog .spatial-bookmark {
    margin-bottom: 8px;
    border: 1px solid #d6e0e2;
    border-radius: 8px;
    color: #263238 !important;
    background: #f4f7f8;
  }

  .spatial-bookmark:hover,
  .spatial-bookmark:focus-visible {
    color: #163e49 !important;
    background-color: #e4f0f2;
  }

  .bookmarks-dialog .spatial-bookmark > .map-theme-action {
    flex: 0 0 36px;
    width: 36px;
    height: 36px;
    border-radius: 50%;
  }

  .spatial-bookmark:focus-visible {
    outline: 2px solid #245b67;
    outline-offset: 2px;
  }

  .bookmarks-dialog .add-bookmark-form {
    margin: 0 0 8px;
    padding: 12px;
    border: 1px solid #d6e0e2;
    border-radius: 8px;
    background: #fff;
  }

  .bookmarks-dialog .add-bookmark-form label {
    display: block;
    margin-bottom: 6px;
  }

  .bookmark-back {
    min-height: 44px;
    margin-bottom: 12px;
    padding: 6px 10px;
    border: 1px solid #aabcc1;
    border-radius: 6px;
    color: #245b67;
    background: #fff;
    font-weight: 700;
  }

  .bookmarks-dialog .bookmark-back {
    position: absolute;
    z-index: 2;
    top: 16px;
    right: 76px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    margin: 0;
  }

  .bookmarks-dialog:has(.bookmark-back) .map-themes-header h2 {
    padding-right: 100px;
  }

  .bookmarks-dialog:has(.bookmark-back) .dialog-close-button {
    align-self: flex-start;
  }

  .bookmark-back:focus-visible {
    outline: 2px solid #245b67;
    outline-offset: 2px;
  }

  .bookmarks-dialog .add-bookmark-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }

  .bookmarks-dialog .add-bookmark-actions .btn-success {
    min-width: 120px;
    min-height: 44px;
    border: 0;
    border-radius: 8px;
    color: #fff;
    background: #087343;
    font-weight: 700;
  }

  .bookmarks-dialog .add-bookmark-actions .btn-success:hover {
    background: #075c37;
  }

  .bookmarks-dialog .add-bookmark-actions .btn-success:focus-visible {
    outline: 3px solid #176b83;
    outline-offset: 2px;
  }

  #add-bookmark:user-invalid {
    outline: 2px solid red;
  }

  ul#g3w-spatial-bookmarks > li > details > *                     { padding: 5px; }
  ul#g3w-spatial-bookmarks > li > details > summary               { user-select: none; }
  ul#g3w-spatial-bookmarks > li > details       > summary::marker { content: "\f0da\a0\a0"; font-family: "Font Awesome 5 Free"; font-weight: 900; }
  ul#g3w-spatial-bookmarks > li > details[open] > summary::marker { content: "\f0d7\a0\a0"; }
  ul#g3w-spatial-bookmarks > li > details[open] > summary         { border-bottom: 2px solid #2c3b41; }
</style>