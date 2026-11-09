import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { assetManifest } from '../assets/manifest';
import { BootScene } from './scenes/BootScene';
import { IsoGridScene } from './scenes/IsoGridScene';

/** Mounts a full-window Phaser game behind the React HUD. */
export function PhaserGame() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: assetManifest.placeholders.backgroundColor,
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: parent.clientWidth,
        height: parent.clientHeight,
      },
      scene: [BootScene, IsoGridScene],
    });

    return () => {
      game.destroy(true);
    };
  }, []);

  return <div ref={containerRef} className="game-container" />;
}
