import { BUILDING_LIST, CITY_HUB_CONFIG, getBuildingById } from '../data/buildings.js';
import { FARM_SEED_LIST, getSeedRewardAmount } from '../data/farm.js';
import { PROGRESSION_CONFIG, getExpToNextLevel } from '../data/progression.js';
import { getSpireSweepStatus } from '../data/spire.js';
import { CityAmbientVfx } from './cityAmbientVfx.js';

const CITY_LAYOUT_STORAGE_KEY = 'than_khuc_city_layout_overrides_v1';

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function getBuildingSvg(buildingId) {
  if (buildingId === 'town_hall') {
    return `
      <svg class="city-bldg-svg" viewBox="0 0 180 140" aria-hidden="true">
        <defs>
          <linearGradient id="thRoof" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffe58c"/>
            <stop offset="55%" stop-color="#c9912b"/>
            <stop offset="100%" stop-color="#7c4e12"/>
          </linearGradient>
          <linearGradient id="thStone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#5d5066"/>
            <stop offset="100%" stop-color="#2a2234"/>
          </linearGradient>
        </defs>
        <ellipse cx="90" cy="120" rx="74" ry="13" fill="rgba(0,0,0,0.45)"/>
        <rect x="26" y="76" width="128" height="44" rx="4" fill="url(#thStone)" stroke="#d3a84f" stroke-width="2"/>
        <rect x="40" y="54" width="22" height="66" rx="2" fill="url(#thStone)" stroke="#b68a39" stroke-width="1.5"/>
        <rect x="118" y="54" width="22" height="66" rx="2" fill="url(#thStone)" stroke="#b68a39" stroke-width="1.5"/>
        <polygon points="34,54 51,26 68,54" fill="url(#thRoof)" stroke="#fff0b3" stroke-width="1.5"/>
        <polygon points="112,54 129,26 146,54" fill="url(#thRoof)" stroke="#fff0b3" stroke-width="1.5"/>
        <rect x="64" y="42" width="52" height="78" rx="3" fill="#463a52" stroke="#f0c969" stroke-width="2"/>
        <polygon points="55,44 90,6 125,44" fill="url(#thRoof)" stroke="#fff2be" stroke-width="2"/>
        <circle cx="90" cy="27" r="7" fill="#fff6cc" opacity="0.9"/>
        <rect x="76" y="88" width="28" height="32" rx="14" fill="#1e130c" stroke="#f4d47e" stroke-width="2"/>
        <rect x="75" y="58" width="10" height="16" rx="5" fill="#ffd970" opacity="0.85"/>
        <rect x="95" y="58" width="10" height="16" rx="5" fill="#ffd970" opacity="0.85"/>
        <rect x="88" y="0" width="4" height="12" fill="#ffe89c"/>
      </svg>
    `;
  }
  if (buildingId === 'academy') {
    return `
      <svg class="city-bldg-svg" viewBox="0 0 180 140" aria-hidden="true">
        <defs>
          <linearGradient id="acDome" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#8be9ff"/>
            <stop offset="50%" stop-color="#2c7ec9"/>
            <stop offset="100%" stop-color="#1b2d5c"/>
          </linearGradient>
          <linearGradient id="acStone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#4e5272"/>
            <stop offset="100%" stop-color="#222338"/>
          </linearGradient>
        </defs>
        <ellipse cx="90" cy="120" rx="68" ry="12" fill="rgba(0,0,0,0.45)"/>
        <rect x="34" y="70" width="112" height="50" rx="4" fill="url(#acStone)" stroke="#7ccdff" stroke-width="2"/>
        <path d="M48,70 C48,26 132,26 132,70 Z" fill="url(#acDome)" stroke="#b5f0ff" stroke-width="2"/>
        <ellipse cx="90" cy="70" rx="44" ry="8" fill="#1e2a4a" stroke="#90dbff" stroke-width="1.5"/>
        <polygon points="90,10 96,26 90,34 84,26" fill="#a8f3ff" stroke="#ffffff" stroke-width="1"/>
        <rect x="78" y="88" width="24" height="32" rx="12" fill="#13192b" stroke="#8fd9ff" stroke-width="2"/>
        <rect x="49" y="84" width="12" height="18" rx="6" fill="#7be3ff" opacity="0.85"/>
        <rect x="119" y="84" width="12" height="18" rx="6" fill="#7be3ff" opacity="0.85"/>
        <line x1="65" y1="70" x2="65" y2="120" stroke="#9bd7ff" stroke-width="2" opacity="0.55"/>
        <line x1="115" y1="70" x2="115" y2="120" stroke="#9bd7ff" stroke-width="2" opacity="0.55"/>
      </svg>
    `;
  }
  if (buildingId === 'farm') {
    return `
      <svg class="city-bldg-svg" viewBox="0 0 180 140" aria-hidden="true">
        <defs>
          <linearGradient id="fmRoof" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#e5b856"/>
            <stop offset="100%" stop-color="#8c5a18"/>
          </linearGradient>
          <linearGradient id="fmSoil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#614228"/>
            <stop offset="100%" stop-color="#362213"/>
          </linearGradient>
        </defs>
        <ellipse cx="90" cy="120" rx="76" ry="13" fill="rgba(0,0,0,0.45)"/>
        <polygon points="18,112 72,82 162,82 132,118" fill="url(#fmSoil)" stroke="#b38c4c" stroke-width="2"/>
        <line x1="36" y1="106" x2="126" y2="106" stroke="#855a34" stroke-width="4" stroke-linecap="round"/>
        <line x1="50" y1="95" x2="140" y2="95" stroke="#855a34" stroke-width="4" stroke-linecap="round"/>
        <circle cx="52" cy="100" r="6" fill="#ffd95a"/>
        <circle cx="76" cy="100" r="6" fill="#77ef99"/>
        <circle cx="102" cy="100" r="6" fill="#ffd95a"/>
        <circle cx="122" cy="92" r="6" fill="#74dbff"/>
        <rect x="40" y="48" width="58" height="40" rx="3" fill="#6b442a" stroke="#e0b564" stroke-width="2"/>
        <polygon points="32,50 69,24 106,50" fill="url(#fmRoof)" stroke="#ffe8a6" stroke-width="2"/>
        <rect x="61" y="64" width="16" height="24" rx="2" fill="#2d1a0f" stroke="#d3a351" stroke-width="1.5"/>
        <rect x="114" y="44" width="24" height="44" rx="8" fill="#a17b4e" stroke="#e6c373" stroke-width="2"/>
        <polygon points="110,48 126,28 142,48" fill="#c97236" stroke="#ffe1a8" stroke-width="1.5"/>
      </svg>
    `;
  }
  if (buildingId === 'arena_astrology') {
    return `
      <svg class="city-bldg-svg" viewBox="0 0 180 140" aria-hidden="true">
        <defs>
          <linearGradient id="asDome" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#93c5fd"/>
            <stop offset="48%" stop-color="#312e81"/>
            <stop offset="100%" stop-color="#0f172a"/>
          </linearGradient>
          <linearGradient id="asGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fff3b0"/>
            <stop offset="55%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#92400e"/>
          </linearGradient>
        </defs>
        <ellipse cx="90" cy="118" rx="70" ry="14" fill="rgba(10,14,34,0.58)"/>
        <ellipse cx="90" cy="108" rx="58" ry="12" fill="url(#asDome)" stroke="url(#asGold)" stroke-width="2.2"/>
        <ellipse cx="90" cy="98" rx="46" ry="9" fill="#1e1b4b" stroke="#c084fc" stroke-width="1.6"/>
        <ellipse cx="90" cy="60" rx="40" ry="40" fill="none" stroke="url(#asGold)" stroke-width="2.4" opacity="0.9"/>
        <ellipse cx="90" cy="60" rx="50" ry="16" fill="none" stroke="#93c5fd" stroke-width="2" transform="rotate(-18 90 60)"/>
        <ellipse cx="90" cy="60" rx="50" ry="16" fill="none" stroke="#fde68a" stroke-width="1.6" transform="rotate(24 90 60)"/>
        <circle cx="90" cy="60" r="18" fill="rgba(147,197,253,0.22)"/>
        <polygon points="90,26 98,52 124,60 98,68 90,94 82,68 56,60 82,52" fill="url(#asGold)" stroke="#ffffff" stroke-width="1.2"/>
        <circle cx="90" cy="60" r="6" fill="#ffffff"/>
        <circle cx="48" cy="36" r="2.6" fill="#fde68a"/>
        <circle cx="134" cy="32" r="2.8" fill="#a5f3fc"/>
        <circle cx="144" cy="82" r="2.2" fill="#d8b4fe"/>
        <circle cx="38" cy="80" r="2.2" fill="#fde68a"/>
      </svg>
    `;
  }
  if (buildingId === 'blacksmith') {
    return `
      <svg class="city-bldg-svg" viewBox="0 0 180 140" aria-hidden="true">
        <ellipse cx="90" cy="120" rx="68" ry="12" fill="rgba(0,0,0,0.45)"/>
        <rect x="38" y="66" width="104" height="52" rx="4" fill="#3a333c" stroke="#85788a" stroke-width="2"/>
        <polygon points="28,68 90,34 152,68" fill="#4f3530" stroke="#99776a" stroke-width="2"/>
        <rect x="116" y="18" width="18" height="34" fill="#47414a" stroke="#7c7280" stroke-width="1.5"/>
        <rect x="74" y="88" width="32" height="30" rx="10" fill="#24130f" stroke="#ff7c3a" stroke-width="1.5" opacity="0.65"/>
        <path d="M58 106 h22 l4 -8 h-16 z" fill="#6b7280"/>
      </svg>
    `;
  }
  return `
    <svg class="city-bldg-svg" viewBox="0 0 180 140" aria-hidden="true">
      <ellipse cx="90" cy="120" rx="68" ry="12" fill="rgba(0,0,0,0.45)"/>
      <rect x="34" y="64" width="112" height="54" rx="4" fill="#3b3746" stroke="#857f96" stroke-width="2"/>
      <polygon points="26,66 90,28 154,66" fill="#513c3b" stroke="#9c7b78" stroke-width="2"/>
      <rect x="72" y="84" width="36" height="34" rx="4" fill="#1e1b24" stroke="#8f8368" stroke-width="2"/>
      <rect x="44" y="34" width="10" height="36" fill="#5b5466" stroke="#8e879c" stroke-width="1.5"/>
      <rect x="126" y="34" width="10" height="36" fill="#5b5466" stroke="#8e879c" stroke-width="1.5"/>
      <polygon points="49,18 68,26 49,34" fill="#8b3333"/>
    </svg>
  `;
}

