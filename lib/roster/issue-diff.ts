import type { ValidationIssue } from "./validator";

const identity = (issue: ValidationIssue) => [issue.code, issue.processId ?? "", issue.date ?? "", issue.employeeId ?? ""].join("\u0000");

export function diffIssues(before: readonly ValidationIssue[], after: readonly ValidationIssue[]) {
  const beforeCounts = new Map<string, number>();
  const afterCounts = new Map<string, number>();
  for (const issue of before) beforeCounts.set(identity(issue), (beforeCounts.get(identity(issue)) ?? 0) + 1);
  for (const issue of after) afterCounts.set(identity(issue), (afterCounts.get(identity(issue)) ?? 0) + 1);
  const createdIssues: ValidationIssue[] = [];
  const resolvedIssues: ValidationIssue[] = [];
  const afterSeen = new Map<string, number>();
  for (const issue of after) {
    const key = identity(issue);
    const occurrence = (afterSeen.get(key) ?? 0) + 1;
    afterSeen.set(key, occurrence);
    if (occurrence > (beforeCounts.get(key) ?? 0)) createdIssues.push(issue);
  }
  const beforeSeen = new Map<string, number>();
  for (const issue of before) {
    const key = identity(issue);
    const occurrence = (beforeSeen.get(key) ?? 0) + 1;
    beforeSeen.set(key, occurrence);
    if (occurrence > (afterCounts.get(key) ?? 0)) resolvedIssues.push(issue);
  }
  return { createdIssues, resolvedIssues };
}
