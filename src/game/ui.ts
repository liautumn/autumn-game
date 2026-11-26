import { SoundEngine } from './audio';
import { PALETTE_ITEMS, UNIT_SPECS } from './catalog';
import { BattleSimulation } from './simulation';
import { getPaletteIconCanvas } from './sprites';
import { CategoryTab, ToolId } from './types';

export class HudController {
  activeTab: CategoryTab = 'army';
  selectedTool: ToolId = 'soldier';
  paletteHidden = false;

  private paletteWrapper = document.getElementById('palette-wrapper')!;
  private paletteGrid = document.getElementById('palette-grid')!;
  private tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));

  private counterBox = document.getElementById('unit-counter')!;
  private teamScoreBar = document.getElementById('team-score-bar')!;
  private redTotalEl = document.getElementById('red-total')!;
  private blueTotalEl = document.getElementById('blue-total')!;
  private counterItemsEl = document.getElementById('counter-items')!;

  private pausedBadge = document.getElementById('paused-badge')!;
  private brushToast = document.getElementById('brush-toast')!;
  private brushToastTimer: number | null = null;

  private btnClear = document.getElementById('btn-clear')!;
  private btnPause = document.getElementById('btn-pause')!;
  private iconPause = document.getElementById('icon-pause')!;
  private iconPlay = document.getElementById('icon-play')!;
  private btnMute = document.getElementById('btn-mute')!;
  private iconSoundOn = document.getElementById('icon-sound-on')!;
  private iconSoundOff = document.getElementById('icon-sound-off')!;
  private btnHelp = document.getElementById('btn-help')!;
  private helpPopover = document.getElementById('help-popover')!;
  private helpClose = document.getElementById('help-close')!;

  private teamToggle = document.getElementById('team-battle-toggle') as HTMLInputElement;
  private teamBanner = document.getElementById('team-battle-banner')!;
  private startBattleBtn = document.getElementById('start-battle-btn')!;
  private victoryPanel = document.getElementById('victory-panel')!;
  private victoryText = document.getElementById('victory-text')!;
  private rematchBtn = document.getElementById('rematch-btn')!;
  private newBattleBtn = document.getElementById('new-battle-btn')!;

  private swatchByName = new Map<string, string>();

  constructor(
    private sim: BattleSimulation,
    private sound: SoundEngine
  ) {
    for (const spec of Object.values(UNIT_SPECS)) {
      this.swatchByName.set(spec.name, spec.color);
    }
    this.swatchByName.set('Frog', '#22c55e');

    this.bindEvents();
    this.renderPalette();
    this.syncButtons();
  }

  private bindEvents(): void {
    for (const btn of this.tabButtons) {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as CategoryTab;
        if (tab && tab !== this.activeTab) {
          this.activeTab = tab;
          this.renderPalette();
        }
      });
    }

    this.btnClear.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.clear();
    });

    this.btnPause.addEventListener('click', () => {
      this.sound.unlock();
      this.togglePause();
    });

    this.btnMute.addEventListener('click', () => {
      this.sound.toggleMute();
      this.syncButtons();
    });

    this.btnHelp.addEventListener('click', () => {
      this.helpPopover.classList.toggle('hidden');
      this.btnHelp.classList.toggle('active', !this.helpPopover.classList.contains('hidden'));
    });

    this.helpClose.addEventListener('click', () => {
      this.helpPopover.classList.add('hidden');
      this.btnHelp.classList.remove('active');
    });

    this.teamToggle.addEventListener('change', () => {
      this.sound.unlock();
      this.sim.setTeamBattleMode(this.teamToggle.checked);
      this.syncButtons();
    });

    this.startBattleBtn.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.startTeamBattle();
      this.syncButtons();
    });

    this.rematchBtn.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.rematch();
      this.syncButtons();
    });

    this.newBattleBtn.addEventListener('click', () => {
      this.sound.unlock();
      this.sim.resetTeamBattle();
      this.syncButtons();
    });

    this.sim.onStateChange = () => this.syncButtons();
    this.sim.onVictory = () => this.syncButtons();
  }

  togglePause(): void {
    this.sim.paused = !this.sim.paused;
    this.syncButtons();
  }

  togglePalette(): void {
    this.paletteHidden = !this.paletteHidden;
    this.paletteWrapper.classList.toggle('hidden', this.paletteHidden);
  }

  showBrushToast(radius: number): void {
    this.brushToast.textContent = `Brush: ${Math.round(radius)}px`;
    this.brushToast.classList.remove('hidden');
    if (this.brushToastTimer !== null) {
      window.clearTimeout(this.brushToastTimer);
    }
    this.brushToastTimer = window.setTimeout(() => {
      this.brushToast.classList.add('hidden');
      this.brushToastTimer = null;
    }, 900);
  }

  renderPalette(): void {
    for (const btn of this.tabButtons) {
      btn.classList.toggle('active', btn.dataset.tab === this.activeTab);
    }

    this.paletteGrid.innerHTML = '';
    const items = PALETTE_ITEMS.filter((item) => item.category === this.activeTab);

    for (const item of items) {
      const card = document.createElement('button');
      card.className = 'unit-card';
      if (item.id === this.selectedTool) {
        card.classList.add('selected');
      }
      card.type = 'button';

      const icon = getPaletteIconCanvas(item.id);
      const clone = document.createElement('canvas');
      clone.width = icon.width;
      clone.height = icon.height;
      clone.getContext('2d')!.drawImage(icon, 0, 0);

      const label = document.createElement('span');
      label.className = 'unit-card-name';
      label.textContent = item.name;

      card.appendChild(clone);
      card.appendChild(label);

      card.addEventListener('click', () => {
        this.sound.unlock();
        this.selectedTool = item.id;
        for (const el of this.paletteGrid.children) {
          el.classList.remove('selected');
        }
        card.classList.add('selected');
      });

      this.paletteGrid.appendChild(card);
    }
  }

  syncButtons(): void {
    // Pause icon & badge
    this.pausedBadge.classList.toggle('hidden', !this.sim.paused);
    this.iconPause.classList.toggle('hidden', this.sim.paused);
    this.iconPlay.classList.toggle('hidden', !this.sim.paused);
    this.btnPause.classList.toggle('active', this.sim.paused);

    // Mute icon
    const muted = this.sound.isMuted();
    this.iconSoundOn.classList.toggle('hidden', muted);
    this.iconSoundOff.classList.toggle('hidden', !muted);
    this.btnMute.classList.toggle('active', muted);

    // Team Battle banner
    if (!this.sim.teamBattleMode) {
      this.teamBanner.classList.add('hidden');
    } else {
      this.teamBanner.classList.remove('hidden');
      this.startBattleBtn.classList.toggle('hidden', this.sim.battleStarted);

      if (this.sim.winner !== null) {
        this.victoryPanel.classList.remove('hidden');
        this.victoryText.className = this.sim.winner;
        this.victoryText.textContent =
          this.sim.winner === 'red'
            ? 'RED TEAM WINS!'
            : this.sim.winner === 'blue'
              ? 'BLUE TEAM WINS!'
              : 'DRAW!';
      } else {
        this.victoryPanel.classList.add('hidden');
      }
    }
  }

  updateCounter(): void {
    const stats = this.sim.getHudStats();
    const entries = Array.from(stats.counts.entries()).sort((a, b) => b[1] - a[1]);

    if (entries.length === 0) {
      this.counterBox.classList.add('hidden');
      return;
    }

    this.counterBox.classList.remove('hidden');
    this.teamScoreBar.classList.toggle('hidden', !this.sim.teamBattleMode);
    if (this.sim.teamBattleMode) {
      this.redTotalEl.textContent = String(stats.redTotal);
      this.blueTotalEl.textContent = String(stats.blueTotal);
    }

    this.counterItemsEl.innerHTML = '';
    for (const [name, count] of entries) {
      const row = document.createElement('div');
      row.className = 'counter-row';

      const left = document.createElement('div');
      left.className = 'counter-left';

      const swatch = document.createElement('span');
      swatch.className = 'counter-swatch';
      swatch.style.background = this.swatchByName.get(name) ?? '#6b7280';

      const nameEl = document.createElement('span');
      nameEl.textContent = name;

      left.appendChild(swatch);
      left.appendChild(nameEl);

      const val = document.createElement('span');
      val.className = 'counter-val';
      val.textContent = String(count);

      row.appendChild(left);
      row.appendChild(val);
      this.counterItemsEl.appendChild(row);
    }
  }
}
