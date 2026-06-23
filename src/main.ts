import "./styles.css";
import { AudioManager } from "./game/audio";
import { trackEvent } from "./game/analytics";
import {
  CATALOG_ITEMS,
  canOpenCatalog,
  createCatalogEntryState,
  readHasPlayedOnce,
  unlockCatalogAfterCompletedGame,
} from "./game/catalog";
import { GAME_DURATION_MS, ITEM_DEFINITION_BY_ID, ITEM_DEFINITIONS, LINK_LETTERS, getItemIconUrl } from "./game/content";
import { getCatalogItemIconUrl } from "./game/content";
import { getMugwortButtonRect, getRopeButtonRect, rectContainsPoint } from "./game/layout";
import { AdaptivePerformanceController, HUD_UPDATE_INTERVAL_MS, getInitialPerformanceTier } from "./game/performance";
import { createResultPoster, selectPosterBackgroundKey } from "./game/poster";
import { GameRenderer } from "./game/renderer";
import { createResultViewModel } from "./game/resultView";
import { getEndlessTitleForTime, getRandomBlessing, getTitleForScore } from "./game/results";
import { createRulesViewModel, markRulesSeen, shouldShowRulesBeforeStart } from "./game/rules";
import {
  DEFAULT_GAME_SETTINGS,
  EASY_GAME_SETTINGS,
  cloneGameSettings,
  normalizeGameSettings,
  readGameSettings,
  writeGameSettings,
} from "./game/settings";
import { isDebugMode } from "./game/debug";
import {
  readEndlessDifficultySelection,
  updateEndlessRecord,
  writeEndlessDifficultySelection,
} from "./game/storage";
import {
  ENDLESS_DIFFICULTY_CONFIGS,
  createGameState,
  getActiveStatusLabels,
  getEffectiveScore,
  getTimeLeftSeconds,
  normalizeEndlessDifficultyId,
  resizeGameState,
  setBoatTarget,
  triggerRopeAbsorb,
  triggerMugwortSwing,
  updateGameState,
} from "./game/simulation";
import { loadVisualAssets } from "./game/assets";
import { syncViewportHeightVariable } from "./game/viewport";
import type { BuffType, EndlessDifficultyId, GameEvent, GameMode, GameSettings, GameState, ResultData, VisualAssets } from "./game/types";

type Screen = "loading" | "home" | "game" | "result" | "catalog";

