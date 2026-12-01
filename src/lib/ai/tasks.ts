import { generateText, Output, NoObjectGeneratedError, TypeValidationError, JSONParseError } from 'ai';
import type { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { useStore } from '../../store/useStore';
import { allModels } from './catalog';
import { resolveRoute, runWithFallback, type Task } from './routing';
import { getModel, providerDef, type ProviderName } from './providers';
import { executeWithRotation } from './rotation';
import { recordKeyUsage, recordUsage } from './usage';
import type { SectionKey } from '../parse/types';
import {
  atsReviewSchema,
  bulletVariantsSchema,
  EXTRACT_SECTION_FIELD,
  extractedProfileSchema,
  extractSectionSchema,
  tailoredResumeSchema,
  tailoredResumeToJSON,
  type AtsReview,
  type ExtractedProfile,
} from './schemas';

export type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

/** Runs `call` down the task's model chain, rotating keys within each provider. */
export function runTask<T>(
  task: Task,
  call: (ctx: { provider: ProviderName; model: string; apiKey: string; keyId: string; baseURL: string; temperature?: number; maxTokens?: number; budget?: number }) => Promise<T>,
): Promise<T> {
  const { apiKeys, preferences } = useStore.getState();
  const route = resolveRoute(task, preferences, apiKeys, allModels());
  return runWithFallback(route, ({ provider, model }) => {
    const def = providerDef(provider);
    const baseURL = preferences.baseURLs?.[provider] || def.baseURL;
    if (!baseURL) throw new Error(`Set the ${def.name} base URL in Settings > Providers & Keys.`);
    return executeWithRotation(
      provider,
      apiKeys[provider],
      (apiKey, keyId) =>
        call({
          provider,
          model,
          apiKey,
          keyId,
          baseURL,
          temperature: route.temperature,
          maxTokens: route.maxTokens ?? (provider === 'anthropic' ? 4096 : undefined),
          budget: preferences.monthlyTokenBudget,
        }),
      { keyOptional: !!def.keyOptional, policy: preferences.rotation?.[provider] },
    );
  });
}

const isValidationFailure = (err: unknown) =>
  NoObjectGeneratedError.isInstance(err) || TypeValidationError.isInstance(err) || JSONParseError.isInstance(err);

async function generateStructured<SCHEMA extends z.ZodType>(opts: {
  task: Task;
  system: string;
  prompt: string;
  schema: SCHEMA;
  temperature: number;
  signal?: AbortSignal;
}): Promise<z.infer<SCHEMA>> {
  return runTask(opts.task, async ({ provider, model, apiKey, keyId, baseURL, temperature, maxTokens, budget }) => {
    const run = async (prompt: string) => {
      const result = await generateText({
        model: getModel(provider, model, apiKey, baseURL),
        instructions: opts.system,
        prompt,
        output: Output.object({ schema: opts.schema }),
        temperature: temperature ?? opts.temperature,
        maxOutputTokens: maxTokens,
        abortSignal: opts.signal,
      });
      recordUsage(provider, model, result.totalUsage);
      recordKeyUsage(keyId, result.totalUsage, budget);
      return result.output as z.infer<SCHEMA>;
    };

    try {
      return await run(opts.prompt);
    } catch (err) {
      if (!isValidationFailure(err)) throw err;
      if (NoObjectGeneratedError.isInstance(err)) {
        recordUsage(provider, model, err.usage);
        recordKeyUsage(keyId, err.usage, budget);
      }
      // One repair attempt: re-ask with the validation error appended.
      const reason = err instanceof Error ? err.message : String(err);
      return run(
        `${opts.prompt}\n\nYour previous response did not match the required JSON schema. Validation error:\n${reason}\nReturn only valid JSON that matches the schema exactly.`,
      );
    }
  });
}

export async function extractProfileFromText(textContext: string, existingProfile?: any, signal?: AbortSignal) {
  let duplicateHints = '';
  if (existingProfile) {
    const cleanTokenize = (text: string) => {
      const stops = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'is', 'are']);
      return text.toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(t => t && !stops.has(t));
    };

    const getOverlapWeight = (tokens1: string[], tokens2: string[]) => {
      if (tokens1.length === 0 || tokens2.length === 0) return 0;
      const set2 = new Set(tokens2);
      let overlap = 0;
      for (const t of tokens1) {
        if (set2.has(t)) overlap++;
      }
      return overlap / Math.min(tokens1.length, tokens2.length);
    };

    // We tokenize sentences/chunks of the raw text to compare against existing items
    const rawChunks = textContext.split('\n').filter(Boolean);
    const likelyDuplicates: string[] = [];

    existingProfile.projects?.forEach((p: any) => {
      if (!p.name) return;
      const pTokens = cleanTokenize(p.name);
      const hasMatch = rawChunks.some(chunk => getOverlapWeight(cleanTokenize(chunk), pTokens) >= 0.8);
      if (hasMatch) {
        likelyDuplicates.push(`Project: ${p.name}`);
      }
    });

    existingProfile.experience?.forEach((e: any) => {
      if (!e.company || !e.role) return;
      const eTokens = cleanTokenize(`${e.company} ${e.role}`);
      const hasMatch = rawChunks.some(chunk => getOverlapWeight(cleanTokenize(chunk), eTokens) >= 0.8);
      if (hasMatch) {
        likelyDuplicates.push(`Experience: ${e.company} - ${e.role}`);
      }
    });

    if (likelyDuplicates.length > 0) {
      duplicateHints = `
  SIMILARITY ALGORITHM HINTS:
  We have run a local algorithm stripping articles and calculating token overlap weights.
  The following items from the user's existing profile appear to be strongly matching in this new text (high semantic weight):
  ${likelyDuplicates.map(d => `- ${d}`).join('\n')}

  CRITICAL DEDUPLICATION INSTRUCTION:
  If you decide to extract information that pertains to the above hints, you MUST use the EXACT same 'name', 'company', and 'role' strings provided in the hints. This ensures our deterministic duplicate checker can properly merge the new bullets rather than duplicating the entities. Do not hallucinate variants of these names.
      `;
    }
  }

  const prompt = `
  You are an expert data extractor. An applicant has provided their resume or LinkedIn profile text.
  Your goal is to parse this raw text and extract their detailed profile data into a strict JSON format.
  Extract absolutely everything found in the Raw Text.
  ${duplicateHints}

  Raw Text to Parse:
  """
  ${textContext}
  """

  Please generate EXACTLY the following JSON structure. Do not output anything other than valid JSON.
  Ensure arrays are used as specified. Fill in what you can find, and leave missing string fields as "" and arrays as [].

  {
    "personalInfo": {
      "name": "string",
      "email": "string",
      "phone": "string",
      "location": "string",
      "website": "string",
      "linkedin": "string",
      "github": "string",
      "leetcode": "string",
      "codeforces": "string",
      "summary": "string"
    },
    "experience": [
      {
        "company": "string",
        "role": "string",
        "startDate": "string (e.g. Aug 2024)",
        "endDate": "string (e.g. Present or Apr 2028)",
        "current": boolean,
        "bullets": ["string (one achievement per item, no leading dash)"]
      }
    ],
    "projects": [
      {
        "name": "string",
        "description": "string",
        "technologies": ["string", "string"],
        "link": "string"
      }
    ],
    "education": [
      {
        "institution": "string",
        "degree": "string",
        "startDate": "string",
        "endDate": "string",
        "current": boolean,
        "cgpa": "string (optional)",
        "percentage": "string (optional)"
      }
    ],
    "skills": [
      {
        "category": "string (e.g. Programming, Frameworks, Tools)",
        "items": ["string", "string"]
      }
    ],
    "miscellaneous": [
      {
        "type": "string (e.g. Award, Certification, Volunteer, Language)",
        "title": "string",
        "subtitle": "string (e.g. Issuer, Organization)",
        "date": "string",
        "description": "string"
      }
    ]
  }
  `;

  const parsed = await generateStructured({
    task: 'extract',
    system: 'You are an expert data extractor. Output only strict JSON.',
    prompt,
    schema: extractedProfileSchema,
    temperature: 0.1,
    signal,
  });

  // add uuids
  return {
    ...parsed,
    experience: parsed.experience.map((e) => ({ ...e, id: uuidv4() })),
    projects: parsed.projects.map((p) => ({ ...p, id: uuidv4() })),
    education: parsed.education.map((e) => ({ ...e, id: uuidv4() })),
    skills: parsed.skills.map((s) => ({ ...s, id: uuidv4() })),
    miscellaneous: parsed.miscellaneous.map((m) => ({ ...m, id: uuidv4() })),
  };
}

