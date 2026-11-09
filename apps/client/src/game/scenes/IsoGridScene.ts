import Phaser from 'phaser';
import { CITY_GRID_SIZE, tileDiamond } from '@nusantarax/shared';
import { assetManifest } from '../../assets/manifest';

export const ISO_GRID_SCENE_KEY = 'IsoGrid';

/** Phase 0 placeholder: draws the 12x12 city grid as isometric diamonds. */
export class IsoGridScene extends Phaser.Scene {
  constructor() {
    super(ISO_GRID_SCENE_KEY);
  }

  create(): void {
    const { width, height, fillColors, strokeColor, strokeAlpha } = assetManifest.placeholders.isoTile;
    const graphics = this.add.graphics();

    for (let row = 0; row < CITY_GRID_SIZE; row++) {
      for (let col = 0; col < CITY_GRID_SIZE; col++) {
        const [top, right, bottom, left] = tileDiamond(col, row, width, height);
        graphics.fillStyle(fillColors[(col + row) % fillColors.length] ?? fillColors[0], 1);
        graphics.lineStyle(1, strokeColor, strokeAlpha);
        graphics.beginPath();
        graphics.moveTo(top.x, top.y);
        graphics.lineTo(right.x, right.y);
        graphics.lineTo(bottom.x, bottom.y);
        graphics.lineTo(left.x, left.y);
        graphics.closePath();
        graphics.fillPath();
        graphics.strokePath();
      }
    }

    // Grid spans y = 0 .. CITY_GRID_SIZE * tileHeight, centred horizontally on x = 0.
    const centre = () => this.cameras.main.centerOn(0, (CITY_GRID_SIZE * height) / 2);
    centre();
    this.scale.on(Phaser.Scale.Events.RESIZE, centre);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, centre);
    });
  }
}
