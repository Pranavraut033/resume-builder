import { describe, expect, it } from "vitest";

import { JobDetailsSchema } from "@/types/resume";

import {
  buildJobDetails,
  extractPostingMeta,
  guessTitleAndCompany,
} from "./manualJobDetails";

describe("manualJobDetails", () => {
  it("builds schema-valid details and keeps the text verbatim", () => {
    const details = buildJobDetails({
      title: " Backend Engineer ",
      company: "",
      description: "Line one\nLine two",
    });
    expect(JobDetailsSchema.parse(details).raw_description).toBe(
      "Line one\nLine two"
    );
    expect(details.job.job_title).toBe("Backend Engineer");
    expect(details.company.company_name).toBe("Unknown company");
  });

  it("guesses title from a short first line and company from at/bei", () => {
    expect(
      guessTitleAndCompany(
        "Frontend Developer (m/f/d)\n\nJoin us at Nordlicht Logistik in Berlin."
      )
    ).toEqual({
      title: "Frontend Developer (m/f/d)",
      company: "Nordlicht Logistik",
    });
    expect(
      guessTitleAndCompany("Wir suchen Verstärkung bei Elbwerk GmbH.").company
    ).toBe("Elbwerk GmbH");
    expect(
      guessTitleAndCompany("We are a fast growing company that builds things.")
    ).toEqual({ title: undefined, company: undefined });
  });

  it("reads title and company from page metadata", () => {
    expect(
      extractPostingMeta(
        `<script type="application/ld+json">{"@type":"JobPosting","title":"QA Engineer","hiringOrganization":{"name":"Tide &amp; Co"}}</script>`
      )
    ).toEqual({ title: "QA Engineer", company: "Tide & Co" });
    expect(
      extractPostingMeta(
        "<title>Elbwerk hiring Data Analyst in Hamburg | LinkedIn</title>"
      )
    ).toEqual({ company: "Elbwerk", title: "Data Analyst" });
    expect(
      extractPostingMeta(
        '<meta property="og:title" content="Designer at Tide">'
      )
    ).toEqual({ title: "Designer", company: "Tide" });
    expect(extractPostingMeta("<p>nothing</p>")).toEqual({});
  });

  it("stops the company name at the end of its sentence", () => {
    expect(
      guessTitleAndCompany(
        "Senior Backend Engineer at Elbwerk GmbH. We build logistics software."
      ).company
    ).toBe("Elbwerk GmbH");
  });
});