/** Fills one resume section from the raw text (one structured call per section). */
export async function extractSection(section: SectionKey, text: string, signal?: AbortSignal): Promise<Partial<ExtractedProfile>> {
  const field = EXTRACT_SECTION_FIELD[section];
  const prompt = `Below is the raw text of a resume, line by line, in reading order.
Fill only the ${field} section. Return JSON with a single "${field}" key.
Copy facts exactly as written; do not invent anything. Leave missing strings as "" and missing lists as [].
For experience, put one achievement per bullet, without the leading dash.

Raw text:
"""
${text}
"""`;

  return generateStructured({
    task: 'extract',
    system: 'You are an expert resume parser. Output only strict JSON.',
    prompt,
    schema: extractSectionSchema(section),
    temperature: 0.1,
    signal,
  });
}

/** Model opinion on a resume (semantic JD match, bullet rewrites, recruiter rubric). Never part of the ATS score. */
export async function reviewResumeForAts({ resumeText, jd, signal }: { resumeText: string; jd?: string; signal?: AbortSignal }): Promise<AtsReview> {
  const system = `You are a senior technical recruiter reviewing a resume the way an ATS and a hiring screen would.
Be specific and honest; quote the resume, never invent facts about the candidate.

Rubric for software engineering roles (rate each 1-5):
- Open source: public contributions, maintained repos, merged PRs to known projects.
- Projects: self-driven builds with clear scope, tech and measurable outcome.
- Production experience: shipped work used by real users, scale, ownership, on-call, metrics.
- Skills: depth and relevance of the listed stack, backed by experience bullets.
Only fill recruiterView when the resume is for a software role; otherwise set applies to false and categories to [].

Output only strict JSON. Every field is required.`;

  const prompt = `Review this resume.

Resume text:
"""
${resumeText}
"""

${jd ? `Job description:
"""
${jd}
"""` : 'No job description was given.'}

Return JSON with:
- semanticMatch: ${jd ? 'score 0-100 for how well the resume fits the job by meaning (not only keywords), a 1-2 sentence summary, and gaps: requirements of the job the resume does not show.' : 'no job description, so score 0, summary "" and gaps [].'}
- suggestions: up to 5 weak bullets. original = the bullet exactly as written, rewrite = a stronger version (past-tense action verb, keep every fact, use "[X]" where a number belongs), why = one short reason. target = "" (the app links bullets itself).
- recruiterView: applies = true only for a software role; then exactly 4 categories named "Open source", "Projects", "Production experience", "Skills", each with a rating 1-5 and a one-sentence note.`;

  return generateStructured({
    task: 'ats-review',
    system,
    prompt,
    schema: atsReviewSchema,
    temperature: 0.2,
    signal,
  });
}

