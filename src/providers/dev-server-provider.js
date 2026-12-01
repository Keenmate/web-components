/**
 * Provider: a component's own Vite dev server, run like `npm run dev` in the repo. The caller
 * hands in the component's `vite` module (peer-modules provider): providers don't call each other.
 */
import { join } from 'node:path';
import { DEV_SERVER_HOST, VITE_CONFIG_FILES } from '../constants.js';
import { getFirstExistingFile } from '../helpers/file-system.js';

/** Start the dev server on kmwc.ports.dev → the server (close it when done); a busy port says how to reuse it. */
export async function startDevServer(viteModule, config) {
  // Vite < 6 resolves to its CJS build here: the API sits on `default`.
  const createServer = viteModule.createServer || viteModule.default?.createServer;
  // Run like `npm run dev` in the repo: the preset reads package.json#kmwc from the cwd,
  // and Vite looks for vite.config there too.
  process.chdir(config.root);
  const configFile = getFirstExistingFile(config.root, VITE_CONFIG_FILES);
  const server = await createServer({ root: config.root, configFile: configFile ? join(config.root, configFile) : false, logLevel: 'error', server: { host: DEV_SERVER_HOST, port: config.ports.dev, strictPort: true } });
  try {
    await server.listen();
  } catch (error) {
    await server.close();
    throw new Error(
      `port ${config.ports.dev} is busy (${error.code || error.message}). If that is this repo's dev server, run: kmwc check-pages --url http://${DEV_SERVER_HOST}:${config.ports.dev}`
    );
  }
  return server;
}
