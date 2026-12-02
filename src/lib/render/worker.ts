/// <reference lib="webworker" />
// Typst compile + SVG render off the main thread. Wasm and fonts load from jsDelivr (SPEC §2).
import { createTypstCompiler, createTypstRenderer, loadFonts } from '@myriaddreamin/typst.ts';
import { compileTypst, SVG_PARTS, TypstCompileError, TYPST_VERSION } from './core';
import type { RenderRequest, RenderResponse } from './index';

const NPM = 'https://cdn.jsdelivr.net/npm/@myriaddreamin';
const ASSETS = 'https://cdn.jsdelivr.net/gh/typst/typst-assets@v0.13.1/files/fonts';
const INTER = 'https://cdn.jsdelivr.net/fontsource/fonts/inter@5';

const FONTS = [
  ...['400-normal', '700-normal', '400-italic', '700-italic'].map((v) => `${INTER}/latin-${v}.ttf`),
  ...['Regular', 'Bold', 'Italic', 'BoldItalic'].map((v) => `${ASSETS}/LibertinusSerif-${v}.otf`),
  ...['', '-Bold', '-Oblique', '-BoldOblique'].map((v) => `${ASSETS}/DejaVuSansMono${v}.ttf`),
];

const ready = (async () => {
  const compiler = createTypstCompiler();
  const renderer = createTypstRenderer();
  await Promise.all([
    compiler.init({
      getModule: () => `${NPM}/typst-ts-web-compiler@${TYPST_VERSION}/pkg/typst_ts_web_compiler_bg.wasm`,
      beforeBuild: [loadFonts(FONTS, { assets: false })],
    }),
    renderer.init({ getModule: () => `${NPM}/typst-ts-renderer@${TYPST_VERSION}/pkg/typst_ts_renderer_bg.wasm` }),
  ]);
  return { compiler, renderer };
})();

// Compiles run one at a time: the compiler holds a single shadow file system.
let queue: Promise<unknown> = Promise.resolve();

self.onmessage = (e: MessageEvent<RenderRequest>) => {
  const { id, source, data, options, format } = e.data;
  queue = queue.then(async () => {
    let res: RenderResponse;
    try {
      const { compiler, renderer } = await ready;
      const t0 = performance.now();
      const bytes = await compileTypst(compiler, source, data, options, format === 'pdf' ? 'pdf' : 'vector');
      const svg = format === 'svg' ? await renderer.renderSvg({ format: 'vector', artifactContent: bytes, data_selection: SVG_PARTS }) : undefined;
      res = { id, ok: true, svg, pdf: format === 'pdf' ? bytes : undefined, ms: performance.now() - t0 };
    } catch (err) {
      res = {
        id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        diagnostics: err instanceof TypstCompileError ? err.diagnostics : [],
      };
    }
    self.postMessage(res);
  });
};
