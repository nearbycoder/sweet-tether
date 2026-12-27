// Bundle the parts of Three.js the game uses into one self-hosted module.
import { build } from 'esbuild'
await build({
  stdin: { contents: `export * from 'three'\nexport { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'\nexport { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'`, resolveDir: '.' },
  bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'inline',
  outfile: 'docs/play/vendor/three.js',
})
