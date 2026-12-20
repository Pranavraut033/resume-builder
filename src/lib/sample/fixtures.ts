/**
 * Sample data for the "Try a sample" first-run path. Everything here is
 * fictional: the person, the employers, the posting and the contact details.
 * Each export satisfies its real zod schema (see fixtures.test.ts).
 */

import type { DocumentAnalysisJSON } from "@/types/documentAnalysis";
import type { FitCheckJSON } from "@/types/fitCheck";
import type { JobDetailsJSON, ResumeJSON } from "@/types/resume";

export const SAMPLE_PROFILE_LABEL = "Sample (demo)";

const header: ResumeJSON["header"] = {
  name: "Katja Brennholz",
  headline: "Frontend Developer",
  email: "katja.brennholz@example.com",
  phone: "+49 30 5550142",
  location: "Berlin, Germany",
  linkedin: null,
  github: null,
  website: null,
  workAuthorization: "EU citizen, no visa required",
  nationality: "Polish (EU citizen)",
  dateOfBirth: null,
  photoDataUrl: null,
};

const education: ResumeJSON["education"] = [
  {
    institution: "Hochschule Elbland",
    degree: "B.Sc.",
    field: "Applied Computer Science",
    startDate: "2017-10",
    endDate: "2021-07",
    gpa: null,
    description: null,
  },
];

const languages: ResumeJSON["languages"] = [
  { name: "English", proficiency: "Fluent" },
  { name: "German", proficiency: "B1" },
  { name: "Polish", proficiency: "Native" },
];

export const SAMPLE_BASE_PROFILE: ResumeJSON = {
  header,
  summary:
    "Frontend developer with five years of experience building web applications for booking, mapping and internal tools. I like clear interfaces, tested code and teams that talk to each other.",
  experience: [
    {
      company: "Spreewerk Digital GmbH",
      role: "Frontend Developer",
      startDate: "2023-04",
      endDate: null,
      description: "Booking platform for regional tour operators.",
      achievements: [
        "Moved the booking frontend from a custom webpack setup to Next.js, which cut the median page load from 3.1 s to 1.4 s.",
        "Built and maintain the shared component library used by four product teams.",
        "Wrote most of the Playwright end-to-end suite, so releases no longer need a manual regression day.",
        "Brought the component library to WCAG 2.1 AA after an external accessibility audit.",
        "Mentored two junior developers and ran the weekly frontend guild meeting.",
        "Fixed legacy jQuery widgets and WordPress templates for the marketing site when needed.",
      ],
    },
    {
      company: "Kiezlabor UG",
      role: "Frontend Developer",
      startDate: "2021-09",
      endDate: "2023-03",
      description: "Small agency building web apps for local organisations.",
      achievements: [
        "Developed a map-based planning tool in React and Leaflet for a bike-courier cooperative.",
        "Delivered customer websites in PHP and WordPress for local shops and clubs.",
        "Set up GitHub Actions for linting and unit tests on every pull request.",
        "Talked to clients directly, wrote the tickets and estimated the work.",
      ],
    },
  ],
  projects: [
    {
      name: "Radwegmelder",
      description:
        "Open-source app where people report broken bike lanes in Berlin; reports show on a map and go to the district office by email.",
      technologies: ["React", "TypeScript", "Leaflet", "Node.js"],
      url: null,
      startDate: "2022-05",
      endDate: null,
    },
    {
      name: "Kitchen Timer Kit",
      description:
        "Small set of accessible, keyboard-friendly timer components published as an npm package.",
      technologies: ["TypeScript", "Storybook", "Vitest"],
      url: null,
      startDate: "2023-09",
      endDate: "2024-02",
    },
    {
      name: "Vereinskasse",
      description:
        "Membership and cash-book tool for a local sports club, built with PHP and MySQL.",
      technologies: ["PHP", "MySQL", "jQuery"],
      url: null,
      startDate: "2020-03",
      endDate: "2020-11",
    },
  ],
  skills: [
    { name: "PHP", category: null, tier: null },
    { name: "WordPress", category: null, tier: null },
    { name: "jQuery", category: null, tier: null },
    { name: "HTML", category: null, tier: null },
    { name: "CSS", category: null, tier: null },
    { name: "JavaScript", category: null, tier: null },
    { name: "React", category: null, tier: null },
    { name: "TypeScript", category: null, tier: null },
    { name: "Next.js", category: null, tier: null },
    { name: "Playwright", category: null, tier: null },
    { name: "Vitest", category: null, tier: null },
    { name: "GitHub Actions", category: null, tier: null },
    { name: "Storybook", category: null, tier: null },
    { name: "Git", category: null, tier: null },
  ],
  education,
  certifications: [],
  publications: [],
  languages,
  volunteer: [],
  awards: [],
  hobbies: [],
  sectionLayout: null,
};

