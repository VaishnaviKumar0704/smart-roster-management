# Seed data assumptions

This seed is fictional planning data for a sample Indian D2C support operation. Names, brands, emails, leave requests, and company policies are invented. Emails use `example.com` and are not intended to identify real people.

## Headcount and brand coverage

- The organization has 32 active employees split evenly across four pods of eight. Each pod lead is the first listed employee in that pod and is also a member of it.
- There are 24 brands: 19 single-resource brands and five multi-resource brands. Each single-resource brand has one employee covering every process on that brand.
- The five multi-resource brands have core teams of 3, 3, 3, 2, and 2 employees. Two employees from the single-resource group also cover work on a second brand. Those two supplemental cross-brand assignments increase the total participating employee count on two multi-resource brands by one each. This lets all 32 employees have work while retaining the requested core team sizes and overlap cases.
- Every employee and every process has at least one assignment. At least two processes have employees sharing the same process; process assignments do not imply that every assignee works every shift.
- Weekly off preferences are optional and are supplied for a representative subset of employees. The seed does not generate a roster from those preferences.

## Processes and operating rules

- Process names are limited to CS, ACC, NDR, and Retention. Single-resource brands have one to three processes.
- Operating rules are illustrative and deliberately mixed among `ALL_365`, `DAILY_EXCEPT_HOLIDAYS`, and `MON_SAT_EXCEPT_HOLIDAYS`. Rules can differ within a brand; for example, Aamrit Pantry CS runs under `ALL_365` while its ACC process follows `MON_SAT_EXCEPT_HOLIDAYS`.
- The Raahi Footwear CS process requires two staff per day and has two assigned employees.
- Sundara Skin CS has a JSON date override requiring two staff on March 20 and 21, 2027, as an example sale-weekend exception. The app's scheduling logic must interpret the `dates` object in `minStaffOverrides`.

## Holidays and leave

- The six holidays for January through March 2027 are an assumed company calendar, not a universal India holiday policy: New Year's Day (Jan 1), Makar Sankranti / Pongal (Jan 14), Republic Day (Jan 26), Company Foundation Day (Feb 19), Maha Shivaratri (Mar 6), and Holi (Mar 22). Company observance varies by location and employer; confirm this calendar before operational use.
- The leave set contains eight approved planned leaves, three approved comp-offs, and two pending planned leaves, all in January 2027 and spread across different employees.
- No `RosterEntry` rows are created. Running the seed clears any existing roster entries before rebuilding the reference and leave data; the roster generator owns roster creation.

## Re-running the seed

The script deletes the existing roster entries, assignments, leaves, processes, brands, holidays, employees, and pods in foreign-key-safe order, then recreates the dataset in a transaction. It is intended for a development or otherwise disposable database because running it replaces all data in these tables.
