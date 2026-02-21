import { CHARACTERS } from '@star-race/shared';
import { BaseScene } from './BaseScene.js';
import { he } from '../i18n/he.js';
import { createButton, theme } from '../ui/theme.js';
import { createRoom, joinRoom, subscribeLobbyEvents } from '../net/lobbyApi.js';
import { clientState } from '../state/clientState.js';

export class CreateJoinScene extends BaseScene {
  constructor() {
    super('CreateJoinScene');
    this.unsubscribeLobbyEvents = null;
  }

  create() {
    const { width, height } = this.scale;

    this.drawShell(he.createJoin.title, he.createJoin.subtitle);

    this.statusText = this.add
      .text(width - theme.spacing.side, height * 0.36, '', {
        font: '600 22px Heebo, Rubik, Arial',
        color: '#fda4af',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.selectedCharacterId = clientState.selectedCharacterId || 'noga';

    this.add
      .text(width - theme.spacing.side, height * 0.43, he.createJoin.pickCharacter, {
        font: '600 24px Heebo, Rubik, Arial',
        color: '#cbd5e1',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    this.characterButtons = [];
    CHARACTERS.forEach((char, index) => {
      const button = createButton(
        this,
        width - theme.spacing.side - index * 170,
        height * 0.52,
        he.characters[char.id],
        { variant: 'secondary' }
      );

      button.on('pointerdown', () => {
        this.selectedCharacterId = char.id;
        clientState.selectedCharacterId = char.id;
        this.renderCharacterSelection();
      });

      this.characterButtons.push({ id: char.id, button });
    });

    this.selectedCharacterText = this.add
      .text(width - theme.spacing.side, height * 0.61, '', {
        font: '600 22px Heebo, Rubik, Arial',
        color: '#93c5fd',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    const createBtn = createButton(this, width - theme.spacing.side, height * 0.72, he.createJoin.create);
    createBtn.on('pointerdown', () => this.handleCreateRoom());

    const joinBtn = createButton(this, width - theme.spacing.side - 220, height * 0.72, he.createJoin.join, {
      variant: 'secondary',
    });
    joinBtn.on('pointerdown', () => this.handleJoinRoom());

    const backBtn = createButton(this, width - theme.spacing.side, height * 0.84, he.createJoin.back);
    backBtn.on('pointerdown', () => this.goTo('HomeScene'));

    this.unsubscribeLobbyEvents = subscribeLobbyEvents({
      onRoomCreated: (payload) => this.enterLobby(payload),
      onRoomJoined: (payload) => this.enterLobby(payload),
      onRoleAssigned: ({ role }) => {
        clientState.role = role || 'PLAYER';
      },
      onError: (payload) => this.showStatus(payload?.messageHe || 'שגיאה בלתי צפויה'),
    });

    this.events.once('shutdown', () => {
      this.unsubscribeLobbyEvents?.();
      this.unsubscribeLobbyEvents = null;
    });

    this.renderCharacterSelection();
    this.addBrandFooter();
  }

  handleCreateRoom() {
    const name = window.prompt(he.createJoin.askName, clientState.playerName || '');
    if (!name) {
      return;
    }

    clientState.playerName = name.trim();
    this.showStatus(he.createJoin.creating, '#93c5fd');

    createRoom({
      playerId: clientState.playerId,
      name: clientState.playerName,
      characterId: this.selectedCharacterId,
    });
  }

  handleJoinRoom() {
    const roomCode = window.prompt(he.createJoin.askRoomCode, clientState.roomCode || '');
    if (!roomCode) {
      return;
    }

    const name = window.prompt(he.createJoin.askName, clientState.playerName || '');
    if (!name) {
      return;
    }

    clientState.playerName = name.trim();
    this.showStatus(he.createJoin.joining, '#93c5fd');

    joinRoom({
      roomCode: roomCode.trim().toUpperCase(),
      playerId: clientState.playerId,
      name: clientState.playerName,
      characterId: this.selectedCharacterId,
    });
  }

  enterLobby(payload) {
    clientState.roomCode = payload.roomCode;
    clientState.roomState = payload.roomState;
    clientState.you = payload.you;
    clientState.role = payload.role || payload.you?.role || 'PLAYER';
    this.goTo('LobbyScene');
  }

  showStatus(message, color = '#fda4af') {
    this.statusText.setText(message || '');
    this.statusText.setColor(color);
  }

  renderCharacterSelection() {
    this.characterButtons.forEach(({ id, button }) => {
      const selected = id === this.selectedCharacterId;
      button.setStyle({
        color: selected ? '#04111a' : '#1f2937',
        backgroundColor: selected ? '#22d3ee' : '#fbbf24',
      });
    });

    this.selectedCharacterText.setText(
      `${he.createJoin.selectedCharacter}${he.characters[this.selectedCharacterId]}`
    );
  }
}
