import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Employee, type Prisma } from "../app/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const podNames = ["Mumbai Marketplace", "Bengaluru Growth", "Delhi Customer Care", "Hyderabad Retention"];

const employeeNames = [
  "Aarav Mehta", "Ananya Iyer", "Rohan Kulkarni", "Sana Khan", "Ishita Rao", "Kabir Desai", "Meera Nair", "Vivaan Shah",
  "Aditya Menon", "Diya Chatterjee", "Arjun Bhat", "Kavya Reddy", "Reyansh Kapoor", "Nisha Pillai", "Dev Malhotra", "Tara Sethi",
  "Ishaan Bose", "Pooja Shetty", "Neel Joshi", "Aditi Verma", "Rahul Fernandes", "Simran Gill", "Karthik Srinivasan", "Mira Thomas",
  "Siddharth Jain", "Ritika Ghosh", "Farhan Ali", "Lavanya Krishnan", "Om Prakash", "Zoya Mirza", "Harsh Vardhan", "Sneha Patil",
];

const weeklyOffs: Array<string | null> = [
  "SUN", null, "SAT", null, "SUN", null, null, "MON",
  null, "SUN", null, "SAT", null, "SUN", null, null,
  "SAT", null, "SUN", null, "MON", null, "SUN", null,
  "SAT", null, "SUN", null, "SAT", null, "SUN", null,
];

const singleBrands = [
  { name: "Aamrit Pantry", processes: ["CS", "ACC", "NDR"] },
  { name: "Nivara Living", processes: ["CS", "Retention"] },
  { name: "Mitti & More", processes: ["CS", "ACC", "NDR"] },
  { name: "Saffron Street", processes: ["CS", "Retention"] },
  { name: "Indus Organics", processes: ["CS", "ACC", "NDR"] },
  { name: "Monsoon Loom", processes: ["CS", "ACC"] },
  { name: "Copper Kettle Co", processes: ["CS", "ACC", "Retention"] },
  { name: "Neem & Nila", processes: ["CS", "NDR"] },
  { name: "Little Banyan", processes: ["CS"] },
  { name: "Cedar & Clay", processes: ["CS", "ACC", "Retention"] },
  { name: "Chai Compass", processes: ["CS", "NDR"] },
  { name: "Sundara Skin", processes: ["CS", "ACC", "Retention"] },
  { name: "Kora Kitchen", processes: ["CS", "ACC"] },
  { name: "Riverstone Active", processes: ["CS", "Retention"] },
  { name: "Gulmohar Home", processes: ["CS", "ACC", "NDR"] },
  { name: "Pahadi Naturals", processes: ["CS", "NDR"] },
  { name: "Paper Boat Studio", processes: ["CS"] },
  { name: "Anokhi Accessories", processes: ["CS", "ACC"] },
  { name: "Blue Peepal Pets", processes: ["CS", "NDR", "Retention"] },
];

type ProcessDefinition = {
  name: string;
  operatingRule: "ALL_365" | "DAILY_EXCEPT_HOLIDAYS" | "MON_SAT_EXCEPT_HOLIDAYS";
  employeeIndexes: number[];
  minStaffPerDay?: number;
  minStaffOverrides?: Prisma.InputJsonValue;
};

type BrandDefinition = { name: string; processes: ProcessDefinition[] };

const ruleFor = (brandIndex: number, processIndex: number): ProcessDefinition["operatingRule"] => {
  const rules: ProcessDefinition["operatingRule"][] = [
    "ALL_365",
    "DAILY_EXCEPT_HOLIDAYS",
    "MON_SAT_EXCEPT_HOLIDAYS",
  ];
  return rules[(brandIndex + processIndex) % rules.length];
};

const brands: BrandDefinition[] = singleBrands.map((brand, brandIndex) => ({
  name: brand.name,
  processes: brand.processes.map((processName, processIndex) => ({
    name: processName,
    operatingRule: (brandIndex === 0 && processName === "CS"
        ? "ALL_365"
        : brandIndex === 0 && processName === "ACC"
          ? "MON_SAT_EXCEPT_HOLIDAYS"
          : ruleFor(brandIndex, processIndex)) as ProcessDefinition["operatingRule"],
    employeeIndexes: [brandIndex],
    ...(brand.name === "Sundara Skin" && processName === "CS"
      ? {
          minStaffOverrides: {
            dates: { "2027-03-20": 2, "2027-03-21": 2 },
          },
        }
      : {}),
  })),
}));

