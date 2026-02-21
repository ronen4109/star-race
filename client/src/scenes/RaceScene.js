import Phaser from 'phaser';
import { CHARACTERS, RACE_DEFAULTS, USER_ROLES } from '@star-race/shared';
import { BaseScene } from './BaseScene.js';
import { he } from '../i18n/he.js';
import { createButton, theme } from '../ui/theme.js';
import { sendPlayerInput, subscribeRaceEvents } from '../net/raceApi.js';
import { subscribeLobbyEvents } from '../net/lobbyApi.js';
import { clientState } from '../state/clientState.js';
import { AudioManager } from '../audio/AudioManager.js';

const LANE_Y = [0.36, 0.5, 0.64];

function characterColor(characterId) {
  const found = CHARACTERS.find((char) => char.id === characterId);
  return found ? parseInt(found.color.replace('#', ''), 16) : 0x94a3b8;
}

function msToClock(ms) {
  const safe = Math.max(0, ms);
  const totalSec = Math.floor(safe / 1000);
  const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const sec = String(totalSec % 60).padStart(2, '0');
  return `${min}:${sec}`;
}

export class RaceScene extends BaseScene {
  constructor() {
    super('RaceScene');
    this.unsubscribeLobbyEvents = null;
    this.unsubscribeRaceEvents = null;
    this.runners = new Map();
    this.targets = new Map();
    this.latestTickPlayers = new Map();
    this.inputEnabled = false;
    this.countdownDone = false;
    this.countdownLastShown = null;
    this.audio = new AudioManager();
  }