export const SAMPLE_JOB_DESCRIPTION = `Nordlicht Logistik Software GmbH is looking for a Frontend Developer (m/f/d) to join our product team in Berlin-Kreuzberg.

You will build and maintain the web apps that dispatchers and warehouse staff use every day: route planning, live shipment tracking and a customer portal. You work in a cross-functional team with designers, backend engineers and product managers, and you own features from first sketch to release.

What you do
- Build React and TypeScript interfaces for dashboards, maps and data-heavy forms
- Turn Figma designs into accessible, responsive components
- Write unit and end-to-end tests and keep our CI pipeline green
- Review code and help us improve performance and accessibility

What you bring
- 3+ years of professional experience with React and TypeScript
- Experience with Next.js and REST or GraphQL APIs
- Good judgement about testing (Vitest or Jest, Playwright or Cypress)
- Fluent English; German at B1 level or better is a plus
- You enjoy working in an agile team

Nice to have: Storybook, design systems, GitHub Actions, Docker.

We offer 30 days of vacation, a hybrid model (three days in our Berlin office), EUR 1,500 per year for training, a Deutschlandticket subsidy and a salary of EUR 58,000 to 68,000 per year. Please apply with your CV and a short cover letter. Questions? Write to Imke Vogt at jobs@nordlicht-logistik.example.`;

export const SAMPLE_JOB_URL =
  "https://nordlicht-logistik.example/jobs/frontend";

export const SAMPLE_JOB_DETAILS: JobDetailsJSON = {
  job: {
    job_title: "Frontend Developer (m/f/d)",
    job_role_category: "Software Engineering",
    seniority_level: "Mid-level",
    employment_type: "Full-time",
    workplace_type: "Hybrid",
    reposted_status: false,
    application_volume_indicator: null,
  },
  company: {
    company_name: "Nordlicht Logistik Software GmbH",
    company_industry: "Logistics software",
    company_description:
      "Builds route planning, shipment tracking and customer portal software for logistics companies.",
    company_market_position: null,
    company_location_city: "Berlin",
    company_location_country: "Germany",
    office_location_details: "Berlin-Kreuzberg",
  },
  location: {
    city: "Berlin",
    state_or_region: "Berlin",
    country: "Germany",
    onsite_required: false,
  },
  responsibilities: {
    core_responsibilities: [
      "Build and maintain web apps for dispatchers, warehouse staff and customers",
      "Own features from first sketch to release",
    ],
    technical_responsibilities: [
      "Build React and TypeScript interfaces for dashboards, maps and data-heavy forms",
      "Write unit and end-to-end tests and keep CI green",
    ],
    collaboration_teams: ["Design", "Backend", "Product"],
    architecture_responsibilities: null,
    performance_and_quality_expectations: [
      "Improve performance and accessibility",
      "Review code",
    ],
  },
  requirements: {
    required_experience_years: 3,
    primary_technologies: ["React", "TypeScript", "Next.js"],
    programming_languages: ["TypeScript"],
    frameworks_libraries: ["React", "Next.js"],
    api_knowledge: ["REST", "GraphQL"],
    version_control_tools: null,
    ux_ui_knowledge: ["Figma", "Accessibility"],
    soft_skills: ["Teamwork", "Agile"],
    language_requirements: ["English (fluent)", "German B1 (plus)"],
  },
  nice_to_have: {
    ci_cd_experience: ["GitHub Actions"],
    testing_experience: ["Vitest", "Jest", "Playwright", "Cypress"],
    cloud_platforms: null,
    domain_interest: ["Logistics"],
  },
  tech_stack: {
    frontend_stack: ["React", "TypeScript", "Next.js", "Storybook"],
    backend_stack: null,
    database: null,
    cloud_stack: null,
    devops_tools: ["GitHub Actions", "Docker"],
  },
  benefits: {
    compensation_type: "EUR 58,000 to 68,000 per year",
    work_environment: "Hybrid, three days in the Berlin office",
    career_growth_opportunities: true,
    flexibility: ["Hybrid"],
    office_perks: ["Deutschlandticket subsidy"],
    team_culture: ["Agile, cross-functional team"],
    events_and_travel: null,
  },
  contact: {
    recruiter_name: "Imke Vogt",
    recruiter_role: null,
    contact_email: "jobs@nordlicht-logistik.example",
    contact_phone: null,
    contact_whatsapp_available: null,
  },
  raw_description: SAMPLE_JOB_DESCRIPTION,
};