brands.push(
  {
    name: "Dhoop & Dew",
    processes: [
      { name: "CS", operatingRule: "ALL_365", employeeIndexes: [19, 20, 4] },
      { name: "ACC", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", employeeIndexes: [21] },
      { name: "NDR", operatingRule: "DAILY_EXCEPT_HOLIDAYS", employeeIndexes: [20] },
      { name: "Retention", operatingRule: "ALL_365", employeeIndexes: [4] },
    ],
  },
  {
    name: "Kesar & Co",
    processes: [
      { name: "CS", operatingRule: "ALL_365", employeeIndexes: [22] },
      { name: "ACC", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", employeeIndexes: [23, 12] },
      { name: "NDR", operatingRule: "DAILY_EXCEPT_HOLIDAYS", employeeIndexes: [24] },
      { name: "Retention", operatingRule: "ALL_365", employeeIndexes: [22] },
    ],
  },
  {
    name: "Indigo Millet",
    processes: [
      { name: "CS", operatingRule: "DAILY_EXCEPT_HOLIDAYS", employeeIndexes: [25] },
      { name: "ACC", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", employeeIndexes: [26] },
      { name: "NDR", operatingRule: "ALL_365", employeeIndexes: [27] },
      { name: "Retention", operatingRule: "ALL_365", employeeIndexes: [26, 27] },
    ],
  },
  {
    name: "Raahi Footwear",
    processes: [
      { name: "CS", operatingRule: "ALL_365", employeeIndexes: [28, 29], minStaffPerDay: 2 },
      { name: "ACC", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", employeeIndexes: [29] },
    ],
  },
  {
    name: "Mango Leaf Wellness",
    processes: [
      { name: "CS", operatingRule: "ALL_365", employeeIndexes: [30] },
      { name: "ACC", operatingRule: "MON_SAT_EXCEPT_HOLIDAYS", employeeIndexes: [31] },
      { name: "NDR", operatingRule: "DAILY_EXCEPT_HOLIDAYS", employeeIndexes: [31] },
    ],
  },
);

const date = (year: number, monthIndex: number, day: number) =>
  new Date(Date.UTC(year, monthIndex, day));

const holidays = [
  { date: date(2027, 0, 1), name: "New Year's Day" },
  { date: date(2027, 0, 14), name: "Makar Sankranti / Pongal" },
  { date: date(2027, 0, 26), name: "Republic Day" },
  { date: date(2027, 1, 19), name: "Company Foundation Day" },
  { date: date(2027, 2, 6), name: "Maha Shivaratri" },
  { date: date(2027, 2, 22), name: "Holi" },
];

const leaveEntries: Array<{
  employeeIndex: number;
  day: number;
  type: "PLANNED_LEAVE" | "COMP_OFF";
  status: "APPROVED" | "PENDING";
}> = [
  { employeeIndex: 0, day: 4, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 3, day: 6, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 6, day: 8, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 9, day: 11, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 12, day: 13, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 15, day: 18, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 18, day: 20, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 21, day: 25, type: "PLANNED_LEAVE", status: "APPROVED" },
  { employeeIndex: 2, day: 5, type: "COMP_OFF", status: "APPROVED" },
  { employeeIndex: 10, day: 12, type: "COMP_OFF", status: "APPROVED" },
  { employeeIndex: 27, day: 21, type: "COMP_OFF", status: "APPROVED" },
  { employeeIndex: 5, day: 15, type: "PLANNED_LEAVE", status: "PENDING" },
  { employeeIndex: 30, day: 27, type: "PLANNED_LEAVE", status: "PENDING" },
];

async function main() {
  const assignmentKeys = new Set<string>();

  await prisma.$transaction(
    async (tx) => {
      // Clear dependent rows first. RosterEntry is cleared but never seeded here.
      await tx.rosterEntry.deleteMany();
      await tx.assignment.deleteMany();
      await tx.leave.deleteMany();
      await tx.process.deleteMany();
      await tx.brand.deleteMany();
      await tx.holiday.deleteMany();
      await tx.employee.deleteMany();
      await tx.pod.deleteMany();

      const pods = await Promise.all(
        podNames.map((name) => tx.pod.create({ data: { name } })),
      );

      const employees: Employee[] = [];
      for (let index = 0; index < employeeNames.length; index += 1) {
        const employee = await tx.employee.create({
          data: {
            name: employeeNames[index],
            email: `${employeeNames[index].toLowerCase().replaceAll(" ", ".")}@example.com`,
            podId: pods[Math.floor(index / 8)].id,
            weeklyOffPreference: weeklyOffs[index],
          },
        });
        employees.push(employee);
      }

      for (let podIndex = 0; podIndex < pods.length; podIndex += 1) {
        await tx.pod.update({
          where: { id: pods[podIndex].id },
          data: { leadId: employees[podIndex * 8].id },
        });
      }

      for (const holiday of holidays) {
        await tx.holiday.create({ data: holiday });
      }

      for (const leave of leaveEntries) {
        await tx.leave.create({
          data: {
            employeeId: employees[leave.employeeIndex].id,
            date: date(2027, 0, leave.day),
            type: leave.type,
            status: leave.status,
          },
        });
      }

      for (let brandIndex = 0; brandIndex < brands.length; brandIndex += 1) {
        const definition = brands[brandIndex];
        const brand = await tx.brand.create({ data: { name: definition.name } });

        for (const processDefinition of definition.processes) {
          const process = await tx.process.create({
            data: {
              brandId: brand.id,
              name: processDefinition.name,
              operatingRule: processDefinition.operatingRule,
              minStaffPerDay: processDefinition.minStaffPerDay ?? 1,
              minStaffOverrides: processDefinition.minStaffOverrides,
            },
          });

          for (const employeeIndex of processDefinition.employeeIndexes) {
            const employeeId = employees[employeeIndex].id;
            const key = `${employeeId}:${process.id}`;
            if (assignmentKeys.has(key)) continue;

            await tx.assignment.create({ data: { employeeId, processId: process.id } });
            assignmentKeys.add(key);
          }
        }
      }
    },
    { timeout: 60_000 },
  );

  const processCount = brands.reduce((count, brand) => count + brand.processes.length, 0);
  console.info("Seed completed successfully:");
  console.info(`- Employees: ${employeeNames.length}`);
  console.info(`- Brands: ${brands.length}`);
  console.info(`- Processes: ${processCount}`);
  console.info(`- Assignments: ${assignmentKeys.size}`);
  console.info(`- Holidays: ${holidays.length}`);
  console.info(`- Leaves: ${leaveEntries.length}`);
  console.info("- Roster entries: 0");
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
