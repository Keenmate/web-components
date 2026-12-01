/** The `kmwc` section of a component's package.json — every field optional (defaults in `mapKmwcConfig`). */
export interface KmwcPackageConfig {
  /** Registry id; defaults to the unscoped package name. */
  id?: string;
  /** Human title shown on the examples index header. */
  title?: string;
  /** One-line pitch under the title; defaults to package.json `description`. */
  tagline?: string;
  /** Custom-element tag the package registers. */
  tag?: string;
  /** Reserved CSS prefix (base-variables.md "Existing prefixes"), e.g. `ms`. */
  prefix?: string;
  /** Registry kind; defaults to the components.json entry's kind (else `component`). A `library` runs only the doctor checks that apply to it. */
  kind?: 'component' | 'library' | 'showcase' | 'docs' | 'test';
  /** The library build (`vite build`). `false` = the repo builds its package itself or ships none: plain `vite build` refuses to run, only `--mode examples` builds. */
  library?: false | {
    /** `false` = same as `library: false`, keeping `entry` for the example pages. */
    shouldBuild?: boolean;
    entry?: string;
    /** UMD global name. */
    globalName?: string;
    /** Output basename → `dist/<fileName>.js` + `dist/<fileName>.umd.js`. */
    fileName?: string;
    formats?: Array<'es' | 'umd' | 'cjs' | 'iife'>;
    /** Lib-mode CSS basename (default `style` → dist/style.css). */
    cssFileName?: string;
    /** Emit rolled-up `.d.ts` via vite-plugin-dts. */
    shouldEmitTypes?: boolean;
    /** Extra vite-plugin-dts config. */
    typesPluginConfig?: Record<string, unknown>;
    shouldEmitSourcemap?: boolean;
    external?: string[];
  };
  ports?: { dev?: number; image?: number };
  /** Overrides the colours components.json assigns the repo (`accent`) — normally unset. */
  theme?: { accentColor?: string; accentEndColor?: string };
  examples?: {
    outDir?: string;
    /** Production origin for copy-link deep links and link previews (og:url, canonical). */
    canonicalOrigin?: string;
    /** Link-preview image (og:image): a URL, or a path on the site resolved against canonicalOrigin. ~1200×630.
     *  Default: `social.png` when the repo root has one (`kmwc social-image`). */
    socialImage?: string;
    /** Extra dirs/files copied verbatim into the examples build (fetched at runtime). */
    staticPaths?: string[];
    /** Root HTML files NOT to build as example pages. */
    excludedPages?: string[];
    /** localStorage namespace for the controls persistence; defaults to `id`. */
    storagePrefix?: string;
    /** The Ctrl/Cmd+K chapter spotlight (search every page's chapters); default true. */
    isSpotlightEnabled?: boolean;
  };
  /** `false`: the example site counts no traffic on purpose (doctor stops asking for a site id). */
  analytics?: false | { plausibleSiteId?: string; plausibleHostUrl?: string };
  image?: {
    name?: string;
    container?: string;
    runner?: 'podman' | 'docker';
    nodeImage?: string;
    /** package.json files copied before install (monorepos list workspace manifests). */
    packageJsonPaths?: string[];
    installCommand?: string;
  };
  /** `false` (or `checkMode: 'off'`): no variables manifest check — sync adds no `check:vars`, `kmwc check-vars` skips. */
  cssVariables?: false | {
    manifest?: string;
    /** Directories (stylesheets scanned) or explicit files (any type, e.g. a built bundle). */
    sources?: string[];
    /** Prefixed names (without `--`) that are runtime internals, not theming knobs. */
    internalVariables?: string[];
    /** `declared`: manifest ⇔ `--x:` declarations; `consumed`: manifest ⇔ `var(--x)` reads. */
    checkMode?: 'declared' | 'consumed' | 'off';
  };
  rulebook?: {
    /** Path to BlissFramework `guidelines/web-components` (env KMWC_RULEBOOK_PATH wins). */
    path?: string;
    /** Rulebook check suites to skip, e.g. `["responsive-overlay"]`. */
    skippedChecks?: string[];
  };
  sync?: { skippedFiles?: string[] };
  /**
   * The packages this repo publishes, for a monorepo whose root is not the package (npm
   * workspaces): doctor runs the package-contents check and the rulebook suites for each one's
   * kind there. Default: one package, the repo root, with the repo's kind.
   */
  packages?: Array<{ path: string; kind: 'component' | 'library' }>;
}

