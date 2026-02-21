import Phaser from 'phaser';
import { he } from '../i18n/he.js';
import { drawBackground, drawCard, theme } from '../ui/theme.js';
import { transitionWithLoading } from '../ui/transition.js';

export class BaseScene extends Phaser.Scene {
  drawShell(title, subtitle) {
    const { width, height } = this.scale;

    drawBackground(this);
    drawCard(this, width / 2, height / 2, width * 0.84, height * 0.78);

    this.add
      .text(width - theme.spacing.side, 92, title, {
        font: theme.fonts.title,
        color: theme.colors.textMain,
        align: 'right',
      })
      .setOrigin(1, 0.5);

    if (subtitle) {
      this.add
        .text(width - theme.spacing.side, 152, subtitle, {
          font: theme.fonts.body,
          color: theme.colors.textMuted,
          align: 'right',
        })
        .setOrigin(1, 0.5);
    }
  }

  goTo(sceneKey, data) {
    transitionWithLoading(this, sceneKey, data);
  }

  addBrandFooter() {
    const { width, height } = this.scale;
    this.add
      .text(width - theme.spacing.side, height - 36, he.app.title, {
        font: '600 20px Heebo, Rubik, Arial',
        color: '#94a3b8',
        align: 'right',
      })
      .setOrigin(1, 0.5);
  }
}
