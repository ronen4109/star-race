import Phaser from 'phaser';
import { HomeScene } from '../scenes/HomeScene.js';
import { CreateJoinScene } from '../scenes/CreateJoinScene.js';
import { LobbyScene } from '../scenes/LobbyScene.js';
import { RaceScene } from '../scenes/RaceScene.js';
import { WinnerScene } from '../scenes/WinnerScene.js';

export const gameConfig = {
  type: Phaser.AUTO,
  parent: 'app',
  width: 1280,
  height: 720,
  backgroundColor: '#090f1d',
  scene: [HomeScene, CreateJoinScene, LobbyScene, RaceScene, WinnerScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
};
