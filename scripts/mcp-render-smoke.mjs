// Loads the BUILT bundle (dist-mcp/render.js, from `npm run build:mcp`) and
// renders a resume in plain Node, the way `export_pdf` / `pageFit` do.
// Prints `RENDER_SMOKE_OK pages=<n>`; exits 1 on any failure.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const bullets = (n, prefix) =>
  Array.from({ length: n }, (_, i) =>
    i === 0
      ? `<p><strong>${prefix}</strong> rebuilt the ingestion pipeline handling <em>2.4M events/day</em>, cutting p95 latency from 820ms to 140ms.</p>`
      : `${prefix} item ${i + 1}: delivered a cross-team initiative with measurable impact on reliability, cost and developer experience across three product lines.`
  );

// Copy of tests/lib/pdf/parityFixture.ts's `fixture`.
const resume = {
  header: {
    name: "Alexandra Montgomery-Whitfield",
    headline: "Senior Software Engineer · Distributed Systems",
    email: "alexandra.montgomery@example.com",
    phone: "+49 151 2345 6789",
    location: "Berlin, Germany",
    linkedin:
      "https://www.linkedin.com/in/alexandra-montgomery-whitfield-1234567890",
    github: "https://github.com/alexandra-montgomery",
    website: "https://alexandra-montgomery-whitfield.dev",
    workAuthorization: null,
    nationality: null,
    dateOfBirth: null,
    photoDataUrl: null,
  },
  summary:
    "<p>Engineer with 9 years building <strong>high-throughput data platforms</strong> and developer tooling.</p><p>Known for turning ambiguous problems into shipped systems.</p>",
  experience: [
    {
      company: "Acme Corporation International GmbH",
      role: "Staff Software Engineer, Platform Infrastructure",
      startDate: "2022-01",
      endDate: null,
      description:
        "<p>Led a team of 8 engineers owning the event platform.</p>",
      achievements: bullets(5, "Acme"),
    },
    {
      company: "Globex",
      role: "Senior Engineer",
      startDate: "2019-03",
      endDate: "2021-12",
      description: "Owned billing services.",
      achievements: bullets(4, "Globex"),
    },
    {
      company: "Initech",
      role: "Software Engineer",
      startDate: "2016-06",
      endDate: "2019-02",
      description: "Built internal tools.",
      achievements: bullets(3, "Initech"),
    },
  ],
  projects: [
    {
      name: "Open-source distributed rate limiter with a very long descriptive project name",
      description: "A Redis-backed limiter used by 40+ companies.",
      technologies: ["Go", "Redis", "Kubernetes"],
      url: "https://github.com/alexandra-montgomery/very-long-repository-name-rate-limiter",
      startDate: "2023-01",
      endDate: null,
    },
  ],
  skills: [
    { name: "TypeScript", category: "Programming", tier: "primary" },
    { name: "Go", category: "Programming", tier: "primary" },
    { name: "Python", category: "Programming", tier: null },
    { name: "React", category: "Frameworks", tier: null },
    { name: "Kubernetes", category: "Infrastructure", tier: null },
    { name: "PostgreSQL", category: "Infrastructure", tier: null },
    { name: "Kafka", category: "Infrastructure", tier: null },
  ],
  education: [
    {
      institution: "Technische Universität München",
      degree: "M.Sc.",
      field: "Computer Science",
      startDate: "2014-09",
      endDate: "2016-05",
      gpa: "1.3",
      description: "Thesis on human override of AI decision systems.",
    },
    {
      institution: "State University",
      degree: "B.S.",
      field: "Computer Science",
      startDate: "2010-09",
      endDate: "2014-05",
      gpa: null,
      description: null,
    },
  ],
  certifications: [
    {
      name: "Certified Kubernetes Administrator",
      issuer: "CNCF",
      date: "2023-04",
      url: "https://cncf.io/cert/123",
    },
  ],
  publications: [
    {
      title: "Backpressure in Practice",
      authors: ["A. Montgomery", "B. Lee"],
      venue: "USENIX ;login:",
      date: "2022-06",
      url: "https://usenix.org/x",
      doi: null,
    },
  ],
  languages: [
    { name: "English", proficiency: "Native" },
    { name: "German", proficiency: "C1" },
    { name: "French", proficiency: "" },
  ],
  volunteer: [
    {
      organization: "Code for Good",
      role: "Mentor",
      startDate: "2021-01",
      endDate: null,
      description: "Mentored bootcamp graduates.",
    },
  ],
  awards: [
    {
      title: "Engineering Excellence Award",
      issuer: "Acme",
      date: "2023-12",
      description: null,
    },
  ],
  hobbies: null,
  sectionLayout: null,
};

// DEFAULT_CUSTOMIZATION from src/types/customization.ts.
const customization = {
  template: "modern-minimal",
  pageFormat: "a4",
  fontSize: "medium",
  fontFamily: "Inter",
  lineHeight: "medium",
  colors: "#1d4ed8,#475569,#6d28d9,#1f2937,#ffffff",
  marginSize: "normal",
  background: "none",
  dateFormat: "locale",
  themeJson: null,
  fitToPage: false,
  coverLetterTemplate: null,
};

try {
  const { renderResumePdf } = require("../dist-mcp/render.js");
  const { bytes, pages } = await renderResumePdf(resume, customization);
  const header = Buffer.from(bytes.subarray(0, 5)).toString("latin1");
  if (header !== "%PDF-" || pages < 1) {
    throw new Error(`not a usable PDF (header ${header}, pages ${pages})`);
  }
  // These strings only reach the page through HTML (rich-text) fields. A DOM
  // shim that drops fragments still yields a valid PDF, so read the text.
  // Through the bundle's own pdf.js: the packaged app has no node_modules copy.
  const { describeRenderedPdf } = require("../dist-mcp/render.js");
  const view = await describeRenderedPdf(bytes.slice());
  if (view.pages !== pages) {
    throw new Error(`pdf.js counts ${view.pages} pages, the renderer ${pages}`);
  }
  const text = view.parserOrderText;
  const flat = text.replace(/\s+/g, " ");
  for (const needle of [
    "2.4M events/day",
    "high-throughput data platforms",
    "Known for turning ambiguous problems",
    "Led a team of 8 engineers",
  ]) {
    if (!flat.includes(needle)) {
      throw new Error(`rich text missing from the PDF: "${needle}"`);
    }
  }
  console.log(`RENDER_SMOKE_OK pages=${pages}`);
} catch (err) {
  console.error(
    "RENDER_SMOKE_FAILED:",
    err instanceof Error ? err.message : err
  );
  process.exit(1);
}
