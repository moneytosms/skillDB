// Design options every template reads from /options.json. #21 adds the panel that edits them.
export type SectionKey = 'experience' | 'projects' | 'education' | 'skills' | 'awards';

export type RenderOptions = {
  template: string; // id from TEMPLATES
  paper: 'a4' | 'us-letter';
  font: 'sans' | 'serif' | 'mono';
  fontSize: number; // pt
  margin: number; // inches
  leading: number; // em, space between lines
  accent: string; // #rrggbb
  sections: SectionKey[]; // order; missing key = hidden
};

export const DEFAULT_OPTIONS: RenderOptions = {
  template: 'standard',
  paper: 'a4',
  font: 'sans',
  fontSize: 10.5,
  margin: 0.6,
  leading: 0.6,
  accent: '#1a1a1a',
  sections: ['experience', 'projects', 'education', 'skills', 'awards'],
};
