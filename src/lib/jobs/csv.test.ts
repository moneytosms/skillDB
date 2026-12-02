import { describe, expect, it } from "vitest";
import {
  csvCell,
  formatSalary,
  JOB_COLUMNS,
  jobsToCsv,
  type JobColumn,
} from "./csv";
import type { Job } from "./types";

const job = (over: Partial<Job> = {}): Job => ({
  id: "j1",
  company: "Acme",
  role: "Engineer",
  stage: "applied",
  order: 0,
  tags: [],
  notes: "",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-02-03T10:00:00.000Z",
  ...over,
});

const label = (id: string) => (id === "applied" ? "Applied" : id);
const col = (id: string): JobColumn => JOB_COLUMNS.find((c) => c.id === id)!;

describe("csvCell", () => {
  it("leaves plain text unquoted", () => {
    expect(csvCell("hello")).toBe("hello");
  });

  it("quotes fields with commas, quotes, CR or LF and doubles quotes", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(csvCell("a\rb")).toBe('"a\rb"');
  });

  it("prefixes formula-like values with a single quote", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+1 555")).toBe("'+1 555");
    expect(csvCell("-3")).toBe("'-3");
    expect(csvCell("@user")).toBe("'@user");
  });

  it("guards before quoting, so a formula with a comma is both guarded and quoted", () => {
    expect(csvCell("=A1,B1")).toBe(`"'=A1,B1"`);
  });

  it("does not guard a value that only contains a formula character mid-string", () => {
    expect(csvCell("a=b")).toBe("a=b");
  });
});

describe("formatSalary", () => {
  it("formats a range with currency", () => {
    expect(
      formatSalary(
        job({ salaryMin: 120000, salaryMax: 150000, currency: "USD" }),
      ),
    ).toBe("120k-150k USD");
  });

  it("formats one bound and no bound", () => {
    expect(formatSalary(job({ salaryMin: 120000 }))).toBe("120k+");
    expect(formatSalary(job({ salaryMax: 90000, currency: "EUR" }))).toBe(
      "90k EUR",
    );
    expect(formatSalary(job())).toBe("");
  });
});

describe("jobsToCsv", () => {
  it("writes a header of the visible labels and one CRLF row per job, in the given order", () => {
    const rows = [
      job({ company: "Zed", role: "Lead" }),
      job({ company: "Acme", stage: "applied" }),
    ];
    const csv = jobsToCsv(
      rows,
      [col("company"), col("role"), col("stage")],
      label,
    );
    expect(csv).toBe(
      "Company,Role,Stage\r\nZed,Lead,Applied\r\nAcme,Engineer,Applied\r\n",
    );
  });

  it("omits hidden columns and keeps the visible order", () => {
    const csv = jobsToCsv([job()], [col("updated"), col("company")], label);
    expect(csv).toBe("Updated,Company\r\n2026-02-03,Acme\r\n");
  });

  it("quotes and guards cell values", () => {
    const csv = jobsToCsv(
      [
        job({
          company: "Acme, Inc.",
          role: '=HYPERLINK("x")',
          tags: ["a", "b"],
        }),
      ],
      [col("company"), col("role"), col("tags")],
      label,
    );
    expect(csv).toBe(
      'Company,Role,Tags\r\n"Acme, Inc.","\'=HYPERLINK(""x"")","a, b"\r\n',
    );
  });

  it("writes only the header when there are no rows", () => {
    expect(jobsToCsv([], [col("company")], label)).toBe("Company\r\n");
  });

  it("uses the stage label function for the stage column", () => {
    const csv = jobsToCsv(
      [job({ stage: "custom" })],
      [col("stage")],
      () => "Custom label",
    );
    expect(csv).toBe("Stage\r\nCustom label\r\n");
  });
});
