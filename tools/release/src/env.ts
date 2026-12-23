/**
 * The environment for an npm started from inside `npm run`. The outer npm passes the user's
 * settings on as npm_config_* variables, and npm 11 refuses `allow-scripts` in that form for a
 * project install (EALLOWSCRIPTS). The inner npm still reads the setting from .npmrc itself.
 */
export function nestedNpmEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => key.toLowerCase().replaceAll('-', '_') !== 'npm_config_allow_scripts'),
  );
}
