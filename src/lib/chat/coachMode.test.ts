import { describe, expect, it } from "vitest";
import type { Project, ProfileData } from "../../store/useStore";
import { PROMPTS, promptDef } from "../ai/prompts";
import {
  DEFAULT_SETTINGS,
  FOCUSES,
  INTENSITIES,
  STYLES,
  buildExportPrompt,
  buildSystemPrompt,
  buildTranscript,
  defendBlock,
  intensityBlock,
  type CoachSettings,
} from "./coachMode";

const projects: Project[] = [
  {
    id: "p1",
    name: "Vault Sync",
    description: "Offline-first sync engine",
    technologies: ["Dexie", "TypeScript"],
    link: "https://example.com/vault",
  },
  {
    id: "p2",
    name: "Chess Bot",
    description: "Minimax player",
    technologies: ["Rust"],
  },
];

const profile = {
  personalInfo: {
    name: "Ada Lovelace",
    email: "ada@example.com",
    location: "London",
  },
  experience: [],
  projects,
  education: [],
  skills: [],
  miscellaneous: [],
} as unknown as ProfileData;

const base = promptDef("coach-defend-project").default;
const legacy = (b: string, includeProfile: boolean, jobBlock?: string) =>
  b +
  (includeProfile
    ? "\n\nUser profile (JSON, ids are needed for tool calls):\n" +
      JSON.stringify(profile)
    : "") +
  (jobBlock ? "\n\n" + jobBlock : "");

describe("coach settings", () => {
  it("defaults to standard intensity, mixed style and no focus or project", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      intensity: "standard",
      style: "mixed",
      focus: [],
    });
    expect(DEFAULT_SETTINGS.projectId).toBeUndefined();
  });

  it("lists the expected intensity, style and focus options", () => {
    expect(INTENSITIES.map((i) => i.label)).toEqual([
      "Warm-up",
      "Standard",
      "Skeptical",
      "Grill",
    ]);
    expect(STYLES.map((s) => s.label)).toEqual(["General", "Pointed", "Mixed"]);
    expect(FOCUSES.map((f) => f.label)).toEqual([
      "Architecture",
      "Trade-offs",
      "Scale and performance",
      "Testing",
      "Ownership and impact",
      "Failure and debugging",
    ]);
  });

  it("gives each intensity a distinct block", () => {
    const texts = INTENSITIES.map((i) => intensityBlock(i.id));
    expect(new Set(texts).size).toBe(INTENSITIES.length);
    for (const t of texts) expect(t.length).toBeGreaterThan(20);
  });
});

describe("defendBlock", () => {
  it("uses the selected project when the id matches", () => {
    const s: CoachSettings = { ...DEFAULT_SETTINGS, projectId: "p1" };
    const block = defendBlock(s, projects);
    expect(block).toContain(
      "Project under defence:\nName: Vault Sync\nDescription: Offline-first sync engine\nTechnologies: Dexie, TypeScript\nLink: https://example.com/vault",
    );
    expect(block).not.toContain("Choose from any project");
  });

  it("falls back to all projects when the id is unknown", () => {
    const block = defendBlock(
      { ...DEFAULT_SETTINGS, projectId: "missing" },
      projects,
    );
    expect(block).toContain(
      "Choose from any project in the profile; pick a different one every few questions.",
    );
    expect(block).not.toContain("Project under defence");
  });

  it("asks to choose any project when no project is selected", () => {
    expect(defendBlock(DEFAULT_SETTINGS, projects)).toContain(
      "Choose from any project",
    );
  });

  it("lists the chosen focus areas and the style", () => {
    const block = defendBlock(
      {
        ...DEFAULT_SETTINGS,
        style: "pointed",
        focus: ["tradeoffs", "failure"],
      },
      projects,
    );
    expect(block).toContain(
      "Concentrate on: Trade-offs, Failure and debugging.",
    );
    expect(block).toContain("Question style: pointed.");
  });

  it("omits the focus line when no focus is chosen", () => {
    expect(defendBlock(DEFAULT_SETTINGS, projects)).not.toContain(
      "Concentrate on",
    );
  });
});

