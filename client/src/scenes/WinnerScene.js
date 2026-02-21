import { USER_ROLES } from '@star-race/shared';
import { BaseScene } from './BaseScene.js';
import { he } from '../i18n/he.js';
import { createButton, theme } from '../ui/theme.js';
import { subscribeLobbyEvents } from '../net/lobbyApi.js';
import { rematch, returnToLobby, subscribeRaceEvents } from '../net/raceApi.js';
import { clientState } from '../state/clientState.js';

export class WinnerScene extends BaseScene {
  constructor() {
    super('WinnerScene');
    this.unsubscribeLobbyEvents = null;
    this.unsubscribeRaceEvents = null;
  }

  create(data = {}) {
    const { width, height } = this.scale;

    this.drawShell(he.winner.title, he.winner.hint);

    const results = data.results || clientState.raceResults || [];

    const lines = results.length
      ? results.map((item) => {
          const characterName = he.characters[item.character] || item.character;
          const timeLabel = Number.isFinite(item.finishTime) ? `${item.finishTime}ms` : he.winner.dnf;
          return `${item.place}. ${item.name} - ${characterName} - ${timeLabel}`;
        })
      : [he.winner.noResults];

    this.resultsText = this.add
      .text(width - theme.spacing.side, height * 0.37, `${he.winner.resultsTitle}\n${lines.join('\n')}`, {
        font: '600 24px Heebo, Rubik, Arial',
        color: '#fde68a',
        align: 'right',
        lineSpacing: 10,
      })
      .setOrigin(1, 0.5);

    this.spectatorsText = this.add
      .text(width - theme.spacing.side, height * 0.6, '', {
        font: '500 19px Heebo, Rubik, Arial',
        color: '#bfdbfe',
        align: 'right',
        lineSpacing: 6,
      })
      .setOrigin(1, 0.5);

    this.statusText = this.add
      .text(width - theme.spacing.side, height * 0.74, '', {
        font: '600 20px Heebo, Rubik, Arial',
        color: '#93c5fd',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.backToLobbyBtn = createButton(this, width - theme.spacing.side, height * 0.86, he.winner.backToLobby);
    this.backToLobbyBtn.on('pointerdown', () => {
      const roomCode = clientState.roomState?.roomCode || clientState.roomCode;
      if (!roomCode) {
        return;
      }
      returnToLobby(roomCode, clientState.playerId);
      this.statusText.setText(he.winner.waitingReturn);
    });

    this.rematchBtn = createButton(this, width - theme.spacing.side - 250, height * 0.86, he.winner.rematch, {
      variant: 'secondary',
    });
    this.rematchBtn.on('pointerdown', () => {
      if (clientState.role !== USER_ROLES.PLAYER || !this.isCurrentUserHost()) {
        this.statusText.setText(he.winner.hostOnlyRematch);
        return;
      }
      const roomCode = clientState.roomState?.roomCode || clientState.roomCode;
      if (!roomCode) {
        return;
      }
      rematch(roomCode, clientState.playerId);
    });

    this.unsubscribeLobbyEvents = subscribeLobbyEvents({
      onRoomUpdate: ({ roomState }) => {
        clientState.roomState = roomState;
        this.renderSpectators();
        this.updateRematchState();
        if (roomState.phase === 'LOBBY') {
          this.goTo('LobbyScene');
        }
      },
      onRoleAssigned: ({ role }) => {
        clientState.role = role || clientState.role;
        this.updateRematchState();
      },
      onHostChanged: ({ hostPlayerId }) => {
        const roomState = clientState.roomState;
        if (roomState) {
          roomState.hostPlayerId = hostPlayerId;
          roomState.players.forEach((player) => {
            player.isHost = player.playerId === hostPlayerId;
          });
          this.updateRematchState();
        }
      },
      onError: ({ messageHe }) => {
        this.statusText.setText(messageHe || 'שגיאה בלתי צפויה');
      },
    });

    this.unsubscribeRaceEvents = subscribeRaceEvents({
      onRaceStart: (payload) => {
        clientState.raceStart = payload;
        this.goTo('RaceScene', { raceStart: payload });
      },
      onError: ({ messageHe }) => {
        this.statusText.setText(messageHe || 'שגיאה בלתי צפויה');
      },
    });

    this.events.once('shutdown', () => {
      this.unsubscribeLobbyEvents?.();
      this.unsubscribeLobbyEvents = null;
      this.unsubscribeRaceEvents?.();
      this.unsubscribeRaceEvents = null;
    });

    this.renderSpectators();
    this.updateRematchState();
    this.addBrandFooter();
  }

  isCurrentUserHost() {
    const roomState = clientState.roomState;
    if (!roomState) {
      return false;
    }

    const me = roomState.players.find((player) => player.playerId === clientState.playerId);
    return Boolean(me?.isHost);
  }

  updateRematchState() {
    const canRematch = clientState.role === USER_ROLES.PLAYER && this.isCurrentUserHost();
    this.rematchBtn.setAlpha(canRematch ? 1 : 0.55);
  }

  renderSpectators() {
    const spectators = clientState.roomState?.spectators || [];
    const text = spectators.length
      ? `${he.winner.spectatorsTitle}\n${spectators
          .map((spectator) => `${spectator.name} - ${he.lobby.spectator}`)
          .join('\n')}`
      : `${he.winner.spectatorsTitle}\n-`;
    this.spectatorsText.setText(text);
  }
}
