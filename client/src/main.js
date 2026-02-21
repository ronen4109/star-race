import Phaser from 'phaser';
import './styles.css';
import { gameConfig } from './game/config.js';

const game = new Phaser.Game(gameConfig);

window.__STAR_RACE__ = game;