export class CityView {
  constructor({ cityManager, assetLoader, audio, callbacks = {} }) {
    this.cityManager = cityManager;
    this.assetLoader = assetLoader;
    this.audio = audio;
    this.callbacks = callbacks;

    this.screenEl = document.getElementById('city-hub-screen');
    this.stageContainerEl = document.getElementById('city-map-stage');
    this.backdropEl = document.getElementById('city-map-backdrop');
    this.bgImgEl = document.getElementById('city-map-bg-img');
    this.mapLayerEl = document.getElementById('city-map-layer');
    this.vfxCanvasEl = document.getElementById('city-vfx-canvas');
    this.toolbarEl = document.getElementById('city-layout-toolbar');
    this.modalEl = document.getElementById('city-building-modal');
    this.modalContentEl = document.getElementById('city-building-modal-content');
    this.toastEl = document.getElementById('city-toast');
    this.academySummaryEl = document.getElementById('city-academy-summary');

    this.activeBuildingId = null;
    this.selectedSeedId = FARM_SEED_LIST[0].id;
    this.barracksActiveTab = 'roster';
    this.selectedFormationSlot = 0;
    this.toastTimer = null;
    this.buildingNodes = new Map();
    this.lastFarmStatuses = [];

    this.layoutEditMode = false;
    this.selectedEditBuildingId = BUILDING_LIST[0] ? BUILDING_LIST[0].id : null;
    this.layoutState = new Map();
    this.defaultLayoutState = new Map();
    this.dragState = null;

    this.initLayoutState();
    this.renderMap();
    this.ambientVfx = new CityAmbientVfx({
      containerEl: this.stageContainerEl,
      canvasEl: this.vfxCanvasEl,
      backdropEl: this.backdropEl,
      mapLayerEl: this.mapLayerEl,
      getBuildingNode: (id) => this.buildingNodes.get(id),
    });
    this.initLayoutEditor();
    if (this.modalEl) {
      this.modalEl.addEventListener('click', (event) => {
        if (event.target === this.modalEl) {
          if (this.audio) this.audio.playUiClick();
          this.closeBuildingModal();
        }
      });
    }
  }

  setCityManager(cityManager) {
    this.cityManager = cityManager;
  }

  isModalOpen() {
    return Boolean(this.modalEl && !this.modalEl.classList.contains('hidden'));
  }