class DuanwuGameApp {
  private readonly app = requireElement<HTMLElement>("app");
  private readonly canvas = requireElement<HTMLCanvasElement>("game-canvas");
  private readonly loadingScreen = requireElement<HTMLElement>("loading-screen");
  private readonly homeScreen = requireElement<HTMLElement>("home-screen");
  private readonly catalogScreen = requireElement<HTMLElement>("catalog-screen");
  private readonly catalogButton = requireElement<HTMLButtonElement>("catalog-button");
  private readonly catalogList = requireElement<HTMLElement>("catalog-list");
  private readonly catalogDetailImage = requireElement<HTMLImageElement>("catalog-detail-image");
  private readonly catalogDetailName = requireElement<HTMLElement>("catalog-detail-name");
  private readonly catalogDetailDescription = requireElement<HTMLElement>("catalog-detail-description");
  private readonly catalogUnlockTip = requireElement<HTMLElement>("catalog-unlock-tip");
  private readonly resultScreen = requireElement<HTMLElement>("result-screen");
  private readonly gameHud = requireElement<HTMLElement>("game-hud");
  private readonly timeLabel = requireElement<HTMLElement>("time-label");
  private readonly timerValue = requireElement<HTMLElement>("timer-value");
  private readonly scoreValue = requireElement<HTMLElement>("score-value");
  private readonly healthValue = requireElement<HTMLElement>("health-value");
  private readonly levelValue = requireElement<HTMLElement>("level-value");
  private readonly linkMeter = requireElement<HTMLElement>("link-meter");
  private readonly linkBonusTimer = requireElement<HTMLElement>("link-bonus-timer");
  private readonly buffStatusList = requireElement<HTMLElement>("buff-status-list");
  private readonly linkBonusPop = requireElement<HTMLElement>("link-bonus-pop");
  private readonly difficultyModal = requireElement<HTMLElement>("endless-difficulty-modal");
  private readonly difficultyOptions = requireElement<HTMLElement>("difficulty-options");
  private readonly difficultyStartButton = requireElement<HTMLButtonElement>("difficulty-start-button");
  private readonly difficultyCancelButton = requireElement<HTMLButtonElement>("difficulty-cancel-button");
  private readonly rulesButton = requireElement<HTMLButtonElement>("rules-button");
  private readonly rulesModal = requireElement<HTMLElement>("rules-modal");
  private readonly rulesModeOptions = requireElement<HTMLElement>("rules-mode-options");
  private readonly rulesTitle = requireElement<HTMLElement>("rules-title");
  private readonly rulesLead = requireElement<HTMLElement>("rules-lead");
  private readonly rulesGroups = requireElement<HTMLElement>("rules-groups");
  private readonly rulesPrimary = requireElement<HTMLButtonElement>("rules-primary");
  private readonly rulesClose = requireElement<HTMLButtonElement>("rules-close");
  private readonly settingsButton = requireElement<HTMLButtonElement>("settings-button");
  private readonly settingsModal = requireElement<HTMLElement>("settings-modal");
  private readonly settingsClose = requireElement<HTMLButtonElement>("settings-close");
  private readonly settingsPresetButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-settings-preset]"),
  );
  private readonly settingsDurationInputs = Array.from(
    document.querySelectorAll<HTMLInputElement>("[data-setting-duration]"),
  );
  private readonly settingsRateInputs = Array.from(
    document.querySelectorAll<HTMLInputElement>("[data-setting-rate]"),
  );
  private readonly countdownPop = requireElement<HTMLElement>("countdown-pop");
  private readonly soundToggle = requireElement<HTMLButtonElement>("sound-toggle");
  private readonly resultEyebrow = requireElement<HTMLElement>("result-eyebrow");
  private readonly resultTitle = requireElement<HTMLElement>("result-title");
  private readonly resultScoreLabel = requireElement<HTMLElement>("result-score-label");
  private readonly resultScore = requireElement<HTMLElement>("result-score");
  private readonly endlessResultStats = requireElement<HTMLElement>("endless-result-stats");
  private readonly resultTime = requireElement<HTMLElement>("result-time");
  private readonly resultRecord = requireElement<HTMLElement>("result-record");
  private readonly resultRecordBadge = requireElement<HTMLElement>("result-record-badge");
  private readonly resultLinkCountWrap = requireElement<HTMLElement>("result-link-count-wrap");
  private readonly resultLinkCount = requireElement<HTMLElement>("result-link-count");
  private readonly resultDifficultyWrap = requireElement<HTMLElement>("result-difficulty-wrap");
  private readonly resultDifficulty = requireElement<HTMLElement>("result-difficulty");
  private readonly resultMultiplierWrap = requireElement<HTMLElement>("result-multiplier-wrap");
  private readonly resultMultiplier = requireElement<HTMLElement>("result-multiplier");
  private readonly resultHiddenBlessingWrap = requireElement<HTMLElement>("result-hidden-blessing-wrap");
  private readonly resultHiddenBlessing = requireElement<HTMLElement>("result-hidden-blessing");
  private readonly resultRank = requireElement<HTMLElement>("result-rank");
  private readonly resultBlessing = requireElement<HTMLElement>("result-blessing");
  private readonly linkRain = requireElement<HTMLElement>("link-rain");
  private readonly homeButton = requireElement<HTMLButtonElement>("home-button");
  private readonly challengeEndlessButton = requireElement<HTMLButtonElement>("challenge-endless-button");
  private readonly saveButton = requireElement<HTMLButtonElement>("save-button");
  private readonly posterModal = requireElement<HTMLElement>("poster-modal");
  private readonly posterImage = requireElement<HTMLImageElement>("poster-image");
  private readonly posterDownload = requireElement<HTMLAnchorElement>("poster-download");
  private readonly initialPerformanceTier = getInitialPerformanceTier(window.innerWidth, navigator.userAgent);
  private readonly audio = new AudioManager({ bgmEnabled: this.initialPerformanceTier !== "low" });
  private readonly performanceController = new AdaptivePerformanceController(this.initialPerformanceTier);

  private assets: VisualAssets | null = null;
  private renderer: GameRenderer | null = null;
  private state: GameState | null = null;
  private screen: Screen = "loading";
  private result: ResultData | null = null;
  private currentMode: GameMode = "timed";
  private lastFrameTime = 0;
  private lastRenderTime = 0;
  private lastHudUpdateTime = 0;
  private dragging = false;
  private countdownVoicePlayed = false;
  private posterUrl: string | null = null;
  private linkRainTimer: number | null = null;
  private linkBonusPopTimer: number | null = null;
  private hasPlayedOnce = false;
  private showCatalogUnlockTip = false;
  private selectedCatalogItemId = CATALOG_ITEMS[0].itemId;
  private currentEndlessDifficulty: EndlessDifficultyId = 1;
  private rulesMode: GameMode = "timed";
  private rulesStartAfterConfirm = false;
  private gameSettings: GameSettings = cloneGameSettings(DEFAULT_GAME_SETTINGS);

  async init(): Promise<void> {
    this.hasPlayedOnce = readHasPlayedOnce();
    this.currentEndlessDifficulty = readEndlessDifficultySelection();
    this.gameSettings = readGameSettings();
    this.bindUi();
    this.syncViewport();
    window.addEventListener("resize", () => this.syncViewport());
    window.addEventListener("orientationchange", () => window.setTimeout(() => this.syncViewport(), 120));
    window.addEventListener("pointerdown", () => this.handleFirstGesture(), {
      once: true,
      capture: true,
    });

    try {
      this.assets = await loadVisualAssets();
      this.renderer = new GameRenderer(this.canvas, this.assets);
      this.renderer.setDebugGuides(isDebugMode());
      this.resize();
      this.renderCatalog();
      this.setScreen("home");
      this.startLoop();
    } catch (error) {
      console.error(error);
      this.loadingScreen.textContent = "资源加载失败，请检查 assets 目录";
    }
  }

  private bindUi(): void {
    requireElement<HTMLButtonElement>("timed-button").addEventListener("click", () => this.requestStartMode("timed"));
    requireElement<HTMLButtonElement>("endless-button").addEventListener("click", () => this.requestStartMode("endless"));
    this.difficultyStartButton.addEventListener("click", () => this.startGame("endless"));
    this.difficultyCancelButton.addEventListener("click", () => {
      this.audio.playSfx("uiClick");
      this.closeEndlessDifficultyModal();
    });
    this.difficultyOptions.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-endless-difficulty]");
      if (!button) return;
      this.currentEndlessDifficulty = normalizeEndlessDifficultyId(button.dataset.endlessDifficulty);
      writeEndlessDifficultySelection(this.currentEndlessDifficulty);
      this.audio.playSfx("uiClick");
      this.syncDifficultyOptions();
    });
    this.catalogButton.addEventListener("click", () => this.openCatalog());
    requireElement<HTMLButtonElement>("catalog-home-button").addEventListener("click", () => {
      this.audio.playSfx("uiClick");
      this.setScreen("home");
    });
    requireElement<HTMLButtonElement>("restart-button").addEventListener("click", () => {
      this.startGame(this.result?.mode ?? this.currentMode);
    });
    this.homeButton.addEventListener("click", () => {
      this.audio.playSfx("uiClick");
      this.result = null;
      this.setScreen("home");
    });
    this.challengeEndlessButton.addEventListener("click", () => this.requestStartMode("endless"));
    this.saveButton.addEventListener("click", () => this.savePoster());
    this.rulesButton.addEventListener("click", () => this.openRulesModal(this.currentMode, false));
    this.settingsButton.addEventListener("click", () => this.openSettingsModal());
    this.settingsClose.addEventListener("click", () => {
      this.audio.playSfx("uiClick");
      this.closeSettingsModal();
    });
    this.settingsModal.addEventListener("click", (event) => {
      if (event.target === this.settingsModal) this.closeSettingsModal();
    });
    for (const button of this.settingsPresetButtons) {
      button.addEventListener("click", () => this.applySettingsPreset(button.dataset.settingsPreset));
    }
    for (const input of [...this.settingsDurationInputs, ...this.settingsRateInputs]) {
      input.addEventListener("input", () => this.handleSettingsInput(input));
    }
    this.rulesPrimary.addEventListener("click", () => this.confirmRulesModal());
    this.rulesClose.addEventListener("click", () => {
      this.audio.playSfx("uiClick");
      this.closeRulesModal();
    });
    this.rulesModal.addEventListener("click", (event) => {
      if (event.target === this.rulesModal) this.closeRulesModal();
    });
    this.rulesModeOptions.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-rules-mode]");
      if (!button) return;
      this.rulesMode = button.dataset.rulesMode === "endless" ? "endless" : "timed";
      this.audio.playSfx("uiClick");
      this.renderRulesModal();
    });
    requireElement<HTMLButtonElement>("poster-close").addEventListener("click", () => this.closePoster());
    this.posterModal.addEventListener("click", (event) => {
      if (event.target === this.posterModal) this.closePoster();
    });

    this.soundToggle.addEventListener("click", () => {
      this.audio.setMuted(!this.audio.muted);
      this.syncSoundButton();
      this.audio.playSfx("uiClick");
    });
    this.syncSoundButton();

    this.canvas.addEventListener("pointerdown", (event) => this.beginDrag(event));
    this.canvas.addEventListener("pointermove", (event) => this.moveDrag(event));
    this.canvas.addEventListener("pointerup", () => this.endDrag());
    this.canvas.addEventListener("pointercancel", () => this.endDrag());
    window.addEventListener("keydown", (event) => this.handleKeyboard(event));
  }

  private async handleFirstGesture(): Promise<void> {
    await this.audio.unlock();
    if (this.screen === "home") {
      void this.audio.playBgm("home");
    }
  }

  private requestStartMode(mode: GameMode): void {
    if (shouldShowRulesBeforeStart()) {
      this.openRulesModal(mode, true);
      return;
    }
    this.startModeAfterRules(mode);
  }

  private startModeAfterRules(mode: GameMode): void {
    if (mode === "timed") {
      this.startGame("timed");
    } else {
      this.openEndlessDifficultyModal();
    }
  }

  private startGame(mode: GameMode): void {
    if (!this.assets || !this.renderer) return;
    this.currentMode = mode;
    if (mode === "endless") {
      writeEndlessDifficultySelection(this.currentEndlessDifficulty);
    }
    void this.audio.unlock();
    this.audio.playSfx("uiClick");
    this.audio.playSfx("start");
    void this.audio.playBgm("game");
    window.setTimeout(() => this.audio.playSfx("readyGo"), 120);
    window.setTimeout(() => this.audio.playGameStartVoice(), 260);

    const { width, height } = this.getStageSize();
    this.state = createGameState(width, height, mode, {
      endlessDifficulty: this.currentEndlessDifficulty,
      settings: this.gameSettings,
    });
    this.state.performanceTier = this.performanceController.tier;
    this.renderer.setPerformanceTier(this.performanceController.tier);
    this.countdownVoicePlayed = false;
    this.result = null;
    this.clearLinkEasterEgg();
    this.hideLinkBonusPop();
    this.closeRulesModal();
    this.closeEndlessDifficultyModal();
    this.closeSettingsModal();
    this.closePoster();
    this.setScreen("game");
    this.updateHud();
    this.lastHudUpdateTime = performance.now();
  }

  private finishGame(event: Extract<GameEvent, { type: "finished" }>): void {
    if (!this.assets) return;
    this.audio.playSfx("gameFinish");
    const catalogUnlock = unlockCatalogAfterCompletedGame(event.mode);
    this.hasPlayedOnce = catalogUnlock.hasPlayedOnce;
    this.showCatalogUnlockTip = catalogUnlock.unlockedNow;
    if (event.mode === "endless") {
      this.currentEndlessDifficulty = event.endlessDifficultyId;
      const recordResult = updateEndlessRecord(event.score, event.elapsedMs, localStorage, event.endlessDifficultyId);
      this.result = {
        mode: "endless",
        score: event.score,
        rawScore: event.rawScore,
        elapsedMs: event.elapsedMs,
        title: getEndlessTitleForTime(event.elapsedMs),
        blessing: getRandomBlessing(),
        hasLinkBonus: event.hasLinkBonus,
        linkBonusCount: event.linkBonusCount,
        endlessDifficultyId: event.endlessDifficultyId,
        endlessDifficultyLabel: event.endlessDifficultyLabel,
        scoreMultiplier: event.scoreMultiplier,
        record: recordResult.record,
        isNewRecord: recordResult.isNewRecord,
      };
    } else {
      this.result = {
        mode: "timed",
        score: event.score,
        title: getTitleForScore(event.score),
        blessing: getRandomBlessing(),
        hasLinkBonus: event.hasLinkBonus,
        linkBonusCount: event.linkBonusCount,
      };
    }
    this.syncResultScreen();
    this.setScreen("result");
    if (createResultViewModel(this.result).isLinkBonus) {
      this.startLinkEasterEgg();
      trackEvent("link_easter_egg_view", {
        mode: this.result.mode,
        finalScore: this.result.score,
        linkBonusCount: this.result.linkBonusCount,
        duration: this.result.elapsedMs,
        isNewRecord: this.result.isNewRecord,
      });
    }
    window.setTimeout(() => {
      void this.audio.playBgm("result");
      this.audio.playRandomResultVoice();
    }, 220);
  }

  private openCatalog(): void {
    this.hasPlayedOnce = readHasPlayedOnce();
    if (!canOpenCatalog()) return;
    this.audio.playSfx("uiClick");
    this.closePoster();
    this.closeSettingsModal();
    this.renderCatalog();
    this.setScreen("catalog");
  }

  private openEndlessDifficultyModal(): void {
    this.audio.playSfx("uiClick");
    this.closeSettingsModal();
    this.currentEndlessDifficulty = readEndlessDifficultySelection();
    this.syncDifficultyOptions();
    this.difficultyModal.hidden = false;
  }

  private openRulesModal(mode: GameMode, startAfterConfirm: boolean): void {
    this.audio.playSfx("uiClick");
    this.rulesMode = mode;
    this.rulesStartAfterConfirm = startAfterConfirm;
    this.closeEndlessDifficultyModal();
    this.closeSettingsModal();
    this.renderRulesModal();
    this.rulesModal.hidden = false;
  }

  private closeRulesModal(): void {
    this.rulesModal.hidden = true;
    this.rulesStartAfterConfirm = false;
  }

  private confirmRulesModal(): void {
    this.audio.playSfx("uiClick");
    markRulesSeen();
    const mode = this.rulesMode;
    const shouldStart = this.rulesStartAfterConfirm;
    this.closeRulesModal();
    if (shouldStart) {
      this.startModeAfterRules(mode);
    }
  }

  private renderRulesModal(): void {
    const view = createRulesViewModel(this.rulesMode);
    this.rulesTitle.textContent = view.title;
    this.rulesLead.textContent = view.lead;
    this.rulesPrimary.textContent = this.rulesStartAfterConfirm
      ? view.mode === "timed" ? "开始接福" : "选择难度"
      : "我知道了";

    for (const button of this.rulesModeOptions.querySelectorAll<HTMLButtonElement>("[data-rules-mode]")) {
      const selected = button.dataset.rulesMode === view.mode;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    }

    this.rulesGroups.replaceChildren(
      ...view.groups.map((group) => {
        const section = document.createElement("section");
        section.className = "rules-group";
        const icons = document.createElement("div");
        icons.className = "rules-icons";
        for (const itemId of group.itemIds) {
          const definition = ITEM_DEFINITION_BY_ID.get(itemId);
          if (!definition) continue;
          const image = document.createElement("img");
          image.src = getItemIconUrl(definition.id);
          image.alt = definition.label;
          icons.append(image);
        }
        const copy = document.createElement("p");
        const title = document.createElement("strong");
        title.textContent = group.title;
        const description = document.createElement("span");
        description.textContent = group.description;
        copy.append(title, description);
        section.append(icons, copy);
        return section;
      }),
    );
  }

  private closeEndlessDifficultyModal(): void {
    this.difficultyModal.hidden = true;
  }

  private openSettingsModal(): void {
    this.audio.playSfx("uiClick");
    this.closeEndlessDifficultyModal();
    this.closeRulesModal();
    this.syncSettingsModal();
    this.settingsModal.hidden = false;
  }

  private closeSettingsModal(): void {
    this.settingsModal.hidden = true;
  }

  private applySettingsPreset(value: string | undefined): void {
    this.audio.playSfx("uiClick");
    if (value === "easy") {
      this.gameSettings = cloneGameSettings(EASY_GAME_SETTINGS);
    } else if (value === "default") {
      this.gameSettings = cloneGameSettings(DEFAULT_GAME_SETTINGS);
    } else {
      this.gameSettings = normalizeGameSettings({ ...this.gameSettings, preset: "custom" });
    }
    writeGameSettings(this.gameSettings);
    this.syncSettingsModal();
  }

  private handleSettingsInput(input: HTMLInputElement): void {
    const next = cloneGameSettings(this.gameSettings);
    next.preset = "custom";
    const durationKey = input.dataset.settingDuration as BuffType | undefined;
    if (durationKey && durationKey in next.buffDurationsMs) {
      next.buffDurationsMs[durationKey] = Number(input.value) * 1000;
    }
    const rateKey = input.dataset.settingRate as
      | "itemDensityMultiplier"
      | "negativeItemMultiplier"
      | "shrinkScale"
      | undefined;
    if (rateKey === "itemDensityMultiplier" || rateKey === "negativeItemMultiplier" || rateKey === "shrinkScale") {
      next[rateKey] = Number(input.value) / 100;
    }
    this.gameSettings = normalizeGameSettings(next);
    writeGameSettings(this.gameSettings);
    this.syncSettingsModal();
  }

  private syncSettingsModal(): void {
    for (const button of this.settingsPresetButtons) {
      const selected = button.dataset.settingsPreset === this.gameSettings.preset;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    }
    for (const input of this.settingsDurationInputs) {
      const key = input.dataset.settingDuration as BuffType | undefined;
      if (!key || !(key in this.gameSettings.buffDurationsMs)) continue;
      const seconds = Math.round(this.gameSettings.buffDurationsMs[key] / 1000);
      input.value = String(seconds);
      this.setSettingOutput(key, `${seconds}s`);
    }
    for (const input of this.settingsRateInputs) {
      const key = input.dataset.settingRate as
        | "itemDensityMultiplier"
        | "negativeItemMultiplier"
        | "shrinkScale"
        | undefined;
      if (key !== "itemDensityMultiplier" && key !== "negativeItemMultiplier" && key !== "shrinkScale") continue;
      const value = Math.round(this.gameSettings[key] * 100);
      input.value = String(value);
      this.setSettingOutput(key, `${value}%`);
    }
  }

  private setSettingOutput(key: string, value: string): void {
    const output = this.settingsModal.querySelector<HTMLElement>(`[data-setting-output="${key}"]`);
    if (output) output.textContent = value;
  }

  private syncDifficultyOptions(): void {
    for (const button of this.difficultyOptions.querySelectorAll<HTMLButtonElement>("[data-endless-difficulty]")) {
      const id = normalizeEndlessDifficultyId(button.dataset.endlessDifficulty);
      const selected = id === this.currentEndlessDifficulty;
      const config = ENDLESS_DIFFICULTY_CONFIGS.find((candidate) => candidate.id === id);
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      if (config) {
        button.title = `${config.label} 难度加成 x${config.scoreMultiplier.toFixed(1)}`;
      }
    }
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now();
    this.lastRenderTime = this.lastFrameTime;
    this.lastHudUpdateTime = 0;
    const tick = (now: number) => {
      const dt = Math.min(80, now - this.lastFrameTime);
      this.lastFrameTime = now;
      this.performanceController.recordFrame(dt);

      if (this.screen === "game" && this.state && this.renderer) {
        this.state.performanceTier = this.performanceController.tier;
        this.renderer.setPerformanceTier(this.performanceController.tier);
        const events = updateGameState(this.state, dt);
        this.handleGameEvents(events);
        if (
          this.screen === "game" &&
          now - this.lastRenderTime >= this.performanceController.frameIntervalMs - 1
        ) {
          this.renderer.draw(this.state);
          if (now - this.lastHudUpdateTime >= HUD_UPDATE_INTERVAL_MS) {
            this.updateHud();
            this.lastHudUpdateTime = now;
          }
          this.lastRenderTime = now;
        }
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  private handleGameEvents(events: GameEvent[]): void {
    for (const event of events) {
      if (event.type === "caught") {
        if (event.definition.kind === "good" || event.definition.kind === "linkLetter" || event.definition.kind === "buff") {
          this.audio.playCatchGood();
        } else {
          this.audio.playSfx("catchBad");
        }
      }
      if (event.type === "link_letter_spawn") {
        trackEvent("link_letter_spawn", {
          mode: event.mode,
          letter: event.letter,
          finalScore: event.finalScore,
          linkBonusCount: event.linkBonusCount,
          duration: event.duration,
        });
      }
      if (event.type === "link_letter_collect") {
        trackEvent("link_letter_collect", {
          mode: event.mode,
          letter: event.letter,
          finalScore: event.finalScore,
          linkBonusCount: event.linkBonusCount,
          duration: event.duration,
        });
      }
      if (event.type === "link_bonus_start") {
        this.audio.playLinkBonus();
        this.showLinkBonusPop();
        trackEvent("link_bonus_start", {
          mode: event.mode,
          finalScore: event.finalScore,
          currentScore: event.currentScore,
          health: event.health,
          linkBonusCount: event.linkBonusCount,
          duration: event.duration,
          clearedBadItemCount: event.clearedBadItemCount,
        });
      }
      if (event.type === "link_bonus_end") {
        trackEvent("link_bonus_end", {
          mode: event.mode,
          finalScore: event.finalScore,
          currentScore: event.currentScore,
          health: event.health,
          linkBonusCount: event.linkBonusCount,
          duration: event.duration,
        });
      }
      if (event.type === "link_bonus_clear_bad_items") {
        trackEvent("link_bonus_clear_bad_items", {
          mode: event.mode,
          finalScore: event.finalScore,
          currentScore: event.currentScore,
          health: event.health,
          linkBonusCount: event.linkBonusCount,
          duration: event.duration,
          clearedBadItemCount: event.clearedBadItemCount,
        });
      }
      if (event.type === "link_bonus_complete") {
        if (event.mode === "timed") this.audio.playLinkBonus();
        trackEvent("link_bonus_complete", {
          mode: event.mode,
          finalScore: event.finalScore,
          linkBonusCount: event.linkBonusCount,
          duration: event.duration,
        });
      }
      if (event.type === "buff_activated") {
        trackEvent("buff_activated", {
          mode: event.mode,
          buffType: event.buffType,
          spawnMultiplier: event.spawnMultiplier,
          duration: event.duration,
        });
      }
      if (event.type === "mugwort_swing") {
        this.audio.playMugwortSwing();
        trackEvent("mugwort_swing", {
          mode: event.mode,
          remainingCharges: event.remainingCharges,
          clearedBadItemCount: event.clearedBadItemCount,
          duration: event.duration,
        });
      }
      if (event.type === "rope_absorb") {
        this.audio.playRopeAbsorb();
        trackEvent("rope_absorb", {
          mode: event.mode,
          remainingCharges: event.remainingCharges,
          absorbedItemCount: event.absorbedItemCount,
          duration: event.duration,
        });
      }
      if (event.type === "countdown") {
        this.audio.playSfx("countdownTick");
        this.showCountdownPop(event.second);
        if (event.second === 3 && !this.countdownVoicePlayed) {
          this.countdownVoicePlayed = true;
          window.setTimeout(() => this.audio.playCountdownVoice(), 120);
        }
      }
      if (event.type === "finished") {
        this.finishGame(event);
      }
    }
  }

  private updateHud(): void {
    if (!this.state) return;
    this.app.dataset.mode = this.state.mode;
    this.app.classList.toggle("is-link-bonus-active", this.state.mode === "endless" && this.state.linkBonusActive);
    this.gameHud.classList.toggle("is-link-bonus-active", this.state.mode === "endless" && this.state.linkBonusActive);
    this.scoreValue.textContent = String(this.state.mode === "endless" ? getEffectiveScore(this.state) : this.state.score);
    this.syncBuffStatuses();
    this.syncLinkMeter();
    if (this.state.mode === "endless") {
      this.timeLabel.textContent = "坚持时间";
      this.timerValue.textContent = formatDuration(this.state.elapsedMs);
      this.healthValue.textContent = `${this.state.health}/${this.state.maxHealth}`;
      this.levelValue.textContent = this.state.endlessDifficultyLabel;
      if (this.state.linkBonusActive) {
        const seconds = Math.max(0, Math.ceil((this.state.linkBonusEndTime - this.state.elapsedMs) / 1000));
        this.linkBonusTimer.textContent = `福气加成 ${seconds}s`;
        this.linkBonusTimer.hidden = false;
      } else {
        this.linkBonusTimer.hidden = true;
      }
      this.gameHud.classList.toggle("is-danger", this.state.health <= 3);
    } else {
      const seconds = getTimeLeftSeconds(this.state);
      this.timeLabel.textContent = "倒计时";
      this.timerValue.textContent = String(seconds);
      this.healthValue.textContent = "";
      this.levelValue.textContent = "Lv.1";
      this.linkBonusTimer.hidden = true;
      this.gameHud.classList.toggle("is-danger", seconds <= 3);
    }
  }

  private showCountdownPop(second: number): void {
    this.countdownPop.textContent = String(second);
    this.countdownPop.hidden = false;
    this.countdownPop.classList.remove("is-popping");
    void this.countdownPop.offsetWidth;
    this.countdownPop.classList.add("is-popping");
    window.setTimeout(() => {
      this.countdownPop.hidden = true;
    }, 760);
  }

  private showLinkBonusPop(): void {
    this.linkBonusPop.hidden = false;
    this.linkBonusPop.classList.remove("is-popping");
    void this.linkBonusPop.offsetWidth;
    this.linkBonusPop.classList.add("is-popping");
    if (this.linkBonusPopTimer !== null) {
      window.clearTimeout(this.linkBonusPopTimer);
    }
    this.linkBonusPopTimer = window.setTimeout(() => this.hideLinkBonusPop(), 1_050);
  }

  private hideLinkBonusPop(): void {
    if (this.linkBonusPopTimer !== null) {
      window.clearTimeout(this.linkBonusPopTimer);
      this.linkBonusPopTimer = null;
    }
    this.linkBonusPop.hidden = true;
    this.linkBonusPop.classList.remove("is-popping");
  }

  private beginDrag(event: PointerEvent): void {
    if (this.screen !== "game" || !this.state) return;
    if (this.tryTriggerRopeAbsorb(event)) return;
    if (this.tryTriggerMugwortSwing(event)) return;
    this.dragging = true;
    this.canvas.setPointerCapture(event.pointerId);
    setBoatTarget(this.state, this.getPointerX(event));
  }

  private moveDrag(event: PointerEvent): void {
    if (!this.dragging || this.screen !== "game" || !this.state) return;
    event.preventDefault();
    setBoatTarget(this.state, this.getPointerX(event));
  }

  private endDrag(): void {
    this.dragging = false;
  }

  private handleKeyboard(event: KeyboardEvent): void {
    if (this.screen !== "game" || !this.state) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const direction = event.key === "ArrowLeft" ? -1 : 1;
    setBoatTarget(this.state, this.state.boatTargetX + direction * this.state.width * 0.08);
  }

  private getPointerX(event: PointerEvent): number {
    const rect = this.canvas.getBoundingClientRect();
    return event.clientX - rect.left;
  }

  private getPointerPoint(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  private tryTriggerMugwortSwing(event: PointerEvent): boolean {
    if (!this.state || this.state.mugwortSwingCharges <= 0) return false;
    const point = this.getPointerPoint(event);
    const buttonRect = getMugwortButtonRect(
      this.state.width,
      this.state.height,
      this.state.boatX,
      this.state.shrinkActive ? this.state.settings.shrinkScale : 1,
    );
    if (!rectContainsPoint(buttonRect, point.x, point.y)) return false;
    event.preventDefault();
    this.audio.playSfx("uiClick");
    const events = triggerMugwortSwing(this.state);
    this.handleGameEvents(events);
    this.updateHud();
    this.renderer?.draw(this.state);
    return true;
  }

  private tryTriggerRopeAbsorb(event: PointerEvent): boolean {
    if (!this.state || this.state.ropeAbsorbCharges <= 0) return false;
    const point = this.getPointerPoint(event);
    const buttonRect = getRopeButtonRect(
      this.state.width,
      this.state.height,
      this.state.boatX,
      this.state.shrinkActive ? this.state.settings.shrinkScale : 1,
    );
    if (!rectContainsPoint(buttonRect, point.x, point.y)) return false;
    event.preventDefault();
    this.audio.playSfx("uiClick");
    const events = triggerRopeAbsorb(this.state);
    this.handleGameEvents(events);
    this.updateHud();
    this.renderer?.draw(this.state);
    return true;
  }

  private async savePoster(): Promise<void> {
    if (!this.assets || !this.result) return;
    this.audio.playSfx("uiClick");
    const backgroundKey = selectPosterBackgroundKey(this.assets.backgrounds.resultVariants);
    const posterBackground = this.assets.backgrounds.resultVariants[backgroundKey] ?? this.assets.backgrounds.result;
    console.log("[poster_background]", { key: backgroundKey, mode: this.result.mode, score: this.result.score });
    const blob = await createResultPoster(posterBackground, this.result);
    this.closePoster();
    this.posterUrl = URL.createObjectURL(blob);
    this.posterImage.src = this.posterUrl;
    this.posterDownload.href = this.posterUrl;
    this.posterDownload.download = this.result.mode === "endless"
      ? `端午无尽挑战-${this.result.score}.png`
      : `端午福气签-${this.result.score}.png`;
    this.posterModal.hidden = false;
  }

  private closePoster(): void {
    this.posterModal.hidden = true;
    this.posterImage.removeAttribute("src");
    if (this.posterUrl) {
      URL.revokeObjectURL(this.posterUrl);
      this.posterUrl = null;
    }
  }

  private setScreen(screen: Screen): void {
    this.screen = screen;
    this.app.dataset.screen = screen;
    this.loadingScreen.hidden = screen !== "loading";
    this.homeScreen.hidden = screen !== "home";
    this.catalogScreen.hidden = screen !== "catalog";
    this.resultScreen.hidden = screen !== "result";
    this.gameHud.hidden = screen !== "game";
    this.canvas.hidden = screen !== "game";
    this.soundToggle.hidden = screen === "loading";

    if (screen !== "result") this.clearLinkEasterEgg();
    if (screen !== "game") {
      this.app.classList.remove("is-link-bonus-active");
      this.gameHud.classList.remove("is-link-bonus-active");
      this.linkBonusTimer.hidden = true;
      this.buffStatusList.hidden = true;
      this.buffStatusList.replaceChildren();
      this.hideLinkBonusPop();
    }
    if (screen === "home") {
      this.hasPlayedOnce = readHasPlayedOnce();
      this.syncCatalogEntry();
      void this.audio.playBgm("home");
    }
    if (screen === "loading") this.audio.stopBgm();
  }

  private syncResultScreen(): void {
    if (!this.result) return;
    const view = createResultViewModel(this.result);
    this.resultScreen.classList.toggle("is-link-bonus", view.isLinkBonus);
    this.resultEyebrow.textContent = view.eyebrow;
    renderMultilineText(this.resultTitle, view.titleLines);
    this.resultScoreLabel.textContent = view.scoreLabel;
    this.resultScore.textContent = String(this.result.score);
    this.resultBlessing.textContent = view.blessing;
    this.endlessResultStats.hidden = !view.isEndless;
    this.resultRank.hidden = !view.showRank;
    this.resultRank.textContent = view.rank;
    this.catalogUnlockTip.hidden = !this.showCatalogUnlockTip;
    this.homeButton.hidden = !view.showHomeButton;
    this.challengeEndlessButton.hidden = !view.showChallengeEndlessButton;
    this.saveButton.textContent = view.isEndless ? "保存挑战图" : "保存福气签";

    if (view.isEndless) {
      this.resultTime.textContent = formatDuration(this.result.elapsedMs ?? 0);
      const record = this.result.record ?? { bestScore: 0, bestTimeMs: 0 };
      this.resultRecord.textContent = `${record.bestScore}分 / ${formatDuration(record.bestTimeMs)}`;
      this.resultRecordBadge.hidden = !this.result.isNewRecord;
      this.resultDifficultyWrap.hidden = false;
      this.resultDifficulty.textContent = this.result.endlessDifficultyLabel ?? "Lv.1";
      this.resultMultiplierWrap.hidden = false;
      this.resultMultiplier.textContent = `x${(this.result.scoreMultiplier ?? 1).toFixed(1)}`;
      this.resultLinkCountWrap.hidden = !view.isLinkBonus;
      this.resultLinkCount.textContent = view.linkBonusText;
      this.resultHiddenBlessingWrap.hidden = !view.isLinkBonus;
      this.resultHiddenBlessing.textContent = view.hiddenBlessingText;
    } else {
      this.resultDifficultyWrap.hidden = true;
      this.resultMultiplierWrap.hidden = true;
      this.resultLinkCountWrap.hidden = true;
      this.resultHiddenBlessingWrap.hidden = true;
    }
  }

  private syncBuffStatuses(): void {
    if (!this.state) {
      this.buffStatusList.hidden = true;
      this.buffStatusList.replaceChildren();
      return;
    }
    const labels = getActiveStatusLabels(this.state);
    this.buffStatusList.hidden = labels.length === 0;
    this.buffStatusList.replaceChildren(
      ...labels.map((label) => {
        const tag = document.createElement("span");
        tag.textContent = label;
        return tag;
      }),
    );
  }

  private syncCatalogEntry(): void {
    const entry = createCatalogEntryState(this.hasPlayedOnce);
    this.catalogButton.hidden = !entry.visible;
    this.catalogButton.querySelector("span")!.textContent = entry.label;
    this.catalogButton.querySelector("small")!.textContent = entry.hint;
  }

  private renderCatalog(): void {
    const selected = CATALOG_ITEMS.find((item) => item.itemId === this.selectedCatalogItemId) ?? CATALOG_ITEMS[0];
    const buttons = CATALOG_ITEMS.map((item) => {
      const definition = ITEM_DEFINITION_BY_ID.get(item.itemId);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "catalog-item-button";
      button.classList.toggle("is-selected", item.itemId === selected.itemId);
      button.setAttribute("aria-pressed", item.itemId === selected.itemId ? "true" : "false");
      button.dataset.catalogItem = item.itemId;
      button.addEventListener("click", () => {
        this.selectedCatalogItemId = item.itemId;
        this.audio.playSfx("uiClick");
        this.renderCatalog();
      });
      const image = document.createElement("img");
      image.src = definition ? getCatalogItemIconUrl(definition.id) : "";
      image.alt = "";
      const label = document.createElement("span");
      label.textContent = item.name;
      button.append(image, label);
      return button;
    });

    this.catalogList.replaceChildren(...buttons);
    const selectedDefinition = ITEM_DEFINITION_BY_ID.get(selected.itemId);
    this.catalogDetailImage.src = selectedDefinition ? getCatalogItemIconUrl(selectedDefinition.id) : "";
    this.catalogDetailImage.alt = selected.name;
    this.catalogDetailName.textContent = selected.name;
    this.catalogDetailDescription.textContent = selected.description;
  }

  private syncLinkMeter(): void {
    if (!this.state) return;
    this.linkMeter.classList.toggle("is-link-bonus-active", this.state.mode === "endless" && this.state.linkBonusActive);
    for (const letter of LINK_LETTERS) {
      const element = this.linkMeter.querySelector<HTMLElement>(`[data-link-letter="${letter}"]`);
      element?.classList.toggle("is-collected", this.state.linkLettersCollected[letter]);
    }
  }

  private startLinkEasterEgg(): void {
    this.clearLinkEasterEgg();
    this.renderLinkRain();
    this.resultScreen.classList.add("is-link-bonus");
    this.resultScreen.classList.add("is-link-raining");
    this.linkRain.hidden = false;
    this.audio.playLinkBonus();
    this.linkRainTimer = window.setTimeout(() => {
      this.resultScreen.classList.remove("is-link-raining");
      this.linkRain.hidden = true;
      this.linkRain.replaceChildren();
      this.linkRainTimer = null;
    }, 2_800);
  }

  private clearLinkEasterEgg(): void {
    if (this.linkRainTimer !== null) {
      window.clearTimeout(this.linkRainTimer);
      this.linkRainTimer = null;
    }
    this.resultScreen.classList.remove("is-link-raining", "is-link-bonus");
    this.linkRain.hidden = true;
    this.linkRain.replaceChildren();
  }

  private renderLinkRain(): void {
    const rainDefinitions = ITEM_DEFINITIONS.filter((item) => item.kind === "good" || item.kind === "linkLetter");
    const fragments = document.createDocumentFragment();
    for (let index = 0; index < 34; index += 1) {
      const definition = rainDefinitions[index % rainDefinitions.length];
      const image = document.createElement("img");
      image.src = getItemIconUrl(definition.id);
      image.alt = "";
      image.style.setProperty("--x", String(3 + Math.random() * 94));
      image.style.setProperty("--size", `${34 + Math.random() * 28}px`);
      image.style.setProperty("--delay", `${Math.random() * 1.1}s`);
      image.style.setProperty("--duration", `${2.1 + Math.random() * 0.8}s`);
      image.style.setProperty("--drift", `${(Math.random() - 0.5) * 90}px`);
      fragments.append(image);
    }
    this.linkRain.replaceChildren(fragments);
  }

  private resize(): void {
    const { width, height } = this.getStageSize();
    if (this.renderer) {
      this.renderer.resize(width, height);
    }
    if (this.state) {
      resizeGameState(this.state, width, height);
    }
  }

  private syncViewport(): void {
    syncViewportHeightVariable();
    this.resize();
  }

  private getStageSize(): { width: number; height: number } {
    const rect = this.app.getBoundingClientRect();
    return {
      width: Math.max(320, Math.round(rect.width)),
      height: Math.max(568, Math.round(rect.height)),
    };
  }

  private syncSoundButton(): void {
    this.soundToggle.textContent = this.audio.muted ? "静" : "声";
    this.soundToggle.setAttribute("aria-pressed", this.audio.muted ? "true" : "false");
  }
}

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

function renderMultilineText(element: HTMLElement, lines: string[]): void {
  element.replaceChildren(
    ...lines.map((line) => {
      const span = document.createElement("span");
      span.textContent = line;
      return span;
    }),
  );
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const app = new DuanwuGameApp();
void app.init();

export { GAME_DURATION_MS };