  create(data = {}) {
    const { width, height } = this.scale;

    this.drawShell(he.race.title, he.race.hint);

    this.statusText = this.add
      .text(width - theme.spacing.side, height * 0.24, he.race.startSoon, {
        font: '600 21px Heebo, Rubik, Arial',
        color: '#93c5fd',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.trackStartX = width * 0.18;
    this.trackEndX = width * 0.86;

    this.drawTrack();
    this.setupHud();
    this.setupInputButtons();

    this.input.once('pointerdown', () => {
      this.audio.unlock();
    });

    this.input.keyboard.on('keydown-SPACE', () => this.emitInput({ type: 'tap', ts: Date.now() }));
    this.input.keyboard.on('keydown-SHIFT', () =>
      this.emitInput({ type: 'boost', pressed: true, ts: Date.now() })
    );
    this.input.keyboard.on('keyup-SHIFT', () =>
      this.emitInput({ type: 'boost', pressed: false, ts: Date.now() })
    );
    this.input.keyboard.on('keydown-B', () =>
      this.emitInput({ type: 'brake', pressed: true, ts: Date.now() })
    );
    this.input.keyboard.on('keyup-B', () => this.emitInput({ type: 'brake', pressed: false, ts: Date.now() }));

    this.unsubscribeRaceEvents = subscribeRaceEvents({
      onRaceStart: (payload) => this.initRace(payload),
      onRaceTick: (payload) => this.applyTick(payload),
      onRaceFinish: (payload) => this.finishRace(payload),
      onRaceAbort: (payload) => this.abortRace(payload),
      onError: ({ messageHe }) => this.statusText.setText(messageHe || he.race.aborted),
    });

    this.events.once('shutdown', () => {
      this.unsubscribeLobbyEvents?.();
      this.unsubscribeLobbyEvents = null;
      this.unsubscribeRaceEvents?.();
      this.unsubscribeRaceEvents = null;
    });

    this.unsubscribeLobbyEvents = subscribeLobbyEvents({
      onRoomUpdate: ({ roomState }) => {
        clientState.roomState = roomState;
      },
      onRoleAssigned: ({ role }) => {
        clientState.role = role || clientState.role;
        this.updateInputAvailability();
      },
    });

    const initialRace = data.raceStart || clientState.raceStart;
    if (initialRace) {
      this.initRace(initialRace);
    }

    this.updateInputAvailability();
    this.renderHud();
    this.addBrandFooter();
  }

  drawTrack() {
    const { width, height } = this.scale;

    this.trackSurface = this.add.rectangle(width * 0.52, height * 0.5, width * 0.72, height * 0.42, 0x0f172a, 0.28);
    this.trackSurface.setStrokeStyle(2, 0x334155, 0.65);

    LANE_Y.forEach((ratio, index) => {
      const y = height * ratio;
      this.add
        .rectangle(width * 0.52, y, width * 0.72, 18, 0x1f2937, 0.7)
        .setStrokeStyle(1, 0x475569, 1);

      this.add
        .text(this.trackStartX - 16, y, `מסלול ${index + 1}`, {
          font: '600 16px Heebo, Rubik, Arial',
          color: '#94a3b8',
          align: 'right',
        })
        .setOrigin(1, 0.5);
    });

    this.finishLine = this.add.rectangle(this.trackEndX, height * 0.5, 6, height * 0.44, 0xfef08a, 0.95);
    this.finishLine.setStrokeStyle(2, 0x475569, 0.8);

    this.add
      .text(this.trackEndX, height * 0.26, he.race.finishLine, {
        font: '700 18px Heebo, Rubik, Arial',
        color: '#fde68a',
        align: 'center',
      })
      .setOrigin(0.5, 0.5);

    this.countdownText = this.add
      .text(width * 0.52, height * 0.16, '', {
        font: '700 70px Heebo, Rubik, Arial',
        color: '#fef08a',
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(20);
  }

  setupHud() {
    const { width, height } = this.scale;
    const hudWidth = Math.min(390, width * 0.34);
    const hudHeight = Math.min(260, height * 0.32);
    const hudX = width - theme.spacing.side - hudWidth / 2;
    const hudY = height * 0.17;

    this.hudPanel = this.add.rectangle(hudX, hudY, hudWidth, hudHeight, 0x0b1220, 0.75);
    this.hudPanel.setStrokeStyle(1.5, 0x334155, 0.85);

    const hudRight = hudX + hudWidth / 2 - 16;
    const top = hudY - hudHeight / 2 + 22;

    this.hudTitleText = this.add
      .text(hudRight, top, he.race.hudTitle, {
        font: '700 18px Heebo, Rubik, Arial',
        color: '#f8fafc',
        align: 'right',
      })
      .setOrigin(1, 0);

    this.hudPhaseText = this.add
      .text(hudRight, top + 30, '', {
        font: '600 15px Heebo, Rubik, Arial',
        color: '#93c5fd',
        align: 'right',
      })
      .setOrigin(1, 0);

    this.hudTimeText = this.add
      .text(hudRight, top + 54, '', {
        font: '600 15px Heebo, Rubik, Arial',
        color: '#cbd5e1',
        align: 'right',
      })
      .setOrigin(1, 0);

    this.hudStatusText = this.add
      .text(hudRight, top + 82, '', {
        font: '500 14px Heebo, Rubik, Arial',
        color: '#e2e8f0',
        align: 'right',
        lineSpacing: 4,
        wordWrap: { width: hudWidth - 30 },
      })
      .setOrigin(1, 0);
  }

  setupInputButtons() {
    const { width, height } = this.scale;

    this.tapBtn = createButton(this, width - theme.spacing.side, height * 0.91, he.race.inputTap);
    this.tapBtn.on('pointerdown', () => this.emitInput({ type: 'tap', ts: Date.now() }));

    this.boostBtn = createButton(this, width - theme.spacing.side - 180, height * 0.91, he.race.inputBoost, {
      variant: 'secondary',
    });
    this.boostBtn.on('pointerdown', () => this.emitInput({ type: 'boost', pressed: true, ts: Date.now() }));
    this.boostBtn.on('pointerup', () => this.emitInput({ type: 'boost', pressed: false, ts: Date.now() }));
    this.boostBtn.on('pointerout', () => this.emitInput({ type: 'boost', pressed: false, ts: Date.now() }));

    this.brakeBtn = createButton(this, width - theme.spacing.side - 360, height * 0.91, he.race.inputBrake);
    this.brakeBtn.on('pointerdown', () => this.emitInput({ type: 'brake', pressed: true, ts: Date.now() }));
    this.brakeBtn.on('pointerup', () => this.emitInput({ type: 'brake', pressed: false, ts: Date.now() }));
    this.brakeBtn.on('pointerout', () => this.emitInput({ type: 'brake', pressed: false, ts: Date.now() }));
  }

  updateInputAvailability() {
    const canInput = clientState.role === USER_ROLES.PLAYER && this.inputEnabled;
    [this.tapBtn, this.boostBtn, this.brakeBtn].forEach((btn) => {
      btn.disableInteractive();
      btn.setAlpha(canInput ? 1 : 0.5);
      if (canInput) {
        btn.setInteractive({ useHandCursor: true });
      }
    });

    if (clientState.role !== USER_ROLES.PLAYER) {
      this.statusText.setText(he.race.spectatorNoInput);
    } else if (!this.inputEnabled) {
      this.statusText.setText(he.race.waitingForGo);
    }
  }

  initRace(payload) {
    this.runners.forEach(({ sprite, label }) => {
      sprite.destroy();
      label.destroy();
    });
    this.runners.clear();
    this.targets.clear();
    this.latestTickPlayers.clear();

    clientState.raceStart = payload;
    clientState.roomCode = payload.roomCode;

    payload.players.forEach((player, index) => {
      const lane = Number.isInteger(player.lane) ? player.lane : index;
      const y = this.scale.height * (LANE_Y[lane] ?? LANE_Y[0]);
      const x = this.trackStartX;

      const sprite = this.add.circle(x, y, 14, characterColor(player.character), 1);
      const label = this.add
        .text(x, y - 24, player.name, {
          font: '600 16px Heebo, Rubik, Arial',
          color: '#f8fafc',
          align: 'center',
        })
        .setOrigin(0.5);

      this.runners.set(player.id, { sprite, label, name: player.name });
      this.targets.set(player.id, x);
      this.latestTickPlayers.set(player.id, { finished: false, progress: 0 });
    });

    this.countdownDone = false;
    this.countdownLastShown = null;
    this.inputEnabled = false;
    this.updateInputAvailability();
    this.updateCountdown();
    this.renderHud();

    if (clientState.role === USER_ROLES.PLAYER) {
      this.statusText.setText(he.race.startSoon);
    }
  }

  updateCountdown() {
    const startAt = clientState.raceStart?.startAt;
    if (!startAt) {
      return;
    }

    const now = Date.now();
    const msLeft = startAt - now;

    if (msLeft <= 0) {
      if (!this.countdownDone) {
        this.countdownText.setText(he.race.countdownGo);
        this.audio.playCountdown(he.race.countdownGo);
        this.time.delayedCall(350, () => {
          this.countdownText.setText('');
        });
      }
      this.countdownDone = true;
      this.inputEnabled = true;
      this.updateInputAvailability();
      return;
    }

    const step = Math.ceil(msLeft / 1000);
    const text = String(step);
    this.countdownText.setText(text);

    if (this.countdownLastShown !== text) {
      this.countdownLastShown = text;
      this.audio.playCountdown(text);
    }
  }

  applyTick(payload) {
    if (!payload || payload.roomCode !== clientState.roomCode) {
      return;
    }

    clientState.raceTick = payload;
    if (clientState.role === USER_ROLES.PLAYER && this.inputEnabled) {
      this.statusText.setText('');
    }

    payload.players.forEach((player) => {
      const progressRatio = Math.max(0, Math.min(1, player.progress / RACE_DEFAULTS.FINISH_PROGRESS));
      const targetX = this.trackStartX + (this.trackEndX - this.trackStartX) * progressRatio;
      this.targets.set(player.id, targetX);
      this.latestTickPlayers.set(player.id, {
        finished: Boolean(player.finished),
        progress: player.progress,
      });
    });

    this.renderHud();
  }

  finishRace(payload) {
    if (!payload || payload.roomCode !== clientState.roomCode) {
      return;
    }

    this.inputEnabled = false;
    this.updateInputAvailability();
    clientState.raceResults = payload.results;
    this.goTo('WinnerScene', { results: payload.results });
  }

  abortRace(payload) {
    this.statusText.setText(`${he.race.aborted}: ${payload?.reason || ''}`);
    this.time.delayedCall(900, () => this.goTo('LobbyScene'));
  }

  emitInput(input) {
    if (!clientState.roomCode) {
      return;
    }

    if (clientState.role !== USER_ROLES.PLAYER) {
      this.statusText.setText(he.race.spectatorNoInput);
      return;
    }

    if (!this.inputEnabled) {
      this.statusText.setText(he.race.waitingForGo);
      return;
    }

    if (input.type === 'tap') {
      this.audio.playTap();
    }

    sendPlayerInput(clientState.roomCode, clientState.playerId, input);
  }

  getStatusLabelForPlayer(player) {
    const tick = this.latestTickPlayers.get(player.playerId || player.id);
    if (tick?.finished) {
      return he.race.statusFinished;
    }
    if (clientState.roomState?.phase === 'RESULTS' && !tick?.finished) {
      return he.race.statusNotFinished;
    }
    return he.race.statusRunning;
  }

  renderHud() {
    const roomState = clientState.roomState;
    const phase = roomState?.phase || 'RACE';
    const elapsedMs = clientState.raceStart?.startAt ? Date.now() - clientState.raceStart.startAt : 0;

    this.hudPhaseText.setText(`${he.race.hudPhase}${he.phases[phase] || phase}`);
    this.hudTimeText.setText(`${he.race.hudTime}${msToClock(elapsedMs)}`);

    const lines = [he.race.hudStatusTitle];

    if (roomState?.players?.length) {
      roomState.players.forEach((player) => {
        const status = this.getStatusLabelForPlayer(player);
        lines.push(`${player.name}: ${status}`);
      });
    } else {
      this.runners.forEach((runner, id) => {
        const tick = this.latestTickPlayers.get(id);
        const status = tick?.finished ? he.race.statusFinished : he.race.statusRunning;
        lines.push(`${runner.name}: ${status}`);
      });
    }

    if (roomState?.spectators?.length) {
      roomState.spectators.forEach((spectator) => {
        lines.push(`${spectator.name}: ${he.race.statusSpectator}`);
      });
    }

    this.hudStatusText.setText(lines.join('\n'));
  }

  update() {
    this.updateCountdown();
    this.renderHud();

    this.targets.forEach((targetX, playerId) => {
      const runner = this.runners.get(playerId);
      if (!runner) {
        return;
      }

      runner.sprite.x = Phaser.Math.Linear(runner.sprite.x, targetX, 0.35);
      runner.label.x = runner.sprite.x;
    });
  }
}