  showToast(message, isError = false) {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.className = `city-toast${isError ? ' error' : ' highlight'}`;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.toastEl) {
        this.toastEl.className = 'city-toast';
      }
    }, 3400);
  }

  applyBackground() {
    this.applyLoadedAssets();
  }

  applyLoadedAssets() {
    if (!this.assetLoader) return;
    const bgEntry = this.assetLoader.getBackground(CITY_HUB_CONFIG.bgManifestKey);
    const hasBgImage = Boolean(bgEntry && bgEntry.loaded && bgEntry.meta && bgEntry.meta.src);
    if (this.bgImgEl) {
      if (hasBgImage) {
        this.bgImgEl.src = bgEntry.meta.src;
        this.bgImgEl.classList.remove('hidden');
      } else {
        this.bgImgEl.removeAttribute('src');
        this.bgImgEl.classList.add('hidden');
      }
    }
    if (this.backdropEl) {
      this.backdropEl.style.backgroundImage = '';
      if (hasBgImage) {
        this.backdropEl.classList.add('has-image');
      } else {
        this.backdropEl.classList.remove('has-image');
      }
    }

    for (const bldg of BUILDING_LIST) {
      const node = this.buildingNodes.get(bldg.id);
      if (!node) continue;
      const visualEl = node.querySelector('.city-bldg-visual');
      if (!visualEl) continue;

      if (!bldg.unlocked) {
        if (hasBgImage) {
          node.classList.add('stone-pad-only');
          visualEl.innerHTML = `
            <div class="city-stone-pad-lock">
              <span class="stone-pad-icon">${bldg.icon}</span>
              <strong>🔒 ${bldg.comingSoonLabel || 'Sắp ra mắt'}</strong>
            </div>
          `;
        } else {
          node.classList.remove('stone-pad-only');
          visualEl.innerHTML = `
            ${getBuildingSvg(bldg.id)}
            <div class="city-lock-overlay"><span>🔒</span><strong>${bldg.comingSoonLabel || 'Sắp ra mắt'}</strong></div>
          `;
        }
        continue;
      }

      if (bldg.isHotspot) {
        node.classList.remove('has-img');
        visualEl.innerHTML = '<div class="city-hotspot-glow" aria-hidden="true"></div>';
        continue;
      }

      const imgEntry = bldg.imageKey ? this.assetLoader.getBuilding(bldg.imageKey) : null;
      if (imgEntry && imgEntry.loaded && imgEntry.meta && imgEntry.meta.src) {
        node.classList.add('has-img');
        visualEl.innerHTML = `
          <img class="city-bldg-img" src="${imgEntry.meta.src}" alt="${bldg.name}" draggable="false" />
        `;
      } else {
        node.classList.remove('has-img');
        visualEl.innerHTML = getBuildingSvg(bldg.id);
      }
    }
    this.ambientVfx?.refreshBuildingAnchors();
  }

  startAmbientVfx() {
    this.ambientVfx?.setParallaxDisabled(this.layoutEditMode);
    this.ambientVfx?.start();
  }

  stopAmbientVfx() {
    this.ambientVfx?.stop();
  }

  handleViewportResize() {
    this.ambientVfx?.syncResolution();
    this.ambientVfx?.refreshBuildingAnchors();
  }

  initLayoutState() {
    this.layoutState.clear();
    this.defaultLayoutState.clear();
    for (const bldg of BUILDING_LIST) {
      const cfg = {
        left: Number(bldg.mapPosition.x),
        top: Number(bldg.mapPosition.y),
        width: Number(bldg.mapWidthPct || 13),
      };
      this.defaultLayoutState.set(bldg.id, { ...cfg });
      this.layoutState.set(bldg.id, { ...cfg });
    }

    try {
      localStorage.removeItem(CITY_LAYOUT_STORAGE_KEY);
    } catch {
      // Ignore unavailable storage
    }
  }

  roundHalf(value) {
    return Math.round(Number(value) * 2) / 2;
  }

  roundTenth(value) {
    return Math.round(Number(value) * 10) / 10;
  }

  initLayoutEditor() {
    this.renderLayoutToolbar();

    window.addEventListener('keydown', (event) => {
      const tag = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const cityVisible = Boolean(this.screenEl && !this.screenEl.classList.contains('hidden'));

      if (
        !isTyping &&
        !event.repeat &&
        cityVisible &&
        event.shiftKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        (event.code === 'KeyE' || event.key.toLowerCase() === 'e')
      ) {
        event.preventDefault();
        this.toggleLayoutEditMode();
        return;
      }

      if (event.key === 'Escape' && this.layoutEditMode) {
        event.preventDefault();
        this.toggleLayoutEditMode(false);
      }
    });
  }

  toggleLayoutEditMode(force = null) {
    const next = force === null ? !this.layoutEditMode : Boolean(force);
    this.layoutEditMode = next;
    if (this.screenEl) {
      this.screenEl.classList.toggle('layout-edit-mode', next);
    }
    if (this.toolbarEl) {
      this.toolbarEl.classList.toggle('hidden', !next);
    }
    this.ambientVfx?.setParallaxDisabled(next);
    this.ambientVfx?.refreshBuildingAnchors();
    if (next) {
      if (this.isModalOpen()) {
        this.closeBuildingModal();
      }
      if (!this.selectedEditBuildingId && BUILDING_LIST[0]) {
        this.selectedEditBuildingId = BUILDING_LIST[0].id;
      }
      this.selectEditBuilding(this.selectedEditBuildingId);
      this.showToast(
        'Chế độ chỉnh sửa bật (Shift + E): Kéo để di chuyển, lăn chuột hoặc bấm +/- để đổi kích thước (±0.5%).',
        false
      );
    } else {
      this.endActiveDrag();
      this.showToast('Đã khóa cố định vị trí công trình.', false);
    }
  }

  selectEditBuilding(buildingId) {
    this.selectedEditBuildingId = buildingId;
    for (const [id, node] of this.buildingNodes.entries()) {
      node.classList.toggle('edit-selected', id === buildingId);
    }
    this.renderLayoutToolbar();
  }

  applyBuildingLayout(buildingId) {
    const node = this.buildingNodes.get(buildingId);
    const layout = this.layoutState.get(buildingId);
    if (!node || !layout) return;

    node.style.left = `${layout.left}%`;
    node.style.top = `${layout.top}%`;
    node.style.width = `${layout.width}%`;

    const sizeEl = node.querySelector('[data-edit-size]');
    const posEl = node.querySelector('[data-edit-pos]');
    if (sizeEl) sizeEl.textContent = `${layout.width}%`;
    if (posEl) posEl.textContent = `${layout.left}%, ${layout.top}%`;

    if (this.selectedEditBuildingId === buildingId) {
      this.renderLayoutToolbar();
    }
    this.ambientVfx?.refreshBuildingAnchors();
  }

  adjustBuildingWidth(buildingId, deltaPct) {
    const layout = this.layoutState.get(buildingId);
    if (!layout) return;
    const nextWidth = Math.max(6, Math.min(40, this.roundHalf(layout.width + deltaPct)));
    layout.width = nextWidth;
    this.applyBuildingLayout(buildingId);
  }

  resetAllLayouts() {
    try {
      localStorage.removeItem(CITY_LAYOUT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    for (const [id, def] of this.defaultLayoutState.entries()) {
      this.layoutState.set(id, { ...def });
      this.applyBuildingLayout(id);
    }
    this.renderLayoutToolbar();
    this.ambientVfx?.refreshBuildingAnchors();
    this.showToast('Đã khôi phục toàn bộ tọa độ và kích thước mặc định.', false);
  }

  buildLayoutJsonObject() {
    const result = {};
    for (const bldg of BUILDING_LIST) {
      const layout = this.layoutState.get(bldg.id);
      if (!layout) continue;
      result[bldg.id] = {
        left: layout.left,
        top: layout.top,
        width: layout.width,
      };
    }
    return result;
  }

  copyLayoutJson() {
    const jsonText = JSON.stringify(this.buildLayoutJsonObject(), null, 2);
    const onSuccess = () => {
      this.showToast('Đã copy JSON tọa độ 7 công trình vào clipboard!', false);
      const copyBtn = document.getElementById('btn-layout-copy-json');
      if (copyBtn) {
        copyBtn.textContent = '✓ Đã copy!';
        window.setTimeout(() => {
          const btnNow = document.getElementById('btn-layout-copy-json');
          if (btnNow) btnNow.textContent = '📋 Copy Tọa Độ JSON';
        }, 1600);
      }
    };

    const fallbackCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = jsonText;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) {
          onSuccess();
        } else {
          window.prompt('Copy tọa độ JSON:', jsonText);
        }
      } catch {
        window.prompt('Copy tọa độ JSON:', jsonText);
      }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(jsonText).then(onSuccess).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  endActiveDrag() {
    if (!this.dragState) return;
    const { node, onMove, onUp } = this.dragState;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (node) node.classList.remove('dragging');
    this.dragState = null;
  }

  startNodeDrag(event, buildingId, node) {
    if (!this.layoutEditMode || event.button !== 0 || !this.mapLayerEl) return;
    event.preventDefault();
    event.stopPropagation();

    this.selectEditBuilding(buildingId);
    const layout = this.layoutState.get(buildingId);
    if (!layout) return;

    const layerRect = this.mapLayerEl.getBoundingClientRect();
    if (!layerRect.width || !layerRect.height) return;

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startLeft = layout.left;
    const startTop = layout.top;

    this.endActiveDrag();
    node.classList.add('dragging');

    const onMove = (moveEvent) => {
      const dxPct = ((moveEvent.clientX - startClientX) / layerRect.width) * 100;
      const dyPct = ((moveEvent.clientY - startClientY) / layerRect.height) * 100;
      layout.left = Math.max(2, Math.min(98, this.roundTenth(startLeft + dxPct)));
      layout.top = Math.max(2, Math.min(98, this.roundTenth(startTop + dyPct)));
      this.applyBuildingLayout(buildingId);
    };

    const onUp = () => {
      this.endActiveDrag();
    };

    this.dragState = { node, onMove, onUp };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  renderLayoutToolbar() {
    if (!this.toolbarEl) return;
    const bldg = getBuildingById(this.selectedEditBuildingId) || BUILDING_LIST[0];
    const layout = bldg ? this.layoutState.get(bldg.id) : null;
    const bName = bldg ? bldg.name : '—';
    const lVal = layout ? layout.left : 0;
    const tVal = layout ? layout.top : 0;
    const wVal = layout ? layout.width : 0;

    this.toolbarEl.innerHTML = `
      <span class="city-layout-badge">🛠 EDIT (Shift+E)</span>
      <span class="city-layout-selected">${bName}</span>
      <span class="city-layout-metrics">L: ${lVal}% • T: ${tVal}% • W: ${wVal}%</span>
      <span class="city-layout-size-group">
        <button id="btn-layout-size-minus" class="city-layout-btn" type="button" title="Giảm 0.5%">-0.5%</button>
        <button id="btn-layout-size-plus" class="city-layout-btn" type="button" title="Tăng 0.5%">+0.5%</button>
      </span>
      <button id="btn-layout-copy-json" class="city-layout-btn primary" type="button">📋 Copy Tọa Độ JSON</button>
      <button id="btn-layout-reset" class="city-layout-btn danger" type="button">↺ Mặc định</button>
      <button id="btn-layout-close" class="city-layout-btn" type="button">✕ Khóa</button>
      <span class="city-layout-hint">Kéo di chuyển • Lăn chuột ±0.5%</span>
    `;

    const minusBtn = document.getElementById('btn-layout-size-minus');
    const plusBtn = document.getElementById('btn-layout-size-plus');
    const copyBtn = document.getElementById('btn-layout-copy-json');
    const resetBtn = document.getElementById('btn-layout-reset');
    const closeBtn = document.getElementById('btn-layout-close');

    if (minusBtn && bldg) {
      minusBtn.onclick = () => this.adjustBuildingWidth(bldg.id, -0.5);
    }
    if (plusBtn && bldg) {
      plusBtn.onclick = () => this.adjustBuildingWidth(bldg.id, 0.5);
    }
    if (copyBtn) {
      copyBtn.onclick = () => this.copyLayoutJson();
    }
    if (resetBtn) {
      resetBtn.onclick = () => this.resetAllLayouts();
    }
    if (closeBtn) {
      closeBtn.onclick = () => this.toggleLayoutEditMode(false);
    }
  }

  renderMap() {
    if (!this.mapLayerEl) return;
    this.mapLayerEl.innerHTML = '';
    this.buildingNodes.clear();

    for (const bldg of BUILDING_LIST) {
      const node = document.createElement('div');
      node.className = `city-building-node bldg-${bldg.id}${bldg.unlocked ? '' : ' locked'}${bldg.isPortal ? ' is-portal' : ''}${bldg.isAstrology ? ' is-astrology' : ''}${bldg.isHotspot ? ' is-hotspot' : ''}`;
      if (bldg.isPortal) {
        node.id = 'btn-city-campaign';
      }
      node.dataset.buildingId = bldg.id;
      const layout = this.layoutState.get(bldg.id) || {
        left: bldg.mapPosition.x,
        top: bldg.mapPosition.y,
        width: bldg.mapWidthPct || 13,
      };
      node.style.left = `${layout.left}%`;
      node.style.top = `${layout.top}%`;
      node.style.zIndex = String(bldg.zIndex || 3);
      node.style.width = `${layout.width}%`;
      if (bldg.mapHeightPct) {
        node.style.height = `${bldg.mapHeightPct}%`;
      }

      const defaultBadgeText = bldg.isPortal
        ? 'Ải & Tháp'
        : bldg.isAstrology
          ? 'Triệu Hồi'
          : bldg.unlocked
            ? 'Lv.1'
            : 'Khóa';

      node.innerHTML = `
        <button class="city-harvest-bubble hidden" type="button" data-quick-collect="${bldg.id}"></button>
        <span class="city-red-dot hidden" aria-hidden="true"></span>
        <span class="city-edit-anchor" aria-hidden="true"></span>
        <div class="city-edit-node-hud">
          <button class="city-edit-mini-btn" type="button" data-edit-delta="-0.5" title="Thu nhỏ 0.5%">-</button>
          <span class="city-edit-node-size" data-edit-size>${layout.width}%</span>
          <button class="city-edit-mini-btn" type="button" data-edit-delta="0.5" title="Phóng to 0.5%">+</button>
          <span class="city-edit-node-pos" data-edit-pos>${layout.left}%, ${layout.top}%</span>
        </div>
        <div class="city-bldg-visual">
          ${
            bldg.isHotspot
              ? '<div class="city-hotspot-glow" aria-hidden="true"></div>'
              : `${getBuildingSvg(bldg.id)}${
                  bldg.unlocked
                    ? ''
                    : `<div class="city-lock-overlay"><span>🔒</span><strong>${bldg.comingSoonLabel || 'Sắp ra mắt'}</strong></div>`
                }`
          }
        </div>
        <div class="city-bldg-plate${bldg.isPortal ? ' portal-plate' : ''}">
          <span class="city-bldg-icon">${bldg.icon}</span>
          <span class="city-bldg-name">${bldg.name}</span>
          <span class="city-bldg-lv">${defaultBadgeText}</span>
        </div>
      `;

      node.addEventListener('pointerdown', (event) => {
        if (!this.layoutEditMode) return;
        this.startNodeDrag(event, bldg.id, node);
      });

      node.addEventListener(
        'wheel',
        (event) => {
          if (!this.layoutEditMode) return;
          event.preventDefault();
          event.stopPropagation();
          this.selectEditBuilding(bldg.id);
          const delta = event.deltaY < 0 ? 0.5 : -0.5;
          this.adjustBuildingWidth(bldg.id, delta);
        },
        { passive: false }
      );

      const editDeltaBtns = node.querySelectorAll('[data-edit-delta]');
      for (const deltaBtn of editDeltaBtns) {
        deltaBtn.addEventListener('pointerdown', (event) => {
          event.stopPropagation();
        });
        deltaBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          if (!this.layoutEditMode) return;
          this.selectEditBuilding(bldg.id);
          this.adjustBuildingWidth(bldg.id, Number(deltaBtn.dataset.editDelta));
        });
      }

      node.addEventListener('click', () => {
        if (this.layoutEditMode) return;
        if (this.audio) {
          this.audio.unlock();
          this.audio.playUiClick();
        }
        if (bldg.isPortal) {
          if (this.callbacks.onOpenCampaign) {
            this.callbacks.onOpenCampaign();
          }
          return;
        }
        if (bldg.isAstrology) {
          if (this.callbacks.onOpenAstrology) {
            this.callbacks.onOpenAstrology();
          }
          return;
        }
        if (!bldg.unlocked) {
          this.showToast(
            `${bldg.name}: Khu vực khóa — Sắp ra mắt ở phiên bản tiếp theo!`,
            false
          );
          return;
        }
        this.openBuildingModal(bldg.id);
      });

      const bubbleBtn = node.querySelector('[data-quick-collect]');
      if (bubbleBtn) {
        bubbleBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          if (this.layoutEditMode) return;
          if (this.audio) this.audio.unlock();
          if (bldg.id === 'town_hall') {
            this.handleCollectGold(true);
          } else if (bldg.id === 'farm') {
            this.handleHarvestAll(true);
          } else if (bldg.id === 'barracks') {
            this.barracksActiveTab = 'formation';
            this.openBuildingModal('barracks');
          } else if (bldg.isAstrology && this.callbacks.onOpenAstrology) {
            this.callbacks.onOpenAstrology();
          } else if (bldg.isPortal && this.callbacks.onOpenCampaign) {
            this.callbacks.onOpenCampaign('spire');
          }
        });
      }

      this.mapLayerEl.appendChild(node);
      this.buildingNodes.set(bldg.id, node);
    }
  }

  syncAll() {
    this.updateTopBar();
    this.updateMapBadges();
    if (this.isModalOpen() && this.activeBuildingId) {
      this.renderBuildingModal(this.activeBuildingId);
    }
  }

  updateTopBar() {
    if (!this.callbacks.getHeroContext) return;
    const { progress, classData, effectiveStats, combatPower, companionData, currentStageNumber } =
      this.callbacks.getHeroContext();

    const emblemEl = document.getElementById('city-hero-emblem');
    const nameEl = document.getElementById('city-hero-name');
    const lvEl = document.getElementById('city-hero-level');
    const powerEl = document.getElementById('city-hero-power');
    const subEl = document.getElementById('city-hero-sub');
    const goldEl = document.getElementById('city-gold-value');
    const soulEl = document.getElementById('city-soul-value');
    const starStoneEl = document.getElementById('city-starstone-value');
    const portalSub = document.getElementById('city-portal-stage-label');

    if (emblemEl && classData) emblemEl.textContent = classData.emblem;
    if (nameEl && classData) nameEl.textContent = progress.heroName || classData.name;
    if (lvEl) lvEl.textContent = `Lv.${progress.level}`;
    if (powerEl) powerEl.textContent = combatPower.toLocaleString('vi-VN');

    const needed = getExpToNextLevel(progress.level);
    const expText =
      progress.level >= PROGRESSION_CONFIG.maxLevel
        ? 'EXP MAX'
        : `EXP ${progress.exp}/${needed}`;
    if (subEl) {
      const compName = companionData ? companionData.name : 'Anh Linh';
      const compBt = progress.ownedSpirits?.[companionData?.id]?.breakthrough || 0;
      const btNote = compBt > 0 ? ` (ĐP+${compBt})` : '';
      const wLv = effectiveStats?.weaponEnhance || 0;
      const wingTier = effectiveStats?.wing?.tier || 1;
      subEl.textContent = `${classData?.name || ''} • ${expText} • ${compName}${btNote} • Cánh B${wingTier} • VK +${wLv}`;
    }

    if (goldEl) goldEl.textContent = Math.floor(progress.gold || 0).toLocaleString('vi-VN');
    if (soulEl) {
      soulEl.textContent = Math.floor(this.cityManager.getSoulPoints()).toLocaleString('vi-VN');
    }
    if (starStoneEl) {
      starStoneEl.textContent = Math.floor(progress.starStones || 0).toLocaleString('vi-VN');
    }

    if (portalSub) {
      const spireText = progress.maxSpireFloor > 0 ? `Tháp T.${progress.maxSpireFloor}` : 'Tháp T.0';
      portalSub.textContent = `Ải ${progress.highestUnlockedStage || 1}/5 • ${spireText}`;
    }

    if (this.academySummaryEl && effectiveStats?.bonuses) {
      const b = effectiveStats.bonuses;
      const parts = [
        `Cường Lực +${b.academyAtkPct || 0}%`,
        `Hộ Thể +${b.academyDefPct || 0}%`,
        `Sinh Mệnh +${b.academyHpPct || 0}%`,
        `Tất Sát +${b.academyCritPct || 0}%`,
        `Thông Thương +${b.academyGoldRatePct || 0}%`,
      ];
      this.academySummaryEl.textContent = `Buff Học Viện: ${parts.join(' • ')}`;
    }
  }

  updateMapBadges() {
    const city = this.cityManager.getCity();
    const progress = this.cityManager.progress;
    const notes = this.cityManager.getNotifications();
    const sweepStatus = getSpireSweepStatus(progress);

    for (const bldg of BUILDING_LIST) {
      const node = this.buildingNodes.get(bldg.id);
      if (!node || !bldg.unlocked) continue;
      const lvEl = node.querySelector('.city-bldg-lv');
      const dotEl = node.querySelector('.city-red-dot');
      const bubbleEl = node.querySelector('.city-harvest-bubble');

      if (bldg.isPortal) {
        const unlockedStage = progress?.highestUnlockedStage || 1;
        const maxFloor = progress?.maxSpireFloor || 0;
        if (bldg.isAstrology) {
        const pity = Math.max(0, Math.floor(Number(progress?.pityCount) || 0));
        const stones = Math.max(0, Math.floor(Number(progress?.starStones) || 0));
        if (lvEl) {
          lvEl.textContent = `Pity ${pity}/50`;
        }
        if (dotEl) dotEl.classList.toggle('hidden', stones < 100);
        if (bubbleEl) {
          if (stones >= 1000) {
            bubbleEl.textContent = '🌟 Quay x10!';
            bubbleEl.className = 'city-harvest-bubble astrology';
          } else if (stones >= 100) {
            bubbleEl.textContent = '✨ Triệu Hồi!';
            bubbleEl.className = 'city-harvest-bubble astrology';
          } else {
            bubbleEl.className = 'city-harvest-bubble hidden';
          }
        }
        continue;
      }

      if (lvEl) {
          lvEl.textContent = `Ải ${unlockedStage}/5 • T.${maxFloor}`;
        }
        const hasFreeSweep = sweepStatus.available && sweepStatus.isFree && sweepStatus.canSweep;
        if (dotEl) dotEl.classList.toggle('hidden', !hasFreeSweep);
        if (bubbleEl) {
          if (hasFreeSweep) {
            bubbleEl.textContent = '🗼 Càn quét free!';
            bubbleEl.className = 'city-harvest-bubble spire';
          } else {
            bubbleEl.className = 'city-harvest-bubble hidden';
          }
        }
        continue;
      }

      if (bldg.isAstrology) {
        const pity = Math.max(0, Math.floor(Number(progress?.pityCount) || 0));
        const stones = Math.max(0, Math.floor(Number(progress?.starStones) || 0));
        if (lvEl) {
          lvEl.textContent = `Pity ${pity}/50`;
        }
        if (dotEl) dotEl.classList.toggle('hidden', stones < 100);
        if (bubbleEl) {
          if (stones >= 1000) {
            bubbleEl.textContent = '🌟 Quay x10!';
            bubbleEl.className = 'city-harvest-bubble astrology';
          } else if (stones >= 100) {
            bubbleEl.textContent = '✨ Triệu Hồi!';
            bubbleEl.className = 'city-harvest-bubble astrology';
          } else {
            bubbleEl.className = 'city-harvest-bubble hidden';
          }
        }
        continue;
      }

      if (lvEl) {
        lvEl.textContent = `Lv.${city.buildings[bldg.id] || 1}`;
      }

      if (bldg.id === 'town_hall') {
        if (dotEl) dotEl.classList.toggle('hidden', !notes.townHall.showRedDot);
        if (bubbleEl) {
          if (notes.townHall.isFull) {
            bubbleEl.textContent = `💰 ĐẦY! +${notes.townHall.pendingGold}`;
            bubbleEl.className = 'city-harvest-bubble gold full';
          } else if (notes.townHall.hasGold) {
            bubbleEl.textContent = `💰 +${notes.townHall.pendingGold}`;
            bubbleEl.className = 'city-harvest-bubble gold';
          } else {
            bubbleEl.className = 'city-harvest-bubble hidden';
          }
        }
      } else if (bldg.id === 'farm') {
        if (dotEl) dotEl.classList.toggle('hidden', !notes.farm.showRedDot);
        if (bubbleEl) {
          if (notes.farm.readyCount > 0) {
            bubbleEl.textContent = `🌾 Chín (${notes.farm.readyCount})!`;
            bubbleEl.className = 'city-harvest-bubble farm';
          } else {
            bubbleEl.className = 'city-harvest-bubble hidden';
          }
        }
      } else if (bldg.id === 'academy') {
        if (dotEl) dotEl.classList.toggle('hidden', !notes.academy.showRedDot);
        if (bubbleEl) bubbleEl.className = 'city-harvest-bubble hidden';
      } else if (bldg.id === 'barracks') {
        if (dotEl) dotEl.classList.toggle('hidden', !notes.barracks.showRedDot);
        if (bubbleEl) {
          if (notes.barracks.emptySlots > 0) {
            bubbleEl.textContent = `🛡 Xếp lính (${2 - notes.barracks.emptySlots}/2)`;
            bubbleEl.className = 'city-harvest-bubble barracks';
          } else {
            bubbleEl.className = 'city-harvest-bubble hidden';
          }
        }
      }
    }
  }

  refreshLiveState() {
    this.updateMapBadges();
    if (!this.isModalOpen() || !this.activeBuildingId) return;

    if (this.activeBuildingId === 'town_hall') {
      const stats = this.cityManager.getTownHallStats();
      const fillEl = document.getElementById('th-gold-fill');
      const textEl = document.getElementById('th-gold-text');
      const timeEl = document.getElementById('th-time-to-full');
      const collectBtn = document.getElementById('btn-th-collect');
      if (fillEl) fillEl.style.width = `${stats.fillPct.toFixed(1)}%`;
      if (textEl) textEl.textContent = `${stats.pendingGold} / ${stats.goldCap} Vàng`;
      if (timeEl) {
        timeEl.textContent = stats.isFull
          ? 'Kho Vàng đã đầy — hãy thu hoạch ngay!'
          : `Đầy kho sau: ${formatCountdown(stats.timeToFullSec * 1000)}`;
      }
      if (collectBtn) {
        collectBtn.disabled = stats.pendingGold <= 0;
        collectBtn.textContent =
          stats.pendingGold > 0
            ? `💰 Thu hoạch Vàng (+${stats.pendingGold})`
            : '💰 Chưa có Vàng';
      }
    } else if (this.activeBuildingId === 'farm') {
      const plots = this.cityManager.getFarmPlotsState();
      const statusesNow = plots.map((p) => p.status);
      const changed =
        this.lastFarmStatuses.length === statusesNow.length &&
        statusesNow.some((st, i) => st !== this.lastFarmStatuses[i]);
      if (changed) {
        this.renderFarmModal();
        return;
      }
      for (const plot of plots) {
        if (plot.status !== 'growing') continue;
        const timerEl = document.getElementById(`farm-timer-${plot.index}`);
        const barEl = document.getElementById(`farm-bar-${plot.index}`);
        if (timerEl) timerEl.textContent = formatCountdown(plot.remainingMs);
        if (barEl) barEl.style.width = `${plot.progressPct.toFixed(1)}%`;
      }
      const readyCount = plots.filter((p) => p.status === 'ready').length;
      const harvestBtn = document.getElementById('btn-farm-harvest-all');
      if (harvestBtn) {
        harvestBtn.disabled = readyCount === 0;
        harvestBtn.textContent =
          readyCount > 0 ? `🌾 Thu hoạch tất cả (${readyCount})` : '🌾 Thu hoạch tất cả';
      }
    }
  }

  openBuildingModal(buildingId, feedbackText = '', isError = false, flashId = null) {
    const bldg = getBuildingById(buildingId);
    if (!bldg || !bldg.unlocked || !this.modalEl) return;
    this.activeBuildingId = buildingId;
    this.renderBuildingModal(buildingId, feedbackText, isError, flashId);
    this.modalEl.classList.remove('hidden');
  }

  closeBuildingModal() {
    this.activeBuildingId = null;
    if (this.modalEl) {
      this.modalEl.classList.add('hidden');
    }
  }

  renderBuildingModal(buildingId, feedbackText = '', isError = false, flashId = null) {
    if (buildingId === 'town_hall') {
      this.renderTownHallModal(feedbackText, isError, flashId);
    } else if (buildingId === 'academy') {
      this.renderAcademyModal(feedbackText, isError, flashId);
    } else if (buildingId === 'farm') {
      this.renderFarmModal(feedbackText, isError, flashId);
    } else if (buildingId === 'barracks') {
      this.renderBarracksModal(feedbackText, isError, flashId);
    }
  }

  bindModalClose() {
    const closeBtn = document.getElementById('btn-city-modal-close');
    if (closeBtn) {
      closeBtn.onclick = () => {
        if (this.audio) this.audio.playUiClick();
        this.closeBuildingModal();
      };
    }
  }

  renderTownHallModal(feedbackText = '', isError = false, flashId = null) {
    if (!this.modalContentEl) return;
    const bState = this.cityManager.getBuildingState('town_hall');
    const stats = bState.townHallStats;
    const nextCfg = bState.nextLevelConfig;

    this.modalContentEl.innerHTML = `
      <div class="panel-modal-header">
        <div>
          <h2 class="panel-modal-title">🏰 TÒA THỊ CHÍNH <span class="city-modal-lv-pill${flashId === 'town_hall' ? ' city-levelup-flash' : ''}">Lv.${bState.level}/${bState.maxLevel}</span></h2>
          <p class="panel-modal-sub">${bState.shortDesc}</p>
        </div>
        <div class="panel-modal-header-right">
          <span class="prog-pill gold">💰 ${Math.floor(this.cityManager.progress.gold || 0).toLocaleString('vi-VN')} Vàng</span>
          <button id="btn-city-modal-close" class="btn-modal-close" type="button" aria-label="Đóng">✕</button>
        </div>
      </div>

      <div class="city-th-layout">
        <div class="city-th-vault-card">
          <div class="city-section-title">KHO VÀNG TỰ ĐỘNG</div>
          <div class="city-th-rate-row">
            <div>
              <span class="city-metric-label">Sản lượng / phút</span>
              <strong class="city-metric-val gold">${stats.effectiveGoldPerMinute} Vàng/phút</strong>
            </div>
            <div>
              <span class="city-metric-label">Quy đổi / giờ</span>
              <strong class="city-metric-val">${stats.goldPerHour.toLocaleString('vi-VN')} Vàng/giờ</strong>
            </div>
            <div>
              <span class="city-metric-label">Buff Kinh Tế</span>
              <strong class="city-metric-val green">+${stats.economyBonusPct}%</strong>
            </div>
          </div>
          <div class="bar-track city-vault-track">
            <div id="th-gold-fill" class="bar-fill city-vault-fill" style="width:${stats.fillPct.toFixed(1)}%"></div>
            <span id="th-gold-text" class="bar-text">${stats.pendingGold} / ${stats.goldCap} Vàng</span>
          </div>
          <div id="th-time-to-full" class="city-vault-hint">
            ${stats.isFull ? 'Kho Vàng đã đầy — hãy thu hoạch ngay!' : `Đầy kho sau: ${formatCountdown(stats.timeToFullSec * 1000)}`}
          </div>
          <button id="btn-th-collect" class="btn-primary-gold city-action-btn" type="button" ${stats.pendingGold > 0 ? '' : 'disabled'}>
            ${stats.pendingGold > 0 ? `💰 Thu hoạch Vàng (+${stats.pendingGold})` : '💰 Chưa có Vàng'}
          </button>
        </div>

        <div class="city-th-upgrade-card${flashId === 'town_hall' ? ' city-levelup-flash' : ''}">
          <div class="city-section-title">NÂNG CẤP CÔNG TRÌNH</div>
          <div class="city-upgrade-compare">
            <div>
              <span>Cấp hiện tại (Lv.${bState.level})</span>
              <strong>${stats.economyBonusPct > 0 ? `${stats.effectiveGoldPerMinute} V/p (gốc ${stats.baseGoldPerMinute})` : `${stats.baseGoldPerMinute} V/phút`} • Chứa ${stats.goldCap}</strong>
              <small>Giới hạn công trình khác: Lv.${bState.level}</small>
            </div>
            <div class="city-upgrade-arrow">→</div>
            <div>
              <span>${nextCfg ? `Cấp kế (Lv.${nextCfg.level})` : 'ĐÃ TỐI ĐA'}</span>
              <strong>${
                nextCfg
                  ? stats.economyBonusPct > 0
                    ? `${Number((nextCfg.goldPerMinute * (1 + stats.economyBonusPct / 100)).toFixed(2))} V/p (gốc ${nextCfg.goldPerMinute}) • Chứa ${nextCfg.goldCap}`
                    : `${nextCfg.goldPerMinute} V/phút • Chứa ${nextCfg.goldCap}`
                  : 'Max cấp 10'
              }</strong>
              <small>${nextCfg ? `Mở giới hạn công trình khác: Lv.${nextCfg.level}` : 'Đã mở tối đa'}</small>
            </div>
          </div>
          <button id="btn-th-upgrade" class="btn-upgrade-buy" type="button" ${bState.canUpgrade ? '' : 'disabled'}>
            ${
              bState.isMax
                ? 'ĐÃ ĐẠT CẤP TỐI ĐA'
                : bState.canAfford
                  ? `⬆ Nâng cấp lên Lv.${bState.level + 1} — 💰 ${bState.upgradeCostGold} Vàng`
                  : `Thiếu Vàng (cần ${bState.upgradeCostGold} Vàng)`
            }
          </button>
        </div>
      </div>

      <div class="panel-modal-footer between">
        <span class="upgrade-feedback${isError ? ' error' : ''}">${feedbackText || 'Tòa Thị Chính vẫn tích Vàng ngay cả khi bạn tắt game / F5.'}</span>
        <button id="btn-city-modal-done" class="btn-secondary-bronze" type="button">Đóng</button>
      </div>
    `;

    this.bindModalClose();
    document.getElementById('btn-city-modal-done').onclick = () => {
      if (this.audio) this.audio.playUiClick();
      this.closeBuildingModal();
    };
    document.getElementById('btn-th-collect').onclick = () => this.handleCollectGold(false);
    document.getElementById('btn-th-upgrade').onclick = () => this.handleUpgradeBuilding('town_hall');
  }

  renderAcademyModal(feedbackText = '', isError = false, flashId = null) {
    if (!this.modalContentEl) return;
    const bState = this.cityManager.getBuildingState('academy');
    const techs = this.cityManager.getAllTechStates();
    const soulPoints = this.cityManager.getSoulPoints();

    this.modalContentEl.innerHTML = `
      <div class="panel-modal-header">
        <div>
          <h2 class="panel-modal-title">📘 HỌC VIỆN <span class="city-modal-lv-pill${flashId === 'academy' ? ' city-levelup-flash' : ''}">Lv.${bState.level}/${bState.maxLevel}</span></h2>
          <p class="panel-modal-sub">Nghiên cứu 5 công nghệ bằng Chiến Hồn (kiếm ở Tháp Thí Luyện &amp; Nông Trại) • Cộng thẳng vào trận đấu</p>
        </div>
        <div class="panel-modal-header-right">
          <span class="prog-pill gold">💰 ${Math.floor(this.cityManager.progress.gold || 0).toLocaleString('vi-VN')}</span>
          <span class="prog-pill soul">💠 ${Math.floor(soulPoints).toLocaleString('vi-VN')}</span>
          <button id="btn-city-modal-close" class="btn-modal-close" type="button" aria-label="Đóng">✕</button>
        </div>
      </div>

      <div class="city-bldg-upgrade-strip${flashId === 'academy' ? ' city-levelup-flash' : ''}">
        <div class="city-strip-info">
          <strong>Cấp Học Viện: Lv.${bState.level}</strong>
          <span>Giới hạn nghiên cứu hiện tại: Lv.${bState.level} • Tòa Thị Chính: Lv.${bState.townHallLevel}</span>
        </div>
        <button id="btn-academy-upgrade" class="btn-mini-bronze gold-action" type="button" ${bState.canUpgrade ? '' : 'disabled'}>
          ${
            bState.isMax
              ? 'Đã tối đa'
              : bState.blockedByTownHall
                ? `Cần Tòa Thị Chính Lv.${bState.level + 1}`
                : !bState.canAfford
                  ? `Thiếu Vàng (cần ${bState.upgradeCostGold}V)`
                  : `⬆ Nâng Lv.${bState.level + 1} (💰 ${bState.upgradeCostGold})`
          }
        </button>
      </div>

      <div class="city-academy-grid">
        ${techs
          .map((tech) => {
            const isFlashed = flashId === `tech_${tech.id}`;
            const statusHint = tech.isMax
              ? 'Đã đạt tối đa'
              : tech.blockedByAcademy
                ? `Cần Học Viện Lv.${tech.level + 1}`
                : '';
            return `
              <div class="city-tech-card${isFlashed ? ' city-levelup-flash' : ''}">
                <div class="city-tech-head">
                  <div class="city-tech-icon" style="border-color:${tech.accent}; color:${tech.accent};">${tech.icon}</div>
                  <div class="city-tech-title-wrap">
                    <div class="city-tech-name-row">
                      <span class="city-tech-name">${tech.name}</span>
                      <span class="upgrade-lv-badge">Lv.${tech.level}/${tech.maxLevel}</span>
                    </div>
                    <div class="city-tech-desc">${tech.desc}</div>
                  </div>
                </div>
                <div class="city-tech-bonus">
                  <span>${tech.currentBonusText}</span>
                  <span class="arrow">→</span>
                  <strong>${tech.nextBonusText}</strong>
                </div>
                ${
                  tech.isMax
                    ? `<div class="city-tech-locked">✦ ĐÃ ĐẠT CẤP TỐI ĐA</div>`
                    : tech.blockedByAcademy
                      ? `<div class="city-tech-locked">🔒 ${statusHint}</div>`
                      : `
                        <div class="city-tech-actions single">
                          <button class="btn-tech-research soul" type="button" data-tech-id="${tech.id}" ${tech.canResearchSoul ? '' : 'disabled'}>
                            💠 Nghiên cứu — ${tech.cost.soul} Chiến Hồn
                          </button>
                        </div>
                      `
                }
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="panel-modal-footer between">
        <span class="upgrade-feedback${isError ? ' error' : ''}">${feedbackText || 'Dùng Chiến Hồn kiếm từ Tháp Thí Luyện & Nông Trại để nâng 5 công nghệ.'}</span>
        <button id="btn-city-modal-done" class="btn-secondary-bronze" type="button">Đóng</button>
      </div>
    `;

    this.bindModalClose();
    document.getElementById('btn-city-modal-done').onclick = () => {
      if (this.audio) this.audio.playUiClick();
      this.closeBuildingModal();
    };
    document.getElementById('btn-academy-upgrade').onclick = () =>
      this.handleUpgradeBuilding('academy');

    const researchBtns = this.modalContentEl.querySelectorAll('[data-tech-id]');
    for (const btn of researchBtns) {
      btn.addEventListener('click', () => {
        this.handleResearchTech(btn.dataset.techId);
      });
    }
  }

  renderFarmModal(feedbackText = '', isError = false, flashId = null) {
    if (!this.modalContentEl) return;
    const bState = this.cityManager.getBuildingState('farm');
    const plots = this.cityManager.getFarmPlotsState();
    this.lastFarmStatuses = plots.map((p) => p.status);
    const readyCount = plots.filter((p) => p.status === 'ready').length;
    const growingCount = plots.filter((p) => p.status === 'growing').length;
    const soulPoints = this.cityManager.getSoulPoints();
    const mult = bState.levelConfig?.yieldMultiplier || 1;

    this.modalContentEl.innerHTML = `
      <div class="panel-modal-header">
        <div>
          <h2 class="panel-modal-title">🌾 NÔNG TRẠI <span class="city-modal-lv-pill${flashId === 'farm' ? ' city-levelup-flash' : ''}">Lv.${bState.level}/${bState.maxLevel}</span></h2>
          <p class="panel-modal-sub">Mỗi cấp mở thêm 1 ô đất &amp; tăng sản lượng (Hiện tại: x${mult.toFixed(2)})</p>
        </div>
        <div class="panel-modal-header-right">
          <span class="prog-pill gold">💰 ${Math.floor(this.cityManager.progress.gold || 0).toLocaleString('vi-VN')}</span>
          <span class="prog-pill soul">💠 ${Math.floor(soulPoints).toLocaleString('vi-VN')}</span>
          <button id="btn-city-modal-close" class="btn-modal-close" type="button" aria-label="Đóng">✕</button>
        </div>
      </div>

      <div class="city-bldg-upgrade-strip${flashId === 'farm' ? ' city-levelup-flash' : ''}">
        <div class="city-strip-info">
          <strong>Ô đất đang mở: ${bState.level} / 6 • Hệ số thưởng: x${mult.toFixed(2)}</strong>
          <span>Tòa Thị Chính: Lv.${bState.townHallLevel} • Chọn hạt giống bên dưới rồi bấm vào ô trống để gieo</span>
        </div>
        <button id="btn-farm-upgrade" class="btn-mini-bronze gold-action" type="button" ${bState.canUpgrade ? '' : 'disabled'}>
          ${
            bState.isMax
              ? 'Đã tối đa'
              : bState.blockedByTownHall
                ? `Cần Tòa Thị Chính Lv.${bState.level + 1}`
                : !bState.canAfford
                  ? `Thiếu Vàng (cần ${bState.upgradeCostGold}V)`
                  : `⬆ Nâng Lv.${bState.level + 1} (💰 ${bState.upgradeCostGold})`
          }
        </button>
      </div>

      <div class="city-seed-bar">
        ${FARM_SEED_LIST.map((seed) => {
          const amount = getSeedRewardAmount(seed.id, bState.level);
          const active = seed.id === this.selectedSeedId;
          const mins = Math.round(seed.durationSec / 60);
          return `
            <button type="button" class="city-seed-chip${active ? ' selected' : ''}" data-seed-id="${seed.id}">
              <span class="seed-icon">${seed.icon}</span>
              <span class="seed-meta">
                <strong>${seed.name}</strong>
                <small>${mins} phút • +${amount} ${seed.rewardLabel}</small>
              </span>
            </button>
          `;
        }).join('')}
      </div>

      <div class="city-farm-grid">
        ${plots
          .map((plot) => {
            if (plot.status === 'locked') {
              return `
                <div class="farm-plot locked">
                  <div class="plot-icon">🔒</div>
                  <div class="plot-title">Ô đất #${plot.index + 1}</div>
                  <div class="plot-sub">Cần Nông Trại Lv.${plot.requiredFarmLevel}</div>
                </div>
              `;
            }
            if (plot.status === 'empty') {
              const selectedSeed =
                FARM_SEED_LIST.find((s) => s.id === this.selectedSeedId) || FARM_SEED_LIST[0];
              const seedMins = Math.round(selectedSeed.durationSec / 60);
              return `
                <button type="button" class="farm-plot empty" data-plot-action="plant" data-plot-index="${plot.index}">
                  <div class="plot-icon">＋</div>
                  <div class="plot-title">Ô đất #${plot.index + 1} (Trống)</div>
                  <div class="plot-sub">Bấm gieo ${selectedSeed.icon} ${selectedSeed.name} (${seedMins}p)</div>
                </button>
              `;
            }
            if (plot.status === 'ready') {
              return `
                <button type="button" class="farm-plot ready" data-plot-action="harvest" data-plot-index="${plot.index}">
                  <div class="plot-icon">${plot.seed.icon}</div>
                  <div class="plot-title">✨ ${plot.seed.name} — ĐÃ CHÍN!</div>
                  <div class="plot-sub">+${plot.rewardAmount} ${plot.seed.rewardLabel} (Bấm thu hoạch)</div>
                </button>
              `;
            }
            return `
              <div class="farm-plot growing">
                <div class="plot-top-row">
                  <span class="plot-icon small">${plot.seed.icon}</span>
                  <span class="plot-title">${plot.seed.name}</span>
                  <span id="farm-timer-${plot.index}" class="plot-timer">${formatCountdown(plot.remainingMs)}</span>
                </div>
                <div class="bar-track farm-progress-track">
                  <div id="farm-bar-${plot.index}" class="bar-fill farm-progress-fill" style="width:${plot.progressPct.toFixed(1)}%"></div>
                </div>
                <div class="plot-sub">Thu hoạch: +${plot.rewardAmount} ${plot.seed.rewardLabel}</div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="panel-modal-footer between">
        <span class="upgrade-feedback${isError ? ' error' : ''}">${feedbackText || 'Cây trồng tự tính thời gian thực — F5 hoặc tắt game quay lại vẫn giữ tiến độ.'}</span>
        <div class="city-farm-footer-actions">
          <button id="btn-farm-speedup" class="btn-secondary-bronze" type="button" ${growingCount > 0 ? '' : 'disabled'}>🌿 Bón phân / Tăng tốc (+1p)</button>
          <button id="btn-farm-harvest-all" class="btn-primary-gold small-btn" type="button" ${readyCount > 0 ? '' : 'disabled'}>
            ${readyCount > 0 ? `🌾 Thu hoạch tất cả (${readyCount})` : '🌾 Thu hoạch tất cả'}
          </button>
        </div>
      </div>
    `;

    this.bindModalClose();
    document.getElementById('btn-farm-upgrade').onclick = () => this.handleUpgradeBuilding('farm');
    document.getElementById('btn-farm-speedup').onclick = () => this.handleSpeedUpFarm();
    document.getElementById('btn-farm-harvest-all').onclick = () => this.handleHarvestAll(false);

    const seedBtns = this.modalContentEl.querySelectorAll('[data-seed-id]');
    for (const btn of seedBtns) {
      btn.addEventListener('click', () => {
        if (this.audio) this.audio.playUiClick();
        this.selectedSeedId = btn.dataset.seedId;
        this.renderFarmModal(feedbackText, isError);
      });
    }

    const plotBtns = this.modalContentEl.querySelectorAll('[data-plot-action]');
    for (const btn of plotBtns) {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.plotIndex);
        if (btn.dataset.plotAction === 'plant') {
          this.handlePlantSeed(idx);
        } else {
          this.handleHarvestPlot(idx);
        }
      });
    }
  }

  handleCollectGold(fromMap = false) {
    const res = this.cityManager.collectTownHallGold();
    if (!res.ok) {
      if (fromMap) this.showToast(res.reason, true);
      else this.renderTownHallModal(res.reason, true);
      return;
    }
    if (this.audio) this.audio.playUpgrade();
    const msg = `✓ Đã thu hoạch +${res.amount} Vàng từ Tòa Thị Chính!`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    if (!fromMap && this.activeBuildingId === 'town_hall') {
      this.renderTownHallModal(msg, false);
    }
  }

  handleUpgradeBuilding(buildingId) {
    const res = this.cityManager.upgradeBuilding(buildingId);
    if (!res.ok) {
      this.renderBuildingModal(buildingId, res.reason, true);
      return;
    }
    if (this.audio) this.audio.playLevelUp();
    const msg = `🎉 Đã nâng cấp ${res.buildingName} lên Lv.${res.newLevel}!`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    if (this.activeBuildingId === buildingId) {
      this.renderBuildingModal(buildingId, msg, false, buildingId);
    }
  }

  handleResearchTech(techId) {
    const res = this.cityManager.researchTech(techId);
    if (!res.ok) {
      this.renderAcademyModal(res.reason, true);
      return;
    }
    if (this.audio) this.audio.playUpgrade();
    const msg = `✓ Nghiên cứu ${res.techName} lên Lv.${res.newLevel} (${res.bonusText}) — tốn ${res.cost} Chiến Hồn!`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    if (this.activeBuildingId === 'academy') {
      this.renderAcademyModal(msg, false, `tech_${techId}`);
    }
  }

  handlePlantSeed(plotIndex) {
    const res = this.cityManager.plantSeed(plotIndex, this.selectedSeedId);
    if (!res.ok) {
      this.renderFarmModal(res.reason, true);
      return;
    }
    if (this.audio) this.audio.playUiClick();
    const msg = `✓ Đã gieo ${res.seed.name} vào ô #${plotIndex + 1} (dự kiến +${res.rewardAmount} ${res.seed.rewardLabel}).`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    this.renderFarmModal(msg, false);
  }

  handleHarvestPlot(plotIndex) {
    const res = this.cityManager.harvestPlot(plotIndex);
    if (!res.ok) {
      this.renderFarmModal(res.reason, true);
      return;
    }
    if (this.audio) {
      if (res.levelsGained > 0) this.audio.playLevelUp();
      else this.audio.playUpgrade();
    }
    const parts = [];
    if (res.gold > 0) parts.push(`+${res.gold} Vàng`);
    if (res.exp > 0) parts.push(`+${res.exp} EXP`);
    if (res.soul > 0) parts.push(`+${res.soul} Chiến Hồn`);
    const lvNote = res.levelsGained > 0 ? ` • 🎉 LÊN CẤP Lv.${res.newLevel}!` : '';
    const msg = `✓ Thu hoạch ô #${plotIndex + 1}: ${parts.join(', ')}${lvNote}`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    this.renderFarmModal(msg, false);
  }

  handleHarvestAll(fromMap = false) {
    const res = this.cityManager.harvestAllReady();
    if (!res.ok) {
      if (fromMap) this.showToast(res.reason, true);
      else this.renderFarmModal(res.reason, true);
      return;
    }
    if (this.audio) {
      if (res.levelsGained > 0) this.audio.playLevelUp();
      else this.audio.playUpgrade();
    }
    const parts = [];
    if (res.gold > 0) parts.push(`+${res.gold} Vàng`);
    if (res.exp > 0) parts.push(`+${res.exp} EXP`);
    if (res.soul > 0) parts.push(`+${res.soul} Chiến Hồn`);
    const lvNote = res.levelsGained > 0 ? ` • 🎉 LÊN CẤP Lv.${res.newLevel}!` : '';
    const msg = `✓ Đã thu hoạch ${res.count} ô: ${parts.join(', ')}${lvNote}`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    if (!fromMap && this.activeBuildingId === 'farm') {
      this.renderFarmModal(msg, false);
    }
  }

  handleSpeedUpFarm() {
    const res = this.cityManager.speedUpFarm();
    if (!res.ok) {
      this.renderFarmModal(res.reason, true);
      return;
    }
    if (this.audio) this.audio.playUiClick();
    const msg = `⚡ Đã tăng tốc +${res.secondsAdded}s cho ${res.affected} ô đất đang trồng!`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    this.renderFarmModal(msg, false);
  }

  getTroopSpriteStyle(row, col = 0) {
    const colPct = col * 25;
    const rowPct = Number((row * (100 / 3)).toFixed(3));
    return `background-image:url('assets/troops/troops_clean_sheet.png');background-size:500% 400%;background-position:${colPct}% ${rowPct}%;`;
  }

  renderBarracksModal(feedbackText = '', isError = false, flashId = null) {
    if (!this.modalContentEl) return;
    const bState = this.cityManager.getBuildingState('barracks');
    const troops = this.cityManager.getAllTroopStates();
    const formation = this.cityManager.getTroopFormation();
    const maxTrainLevel = bState.levelConfig?.troopMaxLevel || 5;
    const heroCtx = this.callbacks.getHeroContext ? this.callbacks.getHeroContext() : null;
    const heroClass = heroCtx?.classData || { name: 'Chiến Sĩ', spriteKey: 'knight', emblem: '⚔' };
    const deployedCount = formation.filter(Boolean).length;

    const frontTroop = formation[0] ? troops.find((t) => t.id === formation[0]) : null;
    const backTroop = formation[1] ? troops.find((t) => t.id === formation[1]) : null;

    const renderRosterTab = () => `
      <div class="barracks-roster-grid">
        ${troops
          .map((t) => {
            const isFlashed = flashId === `troop_${t.id}`;
            const slotLabel =
              t.deployedSlot === 0
                ? 'Hàng Trước'
                : t.deployedSlot === 1
                  ? 'Hàng Sau'
                  : '';
            const btnText = t.isMax
              ? 'ĐÃ ĐẠT TỐI ĐA'
              : t.blockedByBarracks
                ? `Cần Doanh Trại Lv.${t.barracksLevel + 1}`
                : !t.canAfford
                  ? `Thiếu Vàng (cần ${t.trainCostGold}V)`
                  : `⬆ Huấn Luyện Lv.${t.level + 1} — 💰 ${t.trainCostGold}`;
            return `
              <div class="barracks-troop-card${isFlashed ? ' city-levelup-flash' : ''}" style="--troop-accent:${t.palette.primary};">
                <div class="barracks-troop-top">
                  <div class="barracks-troop-avatar">
                    <div class="troop-sprite-box" style="${this.getTroopSpriteStyle(t.row, 0)}"></div>
                  </div>
                  <div class="barracks-troop-head">
                    <div class="barracks-troop-title-row">
                      <span class="barracks-troop-name">${t.icon} ${t.name}</span>
                      <span class="upgrade-lv-badge">Lv.${t.level}/${t.maxLevel}</span>
                    </div>
                    <div class="barracks-troop-badges">
                      <span class="barracks-role-pill" style="background:${t.palette.badgeBg};border-color:${t.palette.border};color:${t.palette.accent};">${t.role}</span>
                      ${slotLabel ? `<span class="barracks-deployed-pill">✓ ${slotLabel}</span>` : ''}
                    </div>
                    <div class="barracks-stats-row">
                      <span>❤ HP: <strong>${t.stats.maxHp}</strong>${t.nextStats ? ` <small>→ ${t.nextStats.maxHp}</small>` : ''}</span>
                      <span>⚔ ATK: <strong>${t.stats.atk}</strong>${t.nextStats ? ` <small>→ ${t.nextStats.atk}</small>` : ''}</span>
                      <span>🛡 DEF: <strong>${t.stats.def}</strong>${t.nextStats ? ` <small>→ ${t.nextStats.def}</small>` : ''}</span>
                    </div>
                  </div>
                </div>
                <div class="barracks-skill-box">
                  <div class="barracks-skill-title">✦ Kỹ năng: <strong>${t.skill.name}</strong> <span class="barracks-cycle-tag">Chu kỳ 2 lượt</span></div>
                  <div class="barracks-skill-desc">${t.skill.description}</div>
                </div>
                <div class="barracks-card-actions">
                  <button class="btn-upgrade-buy barracks-train-btn" type="button" data-train-troop="${t.id}" ${t.canTrain ? '' : 'disabled'}>
                    ${btnText}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

    const renderSlotBox = (slotIdx, title, troop) => {
      const isSelected = this.selectedFormationSlot === slotIdx;
      return `
        <div class="barracks-slot-card${isSelected ? ' selected' : ''}${troop ? ' filled' : ' empty'}" data-select-slot="${slotIdx}">
          <div class="barracks-slot-header">
            <span class="barracks-slot-title">${title}</span>
            ${
              troop
                ? `<button class="barracks-slot-remove" type="button" data-remove-slot="${slotIdx}" title="Gỡ khỏi đội hình">✕ Gỡ</button>`
                : `<span class="barracks-slot-hint">Bấm chọn lính bên dưới</span>`
            }
          </div>
          ${
            troop
              ? `
                <div class="barracks-slot-body">
                  <div class="troop-sprite-box small" style="${this.getTroopSpriteStyle(troop.row, 0)}"></div>
                  <div class="barracks-slot-meta">
                    <strong>${troop.icon} ${troop.name} <span class="upgrade-lv-badge">Lv.${troop.level}</span></strong>
                    <span class="barracks-slot-role">${troop.role}</span>
                    <span class="barracks-slot-stats">HP ${troop.stats.maxHp} • ATK ${troop.stats.atk} • DEF ${troop.stats.def}</span>
                  </div>
                </div>
              `
              : `
                <div class="barracks-slot-empty">
                  <span class="slot-plus">＋</span>
                  <span>Ô trống — chọn 1 binh lính</span>
                </div>
              `
          }
        </div>
      `;
    };

    const renderFormationTab = () => `
      <div class="barracks-formation-layout">
        <div class="barracks-stage-preview" aria-label="Xem trước đội hình liên kết">
          <div class="barracks-stage-label">XEM TRƯỚC ĐỘI HÌNH LIÊN KẾT (${deployedCount}/2 Lính Phụ)</div>
          <svg class="barracks-link-svg" viewBox="0 0 600 210" preserveAspectRatio="none" aria-hidden="true">
            ${
              backTroop
                ? `<line x1="175" y1="88" x2="300" y2="128" class="barracks-link-line active" />`
                : `<line x1="175" y1="88" x2="300" y2="128" class="barracks-link-line" />`
            }
            ${
              frontTroop
                ? `<line x1="300" y1="128" x2="435" y2="162" class="barracks-link-line active" />`
                : `<line x1="300" y1="128" x2="435" y2="162" class="barracks-link-line" />`
            }
          </svg>
          <div class="barracks-preview-unit back${backTroop ? ' active' : ''}">
            ${
              backTroop
                ? `<div class="troop-sprite-box preview" style="${this.getTroopSpriteStyle(backTroop.row, 0)}"></div>
                   <span class="preview-tag">${backTroop.shortName} Lv.${backTroop.level}</span>`
                : `<div class="preview-empty">Hàng Sau<br/>Trống</div>`
            }
          </div>
          <div class="barracks-preview-unit hero">
            <img class="preview-hero-img" src="assets/characters/${heroClass.spriteKey}_idle.png" alt="${heroClass.name}" onerror="this.style.display='none'" />
            <span class="preview-tag hero-tag">${heroClass.emblem} ${heroClass.name} (Chính)</span>
          </div>
          <div class="barracks-preview-unit front${frontTroop ? ' active' : ''}">
            ${
              frontTroop
                ? `<div class="troop-sprite-box preview" style="${this.getTroopSpriteStyle(frontTroop.row, 0)}"></div>
                   <span class="preview-tag">${frontTroop.shortName} Lv.${frontTroop.level}</span>`
                : `<div class="preview-empty">Hàng Trước<br/>Trống</div>`
            }
          </div>
        </div>

        <div class="barracks-slots-row">
          ${renderSlotBox(0, 'Lính Phụ 1 (Hàng Trước)', frontTroop)}
          <button id="btn-barracks-swap" class="btn-mini-bronze barracks-swap-btn" type="button" title="Hoán đổi vị trí 2 lính phụ" ${deployedCount > 0 ? '' : 'disabled'}>
            ⇄ Đổi
          </button>
          ${renderSlotBox(1, 'Lính Phụ 2 (Hàng Sau)', backTroop)}
        </div>

        <div class="barracks-picker-grid">
          ${troops
            .map((t) => {
              const inFront = t.deployedSlot === 0;
              const inBack = t.deployedSlot === 1;
              const isDeployed = inFront || inBack;
              return `
                <div class="barracks-pick-card${isDeployed ? ' deployed' : ''}">
                  <div class="troop-sprite-box picker" style="${this.getTroopSpriteStyle(t.row, 0)}"></div>
                  <div class="barracks-pick-meta">
                    <div class="barracks-pick-name">${t.icon} ${t.name}</div>
                    <div class="barracks-pick-sub">Lv.${t.level} • ${t.roleShort} • HP ${t.stats.maxHp} • ATK ${t.stats.atk}</div>
                    <div class="barracks-pick-btns">
                      ${
                        isDeployed
                          ? `<span class="barracks-deployed-pill">${inFront ? 'Đang ở Hàng Trước' : 'Đang ở Hàng Sau'}</span>
                             <button class="btn-mini-bronze danger" type="button" data-remove-slot="${t.deployedSlot}">Gỡ</button>`
                          : `<button class="btn-mini-bronze${this.selectedFormationSlot === 0 ? ' gold-action' : ''}" type="button" data-assign-slot="0" data-assign-troop="${t.id}">→ Hàng Trước</button>
                             <button class="btn-mini-bronze${this.selectedFormationSlot === 1 ? ' gold-action' : ''}" type="button" data-assign-slot="1" data-assign-troop="${t.id}">→ Hàng Sau</button>`
                      }
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    this.modalContentEl.innerHTML = `
      <div class="panel-modal-header">
        <div>
          <h2 class="panel-modal-title">🛡 DOANH TRẠI <span class="city-modal-lv-pill${flashId === 'barracks' ? ' city-levelup-flash' : ''}">Lv.${bState.level}/${bState.maxLevel}</span></h2>
          <p class="panel-modal-sub">${bState.shortDesc} Giới hạn huấn luyện hiện tại: <strong>Lv.${maxTrainLevel}</strong></p>
        </div>
        <div class="panel-modal-header-right">
          <span class="prog-pill gold">💰 ${Math.floor(this.cityManager.progress.gold || 0).toLocaleString('vi-VN')} Vàng</span>
          <button id="btn-city-modal-close" class="btn-modal-close" type="button" aria-label="Đóng">✕</button>
        </div>
      </div>

      <div class="city-bldg-upgrade-strip${flashId === 'barracks' ? ' city-levelup-flash' : ''}">
        <div class="city-strip-info">
          <strong>Cấp Doanh Trại: Lv.${bState.level} • Đội hình: ${deployedCount}/2 lính phụ</strong>
          <span>Tòa Thị Chính: Lv.${bState.townHallLevel} • Nâng Doanh Trại để mở giới hạn huấn luyện lính</span>
        </div>
        <button id="btn-barracks-upgrade" class="btn-mini-bronze gold-action" type="button" ${bState.canUpgrade ? '' : 'disabled'}>
          ${
            bState.isMax
              ? 'Đã tối đa'
              : bState.blockedByTownHall
                ? `Cần Tòa Thị Chính Lv.${bState.level + 1}`
                : !bState.canAfford
                  ? `Thiếu Vàng (cần ${bState.upgradeCostGold}V)`
                  : `⬆ Nâng Lv.${bState.level + 1} (💰 ${bState.upgradeCostGold})`
          }
        </button>
      </div>

      <div class="campaign-tabs barracks-tabs" role="tablist" aria-label="Quản lý Doanh Trại">
        <button id="btn-barracks-tab-roster" class="campaign-tab-btn${this.barracksActiveTab === 'roster' ? ' active' : ''}" type="button" role="tab" aria-selected="${this.barracksActiveTab === 'roster'}">
          🪖 Doanh Trại (Danh sách Binh lính)
        </button>
        <button id="btn-barracks-tab-formation" class="campaign-tab-btn${this.barracksActiveTab === 'formation' ? ' active' : ''}" type="button" role="tab" aria-selected="${this.barracksActiveTab === 'formation'}">
          ⚔ Đội Hình Trận Đấu (${deployedCount}/2)
        </button>
      </div>

      ${this.barracksActiveTab === 'roster' ? renderRosterTab() : renderFormationTab()}

      <div class="panel-modal-footer between">
        <span class="upgrade-feedback${isError ? ' error' : ''}">${feedbackText || 'Chọn tối đa 2 loại binh lính khác nhau để đồng hành trong trận đấu.'}</span>
        <button id="btn-city-modal-done" class="btn-secondary-bronze" type="button">Đóng</button>
      </div>
    `;

    this.bindModalClose();
    document.getElementById('btn-city-modal-done').onclick = () => {
      if (this.audio) this.audio.playUiClick();
      this.closeBuildingModal();
    };
    document.getElementById('btn-barracks-upgrade').onclick = () =>
      this.handleUpgradeBuilding('barracks');

    const tabRoster = document.getElementById('btn-barracks-tab-roster');
    const tabFormation = document.getElementById('btn-barracks-tab-formation');
    if (tabRoster) {
      tabRoster.onclick = () => {
        if (this.audio) this.audio.playUiClick();
        this.barracksActiveTab = 'roster';
        this.renderBarracksModal();
      };
    }
    if (tabFormation) {
      tabFormation.onclick = () => {
        if (this.audio) this.audio.playUiClick();
        this.barracksActiveTab = 'formation';
        this.renderBarracksModal();
      };
    }

    const trainBtns = this.modalContentEl.querySelectorAll('[data-train-troop]');
    for (const btn of trainBtns) {
      btn.addEventListener('click', () => {
        this.handleTrainTroop(btn.dataset.trainTroop);
      });
    }

    const slotCards = this.modalContentEl.querySelectorAll('[data-select-slot]');
    for (const card of slotCards) {
      card.addEventListener('click', (event) => {
        if (event.target.closest('[data-remove-slot]')) return;
        if (this.audio) this.audio.playUiClick();
        this.selectedFormationSlot = Number(card.dataset.selectSlot);
        this.renderBarracksModal();
      });
    }

    const assignBtns = this.modalContentEl.querySelectorAll('[data-assign-troop]');
    for (const btn of assignBtns) {
      btn.addEventListener('click', () => {
        this.handleAssignTroopSlot(Number(btn.dataset.assignSlot), btn.dataset.assignTroop);
      });
    }

    const removeBtns = this.modalContentEl.querySelectorAll('[data-remove-slot]');
    for (const btn of removeBtns) {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        this.handleAssignTroopSlot(Number(btn.dataset.removeSlot), null);
      });
    }

    const swapBtn = document.getElementById('btn-barracks-swap');
    if (swapBtn) {
      swapBtn.onclick = () => this.handleSwapFormation();
    }
  }

  handleTrainTroop(troopId) {
    const res = this.cityManager.trainTroop(troopId);
    if (!res.ok) {
      this.renderBarracksModal(res.reason, true);
      return;
    }
    if (this.audio) this.audio.playUpgrade();
    const msg = `✓ Huấn luyện ${res.troopName} lên Lv.${res.newLevel}! (HP ${res.nextStats.maxHp} • ATK ${res.nextStats.atk} • DEF ${res.nextStats.def})`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    if (this.activeBuildingId === 'barracks') {
      this.renderBarracksModal(msg, false, `troop_${troopId}`);
    }
  }

  handleAssignTroopSlot(slotIndex, troopIdOrNull) {
    const res = this.cityManager.setTroopFormationSlot(slotIndex, troopIdOrNull);
    if (!res.ok) {
      this.renderBarracksModal(res.reason, true);
      return;
    }
    if (this.audio) this.audio.playUiClick();
    const slotName = slotIndex === 0 ? 'Lính Phụ 1 (Hàng Trước)' : 'Lính Phụ 2 (Hàng Sau)';
    const msg = res.troopId
      ? `✓ Đã xếp ${res.troopName} vào ${slotName}!`
      : `Đã gỡ ${res.removedName || 'binh lính'} khỏi ${slotName}.`;
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    if (this.activeBuildingId === 'barracks') {
      this.renderBarracksModal(msg, false);
    }
  }

  handleSwapFormation() {
    this.cityManager.swapTroopFormation();
    if (this.audio) this.audio.playUiClick();
    const msg = '⇄ Đã hoán đổi vị trí Hàng Trước và Hàng Sau!';
    this.showToast(msg, false);
    if (this.callbacks.onCityChanged) this.callbacks.onCityChanged();
    if (this.activeBuildingId === 'barracks') {
      this.renderBarracksModal(msg, false);
    }
  }
}
