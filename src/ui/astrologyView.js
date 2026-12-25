import {
  BREAKTHROUGH_CONFIG,
  GACHA_CONFIG,
  RARITY_META,
  SPIRIT_LIST,
  computeSpiritEffectiveStats,
  computeSpiritPassive,
  formatStars,
  getOwnedSpiritIds,
  getSpiritBreakthrough,
  getSpiritFusionInfo,
  isSpiritOwned,
} from '../data/spirits.js';
import { getSpiritDataUrl } from '../utils/spiritSlicer.js';

export function renderSpiritVisualHtml(spirit, sizeClass = '') {
  if (!spirit) return '';
  const cls = sizeClass ? ` ${sizeClass}` : '';
  const dataUrl = getSpiritDataUrl(spirit.id);
  if (dataUrl) {
    return `
      <div class="spirit-art-wrap${cls} rarity-${spirit.rarity}">
        <img src="${dataUrl}" alt="${spirit.name}" draggable="false" />
      </div>
    `;
  }
  return `
    <div class="spirit-orb-art${cls} element-${spirit.element} rarity-${spirit.rarity}" style="--orb-primary:${spirit.palette.primary};--orb-secondary:${spirit.palette.secondary};--orb-accent:${spirit.palette.accent};">
      <span class="spirit-orb-ring"></span>
      <span class="spirit-orb-core">${spirit.icon}</span>
    </div>
  `;
}

export class AstrologyView {
  constructor({ audio, callbacks = {} } = {}) {
    this.audio = audio;
    this.callbacks = callbacks;

    this.modalEl = document.getElementById('astrology-modal');
    this.contentEl = document.getElementById('astrology-modal-content');

    this.activeTab = 'summon';
    this.feedbackText = '';
    this.feedbackIsError = false;
    this.revealState = null;

    if (this.modalEl) {
      this.modalEl.addEventListener('click', (event) => {
        if (event.target === this.modalEl && !this.revealState) {
          this.audio?.playUiClick();
          this.close();
        }
      });
    }
  }

  isOpen() {
    return Boolean(this.modalEl && !this.modalEl.classList.contains('hidden'));
  }

  clearTimers() {
    if (!this.revealState || !Array.isArray(this.revealState.timers)) return;
    for (const id of this.revealState.timers) {
      window.clearTimeout(id);
    }
    this.revealState.timers = [];
  }

  open(initialTab = 'summon') {
    if (!this.modalEl || !this.contentEl) return;
    this.clearTimers();
    this.revealState = null;
    this.activeTab = initialTab === 'collection' ? 'collection' : 'summon';
    this.feedbackText = '';
    this.feedbackIsError = false;
    this.render();
    this.modalEl.classList.remove('hidden');
  }

  close() {
    this.clearTimers();
    this.revealState = null;
    if (this.modalEl) {
      this.modalEl.classList.add('hidden');
    }
    if (this.callbacks.onClose) {
      this.callbacks.onClose();
    }
  }

  handleEscape() {
    if (!this.isOpen()) return false;
    if (this.revealState) {
      if (!this.revealState.allRevealed) {
        this.skipReveal();
      } else {
        this.dismissReveal();
      }
      return true;
    }
    this.close();
    return true;
  }

  triggerPull(count) {
    if (this.revealState && !this.revealState.allRevealed) return;
    const onPull = this.callbacks.onPull;
    if (!onPull) return;
    this.audio?.unlock();
    const res = onPull(count);
    if (!res || !res.ok) {
      this.feedbackText = res?.reason || 'Không thể triệu hồi lúc này.';
      this.feedbackIsError = true;
      this.clearTimers();
      this.revealState = null;
      this.render();
      return;
    }

    this.feedbackText = '';
    this.feedbackIsError = false;
    this.startReveal(res);
  }

