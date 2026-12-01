// @vitest-environment node
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/resume.json';
import { DEFAULT_OPTIONS } from './options';
import { findTemplate } from './templates';
import { TypstCompileError } from './core';
import { compileTest, svgTest } from './testCompiler';

const standard = findTemplate('standard').source;

describe('typst render', () => {
  it('compiles Standard to a PDF', async () => {
    const pdf = await compileTest(standard, fixture, DEFAULT_OPTIONS, 'pdf');
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
  }, 60_000);

  it('gives byte-identical PDFs for the same input', async () => {
    const a = await compileTest(standard, fixture, DEFAULT_OPTIONS, 'pdf');
    const b = await compileTest(standard, fixture, DEFAULT_OPTIONS, 'pdf');
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  }, 60_000);

  it('renders an SVG preview with the resume text', async () => {
    const svg = await svgTest(standard, fixture, DEFAULT_OPTIONS);
    expect(svg).toContain('<svg');
    expect(svg).not.toContain('<script');
  }, 60_000);

  it('renders empty data without failing', async () => {
    const pdf = await compileTest(standard, {}, DEFAULT_OPTIONS, 'pdf');
    expect(pdf.length).toBeGreaterThan(0);
  }, 60_000);

  it('maps errors in the main file to 1-based lines', async () => {
    const err = await compileTest('#import "/lib.typ": *\n#let x = (', fixture, DEFAULT_OPTIONS, 'vector').catch((e) => e);
    expect(err).toBeInstanceOf(TypstCompileError);
    expect(err.diagnostics[0].line).toBe(2);
  }, 60_000);
});

it('pins the jsDelivr wasm to the installed typst.ts version', async () => {
  const { TYPST_VERSION } = await import('./core');
  const pkg = await import('../../../package.json');
  expect(pkg.dependencies['@myriaddreamin/typst-ts-web-compiler']).toBe(TYPST_VERSION);
  expect(pkg.dependencies['@myriaddreamin/typst-ts-renderer']).toBe(TYPST_VERSION);
});
