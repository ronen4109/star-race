import { ROOM_PHASES, USER_ROLES } from '@star-race/shared';
import { BaseScene } from './BaseScene.js';
import { he } from '../i18n/he.js';
import { createButton, theme } from '../ui/theme.js';
import { leaveRoom, setReady, subscribeLobbyEvents } from '../net/lobbyApi.js';
import { startRace, subscribeRaceEvents } from '../net/raceApi.js';
import { getSocket } from '../net/socketClient.js';
import { clearRoomState, clientState } from '../state/clientState.js';

export class LobbyScene extends BaseScene {
  constructor() {
    super('LobbyScene');
    this.unsubscribeLobbyEvents = null;
    this.unsubscribeRaceEvents = null;
  }

  create() {
    const { width, height } = this.scale;

    this.drawShell(he.lobby.title, he.lobby.hint);

    this.roomCodeText = this.add
      .text(width - theme.spacing.side, height * 0.33, '', {
        font: '700 28px Heebo, Rubik, Arial',
        color: '#fde68a',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.phaseText = this.add
      .text(width - theme.spacing.side, height * 0.39, '', {
        font: '600 22px Heebo, Rubik, Arial',
        color: '#93c5fd',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.playersCountText = this.add
      .text(width - theme.spacing.side, height * 0.45, '', {
        font: '600 24px Heebo, Rubik, Arial',
        color: '#cbd5e1',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.playersText = this.add
      .text(width - theme.spacing.side, height * 0.56, '', {
        font: '500 22px Heebo, Rubik, Arial',
        color: '#e2e8f0',
        align: 'right',
        lineSpacing: 8,
      })
      .setOrigin(1, 0.5);

    this.spectatorsText = this.add
      .text(width - theme.spacing.side, height * 0.69, '', {
        font: '500 20px Heebo, Rubik, Arial',
        color: '#bfdbfe',
        align: 'right',
        lineSpacing: 6,
      })
      .setOrigin(1, 0.5);

    this.statusText = this.add
      .text(width - theme.spacing.side, height * 0.8, '', {
        font: '600 20px Heebo, Rubik, Arial',
        color: '#fda4af',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.readyBtn = createButton(this, width - theme.spacing.side, height * 0.9, he.lobby.ready);
    this.readyBtn.on('pointerdown', () => {
      const me = this.getCurrentPlayer();
      if (!me || clientState.roomState?.phase !== ROOM_PHASES.LOBBY) {
        return;
      }
      setReady(!me.ready, clientState.playerId);
    });

    this.startBtn = createButton(this, width - theme.spacing.side - 210, height * 0.9, he.lobby.start, {
      variant: 'secondary',
    });
    this.startBtn.on('pointerdown', () => {
      const me = this.getCurrentPlayer();
      const roomState = clientState.roomState;
      if (!me?.isHost) {
        this.showStatus(he.lobby.onlyHostCanStart);
        return;
      }
      if (!roomState || roomState.phase !== ROOM_PHASES.LOBBY || roomState.players.length < 1) {
        return;
      }

      startRace(roomState.roomCode, clientState.playerId);
      this.showStatus(he.lobby.waitingForStart, '#93c5fd');
    });

    const backBtn = createButton(this, width - theme.spacing.side - 430, height * 0.9, he.lobby.back);
    backBtn.on('pointerdown', () => {
      leaveRoom();
      clearRoomState();
      this.goTo('CreateJoinScene');
    });

    this.unsubscribeLobbyEvents = subscribeLobbyEvents({
      onRoomUpdate: ({ roomState }) => this.applyRoomState(roomState),
      onRoleAssigned: ({ role }) => {
        clientState.role = role || clientState.role;
      },
      onHostChanged: ({ hostPlayerId }) => {
        const roomState = clientState.roomState;
        if (roomState) {
          roomState.hostPlayerId = hostPlayerId;
          roomState.players.forEach((player) => {
            player.isHost = player.playerId === hostPlayerId;
          });
          this.applyRoomState(roomState);
        }
        this.showStatus(he.lobby.hostChanged, '#93c5fd');
      },
      onError: ({ messageHe }) => this.showStatus(messageHe || 'שגיאה בלתי צפויה'),
    });

    this.unsubscribeRaceEvents = subscribeRaceEvents({
      onRaceStart: (payload) => {
        clientState.raceStart = payload;
        this.goTo('RaceScene', { raceStart: payload });
      },
      onRaceAbort: ({ reason }) => {
        this.showStatus(`${he.race.aborted}: ${reason || ''}`);
      },
      onError: ({ messageHe }) => this.showStatus(messageHe || 'שגיאה בלתי צפויה'),
    });

    this.events.once('shutdown', () => {
      this.unsubscribeLobbyEvents?.();
      this.unsubscribeLobbyEvents = null;
      this.unsubscribeRaceEvents?.();
      this.unsubscribeRaceEvents = null;
    });

    if (!clientState.roomState) {
      this.showStatus('אין חדר פעיל. חוזרים למסך הקודם.');
      this.time.delayedCall(700, () => this.goTo('CreateJoinScene'));
    } else {
      this.applyRoomState(clientState.roomState);
    }

    this.addBrandFooter();
  }

  getCurrentPlayer() {
    const roomState = clientState.roomState;
    if (!roomState) {
      return null;
    }

    const socketId = getSocket().id;
    return (
      roomState.players.find((player) => player.id === clientState.playerId) ||
      roomState.players.find((player) => player.socketId === socketId) ||
      roomState.players.find((player) => player.id === clientState.you?.id) ||
      null
    );
  }

  applyRoomState(roomState) {
    if (!roomState) {
      return;
    }

    clientState.roomState = roomState;

    const mePlayer = roomState.players.find((player) => player.playerId === clientState.playerId);
    const meSpectator = roomState.spectators?.find((spectator) => spectator.playerId === clientState.playerId);

    if (mePlayer) {
      clientState.you = mePlayer;
      clientState.role = USER_ROLES.PLAYER;
    } else if (meSpectator) {
      clientState.you = meSpectator;
      clientState.role = USER_ROLES.SPECTATOR;
    }

    this.roomCodeText.setText(`${he.lobby.roomCode}${roomState.roomCode}`);
    this.phaseText.setText(`${he.lobby.phaseLabel}${he.phases[roomState.phase] || roomState.phase}`);
    this.playersCountText.setText(
      `${he.lobby.playersCount}${roomState.playerCount}/${roomState.maxPlayers}`
    );

    const playersLines = roomState.players.map((player) => {
      const hostTag = player.isHost ? ` ${he.lobby.host}` : '';
      const connectionTag = player.connected ? '' : ` ${he.lobby.disconnected}`;
      const stateTag = player.ready ? he.lobby.stateReady : he.lobby.stateWaiting;
      const charName = he.characters[player.characterId] || player.characterId;
      return `${player.name}${hostTag} - ${charName} - ${stateTag}${connectionTag}`;
    });

    this.playersText.setText(
      `${he.lobby.playersListTitle}\n${playersLines.join('\n') || 'אין שחקנים'}`
    );

    const spectatorLines =
      roomState.spectators?.map((spectator) => `${spectator.name} - ${he.lobby.spectator}`) || [];
    this.spectatorsText.setText(
      `${he.lobby.spectatorsListTitle}\n${spectatorLines.join('\n') || '-'}`
    );

    const me = this.getCurrentPlayer();
    if (clientState.role === USER_ROLES.PLAYER && me) {
      this.readyBtn.setText(me.ready ? he.lobby.notReady : he.lobby.ready);
    } else {
      this.readyBtn.setText(he.lobby.spectator);
    }

    const canReady = clientState.role === USER_ROLES.PLAYER && roomState.phase === ROOM_PHASES.LOBBY;
    this.readyBtn.disableInteractive();
    this.readyBtn.setAlpha(canReady ? 1 : 0.55);
    if (canReady) {
      this.readyBtn.setInteractive({ useHandCursor: true });
    }

    const canStart = Boolean(
      clientState.role === USER_ROLES.PLAYER &&
        me?.isHost &&
        roomState.phase === ROOM_PHASES.LOBBY &&
        roomState.playerCount >= 1
    );
    this.startBtn.setAlpha(canStart ? 1 : 0.5);
    this.startBtn.disableInteractive();
    if (canStart) {
      this.startBtn.setInteractive({ useHandCursor: true });
    }

    if (!this.statusText.text || this.statusText.text === he.lobby.hostChanged) {
      this.showStatus('');
    }
  }

  showStatus(message, color = '#fda4af') {
    this.statusText.setText(message || '');
    this.statusText.setColor(color);
  }
}
