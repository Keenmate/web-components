/**
 * Flag parser: --flag, --key value, --key=value, positionals. `flagSpec` names
 * every flag a command takes — `booleans` never take a value, `values` always
 * do. Anything else is an error: an ignored typo (or `--help` before it was
 * handled) used to run the command for real.
 *
 * @param {string[]} args
 * @param {{ booleans?: string[], values?: string[] }} [flagSpec]
 * @returns {{ _: string[], [flag: string]: unknown }} positionals in `_`, each flag by name
 */
export function parseArgs(args, flagSpec = {}) {
  const booleanFlags = new Set(flagSpec.booleans || []);
  const valueFlags = new Set(['root', ...(flagSpec.values || [])]);
  const parsedArgs = { _: [] };
  for (let argIndex = 0; argIndex < args.length; argIndex++) {
    const arg = args[argIndex];
    if (!arg.startsWith('-') || arg === '-') {
      parsedArgs._.push(arg);
      continue;
    }
    if (!arg.startsWith('--')) throw new Error(`unknown option "${arg}"`);
    const [flagName, inlineValue] = arg.slice(2).split(/=(.*)/s);
    if (booleanFlags.has(flagName)) {
      if (inlineValue !== undefined) throw new Error(`--${flagName} takes no value`);
      parsedArgs[flagName] = true;
    } else if (valueFlags.has(flagName)) {
      const nextArg = args[argIndex + 1];
      if (inlineValue !== undefined) parsedArgs[flagName] = inlineValue;
      else if (nextArg !== undefined && !nextArg.startsWith('--')) {
        parsedArgs[flagName] = nextArg;
        argIndex++;
      } else throw new Error(`--${flagName} needs a value`);
    } else {
      throw new Error(`unknown option "--${flagName}"`);
    }
  }
  return parsedArgs;
}

/** Do the arguments ask for help (`--help` or `-h` anywhere)? */
export function isHelpRequested(args) {
  return args.some((arg) => arg === '--help' || arg === '-h');
}
