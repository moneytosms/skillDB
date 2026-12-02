import type { ProfileData } from '../../store/useStore';

/** One visual line of resume text, in the order an ATS would read it. */
export type TextLine = {
  text: string;
  page: number; // 1-based
  x: number; // left edge, PDF points (0 for DOCX/text)
  y: number; // baseline from page top, PDF points (0 for DOCX/text)
  height: number; // font size estimate (0 when unknown)
  bold: boolean;
};

export type SectionKey = 'profile' | 'experience' | 'education' | 'projects' | 'skills' | 'misc';

export type ParseFlagId =
  | 'no-text' // nothing extractable (scanned / image-only)
  | 'ocr-used'
  | 'missing-name'
  | 'missing-email'
  | 'missing-phone'
  | 'no-dates'
  | 'multi-column' // reading order likely broken
  | 'nonstandard-headings'
  | 'text-in-images';

export type ParseFlag = { id: ParseFlagId; severity: 'error' | 'warn'; message: string };

export type ParsedResume = {
  source: 'pdf' | 'docx' | 'ocr' | 'text';
  profile: ProfileData; // already passed through normalizeProfile
  lines: TextLine[];
  headings: string[]; // detected section heading texts, in order
  confidence: Record<SectionKey, number>; // 0..1 per section, 0 = not found
  flags: ParseFlag[];
  meta: {
    pages: number;
    fonts: string[]; // distinct real font names (PDF only)
    chars: number; // extracted non-space characters
    columns: number; // 1 or 2 (estimated)
    lowTextPages: number[]; // 1-based pages with almost no text layer
  };
};

export type ParseProgress = { stage: 'read' | 'ocr' | 'extract'; done: number; total: number };

export type ParseOptions = { onProgress?: (p: ParseProgress) => void; signal?: AbortSignal };

/** Entry point implemented in ./index.ts: PDF, DOCX, images (OCR), plain text. */
export type ParseResumeFile = (file: File, options?: ParseOptions) => Promise<ParsedResume>;
