import { he } from '../i18n/he.js';
import { theme } from './theme.js';

export function transitionWithLoading(scene, nextSceneKey, data = {}) {
  const { width, height } = scene.scale;

  scene.input.enabled = false;

  const overlay = scene.add.rectangle(width / 2, height / 2, width, height, 0x020617, 0.78);
  overlay.setDepth(9998);

  const loading = scene.add
    .text(width / 2, height / 2, he.app.loading, {
      font: theme.fonts.heading,
      color: theme.colors.textMain,
      align: 'center',
      backgroundColor: '#111827',
      padding: { left: 24, right: 24, top: 12, bottom: 12 },
    })
    .setOrigin(0.5)
    .setDepth(9999);

  scene.tweens.add({
    targets: loading,
    alpha: { from: 0.65, to: 1 },
    duration: 260,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.InOut',
  });

  scene.time.delayedCall(380, () => {
    scene.scene.start(nextSceneKey, data);
  });
}
