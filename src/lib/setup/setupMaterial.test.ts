import { File as NodeFile } from "node:buffer";

import { describe, expect, it } from "vitest";

import { PLACEHOLDERS } from "@/mcp/redact";

import { readResumeFile } from "./readResumeFile";
import {
  doneStages,
  findContact,
  findFirstName,
  maskContact,
} from "./setupMaterial";

describe("contact details in resume text", () => {
  it.each([
    ["+49 30 5550142"],
    ["0176/12345678"],
    ["(030) 555 01 42"],
    ["555-123-4567"],
    ["(555) 123-4567"],
    ["(555)123-4567"],
    ["5551234567"],
    ["98765 43210"],
  ])("hides %s", (phone) => {
    const text = `Jo Doe\njo.doe@mail.example.com | ${phone}\nBerlin`;
    const masked = maskContact(text, PLACEHOLDERS);
    expect(masked).not.toContain("jo.doe");
    expect(masked).not.toContain(phone);
    expect(findContact(text)).toEqual({
      email: "jo.doe@mail.example.com",
      phone,
    });
  });

  it("hides numbers written with a PDF's special spaces and dashes", () => {
    for (const phone of [
      "555\u2013123\u20134567",
      "+49\u00a0341\u00a05550199",
    ]) {
      expect(maskContact(`Jo | ${phone} | Berlin`, PLACEHOLDERS)).toBe(
        "Jo | [phone hidden] | Berlin"
      );
    }
  });

  it("leaves dates and numbers of the career alone", () => {
    const text =
      "01.2019 - 03.2021 Dev\n04/2021 - 12/2023\n2015 - 2019\n2019-03 - 2021-04\nServed 1 200 000 users, saved 1.500.000 EUR, 10437 Berlin";
    expect(maskContact(text, PLACEHOLDERS)).toBe(text);
    expect(findContact(text)).toEqual({ email: null, phone: null });
  });
});

describe("doneStages", () => {
  const stages = (calls: string[], hasProfile = false) =>
    doneStages({ calls, hasProfile });

  it("follows the calls the assistant makes", () => {
    expect(stages([])).toBe(0);
    // A profile made by hand is not the assistant working.
    expect(stages([], true)).toBe(0);
    expect(stages(["get_setup"])).toBe(1);
    expect(stages(["get_setup", "create_profile"], true)).toBe(2);
    expect(stages(["get_setup", "submit:parse_job"], true)).toBe(3);
    // A refused submit doesn't count.
    expect(stages(["submit:parse_job failed"], true)).toBe(2);
  });
});

describe("findFirstName", () => {
  it.each([
    ["Robin Falk\nReact developer", "Robin"],
    ["ROBIN FALK\nBerlin", "Robin"],
    ["ANNE-MARIE O'NEIL", "Anne-Marie"],
    ["Lebenslauf\n\nDr. Jürgen von der Heide", "Jürgen"],
    ["Curriculum Vitae\nŁucja Nowak", "Łucja"],
    ["# Priya K. Nair", "Priya"],
    ["Senior Frontend Engineer\nJo Doe", "Jo"],
    ["jo.doe@mail.example.com\n+49 30 5550142", null],
    ["Experience\n2019 - 2021 Acme", null],
    ["J. Doe", null],
  ])("%j", (text, name) => expect(findFirstName(text)).toBe(name));
});

// jsdom's File has no text() / arrayBuffer().
const file = (body: string, name: string) =>
  new NodeFile([body], name) as unknown as File;

describe("readResumeFile", () => {
  it("reads text and refuses what it can't read", async () => {
    const body = "Jo Doe, developer. ".repeat(5);
    await expect(readResumeFile(file(body, "cv.txt"))).resolves.toContain(
      "Jo Doe"
    );
    await expect(readResumeFile(file(body, "cv.docx"))).rejects.toThrow(
      /Save it as a PDF/
    );
    await expect(readResumeFile(file("x", "cv.txt"))).rejects.toThrow(
      /almost empty/
    );
    await expect(readResumeFile(file("not a pdf", "cv.pdf"))).rejects.toThrow(
      /couldn't open/
    );
  });
});