/** Fits on one page: shorter summary, tightened bullets, two relevant projects, skills ordered by the posting. */
export const SAMPLE_TAILORED_RESUME: ResumeJSON = {
  header,
  summary:
    "Frontend developer with five years of React and TypeScript experience in Berlin. I build fast, accessible, well-tested interfaces for data-heavy products and work closely with design and backend.",
  experience: [
    {
      company: "Spreewerk Digital GmbH",
      role: "Frontend Developer",
      startDate: "2023-04",
      endDate: null,
      description: "Booking platform for regional tour operators.",
      achievements: [
        "Moved the booking frontend to Next.js; median page load fell from 3.1 s to 1.4 s.",
        "Wrote most of the Playwright suite, ending the manual regression day before releases.",
        "Maintain the component library used by four teams; brought it to WCAG 2.1 AA.",
        "Mentor two junior developers and run the weekly frontend guild.",
      ],
    },
    {
      company: "Kiezlabor UG",
      role: "Frontend Developer",
      startDate: "2021-09",
      endDate: "2023-03",
      description: "Small agency building web apps for local organisations.",
      achievements: [
        "Built a map-based planning tool in React and Leaflet for a bike-courier cooperative.",
        "Set up GitHub Actions for linting and unit tests on every pull request.",
      ],
    },
  ],
  projects: [
    {
      name: "Radwegmelder",
      description:
        "Open-source app for reporting broken bike lanes in Berlin on a map.",
      technologies: ["React", "TypeScript", "Leaflet"],
      url: null,
      startDate: "2022-05",
      endDate: null,
    },
    {
      name: "Kitchen Timer Kit",
      description:
        "Accessible, keyboard-friendly timer components, published on npm.",
      technologies: ["TypeScript", "Storybook", "Vitest"],
      url: null,
      startDate: "2023-09",
      endDate: "2024-02",
    },
  ],
  skills: [
    { name: "React", category: "Frontend", tier: "primary" },
    { name: "TypeScript", category: "Frontend", tier: "primary" },
    { name: "Next.js", category: "Frontend", tier: "primary" },
    { name: "Storybook", category: "Frontend", tier: "secondary" },
    { name: "Playwright", category: "Testing", tier: "primary" },
    { name: "Vitest", category: "Testing", tier: "primary" },
    { name: "GitHub Actions", category: "Tooling", tier: "secondary" },
    { name: "Git", category: "Tooling", tier: "secondary" },
  ],
  education,
  certifications: [],
  publications: [],
  languages,
  volunteer: [],
  awards: [],
  hobbies: [],
  sectionLayout: null,
};

export const SAMPLE_COVER_LETTER = `<p>Dear Ms. Vogt,</p>
<p>I am applying for the Frontend Developer position at Nordlicht Logistik Software. I have spent five years building React and TypeScript products in Berlin, and dispatcher dashboards with a live tracking map are the kind of data-heavy interface I enjoy most.</p>
<p>At Spreewerk Digital I work on the frontend of a booking platform. I moved it to Next.js, which cut the median page load from 3.1 to 1.4 seconds, and I wrote most of its Playwright suite, so releases no longer need a manual regression day. Before that, at Kiezlabor, I built a map-based planning tool for a bike-courier cooperative, which is close to your route planning work.</p>
<p>I use German and English every day. My German is at B1 level and I am taking a weekly course; I can follow stand-ups and planning in German, and I write documentation and review code in English. I like working with designers early, and I care about accessibility: I brought our component library to WCAG 2.1 AA.</p>
<p>Three office days in Berlin suit me well, as I live in Friedrichshain. I would be glad to walk you through my work in a call.</p>
<p>Kind regards,<br>Katja Brennholz</p>`;

/** `original` is a verbatim substring of the leaf at `path` in SAMPLE_TAILORED_RESUME (checked in the test). */
export const SAMPLE_DEEP_ANALYSIS: DocumentAnalysisJSON = {
  v: 2,
  findings: [
    {
      path: "/experience/0/achievements/2",
      original: "Maintain the component library used by four teams",
      suggestion:
        "Maintain the design-system component library used by four teams",
      kind: "keyword",
      severity: "suggestion",
      why: "The posting lists design systems as a plus; this line is where that experience shows.",
      source: "llm",
    },
    {
      path: "/summary",
      original: "work closely with design and backend",
      suggestion: "work in cross-functional teams with design and backend",
      kind: "keyword",
      severity: "suggestion",
      why: "The posting describes a cross-functional team; using its wording helps a keyword scan.",
      source: "llm",
    },
  ],
  summary:
    "The resume matches the posting well. Two small wording changes would mirror its language more closely.",
};

export const SAMPLE_FIT_CHECK: FitCheckJSON = {
  v: 3,
  fit_level: "strong",
  first_impression:
    "Five years of React and TypeScript at two employers sit right at the top of page one, which is exactly what this ad leads with. I see Next.js and a Playwright suite in the bullets, and German B1 is listed. Docker from the nice-to-have list is not there, but that would not stop me. I would keep reading and put this on the shortlist.",
};
