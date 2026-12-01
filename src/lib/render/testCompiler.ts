// Node-only test helper: typst compiler + renderer loaded from node_modules, offline fonts.
import { readFileSync } from 'node:fs';
import { createTypstCompiler, createTypstRenderer, loadFonts } from '@myriaddreamin/typst.ts';
import { compileTypst, SVG_PARTS } from './core';
import type { RenderOptions } from './options';

const read = (p: string) => new Uint8Array(readFileSync(`node_modules/${p}`));
const fonts = ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((s) =>
  read(`pdfjs-dist/standard_fonts/LiberationSans-${s}.ttf`),
);

let ready: Promise<{ compiler: ReturnType<typeof createTypstCompiler>; renderer: ReturnType<typeof createTypstRenderer> }>;

export function testTypst() {
  ready ??= (async () => {
    const compiler = createTypstCompiler();
    await compiler.init({
      getModule: () => read('@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm'),
      beforeBuild: [loadFonts(fonts, { assets: false })],
    });
    const renderer = createTypstRenderer();
    await renderer.init({ getModule: () => read('@myriaddreamin/typst-ts-renderer/pkg/typst_ts_renderer_bg.wasm') });
    return { compiler, renderer };
  })();
  return ready;
}

export async function compileTest(source: string, data: unknown, options: RenderOptions, format: 'vector' | 'pdf') {
  const { compiler } = await testTypst();
  return compileTypst(compiler, source, data, options, format);
}

export async function svgTest(source: string, data: unknown, options: RenderOptions) {
  const { renderer } = await testTypst();
  return renderer.renderSvg({ format: 'vector', artifactContent: await compileTest(source, data, options, 'vector'), data_selection: SVG_PARTS });
}
