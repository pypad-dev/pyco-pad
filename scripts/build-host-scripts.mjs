// Builds the scripts a question page loads (src/host/*.ts) into classic single-file scripts in public/: a page loads each with <script src>, so they are not modules and have no
// imports at run time (the protocol and shared code are inside each file). The files are generated (and not committed): `npm install`, `npm run dev`, `npm test` and `npm run build`
// make them, and `npm run build:host` makes them again after a change.
import { build } from 'vite';

export const HOST_SCRIPTS = {
  'pycopad-mdl-quiz.js': 'src/host/quiz.ts',
  'lms-toggle-plugin.js': 'src/host/toggle-plugin.ts',
  'moodle-pre-decorator.js': 'src/host/pre-decorator.ts',
  'pycopad.js': 'src/host/pycopad.ts',
  'embed.js': 'src/host/embed.ts',
  'setup.js': 'src/host/setup.ts',
  // (draws the code images of a page; the quiz script loads it from its folder when a page has one)
  'code-images.js': 'src/code-images-entry.ts',
};

// The global a script leaves for the page, where it has one (the quiz script reads window.PycoPadCodeImages); the others are not exported and get a made-up name
const GLOBAL_NAMES = {
  'code-images.js': 'PycoPadCodeImages',};

export async function buildHostScripts({ outDir = 'public', minify = true } = {}) {
  for (const [file, entry] of Object.entries(HOST_SCRIPTS)) {
    await build({
      configFile: false,
      logLevel: 'warn',
      publicDir: false,
      build: {
        outDir,
        emptyOutDir: false,
        minify,
        target: 'es2019',
        // (a name is required for an IIFE; nothing is exported, so it is not used)
        lib: { entry, formats: ['iife'], name: GLOBAL_NAMES[file] ?? '__pycopad_' + file.replace(/\W/g, '_'), fileName: () => file },
      },
    });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await buildHostScripts();
  console.log(`built ${Object.keys(HOST_SCRIPTS).join(', ')}`);
}
