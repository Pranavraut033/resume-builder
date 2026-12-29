import { describe, expect, it } from "vitest";

import { profileFromText } from "./profileFromText";

const TEXT = `Robin Falk
Frontend Developer
robin@mail.example.com | +49 341 5550199 | Leipzig | linkedin.com/in/robinfalk
I like calendars that everybody can use, and I have built three of them so far for clinics.
Work Experience:
Blauhafen Software GmbH, since 2021
• Built the booking calendar
EDUCATION
B.Sc. Media Informatics, HTWK Leipzig
Skills
React, TypeScript; CSS
Sprachen
German, English
References
On request`;

describe("profileFromText", () => {
  it("sorts the lines under the headings it knows", () => {
    const profile = profileFromText(TEXT);
    expect(profile.header).toMatchObject({
      name: "Robin Falk",
      headline: "Frontend Developer",
      email: "robin@mail.example.com",
      phone: "+49 341 5550199",
      location: "Leipzig",
      linkedin: "linkedin.com/in/robinfalk",
    });
    expect(profile.summary).toContain("calendars that everybody");
    expect(profile.experience?.[0].achievements).toEqual([
      "Blauhafen Software GmbH, since 2021",
      "Built the booking calendar",
    ]);
    expect(profile.education?.[0].institution).toContain("HTWK");
    expect(profile.skills?.map((s) => s.name)).toEqual([
      "React",
      "TypeScript",
      "CSS",
    ]);
  });

  it("loses no words, even under headings it doesn't know", () => {
    const kept = JSON.stringify(profileFromText(TEXT));
    for (const word of ["References", "On request", "German", "2021"])
      expect(kept).toContain(word);
    const plain =
      "Just some text without any heading at all, line one.\nLine two.";
    expect(profileFromText(plain).summary).toContain("Line two.");
    expect(profileFromText(plain).header?.headline).toContain("line one.");
  });
});
