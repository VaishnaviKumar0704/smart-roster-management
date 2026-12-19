import { describe, expect, it } from "vitest";
import { diffIssues } from "./issue-diff";
import type { ValidationIssue } from "./validator";

const issue = (code: string, date = "2027-01-01"): ValidationIssue => ({ severity: "MANDATORY", code, date, employeeId: "e1", message: code });
describe("diffIssues", () => {
  it("returns created issues", () => expect(diffIssues([], [issue("NEW")]).createdIssues.map((item) => item.code)).toEqual(["NEW"]));
  it("returns resolved issues", () => expect(diffIssues([issue("OLD")], []).resolvedIssues.map((item) => item.code)).toEqual(["OLD"]));
  it("ignores unchanged issues", () => expect(diffIssues([issue("SAME")], [issue("SAME")])).toEqual({ createdIssues: [], resolvedIssues: [] }));
});
