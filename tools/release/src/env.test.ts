import { describe, expect, it } from 'vitest';
import { nestedNpmEnv } from './env';

describe('nestedNpmEnv', () => {
  it('drops only the allow-scripts setting, in any spelling', () => {
    expect(
      nestedNpmEnv({ PATH: 'x', npm_config_registry: 'r', npm_config_allow_scripts: 'a', NPM_CONFIG_ALLOW_SCRIPTS: 'a' }),
    ).toEqual({ PATH: 'x', npm_config_registry: 'r' });
  });
});
