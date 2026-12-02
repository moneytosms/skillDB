import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
import { listJobs } from "../../lib/jobs/jobs";
import { JobForm } from "./JobForm";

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

describe("JobForm", () => {
  it("requires company and role before saving", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<JobForm onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Add job" }));
    expect(
      await screen.findByText("Company and role are required."),
    ).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(await listJobs()).toHaveLength(0);
  });

  it("creates a job and closes", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<JobForm onClose={onClose} />);
    await user.type(screen.getByRole("textbox", { name: /Company/ }), "Acme");
    await user.type(screen.getByRole("textbox", { name: /Role/ }), "Engineer");
    await user.click(screen.getByRole("button", { name: "Add job" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const jobs = await listJobs();
    expect(jobs.map((j) => [j.company, j.role])).toEqual([
      ["Acme", "Engineer"],
    ]);
  });

  it("reports when the description has nothing to fill", async () => {
    const user = userEvent.setup();
    render(<JobForm onClose={() => {}} />);
    await user.type(
      screen.getByPlaceholderText("Paste the posting text here"),
      "We are hiring",
    );
    await user.click(
      screen.getByRole("button", { name: "Fill from description" }),
    );
    expect(
      await screen.findByText("Nothing new found. Fill the fields by hand."),
    ).toBeTruthy();
  });
});
