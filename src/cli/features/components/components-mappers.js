/**
 * Mappers: a new component's package.json, from the intake's answers and the tool ranges the
 * devkit settles. Pure — the components manager gathers the inputs.
 */
import { CORE_PACKAGE_NAME, DEFAULT_LICENSE, DEVKIT_PACKAGE_NAME, KEENMATE_AUTHOR, KEENMATE_GITHUB_URL, PACKAGE_FILES_EXCLUSIONS, IMAGE_PORT_OFFSET } from '../../../constants.js';

export const INITIAL_VERSION = '0.1.0';

/**
 * @param {{ componentId: string, packageName: string, tagline: string, tag: string, prefix: string, title: string,
 *   devPort: number, coreVersion: string, devkitRange: string, logicClassName: string,
 *   devkitPackageJson: { peerDependencies: Record<string, string>, engines: { node: string } } }} intake
 */
export function generatePackageJson({ componentId, packageName, tagline, tag, prefix, title, devPort, coreVersion, devkitRange, logicClassName, devkitPackageJson }) {
  // Test / build tools and Node as the devkit settles them (rulebook C-TE-15), never a second list here.
  const { peerDependencies: settledRanges, engines: settledEngines } = devkitPackageJson;
  return {
    name: packageName,
    version: INITIAL_VERSION,
    description: tagline,
    type: 'module',
    license: DEFAULT_LICENSE,
    author: KEENMATE_AUTHOR,
    homepage: `${KEENMATE_GITHUB_URL}/${componentId}`,
    repository: { type: 'git', url: `git+${KEENMATE_GITHUB_URL}/${componentId}.git` },
    keywords: ['web-components', 'custom-elements', 'keenmate', 'bliss', tag],
    main: `./dist/${componentId}.umd.js`,
    module: `./dist/${componentId}.js`,
    types: './dist/index.d.ts',
    customElements: 'custom-elements.json',
    'web-types': 'web-types.json',
    exports: {
      '.': { types: './dist/index.d.ts', import: `./dist/${componentId}.js`, require: `./dist/${componentId}.umd.js` },
      './style.css': './dist/style.css',
      './manifest': './component-variables.manifest.json',
      './component-variables.manifest.json': './component-variables.manifest.json',
      './custom-elements.json': './custom-elements.json',
      './package.json': './package.json',
    },
    files: [
      'dist',
      'docs',
      // Only the notes of the version being published ship (rulebook C-RN-8); /publish moves the entry.
      `release-notes/${INITIAL_VERSION}.md`,
      'component-variables.manifest.json',
      'custom-elements.json',
      'web-types.json',
      'vscode.html-custom-data.json',
      'vscode.css-custom-data.json',
      // Never ship AI-assistant guidance, even if a directory above gets added.
      ...PACKAGE_FILES_EXCLUSIONS,
    ],
    sideEffects: ['./dist/*.js', './dist/*.css', './src/index.ts', './src/web-component.ts', './src/css/*.css'],
    kmwc: {
      title,
      tagline,
      tag,
      prefix,
      library: { globalName: logicClassName, fileName: componentId },
      ports: { dev: devPort, image: devPort + IMAGE_PORT_OFFSET },
      // The example site's public origin: copy-links and link previews (og:url) need it.
      examples: { canonicalOrigin: `https://examples.${componentId}.keenmate.dev` },
    },
    scripts: {
      dev: 'vite',
      analyze: 'cem analyze',
      build: 'npm run check:vars && npm run analyze && tsc --noEmit && vite build',
      'build:examples': 'vite build --mode examples',
      'preview:examples': 'vite preview --mode examples',
      typecheck: 'tsc --noEmit',
      'check:vars': 'kmwc check-vars --strict',
      doctor: 'kmwc doctor',
      prepublishOnly: 'npm run clean:dist && npm run build',
    },
    dependencies: {
      [CORE_PACKAGE_NAME]: `^${coreVersion}`,
    },
    devDependencies: {
      '@custom-elements-manifest/analyzer': '^0.11.0',
      [DEVKIT_PACKAGE_NAME]: devkitRange,
      '@playwright/test': settledRanges['@playwright/test'],
      'custom-element-jet-brains-integration': '^1.7.0',
      'custom-element-vs-code-integration': '^1.5.0',
      'happy-dom': settledRanges['happy-dom'],
      typescript: '^5.9.3',
      vite: settledRanges.vite,
      vitest: settledRanges.vitest,
    },
    engines: { node: settledEngines.node },
  };
}