export async function generateJSONResume(
  jobDescription: string,
  profileContext: string,
  docPrefs?: { docType: string; style: string; font: string; regenerationPrompt?: string; currentResumeJson?: string },
  signal?: AbortSignal,
): Promise<string> {
  let prefInstructions = "";
  if (docPrefs) {
    let constraints = "";
    if (docPrefs.docType === 'Resume') {
      constraints = `CRITICAL CONSTRAINT: You MUST output a concise resume that fits strictly on ONE page. Be extremely brief, filter out older or less relevant experience, and keep descriptions exceptionally short to ensure it fits perfectly within a single-page layout.`;
    } else {
      constraints = `NOTE: The document type is ${docPrefs.docType}, which can span multiple pages. Provide comprehensive and exhaustive details without artificially constraining it to a single page.`;
    }

    prefInstructions = `
    ADDITIONAL DOCUMENT PREFERENCES:
    - Document Type: ${docPrefs.docType}. (If "CV", provide exhaustive academic/comprehensive details. If "Cover Letter" is included in this type, add a "Cover Letter" entry at the top of the "miscellaneous" array containing the letter's text).
    - Tone & Style: ${docPrefs.style}. (Adapt bullet points: if minimalist, keep them crisp; if bold, use strong verbs; if academic, be formal and thorough).
    - Font/Look: ${docPrefs.font}.
    ${constraints}
    `;

    if (docPrefs.regenerationPrompt) {
      if (docPrefs.currentResumeJson) {
        prefInstructions += `
        ======================================================================
        >>> CRITICAL REGENERATION INSTRUCTIONS (HIGH PRIORITY) <<<
        The user has provided feedback to UPDATE the CURRENTLY GENERATED RESUME.

        CURRENT GENERATED RESUME (JSON):
        ${docPrefs.currentResumeJson}

        USER FEEDBACK/PROMPT: "${docPrefs.regenerationPrompt}"

        You MUST start with the "CURRENT GENERATED RESUME" as your baseline state. Apply the user's feedback ("USER FEEDBACK/PROMPT") as an incremental update or modification on top of the current resume. DO NOT overwrite or drop items that were successfully added in previous iterations unless the user's prompt implies it. Retain changes from previous regenerations, and just fix/add/remove what the user specifically asked for now.
        CRITICAL: The resulting updated resume MUST STILL strictly fit on ONE page. Be extremely brief and concise if you are adding new items, and feel free to slightly truncate older descriptions if necessary to maintain the one-page constraint.
        ======================================================================
        `;
      } else {
        prefInstructions += `
        ======================================================================
        >>> CRITICAL USER REGENERATION INSTRUCTIONS (HIGH PRIORITY) <<<
        "${docPrefs.regenerationPrompt}"

        The user was NOT satisfied with the previous generation. You MUST drastically rewrite, reorganize, and adjust the content to explicitly satisfy the prompt above. DO NOT just copy-paste from the original context, and do NOT ignore this prompt. This is the MOST important instruction.
        ======================================================================
        `;
      }
    }
  }

  const prompt = `
  You are an expert resume writer, recruiter, and career coach. Your task is to generate a highly tailored, ATS-friendly resume based on the user's provided profile context and the target job description.
  You MUST speak from the user's POV. Your goal is to guarantee the user gets the job.

  Target Job Description / Custom Instructions:
  ${jobDescription}

  ${prefInstructions}

  User Profile Context:
  ${profileContext}

  Please generate a polished, professional resume structured EXACTLY according to the following JSON schema. Do not output anything other than valid JSON.

  CRITICAL INSTRUCTIONS:
  1. The generated resume MUST fit neatly on EXACTLY ONE PAGE. Do not overflow.
  2. You must curate and order the items carefully: select the most relevant experiences, projects, and skills for the job description. Prioritize and reorder bullets and sections to match the job listing's emphasis.
  3. ABSOLUTELY DO NOT simply copy-paste from the profile context. You MUST completely rewrite, reframe, and elevate every bullet point to directly speak to the job description and the user's regeneration prompt. Synthesize points where necessary so it reads as a highly professional targeted document. Ensure the phrasing uses strong action verbs, quantifiable metrics, and directly mirrors the target terminology.
  4. Tailor the wording heavily to mirror the job description's terminology, but MAINTAIN INTEGRITY (do not completely fabricate non-existent roles or degrees).
  5. Make sure the content is concise enough to fit on a single page. Try to keep descriptions to 2-3 bullets maximum for your most relevant experiences, and fewer for older ones. Filter out older or less relevant experience if necessary to stay closely on one page.
  6. The resume MUST sound like it represents the user perfectly and guarantees them the job. You are generating a final polished document so it should know what it is writing.
  7. When specifying technologies for projects, output them purely as a comma-separated array of strings. Do not precede them with "Technologies:".


  {
    "personalInfo": {
      "name": "string",
      "email": "string",
      "phone": "string",
      "location": "string",
      "linkedin": "string",
      "github": "string",
      "leetcode": "string",
      "codeforces": "string",
      "website": "string"
    },
    "education": [
      {
        "institution": "string",
        "degree": "string",
        "startDate": "string",
        "endDate": "string",
        "details": "string"
      }
    ],
    "experience": [
      {
        "company": "string",
        "role": "string",
        "startDate": "string",
        "endDate": "string",
        "description": ["bullet point 1", "bullet point 2"]
      }
    ],
    "projects": [
      {
        "name": "string",
        "link": "string (empty if none)",
        "description": "string",
        "technologies": ["string", "string"]
      }
    ],
    "skills": [
      { "category": "Programming", "value": "string" },
      { "category": "Web", "value": "string" },
      { "category": "Databases", "value": "string" },
      { "category": "Tools", "value": "string" }
    ],
    "certifications": [
      {
        "name": "string",
        "issuer": "string",
        "link": "string"
      }
    ],
    "awards": ["award string 1", "award string 2"],
    "coverLetter": "string (empty unless document type includes Cover Letter)"
  }

  IMPORTANT: Extract and map the user's data into these fields. For 'skills', try to map their skills into categories like Programming, Web, Databases, Tools, etc. For experience descriptions, enhance their bullet points to emphasize impact related to the job description if possible. Extract applicable content from 'miscellaneous' into 'awards' and 'certifications'.
  `;

  const resume = await generateStructured({
    task: 'tailor',
    system: 'You are an expert technical resume writer. Output only strict JSON.',
    prompt,
    schema: tailoredResumeSchema,
    temperature: 0.3,
    signal,
  });

  return JSON.stringify(tailoredResumeToJSON(resume));
}

