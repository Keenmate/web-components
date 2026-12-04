#!/usr/bin/env node
/**
 * kmwc — the Keenmate web-components devkit CLI. Routing and the one catch; the commands and
 * their flags are in command-definitions.js, the help (`--help`, `--llm`) in help.js.
 *
 * All commands act on the current directory (override with --root <dir>). Each command module
 * exports `run(args)` returning the process exit code; an unknown command or option is a usage
 * error (exit 2), never ignored.
 */
import { argv, exit } from 'node:process';
import { parseArgs, isHelpRequested } from './args.js';
import { COMMANDS, getFlagSpec } from './command-definitions.js';
import { EXIT_CODES, getSuggestedCommand, getSuggestedFlag, renderCommandHelp, renderGlobalHelp, renderLlmReference } from './help.js';
import { getDevkitPackageJson } from '../providers/devkit-provider.js';

/** Each command's module (loaded only when it runs). */
const COMMAND_MODULES = {
  sync: () => import('./features/sync/sync-commands.js'),
  doctor: () => import('./features/doctor/doctor-commands.js'),
  'check-vars': () => import('./features/variables/check-vars-commands.js'),
  'check-pages': () => import('./features/pages/check-pages-commands.js'),
  'check-release': () => import('./features/release/check-release-commands.js'),
  'social-image': () => import('./features/release/social-image-commands.js'),
  new: () => import('./features/components/components-commands.js'),
  ports: () => import('./features/ports/ports-commands.js'),
  readme: () => import('./features/catalogue/readme-commands.js'),
};

const UNKNOWN_OPTION_PATTERN = /^unknown option "(--[^"]+)"$/;

/** A parse error, with the flag it probably meant when there is one. */
function renderParseError(commandName, error) {
  const typedFlag = error.message.match(UNKNOWN_OPTION_PATTERN)?.[1];
  const suggestedFlag = typedFlag && getSuggestedFlag(commandName, typedFlag);
  return `kmwc ${commandName}: ${error.message}${suggestedFlag ? ` — did you mean ${suggestedFlag}?` : ''}`;
}

async function main() {
  const [commandName, ...commandArgs] = argv.slice(2);
  const { version } = getDevkitPackageJson();
  if (commandName === '--version' || commandName === '-V') {
    console.log(`kmwc v${version}`);
    return EXIT_CODES.success;
  }
  if (commandName === '--llm') {
    console.log(renderLlmReference(version));
    return EXIT_CODES.success;
  }
  if (!commandName || ['help', '--help', '-h'].includes(commandName)) {
    console.log(COMMANDS[commandArgs[0]] ? renderCommandHelp(commandArgs[0]) : renderGlobalHelp(version));
    return EXIT_CODES.success;
  }
  if (!COMMANDS[commandName]) {
    const suggestedCommand = getSuggestedCommand(commandName);
    console.error(`kmwc: unknown command "${commandName}"${suggestedCommand ? ` — did you mean "${suggestedCommand}"?` : ''}
`);
    console.log(renderGlobalHelp(version));
    return EXIT_CODES.usage;
  }
  // Help never runs the command (`kmwc sync --help` once overwrote a Makefile).
  if (isHelpRequested(commandArgs)) {
    console.log(renderCommandHelp(commandName));
    return EXIT_CODES.success;
  }
  let args;
  try {
    args = parseArgs(commandArgs, getFlagSpec(commandName));
  } catch (error) {
    console.error(`${renderParseError(commandName, error)}
`);
    console.log(renderCommandHelp(commandName));
    return EXIT_CODES.usage;
  }
  const commandModule = await COMMAND_MODULES[commandName]();
  return (await commandModule.run(args)) ?? EXIT_CODES.success;
}

main().then(
  (exitCode) => exit(exitCode),
  (error) => {
    console.error(`kmwc: ${error?.message || error}`);
    if (process.env.KMWC_DEBUG) console.error(error);
    exit(EXIT_CODES.failure);
  }
);
