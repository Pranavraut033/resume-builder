// Copied by hand from src/lib/sample/fixtures.ts in the app (SAMPLE_JOB_DESCRIPTION,
// SAMPLE_BASE_PROFILE, SAMPLE_TAILORED_RESUME, SAMPLE_COVER_LETTER). The landing
// project builds on its own and must not import from the app, so when the fixtures
// change, update the strings below to match. Everything here is fictional.

export const demoJob = {
  title: "Frontend Developer (m/f/d)",
  company: "Nordlicht Logistik Software GmbH",
  location: "Berlin-Kreuzberg",
  // Verbatim lines from the posting: the intro sentence, then three of
  // "What you do" and two of "What you bring".
  excerpt: [
    "Nordlicht Logistik Software GmbH is looking for a Frontend Developer (m/f/d) to join our product team in Berlin-Kreuzberg.",
    "Build React and TypeScript interfaces for dashboards, maps and data-heavy forms",
    "Turn Figma designs into accessible, responsive components",
    "Write unit and end-to-end tests and keep our CI pipeline green",
    "3+ years of professional experience with React and TypeScript",
    "Experience with Next.js and REST or GraphQL APIs",
  ],
};

export interface Segment {
  text: string;
  changed?: boolean;
}

// Summary: SAMPLE_BASE_PROFILE.summary vs SAMPLE_TAILORED_RESUME.summary.
export const demoSummary = {
  base: [
    { text: "Frontend developer with five years of " },
    {
      text: "experience building web applications for booking, mapping and internal tools",
    },
    { text: ". " },
    {
      text: "I like clear interfaces, tested code and teams that talk to each other",
    },
    { text: "." },
  ] as Segment[],
  tailored: [
    { text: "Frontend developer with five years of " },
    { text: "React and TypeScript experience in Berlin", changed: true },
    { text: ". " },
    {
      text: "I build fast, accessible, well-tested interfaces for data-heavy products and work closely with design and backend",
      changed: true,
    },
    { text: "." },
  ] as Segment[],
};

// Spreewerk Digital GmbH, Frontend Developer: experience[0].achievements.
export const demoBullets = {
  company: "Spreewerk Digital GmbH",
  role: "Frontend Developer",
  base: [
    "Moved the booking frontend from a custom webpack setup to Next.js, which cut the median page load from 3.1 s to 1.4 s.",
    "Built and maintain the shared component library used by four product teams.",
    "Wrote most of the Playwright end-to-end suite, so releases no longer need a manual regression day.",
    "Brought the component library to WCAG 2.1 AA after an external accessibility audit.",
    "Mentored two junior developers and ran the weekly frontend guild meeting.",
    "Fixed legacy jQuery widgets and WordPress templates for the marketing site when needed.",
  ],
  tailored: [
    "Moved the booking frontend to Next.js; median page load fell from 3.1 s to 1.4 s.",
    "Wrote most of the Playwright suite, ending the manual regression day before releases.",
    "Maintain the component library used by four teams; brought it to WCAG 2.1 AA.",
    "Mentor two junior developers and run the weekly frontend guild.",
  ],
};

// projects: SAMPLE_BASE_PROFILE has three, SAMPLE_TAILORED_RESUME keeps two.
export const demoProjects = {
  base: [
    {
      name: "Radwegmelder",
      description:
        "Open-source app where people report broken bike lanes in Berlin; reports show on a map and go to the district office by email.",
    },
    {
      name: "Kitchen Timer Kit",
      description:
        "Small set of accessible, keyboard-friendly timer components published as an npm package.",
    },
    {
      name: "Vereinskasse",
      description:
        "Membership and cash-book tool for a local sports club, built with PHP and MySQL.",
    },
  ],
  tailored: [
    {
      name: "Radwegmelder",
      description:
        "Open-source app for reporting broken bike lanes in Berlin on a map.",
    },
    {
      name: "Kitchen Timer Kit",
      description:
        "Accessible, keyboard-friendly timer components, published on npm.",
    },
  ],
};

// SAMPLE_COVER_LETTER: the salutation and the first body paragraph, as plain text.
export const demoCoverLetter = {
  salutation: "Dear Ms. Vogt,",
  firstParagraph:
    "I am applying for the Frontend Developer position at Nordlicht Logistik Software. I have spent five years building React and TypeScript products in Berlin, and dispatcher dashboards with a live tracking map are the kind of data-heavy interface I enjoy most.",
};

export const demoPerson = "Katja Brennholz";

// SAMPLE_FIT_CHECK: fit_level, and sentences 2 and 3 of first_impression, verbatim.
export const demoReview = {
  verdict: "Strong fit",
  quote:
    "I see Next.js and a Playwright suite in the bullets, and German B1 is listed. Docker from the nice-to-have list is not there, but that would not stop me.",
};