  startReveal(pullResult) {
    this.clearTimers();
    this.audio?.playGachaSummon(pullResult.highestRarity);

    this.revealState = {
      pullResult,
      phase: 'burst',
      revealedIndices: new Set(),
      allRevealed: false,
      timers: [],
    };
    this.render();

    const burstTimer = window.setTimeout(() => {
      if (!this.revealState || this.revealState.pullResult !== pullResult) return;
      this.revealState.phase = 'cards';
      this.updateRevealDom();

      const total = pullResult.results.length;
      pullResult.results.forEach((item, idx) => {
        const delay = 140 + idx * (total === 1 ? 160 : 160);
        const tId = window.setTimeout(() => {
          this.flipCard(idx);
        }, delay);
        this.revealState.timers.push(tId);
      });
    }, 420);
    this.revealState.timers.push(burstTimer);
  }

  flipCard(index) {
    if (!this.revealState) return;
    const { pullResult, revealedIndices } = this.revealState;
    if (revealedIndices.has(index)) return;
    const item = pullResult.results[index];
    if (!item) return;

    revealedIndices.add(index);
    this.audio?.playGachaCardFlip(item.rarity);

    const cardEl = this.contentEl?.querySelector(`[data-gacha-card-idx="${index}"]`);
    if (cardEl) {
      cardEl.classList.add('flipped');
    }

    if (revealedIndices.size >= pullResult.results.length) {
      this.revealState.allRevealed = true;
      this.revealState.phase = 'cards';
      this.updateRevealFooter();
    }
  }

  skipReveal() {
    if (!this.revealState) return;
    this.clearTimers();
    this.revealState.phase = 'cards';
    const total = this.revealState.pullResult.results.length;
    for (let i = 0; i < total; i += 1) {
      this.revealState.revealedIndices.add(i);
    }
    this.revealState.allRevealed = true;
    this.audio?.playGachaCardFlip(this.revealState.pullResult.highestRarity);
    this.updateRevealDom();
  }

  dismissReveal() {
    this.clearTimers();
    this.revealState = null;
    this.render();
  }

  updateRevealDom() {
    if (!this.revealState || !this.contentEl) return;
    const overlay = this.contentEl.querySelector('.astro-reveal-overlay');
    if (!overlay) {
      this.render();
      return;
    }
    const { phase, pullResult, revealedIndices } = this.revealState;
    const burstEl = overlay.querySelector('.astro-burst');
    const stageEl = overlay.querySelector('.astro-cards-stage');
    if (burstEl) burstEl.classList.toggle('hidden', phase !== 'burst');
    if (stageEl) stageEl.classList.toggle('hidden', phase !== 'cards');

    pullResult.results.forEach((_, idx) => {
      const cardEl = overlay.querySelector(`[data-gacha-card-idx="${idx}"]`);
      if (cardEl) {
        cardEl.classList.toggle('flipped', revealedIndices.has(idx));
      }
    });
    this.updateRevealFooter();
  }

  updateRevealFooter() {
    if (!this.revealState || !this.contentEl) return;
    const skipBtn = this.contentEl.querySelector('#btn-gacha-skip');
    const doneActions = this.contentEl.querySelector('#gacha-done-actions');
    const summaryText = this.contentEl.querySelector('#gacha-reveal-summary');
    const allDone = Boolean(this.revealState.allRevealed);

    if (skipBtn) skipBtn.classList.toggle('hidden', allDone);
    if (doneActions) doneActions.classList.toggle('hidden', !allDone);
    if (summaryText && allDone) {
      const pr = this.revealState.pullResult;
      const newCount = pr.results.filter((r) => r.isNew).length;
      const btCount = pr.results.filter((r) => r.isDuplicate && !r.isMaxRefund).length;
      const refundNote =
        pr.totalRefundStones > 0 ? ` • Hoàn +${pr.totalRefundStones} 💎` : '';
      summaryText.textContent = `Kết quả x${pr.count}: ${newCount} mới • ${btCount} đột phá • Pity: ${pr.pityCount}/${GACHA_CONFIG.hardPity}${refundNote}`;
    }
  }

