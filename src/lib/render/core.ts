import { CompileFormatEnum, type TypstCompiler } from '@myriaddreamin/typst.ts/compiler';
import { LIB_SOURCE } from './templates';
import type { RenderOptions } from './options';

export type Diagnostic = { message: string; severity: string; line: number | null };

export class TypstCompileError extends Error {
  constructor(public diagnostics: Diagnostic[]) {
    super(diagnostics.map((d) => (d.line ? `line ${d.line}: ` : '') + d.message).join('\n') || 'Typst compile failed');
  }
}

export const TYPST_VERSION = '0.7.0'; // wasm on jsDelivr; must match package.json (render.test.ts checks)

// Static SVG for an <img>: drop the js layer, which emits invalid XML.
export const SVG_PARTS = { body: true, defs: true, css: true, js: false };

const enc = new TextEncoder();

type RawDiag = { path: string; severity: string; range: string; message: string };

// range looks like "12:4-12:9" (0-based lines); only errors in /main.typ map to editor lines.
export const toDiagnostic = (d: RawDiag): Diagnostic => {
  const m = /^(\d+):/.exec(d.range ?? '');
  return { message: d.message, severity: d.severity, line: d.path.endsWith('/main.typ') && m ? Number(m[1]) + 1 : null };
};

export async function compileTypst(
  compiler: TypstCompiler,
  source: string,
  data: unknown,
  options: RenderOptions,
  format: 'vector' | 'pdf',
): Promise<Uint8Array> {
  compiler.addSource('/main.typ', source);
  compiler.addSource('/lib.typ', LIB_SOURCE);
  compiler.mapShadow('/data.json', enc.encode(JSON.stringify(data)));
  compiler.mapShadow('/options.json', enc.encode(JSON.stringify(options)));
  const r = await compiler.compile({
    mainFilePath: '/main.typ',
    format: format === 'pdf' ? CompileFormatEnum.pdf : CompileFormatEnum.vector,
    diagnostics: 'full',
  });
  const diags = ((r.diagnostics ?? []) as RawDiag[]).map(toDiagnostic);
  if (!r.result) throw new TypstCompileError(diags);
  return r.result;
}