describe("buildSystemPrompt", () => {
  it("matches the legacy assembly when settings are undefined and the preset is not defend", () => {
    const out = buildSystemPrompt({
      base: "Base text.",
      preset: "coach-salary",
      profile,
      includeProfile: true,
      jobBlock: "JOB",
    });
    expect(out).toBe(legacy("Base text.", true, "JOB"));
    expect(
      buildSystemPrompt({
        base: "Base text.",
        preset: "coach",
        profile,
        includeProfile: false,
      }),
    ).toBe("Base text.");
  });

  it("adds the intensity block after the base when settings are given", () => {
    const out = buildSystemPrompt({
      base: "Base.",
      preset: "coach",
      profile,
      includeProfile: false,
      settings: { ...DEFAULT_SETTINGS, intensity: "grill" },
    });
    expect(out).toBe("Base.\n\n" + intensityBlock("grill"));
  });

  it("adds the defend block only for the defend preset", () => {
    const plain = buildSystemPrompt({
      base,
      preset: "coach-salary",
      profile,
      includeProfile: false,
      settings: DEFAULT_SETTINGS,
    });
    expect(plain).not.toContain("Question style");
    const defend = buildSystemPrompt({
      base,
      preset: "coach-defend-project",
      profile,
      includeProfile: false,
      settings: DEFAULT_SETTINGS,
    });
    expect(defend).toContain("\n\n" + defendBlock(DEFAULT_SETTINGS, projects));
  });

  it("puts the defend block before the profile and job block", () => {
    const out = buildSystemPrompt({
      base,
      preset: "coach-defend-project",
      profile,
      includeProfile: true,
      jobBlock: "JOB",
      settings: { ...DEFAULT_SETTINGS, projectId: "p2" },
    });
    const defendAt = out.indexOf("Project under defence");
    expect(defendAt).toBeGreaterThan(out.indexOf(intensityBlock("standard")));
    expect(defendAt).toBeLessThan(out.indexOf("User profile (JSON"));
    expect(out.endsWith("\n\nJOB")).toBe(true);
  });

  it("uses defaults for the defend block when settings are undefined", () => {
    const out = buildSystemPrompt({
      base,
      preset: "coach-defend-project",
      profile,
      includeProfile: false,
    });
    expect(out).toBe(base + "\n\n" + defendBlock(DEFAULT_SETTINGS, projects));
  });
});

describe("buildExportPrompt", () => {
  const settings: CoachSettings = {
    intensity: "skeptical",
    style: "pointed",
    focus: ["scale"],
    projectId: "p1",
  };

  it("is a self-contained markdown prompt with no JSON ids", () => {
    const out = buildExportPrompt({
      base,
      preset: "coach-defend-project",
      profile,
      includeProfile: true,
      settings,
    });
    expect(out).toContain("## Role and rules");
    expect(out).toContain("## Candidate profile");
    expect(out).toContain("# Ada Lovelace");
    expect(out).not.toContain('"id"');
    expect(out).not.toContain("User profile (JSON");
  });

  it("strips tool and job-creation rules from the role", () => {
    const out = buildExportPrompt({
      base,
      preset: "coach-defend-project",
      profile,
      includeProfile: false,
      settings,
    });
    expect(out).not.toMatch(/tool/i);
    expect(out).not.toContain("createJob");
    expect(out).toContain('When the candidate says "wrap up"');
  });

  it("includes the intensity and defend block, with the selected project", () => {
    const out = buildExportPrompt({
      base,
      preset: "coach-defend-project",
      profile,
      includeProfile: false,
      settings,
    });
    expect(out).toContain(intensityBlock("skeptical"));
    expect(out).toContain("Concentrate on: Scale and performance.");
    expect(out).toContain("Name: Vault Sync");
  });

  it("leaves the defend block out for other presets", () => {
    const out = buildExportPrompt({
      base: "Coach base.",
      preset: "coach-salary",
      profile,
      includeProfile: false,
      settings,
    });
    expect(out).not.toContain("Question style");
  });

  it("includes profile markdown only when includeProfile is set", () => {
    const without = buildExportPrompt({
      base,
      preset: "coach",
      profile,
      includeProfile: false,
    });
    expect(without).not.toContain("## Candidate profile");
    expect(without).not.toContain("Ada Lovelace");
  });

  it("adds the job section when a job block is given", () => {
    const out = buildExportPrompt({
      base,
      preset: "coach",
      profile,
      includeProfile: false,
      jobBlock: "Company: Acme",
    });
    expect(out).toContain("## Job\nCompany: Acme");
  });

  it("ends with the start instruction", () => {
    const out = buildExportPrompt({
      base,
      preset: "coach",
      profile,
      includeProfile: false,
    });
    expect(
      out.endsWith(
        "## Start\nBegin the session now. Ask your first question and wait for my answer.",
      ),
    ).toBe(true);
  });
});

describe("buildTranscript", () => {
  it("formats messages as bold speaker blocks under a title", () => {
    const out = buildTranscript(
      [
        { role: "assistant", text: "Tell me about Vault Sync." },
        { role: "user", text: "It syncs offline." },
      ],
      "Defence",
    );
    expect(out).toBe(
      "# Defence\n\n**Coach:** Tell me about Vault Sync.\n\n**You:** It syncs offline.",
    );
  });

  it("says when there are no messages", () => {
    expect(buildTranscript([], "Empty")).toBe("# Empty\n\n(no messages yet)");
  });

  it("uses a default title", () => {
    expect(buildTranscript([])).toBe("# Coach session\n\n(no messages yet)");
  });
});

describe("presets", () => {
  it("exposes the defend preset as a coach preset", () => {
    const def = PROMPTS.find((p) => p.id === "coach-defend-project");
    expect(def?.group).toBe("coach");
    expect(def?.label).toBe("Defend my project");
  });
});