  render() {
    if (!this.contentEl) return;
    const progress = this.callbacks.getProgress ? this.callbacks.getProgress() : {};
    const starStones = Math.max(0, Math.floor(Number(progress.starStones) || 0));
    const pityCount = Math.max(0, Math.floor(Number(progress.pityCount) || 0));
    const pityPct = Math.min(100, (pityCount / GACHA_CONFIG.hardPity) * 100);
    const ownedIds = getOwnedSpiritIds(progress);
    const canPull1 = starStones >= GACHA_CONFIG.singleCost;
    const canPull10 = starStones >= GACHA_CONFIG.tenCost;

    this.contentEl.innerHTML = `
      <div class="astro-starfield" aria-hidden="true"></div>

      <div class="panel-modal-header astro-header">
        <div>
          <h2 class="panel-modal-title astro-title">✨ ĐÀI TINH CHIÊM</h2>
          <p class="panel-modal-sub astro-sub">Triệu hồi Anh Linh 3★ – 5★ bằng Tinh Thạch • Bảo hiểm cứng 50 lượt chắc chắn 5★</p>
        </div>
        <div class="panel-modal-header-right">
          <div class="astro-pity-pill" title="Bộ đếm bảo hiểm cứng 5★">
            <span class="astro-pity-text">Pity: <strong>${pityCount}/${GACHA_CONFIG.hardPity}</strong></span>
            <div class="astro-pity-track">
              <div class="astro-pity-fill" style="width:${pityPct.toFixed(1)}%"></div>
            </div>
          </div>
          <span class="prog-pill starstone">💎 ${starStones.toLocaleString('vi-VN')}</span>
          <button id="btn-astro-close" class="btn-modal-close" type="button" aria-label="Đóng">✕</button>
        </div>
      </div>

      <div class="campaign-tabs astro-tabs" role="tablist" aria-label="Đài Tinh Chiêm">
        <button id="btn-astro-tab-summon" class="campaign-tab-btn${this.activeTab === 'summon' ? ' active' : ''}" type="button" role="tab" aria-selected="${this.activeTab === 'summon'}">
          🌟 Triệu Hồi Anh Linh
        </button>
        <button id="btn-astro-tab-collection" class="campaign-tab-btn${this.activeTab === 'collection' ? ' active' : ''}" type="button" role="tab" aria-selected="${this.activeTab === 'collection'}">
          📖 Kho Anh Linh (${ownedIds.length}/${SPIRIT_LIST.length})
        </button>
      </div>

      <div class="astro-body">
        ${
          this.activeTab === 'summon'
            ? this.renderSummonTab(starStones, pityCount, canPull1, canPull10)
            : this.renderCollectionTab(progress)
        }
      </div>

      <div class="panel-modal-footer between astro-footer">
        <span class="upgrade-feedback${this.feedbackIsError ? ' error' : ' astro-hint'}">
          ${
            this.feedbackText ||
            'Quay trùng Anh Linh tự động Đột Phá +1 (tối đa +5, mỗi cấp +12% chỉ số & +10% hiệu quả Nội tại).'
          }
        </span>
        <button id="btn-astro-done" class="btn-secondary-bronze" type="button">Đóng Đài Tinh Chiêm</button>
      </div>

      ${this.revealState ? this.renderRevealOverlay(starStones) : ''}
    `;

    this.bindEvents();
  }

