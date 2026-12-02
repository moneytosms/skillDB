import type { Project, ProfileData } from "../../store/useStore";
import { profileToMarkdown } from "../exportFormats";

export type Intensity = "warmup" | "standard" | "skeptical" | "grill";
export type QuestionStyle = "general" | "pointed" | "mixed";
export type Focus =
  "architecture" | "tradeoffs" | "scale" | "testing" | "ownership" | "failure";
export type CoachSettings = {
  intensity: Intensity;
  style: QuestionStyle;
  focus: Focus[];
  projectId?: string;
}; // projectId undefined = all projects

export const DEFEND_PRESET = "coach-defend-project";

export const DEFAULT_SETTINGS: CoachSettings = {
  intensity: "standard",
  style: "mixed",
  focus: [],
};

export const INTENSITIES: { id: Intensity; label: string; hint: string }[] = [
  {
    id: "warmup",
    label: "Warm-up",
    hint: "Supportive, gives hints, easy follow-ups",
  },
  {
    id: "standard",
    label: "Standard",
    hint: "Balanced, one follow-up per answer",
  },
  {
    id: "skeptical",
    label: "Skeptical",
    hint: "Pushes back on vague claims, asks for numbers",
  },
  { id: "grill", label: "Grill", hint: "Rapid-fire, challenges every claim" },
];

export const STYLES: { id: QuestionStyle; label: string; hint: string }[] = [
  {
    id: "general",
    label: "General",
    hint: "Broad questions about goals, design and lessons",
  },
  {
    id: "pointed",
    label: "Pointed",
    hint: "Specific questions about concrete details",
  },
  { id: "mixed", label: "Mixed", hint: "Alternate between broad and pointed" },
];

export const FOCUSES: { id: Focus; label: string }[] = [
  { id: "architecture", label: "Architecture" },
  { id: "tradeoffs", label: "Trade-offs" },
  { id: "scale", label: "Scale and performance" },
  { id: "testing", label: "Testing" },
  { id: "ownership", label: "Ownership and impact" },
  { id: "failure", label: "Failure and debugging" },
];

const INTENSITY_TEXT: Record<Intensity, string> = {
  warmup:
    "Be supportive. Give hints when the candidate stalls, praise what works, and ask easy follow-up questions.",
  standard:
    "Be balanced. Ask one follow-up question per answer and give brief feedback after each one.",
  skeptical:
    "Push back on vague claims. Ask for numbers and alternatives, and give no hints.",
  grill:
    "Fire rapid-fire follow-ups. Challenge every claim, assume weaknesses, never hint, and interrupt vague answers.",
};

const STYLE_TEXT: Record<QuestionStyle, string> = {
  general:
    "Question style: general. Ask broad questions about goals, design decisions and lessons learned.",
  pointed:
    "Question style: pointed. Ask specific questions about concrete details in the project data, such as a named technology, a number or a trade-off.",
  mixed:
    "Question style: mixed. Alternate between broad questions and pointed questions about concrete details.",
};

export function intensityBlock(i: Intensity): string {
  return INTENSITY_TEXT[i];
}

function projectBlock(p: Project): string {
  return [
    "Project under defence:",
    `Name: ${p.name}`,
    `Description: ${p.description}`,
    `Technologies: ${p.technologies.join(", ")}`,
    `Link: ${p.link || "none"}`,
  ].join("\n");
}

export function defendBlock(s: CoachSettings, projects: Project[]): string {
  const parts = [STYLE_TEXT[s.style]];
  if (s.focus.length) {
    const labels = s.focus.map(
      (f) => FOCUSES.find((x) => x.id === f)?.label ?? f,
    );
    parts.push(`Concentrate on: ${labels.join(", ")}.`);
  }
  const chosen = s.projectId
    ? projects.find((p) => p.id === s.projectId)
    : undefined;
  parts.push(
    chosen
      ? projectBlock(chosen)
      : "Choose from any project in the profile; pick a different one every few questions.",
  );
  return parts.join("\n\n");
}

type PromptArgs = {
  base: string;
  preset: string;
  profile: ProfileData;
  includeProfile: boolean;
  jobBlock?: string;
  settings?: CoachSettings;
};

export function buildSystemPrompt(a: PromptArgs): string {
  const s = a.settings;
  return (
    a.base +
    (s ? "\n\n" + intensityBlock(s.intensity) : "") +
    (a.preset === DEFEND_PRESET
      ? "\n\n" + defendBlock(s ?? DEFAULT_SETTINGS, a.profile.projects)
      : "") +
    (a.includeProfile
      ? "\n\nUser profile (JSON, ids are needed for tool calls):\n" +
        JSON.stringify(a.profile)
      : "") +
    (a.jobBlock ? "\n\n" + a.jobBlock : "")
  );
}

/** Drops sentences that talk about tools, ids or job creation: the pasted prompt has no tools. */
function withoutToolRules(base: string): string {
  const toolSentence = /tool|createJob|\bids?\b/i;
  return base
    .split(/\n\s*\n/)
    .map((para) =>
      para
        .split(/(?<=[.!?])\s+/)
        .filter((s) => !toolSentence.test(s))
        .join(" "),
    )
    .filter(Boolean)
    .join("\n\n");
}

export function buildExportPrompt(a: PromptArgs): string {
  const s = a.settings ?? DEFAULT_SETTINGS;
  const role = [
    withoutToolRules(a.base),
    intensityBlock(s.intensity),
    a.preset === DEFEND_PRESET ? defendBlock(s, a.profile.projects) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const out = ["# Coaching session", "", "## Role and rules", role];
  if (a.includeProfile)
    out.push("", "## Candidate profile", profileToMarkdown(a.profile));
  if (a.jobBlock) out.push("", "## Job", a.jobBlock);
  out.push(
    "",
    "## Start",
    "Begin the session now. Ask your first question and wait for my answer.",
  );
  return out.join("\n");
}

export function buildTranscript(
  messages: { role: "user" | "assistant"; text: string }[],
  title = "Coach session",
): string {
  if (!messages.length) return `# ${title}\n\n(no messages yet)`;
  const blocks = messages.map(
    (m) => `**${m.role === "user" ? "You" : "Coach"}:** ${m.text}`,
  );
  return [`# ${title}`, ...blocks].join("\n\n");
}
