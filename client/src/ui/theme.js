import Phaser from 'phaser';

export const theme = {
  colors: {
    bgTop: 0x16213e,
    bgBottom: 0x090f1d,
    card: 0x111a2f,
    cardBorder: 0x27395d,
    textMain: '#f8fafc',
    textMuted: '#cbd5e1',
    action: 0x22d3ee,
    actionText: '#04111a',
    secondary: 0xfbbf24,
    secondaryText: '#1f2937',
    subtle: 0x334155,
  },
  fonts: {
    title: '700 60px Heebo, Rubik, Arial',
    heading: '700 42px Heebo, Rubik, Arial',
    body: '500 26px Heebo, Rubik, Arial',
    button: '700 30px Heebo, Rubik, Arial',
  },
  spacing: {
    side: 72,
  },
};

export function drawBackground(scene) {
  const { width, height } = scene.scale;

  const top = scene.add.rectangle(width / 2, height * 0.25, width, height * 0.5, theme.colors.bgTop);
  const bottom = scene.add.rectangle(width / 2, height * 0.75, width, height * 0.5, theme.colors.bgBottom);
  const glowA = scene.add.circle(width * 0.15, height * 0.18, 140, 0x22d3ee, 0.08);
  const glowB = scene.add.circle(width * 0.88, height * 0.82, 180, 0xf472b6, 0.08);

  top.setDepth(-10);
  bottom.setDepth(-10);
  glowA.setDepth(-9);
  glowB.setDepth(-9);
}

export function drawCard(scene, x, y, width, height) {
  const card = scene.add.rectangle(x, y, width, height, theme.colors.card, 0.92);
  card.setStrokeStyle(2, theme.colors.cardBorder, 0.9);
  return card;
}

export function createButton(scene, x, y, label, opts = {}) {
  const isPrimary = opts.variant !== 'secondary';
  const baseColor = isPrimary ? theme.colors.action : theme.colors.secondary;
  const textColor = isPrimary ? theme.colors.actionText : theme.colors.secondaryText;

  const button = scene.add
    .text(x, y, label, {
      font: theme.fonts.button,
      color: textColor,
      backgroundColor: Phaser.Display.Color.IntegerToColor(baseColor).rgba,
      padding: { left: 22, right: 22, top: 12, bottom: 12 },
      align: 'right',
    })
    .setOrigin(1, 0.5)
    .setInteractive({ useHandCursor: true });

  button.on('pointerover', () => button.setScale(1.02));
  button.on('pointerout', () => button.setScale(1));

  return button;
}