  renderSummonTab(starStones, pityCount, canPull1, canPull10) {
    const featured = SPIRIT_LIST.filter((s) => s.rarity === 5);
    const remainingToPity = Math.max(1, GACHA_CONFIG.hardPity - pityCount);
    return `
      <div class="astro-banner">
        <div class="astro-banner-badge">★ BANNER TINH TÚ • TỈ LỆ 5★: 3% | 4★: 17% | 3★: 80% ★</div>
        <div class="astro-ssr-showcase">
          ${featured
            .map((sp, i) => {
              const passive = computeSpiritPassive(sp, 0, 1);
              return `
                <div class="astro-ssr-card float-${i}">
                  <div class="astro-ssr-glow" style="background:radial-gradient(circle, ${sp.palette.primary}66 0%, transparent 72%);"></div>
                  ${renderSpiritVisualHtml(sp, 'banner-lg')}
                  <div class="astro-ssr-stars">${formatStars(sp.rarity)}</div>
                  <div class="astro-ssr-name">${sp.name}</div>
                  <span class="element-badge element-${sp.element}">${sp.elementLabel}</span>
                  <div class="astro-ssr-passive"><strong>✦ Nội tại:</strong> ${passive.description}</div>
                  <div class="astro-ssr-fusion">⚡ Đồng Hóa: +60% ATK/DEF • Hồi 20% HP • x2 Nội tại</div>
                </div>
              `;
            })
            .join('')}
        </div>
        <div class="astro-banner-rules">
          <span class="astro-rule-chip">🛡 Còn tối đa <strong>${remainingToPity}</strong> lượt chắc chắn <strong>5★</strong></span>
          <span class="astro-rule-chip">✨ Quay <strong>x10</strong> chắc chắn ≥ <strong>4★</strong></span>
          <span class="astro-rule-chip">⬆ Trùng = <strong>Đột phá +1</strong> (+12% chỉ số, tối đa +5)</span>
        </div>
      </div>

      <div class="astro-pull-bar">
        <button id="btn-astro-pull-1" class="btn-astro-pull single" type="button" ${canPull1 ? '' : 'disabled'}>
          <span class="pull-label">✨ TRIỆU HỒI x1</span>
          <span class="pull-cost">💎 ${GACHA_CONFIG.singleCost.toLocaleString('vi-VN')} Tinh Thạch</span>
        </button>
        <button id="btn-astro-pull-10" class="btn-astro-pull ten" type="button" ${canPull10 ? '' : 'disabled'}>
          <span class="pull-badge">ĐẢM BẢO ≥ 4★</span>
          <span class="pull-label">🌟 TRIỆU HỒI x10</span>
          <span class="pull-cost">💎 ${GACHA_CONFIG.tenCost.toLocaleString('vi-VN')} Tinh Thạch</span>
        </button>
      </div>
      ${
        !canPull1
          ? `<div class="astro-empty-hint">Không đủ Tinh Thạch (${starStones}). Vượt Ải cốt truyện hoặc leo Tháp Thí Luyện để nhận thêm!</div>`
          : ''
      }
    `;
  }

