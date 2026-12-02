import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { db } from "../../lib/db";
import { createJob, listEvents } from "../../lib/jobs/jobs";
import { eventText, JobSheet } from "./JobSheet";

vi.mock("../../lib/coverLetter/render", () => ({
  coverLetterPdf: vi.fn(async () => new Uint8Array([1, 2, 3])),
}));

beforeAll(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

beforeEach(async () => {
  await db.jobs.clear();
  await db.jobEvents.clear();
});

afterEach(cleanup);

const label = (id: string) => id.toUpperCase();

describe("eventText", () => {
  it("names stage moves and manual entries", () => {
    expect(
      eventText(
        {
          id: "1",
          jobId: "j",
          at: "",
          type: "stage",
          from: "applied",
          to: "screen",
        },
        label,
      ),
    ).toBe("Moved APPLIED to SCREEN");
    expect(
      eventText(
        { id: "2", jobId: "j", at: "", type: "stage", to: "applied" },
        label,
      ),
    ).toBe("Added to APPLIED");
    expect(
      eventText(
        { id: "3", jobId: "j", at: "", type: "note", text: "Called back" },
        label,
      ),
    ).toBe("Called back");
    expect(
      eventText({ id: "4", jobId: "j", at: "", type: "offer" }, label),
    ).toBe("Offer");
  });
});

describe("JobSheet", () => {
  it("shows the job and adds a timeline note", async () => {
    const user = userEvent.setup();
    const job = await createJob({ company: "Acme", role: "Engineer" });
    render(<MemoryRouter><JobSheet jobId={job.id} onClose={() => {}} /></MemoryRouter>);
    expect(await screen.findByText("Acme")).toBeTruthy();
    await user.type(
      screen.getByRole("textbox", { name: "Add note" }),
      "Recruiter replied{Enter}",
    );
    await waitFor(async () => {
      const texts = (await listEvents(job.id)).map((e) => e.text);
      expect(texts).toContain("Recruiter replied");
    });
    expect(await screen.findByText("Recruiter replied")).toBeTruthy();
  });

  it("shows the JD analysis and a cover letter control when the job has a JD", async () => {
    const job = await createJob({
      company: "Acme",
      role: "Engineer",
      jd: "Senior engineer. 5+ years of TypeScript experience.",
    });
    render(<MemoryRouter><JobSheet jobId={job.id} onClose={() => {}} /></MemoryRouter>);
    expect(await screen.findByText("Senior")).toBeTruthy();
    expect(screen.getByText("5+ years asked")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create cover letter" })).toBeTruthy();
  });

  it("omits the JD analysis when the job has no JD", async () => {
    const job = await createJob({ company: "Acme", role: "Engineer" });
    render(<MemoryRouter><JobSheet jobId={job.id} onClose={() => {}} /></MemoryRouter>);
    expect(await screen.findByText("Acme")).toBeTruthy();
    expect(screen.queryByText("5+ years asked")).toBeNull();
    expect(screen.queryByText("Level not stated")).toBeNull();
    expect(screen.getByRole("button", { name: "Create cover letter" })).toBeTruthy();
  });

  it("renders nothing without a job", () => {
    const { container } = render(<MemoryRouter><JobSheet jobId={null} onClose={() => {}} /></MemoryRouter>);
    expect(container.innerHTML).toBe("");
  });
});
