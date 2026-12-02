import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jobsToCsv, JOB_COLUMNS } from "../../lib/jobs/csv";
import type { Job } from "../../lib/jobs/types";
import { JobsTable } from "./JobsTable";

const job = (i: number, over: Partial<Job> = {}): Job => ({
  id: `j${i}`,
  company: `Co ${String(i).padStart(3, "0")}`,
  role: "Engineer",
  stage: "applied",
  order: i,
  tags: [],
  notes: "",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: `2026-02-${String((i % 27) + 1).padStart(2, "0")}T00:00:00.000Z`,
  ...over,
});

const bodyRows = (container: HTMLElement) =>
  container.querySelectorAll("tbody tr[tabindex]");
const headerButton = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name}`) });

beforeEach(() => {
  // jsdom has no layout: the virtualizer reads clientHeight of the scroll container.
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(560);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("JobsTable", () => {
  it("renders only a window of 500 jobs", () => {
    const jobs = Array.from({ length: 500 }, (_, i) => job(i));
    const { container } = render(<JobsTable jobs={jobs} onOpen={() => {}} />);
    const n = bodyRows(container).length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(60);
  });

  it("sorts by a column on click, ascending then descending", async () => {
    const user = userEvent.setup();
    const jobs = [job(2), job(0), job(1)];
    const { container } = render(<JobsTable jobs={jobs} onOpen={() => {}} />);
    const th = () => headerButton("Company").closest("th")!;

    await user.click(headerButton("Company"));
    expect(th().getAttribute("aria-sort")).toBe("ascending");
    expect(bodyRows(container)[0].textContent).toContain("Co 000");

    await user.click(headerButton("Company"));
    expect(th().getAttribute("aria-sort")).toBe("descending");
    expect(bodyRows(container)[0].textContent).toContain("Co 002");
  });

  it("filters rows by the text box across visible fields", async () => {
    const user = userEvent.setup();
    const jobs = [
      job(0, { role: "Designer" }),
      job(1, { tags: ["rust"] }),
      job(2),
    ];
    const { container } = render(<JobsTable jobs={jobs} onOpen={() => {}} />);
    await user.type(
      screen.getByRole("textbox", { name: "Filter jobs" }),
      "rust",
    );
    expect(bodyRows(container)).toHaveLength(1);
    expect(bodyRows(container)[0].textContent).toContain("Co 001");
  });

  it("filters by stage", async () => {
    const user = userEvent.setup();
    const jobs = [job(0, { stage: "applied" }), job(1, { stage: "interview" })];
    const { container } = render(<JobsTable jobs={jobs} onOpen={() => {}} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Filter by stage" }),
      "interview",
    );
    expect(bodyRows(container)).toHaveLength(1);
    expect(bodyRows(container)[0].textContent).toContain("Co 001");
  });

  it("groups by stage with counts and collapses a group", async () => {
    const user = userEvent.setup();
    const jobs = [job(0), job(1), job(2, { stage: "interview" })];
    const { container } = render(<JobsTable jobs={jobs} onOpen={() => {}} />);
    await user.click(screen.getByRole("checkbox", { name: "Group by stage" }));

    const applied = screen.getByRole("button", { name: "Applied (2)" });
    expect(screen.getByRole("button", { name: "Interview (1)" })).toBeTruthy();
    expect(bodyRows(container)).toHaveLength(3);

    await user.click(applied);
    expect(applied.getAttribute("aria-expanded")).toBe("false");
    expect(bodyRows(container)).toHaveLength(1);
  });

  it("opens a job on click and on Enter", () => {
    const onOpen = vi.fn();
    const { container } = render(
      <JobsTable jobs={[job(0), job(1)]} onOpen={onOpen} />,
    );
    const [first, second] = Array.from(bodyRows(container)) as HTMLElement[];
    fireEvent.click(first);
    expect(onOpen).toHaveBeenLastCalledWith("j0");
    second.focus();
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(second, { key: "Enter" });
    expect(onOpen).toHaveBeenLastCalledWith("j1");
  });

  it("hides a column from the column picker", async () => {
    const user = userEvent.setup();
    render(
      <JobsTable jobs={[job(0, { location: "Berlin" })]} onOpen={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /^Location/ })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("checkbox", { name: "Location" }));
    expect(screen.queryByRole("button", { name: /^Location/ })).toBeNull();
  });

  it("closes the column picker on Escape", async () => {
    const user = userEvent.setup();
    render(<JobsTable jobs={[job(0)]} onOpen={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Columns" }));
    expect(screen.getByRole("group", { name: "Visible columns" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Visible columns" })).toBeNull();
  });

  it("exports the filtered, sorted rows and visible columns only as CSV", async () => {
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob) => {
      blobs.push(b);
      return "blob:test";
    });
    URL.revokeObjectURL = vi.fn();
    const clicks: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this.download);
    });

    const jobs = [
      job(1, { location: "Paris" }),
      job(3, { location: "Paris" }),
      job(2, { location: "Oslo" }),
    ];
    render(<JobsTable jobs={jobs} onOpen={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("checkbox", { name: "Location" }));
    await user.type(
      screen.getByRole("textbox", { name: "Filter jobs" }),
      "Paris",
    );
    await user.click(headerButton("Company"));
    await user.click(headerButton("Company"));

    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatch(/^skilldb-jobs-\d{4}-\d{2}-\d{2}\.csv$/);

    // Filtered to the two Paris jobs, sorted by company descending, Location column hidden.
    const visible = JOB_COLUMNS.filter((c) => c.id !== "location");
    const expected = jobsToCsv([jobs[1], jobs[0]], visible, () => "Applied");
    expect(await readBlob(blobs[0])).toBe(expected);
  });
});

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}