  renderCollectionTab(progress) {
    const equippedId = progress?.selectedCompanionId;
    return `
      <div class="astro-collection-grid">
        ${SPIRIT_LIST.map((spirit) => {
          const owned = isSpiritOwned(progress, spirit.id);
          const bt = owned ? getSpiritBreakthrough(progress, spirit.id) : 0;
          const stats = computeSpiritEffectiveStats(spirit, bt);
          const passive = computeSpiritPassive(spirit, bt, 1);
          const fusion = getSpiritFusionInfo(spirit);
          const isEquipped = owned && spirit.id === equippedId;
          const rarityInfo = RARITY_META[spirit.rarity] || RARITY_META[3];
          return `
            <div class="astro-coll-card rarity-${spirit.rarity}${owned ? ' owned' : ' unowned'}${isEquipped ? ' equipped' : ''}" title="Nội tại: ${passive.description} | Đồng Hóa: ${fusion.summary}">
              <div class="astro-coll-top">
                <span class="rarity-tag rarity-tag-${spirit.rarity}">${rarityInfo.code}</span>
                <span class="astro-coll-stars">${formatStars(spirit.rarity)}</span>
                ${
                  owned
                    ? `<span class="spirit-bt-pill${bt > 0 ? ' active' : ''}">${bt > 0 ? `Đột phá +${bt}` : 'ĐP +0/5'}</span>`
                    : `<span class="astro-lock-pill">🔒 Chưa có</span>`
                }
              </div>
              <div class="astro-coll-visual">
                ${renderSpiritVisualHtml(spirit, 'coll-md')}
              </div>
              <div class="astro-coll-name">${spirit.name}</div>
              <div class="astro-coll-meta">
                <span class="element-badge element-${spirit.element}">${spirit.elementLabel}</span>
                ${bt > 0 ? `<span class="astro-bonus-tag">+${stats.bonusPct}% chỉ số • +${passive.passiveBonusPct}% NT</span>` : ''}
              </div>
              <div class="astro-coll-stats">
                <span>❤ ${stats.hp}</span>
                <span>⚔ ${stats.atk}</span>
                <span>🛡 ${stats.def}</span>
                <span>✦ ${Math.round(stats.critRate * 100)}%</span>
              </div>
              <div class="astro-coll-passive"><strong>✦ Nội tại${bt > 0 ? ` (+${passive.passiveBonusPct}%)` : ''}:</strong> ${passive.description}</div>
              <div class="astro-coll-fusion"><strong>⚡ Đồng Hóa (3L):</strong> ${fusion.summary}</div>
              ${
                !owned
                  ? `<button class="btn-astro-equip" type="button" disabled>Triệu hồi để mở</button>`
                  : isEquipped
                    ? `<div class="astro-equipped-badge">✓ Đang Ra Trận</div>`
                    : `<button class="btn-astro-equip ready" type="button" data-equip-spirit="${spirit.id}">⚔ Chọn Ra Trận</button>`
              }
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  renderRevealOverlay(starStones) {
    const { pullResult, phase, revealedIndices, allRevealed } = this.revealState;
    const isTen = pullResult.count === 10;
    const highest = pullResult.highestRarity;
    const canPull1 = starStones >= GACHA_CONFIG.singleCost;
    const canPull10 = starStones >= GACHA_CONFIG.tenCost;

    const cardsHtml = pullResult.results
      .map((item, idx) => {
        const sp = item.spirit;
        const rarityInfo = RARITY_META[item.rarity] || RARITY_META[3];
        const flipped = revealedIndices.has(idx);
        let statusTag = '';
        if (item.isNew) {
          statusTag = `<span class="gacha-status-tag new">✦ MỚI!</span>`;
        } else if (item.isMaxRefund) {
          statusTag = `<span class="gacha-status-tag refund">MAX • +${item.refundStones}💎</span>`;
        } else {
          const pct = item.breakthroughAfter * Math.round(BREAKTHROUGH_CONFIG.statBonusPerLevel * 100);
          statusTag = `<span class="gacha-status-tag bt">Đột phá +${item.breakthroughAfter} (+${pct}%)</span>`;
        }

        return `
          <div class="gacha-card rarity-${item.rarity}${flipped ? ' flipped' : ''}${isTen ? ' compact' : ' single'}" data-gacha-card-idx="${idx}">
            <div class="gacha-card-inner">
              <div class="gacha-card-back">
                <div class="gacha-back-sigil">✦</div>
                <div class="gacha-back-ring"></div>
              </div>
              <div class="gacha-card-front rarity-${item.rarity}">
                <div class="gacha-card-rays"></div>
                <div class="gacha-card-top">
                  <span class="rarity-tag rarity-tag-${item.rarity}">${rarityInfo.code}</span>
                  <span class="gacha-card-stars">${formatStars(item.rarity)}</span>
                </div>
                <div class="gacha-card-art">
                  ${renderSpiritVisualHtml(sp, isTen ? 'reveal-sm' : 'reveal-lg')}
                </div>
                <div class="gacha-card-name">${sp.name}</div>
                <span class="element-badge element-${sp.element}">${sp.elementLabel}</span>
                ${statusTag}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="astro-reveal-overlay">
        <div class="astro-reveal-topbar">
          <div class="astro-reveal-title">
            ${highest === 5 ? '🌟 ÁNH SÁNG THẦN THOẠI 5★!' : highest === 4 ? '✨ TINH QUANG SỬ THI 4★!' : '💎 TRIỆU HỒI ANH LINH'}
          </div>
          <button id="btn-gacha-skip" class="btn-gacha-skip${allRevealed ? ' hidden' : ''}" type="button">
            ⏭ Bỏ qua (Skip)
          </button>
        </div>

        <div class="astro-burst rarity-${highest}${phase === 'burst' ? '' : ' hidden'}">
          <div class="astro-burst-ring r1"></div>
          <div class="astro-burst-ring r2"></div>
          <div class="astro-burst-core">✦</div>
        </div>

        <div class="astro-cards-stage${phase === 'cards' ? '' : ' hidden'}">
          <div class="gacha-cards-grid${isTen ? ' grid-10' : ' grid-1'}">
            ${cardsHtml}
          </div>
        </div>

        <div id="gacha-done-actions" class="astro-reveal-footer${allDoneClass(allRevealed)}">
          <span id="gacha-reveal-summary" class="astro-reveal-summary">
            ${allRevealed ? this.buildSummaryText(pullResult) : ''}
          </span>
          <div class="astro-reveal-btns">
            <button id="btn-reveal-pull-1" class="btn-mini-bronze astro-mini-pull" type="button" ${canPull1 ? '' : 'disabled'}>✨ Quay x1 (100💎)</button>
            <button id="btn-reveal-pull-10" class="btn-mini-bronze astro-mini-pull gold-action" type="button" ${canPull10 ? '' : 'disabled'}>🌟 Quay x10 (1000💎)</button>
            <button id="btn-reveal-confirm" class="btn-primary-gold small-btn" type="button">✓ Xác Nhận</button>
          </div>
        </div>
      </div>
    `;
  }

  buildSummaryText(pr) {
    const newCount = pr.results.filter((r) => r.isNew).length;
    const btCount = pr.results.filter((r) => r.isDuplicate && !r.isMaxRefund).length;
    const refundNote =
      pr.totalRefundStones > 0 ? ` • Hoàn +${pr.totalRefundStones} 💎` : '';
    return `Kết quả x${pr.count}: ${newCount} mới • ${btCount} đột phá • Pity: ${pr.pityCount}/${GACHA_CONFIG.hardPity}${refundNote}`;
  }

  bindEvents() {
    const closeBtn = document.getElementById('btn-astro-close');
    const doneBtn = document.getElementById('btn-astro-done');
    const closeHandler = () => {
      this.audio?.playUiClick();
      this.close();
    };
    if (closeBtn) closeBtn.onclick = closeHandler;
    if (doneBtn) doneBtn.onclick = closeHandler;

    const tabSummon = document.getElementById('btn-astro-tab-summon');
    const tabColl = document.getElementById('btn-astro-tab-collection');
    if (tabSummon) {
      tabSummon.onclick = () => {
        this.audio?.playUiClick();
        this.activeTab = 'summon';
        this.feedbackText = '';
        this.render();
      };
    }
    if (tabColl) {
      tabColl.onclick = () => {
        this.audio?.playUiClick();
        this.activeTab = 'collection';
        this.feedbackText = '';
        this.render();
      };
    }

    const pull1 = document.getElementById('btn-astro-pull-1');
    const pull10 = document.getElementById('btn-astro-pull-10');
    if (pull1) pull1.onclick = () => this.triggerPull(1);
    if (pull10) pull10.onclick = () => this.triggerPull(10);

    const equipBtns = this.contentEl.querySelectorAll('[data-equip-spirit]');
    for (const btn of equipBtns) {
      btn.addEventListener('click', () => {
        const spiritId = btn.dataset.equipSpirit;
        this.audio?.playUiClick();
        if (this.callbacks.onEquipSpirit) {
          this.callbacks.onEquipSpirit(spiritId);
        }
        this.feedbackText = '✓ Đã chọn Anh Linh ra trận!';
        this.feedbackIsError = false;
        this.render();
      });
    }

    // Reveal overlay events
    const skipBtn = document.getElementById('btn-gacha-skip');
    if (skipBtn) {
      skipBtn.onclick = () => this.skipReveal();
    }
    const cardEls = this.contentEl.querySelectorAll('[data-gacha-card-idx]');
    for (const el of cardEls) {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.gachaCardIdx);
        this.flipCard(idx);
      });
    }
    const confirmBtn = document.getElementById('btn-reveal-confirm');
    if (confirmBtn) {
      confirmBtn.onclick = () => {
        this.audio?.playUiClick();
        this.dismissReveal();
      };
    }
    const rPull1 = document.getElementById('btn-reveal-pull-1');
    const rPull10 = document.getElementById('btn-reveal-pull-10');
    if (rPull1) rPull1.onclick = () => this.triggerPull(1);
    if (rPull10) rPull10.onclick = () => this.triggerPull(10);
  }
}

function allDoneClass(flag) {
  return flag ? '' : ' hidden';
}