/** One package doctor checks: `path` as configured, `root` resolved. */
export interface KmwcPackage {
  path: string;
  root: string;
  kind: 'component' | 'library';
}

export interface KmwcConfig {
  root: string;
  hasPackageConfig: boolean;
  packageJson: Record<string, any>;
  id: string;
  packageName: string;
  kind: 'component' | 'library' | 'showcase' | 'docs' | 'test';
  version: string;
  title: string;
  tagline: string;
  tag: string;
  prefix: string;
  repository: string;
  homepage: string;
  author: string;
  license: string;
  library: {
    shouldBuild: boolean;
    entry: string;
    globalName: string;
    fileName: string;
    formats: Array<'es' | 'umd' | 'cjs' | 'iife'>;
    cssFileName: string;
    shouldEmitTypes: boolean;
    typesPluginConfig: Record<string, unknown>;
    shouldEmitSourcemap: boolean;
    external: string[];
  };
  ports: { dev: number; preview: number; image: number };
  theme: { accentColor: string; accentEndColor: string };
  examples: {
    outDir: string;
    canonicalOrigin: string;
    socialImage: string;
    staticPaths: string[];
    excludedPages: string[];
    storagePrefix: string;
    isSpotlightEnabled: boolean;
  };
  analytics: { plausibleSiteId: string; plausibleHostUrl: string };
  image: {
    name: string;
    container: string;
    runner: string;
    nodeImage: string;
    packageJsonPaths: string[];
    installCommand: string;
  };
  cssVariables: {
    manifest: string;
    sources: string[];
    internalVariables: string[];
    checkMode: 'declared' | 'consumed' | 'off';
    isEnabled: boolean;
  };
  rulebook: { path: string; skippedChecks: string[] };
  sync: { skippedFiles: string[] };
  packages: KmwcPackage[];
}

export const DEVKIT_ROOT: string;
export const DEFAULT_RULEBOOK_PATH: string;
/** The nearest `<ancestor>/BlissFramework/guidelines/web-components` above `startPath`, or null. */
export function getRulebookPath(startPath: string): string | null;
export const LEGACY_FILES: string[];
export const PACKAGE_LEAK_RULES: Array<{ pattern: RegExp; label: string }>;
export const PACKAGE_FILES_EXCLUSIONS: string[];
export const NON_PAGE_HTML_FILES: string[];
export const MANIFEST_SCHEMA_URL: string;
export const PORT_BLOCK_SIZE: number;
export const PORT_RANGES: Array<{ kinds: string[]; firstBlock: number; lastBlock: number }>;
export const PREVIEW_PORT_OFFSET: number;
export const IMAGE_PORT_OFFSET: number;
export function getPortsForBlock(portBlock: number): { dev: number; preview: number; image: number };
export function getRegistryKind(id: string, registry?: { components: Array<{ id: string; kind: string }> }): string;
/** The repo's colour pair from components.json (`accent`: [start, end]), or null. */
export function getRegistryAccent(id: string, registry?: { components: Array<{ id: string; accent?: [string, string] }> }): [string, string] | null;
/** The file `kmwc social-image` writes to the repo root. */
export const SOCIAL_IMAGE_FILE: string;
export function getPortRange(kind: string): { kinds: string[]; firstBlock: number; lastBlock: number };
export function getNextPortBlock(registry?: { components: Array<Record<string, any>> }, kind?: string): number;
export function getPeerModule(root: string, moduleId: string): any;
export function loadPeerModule(root: string, moduleId: string): Promise<any>;
export function getJsonFile(filePath: string): any;
export function getDevkitPackageJson(): Record<string, any>;
export function getRegistry(): { components: Array<Record<string, any>> };
export function getUnscopedName(packageName: string): string;
export function mapToTitleCase(id: string): string;
export function mapToPascalCase(id: string): string;
export function getKmwcConfig(root?: string): KmwcConfig;
/** `registry` replaces components.json (the entry's kind and colours). */
export function mapKmwcConfig(packageJson: Record<string, any>, root?: string, mapConfig?: { registry?: { components: Array<Record<string, any>> } }): KmwcConfig;
export function generateBuildDefines(config: KmwcConfig): Record<string, string>;
/** The dist/ file name of one library format: `es` → `<fileName>.js`, else `<fileName>.<format>.js`. */
export function getLibraryOutputFileName(library: Pick<KmwcConfig['library'], 'fileName'>, format: string): string;