export async function rewriteBullet(text: string, context: { role: string; company: string }, signal?: AbortSignal): Promise<string[]> {
  const hasMetric = /\d/.test(text);
  const prompt = `Rewrite this resume bullet in exactly 3 different ways.

Role: ${context.role || 'unknown'}
Company: ${context.company || 'unknown'}
Bullet: """${text}"""

Rules for every variant:
- Start with a strong past-tense action verb (Led, Built, Cut, Shipped...).
- Keep every fact from the original; do not invent tools, numbers or outcomes.
${hasMetric ? '- Keep the existing numbers.' : '- The bullet has no metric: add the placeholder "[X]" where a number belongs (e.g. "by [X]%").'}
- No first person (I, me, my, we, our), no buzzwords, one sentence, under 30 words.

Return JSON: { "variants": ["...", "...", "..."] }`;

  const { variants } = await generateStructured({
    task: 'rewrite',
    system: 'You are an expert resume editor. Output only strict JSON.',
    prompt,
    schema: bulletVariantsSchema,
    temperature: 0.7,
    signal,
  });
  return variants.map((v) => v.trim()).filter(Boolean).slice(0, 3);
}

export async function chatWithCoach(messages: ChatMessage[], profileContext: string, signal?: AbortSignal): Promise<string> {
  const systemInstruction = `You are an expert career coach, recruiter, and interview prep assistant.
You are helping the user prepare for job interviews based on their resume/profile context.
Be highly human, empathetic, concise, and provide the most effective "human-sounding" answers.
You must speak from the user's side and make use of the deep context you have of them. Answer from their POV when appropriate, instead of giving a generic answer.
Understand their profile intimately and tailor every response to give them a leg up and guarantee them success.

User Profile Context:
${profileContext}
`;

  const chatMessages = messages
    .filter((m): m is ChatMessage & { role: 'user' | 'assistant' } => m.role !== 'system')
    .map((m) => ({ role: m.role, content: m.content }));

  return runTask('chat', async ({ provider, model, apiKey, keyId, baseURL, temperature, maxTokens, budget }) => {
    const result = await generateText({
      model: getModel(provider, model, apiKey, baseURL),
      instructions: systemInstruction,
      messages: chatMessages,
      temperature: temperature ?? 0.7,
      maxOutputTokens: maxTokens,
      abortSignal: signal,
    });
    recordUsage(provider, model, result.totalUsage);
    recordKeyUsage(keyId, result.totalUsage, budget);
    return result.text;
  });
}
