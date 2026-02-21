import { BaseScene } from './BaseScene.js';
import { he } from '../i18n/he.js';
import { createButton, theme } from '../ui/theme.js';

export class HomeScene extends BaseScene {
  constructor() {
    super('HomeScene');
  }

  create() {
    const { width, height } = this.scale;

    this.drawShell(he.app.title, he.home.subtitle);

    this.add
      .text(width - theme.spacing.side, height * 0.5, he.home.createOrJoin, {
        font: theme.fonts.body,
        color: '#e2e8f0',
        align: 'right',
      })
      .setOrigin(1, 0.5);

    const nextButton = createButton(this, width - theme.spacing.side, height * 0.7, he.home.next);
    nextButton.on('pointerdown', () => this.goTo('CreateJoinScene'));

    this.addBrandFooter();
  }
}
