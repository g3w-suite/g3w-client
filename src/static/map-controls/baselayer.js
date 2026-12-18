/**
 * @file
 * @since 4.1.0
 */

const ApplicationState  = g3w.state;
const GUI               = g3w.app;
const { XHR, debounce } = g3w.utils;

// wait for map ready
GUI.on('after:setupControls', () => {
  if (ApplicationState.project.state.baselayers.length) {
    new BaseLayerControl();
  }
});

/**
 * CUSTOM MAP CONTROL: "baselayer"
 */
class BaseLayerControl extends ol.control.Control {
  
  #activeLayer = null;

  constructor() {
    super({
      element: Object.assign(document.createElement('div'), { className: 'ol-baselayer-control ol-unselectable ol-control ol-control-tl' }),
      target:  document.querySelector('.g3w-map-controls-left-bottom'),
    });

    // base layers
    this.layers = GUI.getBaseLayers();

    // activate base layer (if any)
    this.#activeLayer = this.layers.find(l => l.state.visible);

    this.element.style.order = -1;

    // open layers control
    this.element.innerHTML = /*html*/`
      <button
        type           = "button"
        class          = "baselayer-toggle"
        popovertarget  = "ol-baselayer-control-popover"
        data-placement = "right"
        title          = "Choose a base layer"
        style          = "
          background-image:    var(--img-url);
          background-repeat:   no-repeat;
          background-position: center;
          border:              1px solid rgba(0,0,0,.8);
          cursor:              pointer;
        "
      ></button>
      <form popover 
        id    = "ol-baselayer-control-popover"
        class = "baselayer-popover"
        style = "
          position-area: top span-right;
          margin-top: ${-140 - (30 * (this.layers.length-1) ) }px;
          ${'position-area' in document.body.style ? ' margin' : 'inset'}:unset;
      ">
        <ul class = "baselayer-list">
          ${
            this.layers.map(layer => /* html */`
              <li data-mapTypeId = "${layer.getId()}">
                <button type = "button" class = "baselayer-option" aria-pressed = "false">
                  <img alt = "" onerror = "this.src = '${GUI.getResourcesUrl()}images/no-image.svg'" loading = "lazy" src = "${this.#getImgURL(layer.getId())}" />
                  <span>${ layer.getTitle() }</span>
                </button>
              </li>`
            ).join('')
          }
        </ul>
      </form>
    `;

    // cycle base layer (when there's only one)
    this.element.querySelector('button').addEventListener('click', e => {
      if (1 === this.layers.length) {
        e.preventDefault();
        this.element.querySelector('ul > li:last-child').click();
      }
    })

    // toggle base layers on click
    this.element.querySelector('ul').addEventListener('click', e => {
      const li    = e.target.closest('li');
      const layer = li && ApplicationState.project.getLayerById(li.getAttribute('data-mapTypeId'));
      if (layer?.isVisible()) {
        this.#activeLayer = null;
      } else if (layer) {
        this.#activeLayer = layer;
      }
      this.#toggleLayer();
    });

    // automatically attach current control to map
    GUI.getMap().addControl(this);

    //Check if base layer is active
    if (this.#activeLayer) {
      this.#toggleLayer();
    }

  }

  #getImgURL(layerId) {
    const baseLayer = this.layers.find(l => layerId === l.getId())?.state;
    // NB: custom icons are stored in media url (by django)
    if (baseLayer?.icon) {
      return `${baseLayer.icon}`;
    }
    if (!baseLayer) {
      return `${GUI.getResourcesUrl()}images/nobaselayer.png`;
    }
    if ('OSM' === baseLayer?.servertype) {
      return `${GUI.getResourcesUrl()}images/osm.png`;
    }
    if ('Bing' === baseLayer?.servertype) {
      return `${GUI.getResourcesUrl()}images/bing${baseLayer.source.subtype}.png`;
    }
    return `${GUI.getResourcesUrl()}images/no-image.svg`;
  }

  /** Keep layer visibility/checked status in sync */
  #toggleLayer() {
    ApplicationState.baseLayerId = this.#activeLayer?.getId();
    const bases = this.element.querySelectorAll('li[data-mapTypeId]');
    for (const base of bases) {
      const active = ApplicationState.baseLayerId == base.getAttribute('data-mapTypeId');
      base.classList.toggle('active', active);
      base.querySelector('button').setAttribute('aria-pressed', active);
    }
    ApplicationState.project.setBaseLayer(ApplicationState.baseLayerId);
    this.element.style.setProperty('--img-url', `url(${this.#getImgURL(this.#activeLayer?.getId())})`);
  }

}