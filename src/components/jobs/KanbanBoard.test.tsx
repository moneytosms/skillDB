import "fake-indexeddb/auto";
import { cleanup, render, screen } from "@testing-library/react";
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
import type { Job } from "../../lib/jobs/types";
import { KanbanBoard, resolveDrop, type DropInput } from "./KanbanBoard";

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

const base: DropInput = {
  canceled: false,
  id: "a",
  initialStage: "applied",
  initialIndex: 1,
  sourceStage: "applied",
  sourceIndex: 1,
};

describe("resolveDrop", () => {
  it("returns null when the drag was canceled", () => {
    expect(resolveDrop({ ...base, canceled: true, sourceIndex: 0 })).toBeNull();
  });

  it("returns null for a no-op drop in the same place", () => {
    expect(resolveDrop(base)).toBeNull();
  });

  it("reorders within a column with the new index", () => {
    expect(resolveDrop({ ...base, sourceIndex: 0 })).toEqual({
      id: "a",
      stage: "applied",
      index: 0,
    });
  });

  it("moves across columns to the dropped index", () => {
    expect(
      resolveDrop({ ...base, sourceStage: "interview", sourceIndex: 2 }),
    ).toEqual({ id: "a", stage: "interview", index: 2 });
  });

  it("moves to an empty column at the end (no index)", () => {
    expect(
      resolveDrop({ ...base, sourceStage: "applied", targetStage: "offer" }),
    ).toEqual({ id: "a", stage: "offer", index: undefined });
  });
});

const job = (over: Partial<Job>): Job => ({
  id: "j1",
  company: "Acme",
  role: "Engineer",
  stage: "applied",
  tags: [],
  notes: "",
  order: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...over,
});

describe("KanbanBoard", () => {
  it("renders columns, cards, empty columns and the keyboard hint", () => {
    render(<KanbanBoard jobs={[job({})]} onOpen={() => {}} />);
    expect(
      screen.getAllByText("Space to pick up, arrows to move").length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Applied" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open Acme" })).toBeTruthy();
    expect(screen.getAllByText("No jobs").length).toBeGreaterThan(0);
  });

  it("shows a Stale badge for an old active job only", () => {
    const old = new Date(Date.now() - 30 * 86_400_000).toISOString();
    render(
      <KanbanBoard
        jobs={[
          job({ id: "old", company: "Old Co", updatedAt: old }),
          job({ id: "fresh", company: "Fresh Co" }),
          job({
            id: "done",
            company: "Done Co",
            stage: "rejected",
            updatedAt: old,
          }),
        ]}
        onOpen={() => {}}
      />,
    );
    expect(screen.getAllByText("Stale")).toHaveLength(1);
  });
});
