import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { assetManifest } from '../assets/manifest';
import { LoadingScreen } from './LoadingScreen';
import { ASSETS_READY_REGISTRY_KEY, BootScene, START_SCENE_REGISTRY_KEY } from './scenes/BootScene';
import { CITY_SCENE_KEY, CityScene } from './scenes/CityScene';
import { WORLD_SCENE_KEY, WorldScene } from './scenes/WorldScene';

export type GameView = 'city' | 'world';

const SCENE_FOR: Record<GameView, string> = { city: CITY_SCENE_KEY, world: WORLD_SCENE_KEY };

/** Mounts one full-window Phaser game behind the React HUD and switches between City and World. */
export function PhaserGame({ view }: { view: GameView }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const viewRef = useRef(view);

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
      scene: [BootScene, CityScene, WorldScene],
      callbacks: {
        preBoot: (g) => g.registry.set(START_SCENE_REGISTRY_KEY, SCENE_FOR[viewRef.current]),
      },
    });
    gameRef.current = game;

    return () => {
      gameRef.current = null;
      game.destroy(true);
    };
  }, []);

  // Switch scenes when the view changes. While Boot is still loading only the target is noted: Boot
  // starts it when every texture is there (starting it earlier drew green boxes, Phase 11F).
  useEffect(() => {
    viewRef.current = view;
    const game = gameRef.current;
    if (!game) return;
    const target = SCENE_FOR[view];
    game.registry?.set(START_SCENE_REGISTRY_KEY, target);
    if (!game.registry?.get(ASSETS_READY_REGISTRY_KEY)) return;
    for (const key of Object.values(SCENE_FOR)) {
      if (key !== target && game.scene.isActive(key)) game.scene.stop(key);
    }
    if (!game.scene.isActive(target)) game.scene.start(target);
  }, [view]);

  return (
    <>
      <div ref={containerRef} className="game-container" />
      <LoadingScreen />
    </>
  );
}
