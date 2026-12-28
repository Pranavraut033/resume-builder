// Single source for both the homepage FAQ preview and /faq. Questions are
// things actually true of this repo, not generic SaaS-FAQ filler.
export const faqs: [string, string][] = [
  [
    "Do I need to pay for AI?",
    "Udaan is free and has no account. The writing is done by the chat assistant you connect (Claude Desktop, Claude Code, or Codex), so it runs on that assistant's plan, which may cost money. If you'd rather not use an assistant, the optional built-in AI takes one OpenAI-compatible endpoint or a local Ollama model, and Ollama is free. The sample run in the app needs no AI at all.",
  ],
  [
    "What does my assistant see?",
    "Whatever Udaan's tools hand back: your profile text, your jobs and postings, and your resume versions. By default your contact details (email, phone, address, date of birth, nationality, work permit, photo) come back as placeholders like [phone hidden], and the PDF has the real values. Settings lists what your assistant has read, and you can clear that log.",
  ],
  [
    "Can I try it without installing?",
    "Not as a live web app. The sample page on this site shows a finished result: a job posting, a base resume and its tailored version side by side, and a cover letter. The person and company in it are fictional. After you install, the app also has a sample run that needs no AI and no setup.",
  ],
  [
    "Does it work with ChatGPT?",
    "The routes I've tested and support are Claude Desktop, Claude Code, and Codex. Other assistants that speak MCP may work, but I haven't tested them, so I can't promise anything there.",
  ],
  [
    "Can it run fully offline?",
    "Mostly. The optional built-in AI can point at a local Ollama model, and then its AI calls happen on your machine with no network request. Connecting an assistant needs the internet, because the assistant runs at its vendor.",
  ],
  [
    "Does my data ever leave my machine?",
    "Your profile, jobs, and resumes live in a local SQLite database that Udaan never uploads. Text leaves your device only when you connect an assistant or an AI endpoint, and it goes to that vendor, the same as pasting into their chat. Contact details are withheld from your assistant by default, and Udaan's maker receives none of it.",
  ],
  [
    "Will an ATS actually parse the exported PDF?",
    "Yes. The PDF export uses standard text layout instead of images or exotic fonts, which is what most ATS parsers choke on.",
  ],
  [
    "Will it write things I didn't actually do?",
    "It works from your base profile rather than inventing one, and Udaan checks what your assistant writes against your profile and your resume rules before it saves. Edits to the base profile itself show a diff first. You still read the result before you send it.",
  ],
  [
    "Why does Windows show a scary warning on first launch?",
    "The Windows installer is self-signed rather than paid-publisher signed, so SmartScreen shows a one-time warning. Click More info, then Run anyway. macOS builds are signed with an Apple Developer ID and notarized from v1.24.0 onward, so they open without a workaround.",
  ],
  [
    "Why is the download so big if it's not Electron?",
    "It ranges from 83MB for the Windows .exe to 223MB for the Linux AppImage, with the macOS .dmg around 155MB (v2.2.0). Tauri keeps the app binary itself small, but Udaan bundles a full Next.js server to run its local API and database layer, and that server is most of the weight. It's still a native window rather than a wrapped browser tab, so startup and memory use stay closer to Tauri than Electron.",
  ],
  [
    "Which platforms can I actually run it on?",
    "macOS, Windows, and Linux, as of v1.13.1. That release was the first to build all three: separate Apple Silicon and Intel .dmg files, an .exe installer and .msi for Windows, and .AppImage, .deb, and .rpm for Linux. Anything older than v1.13.1 is macOS only. There's no universal macOS binary, so pick the one matching your chip.",
  ],
  [
    "Where is the built-in AI key stored?",
    "If you use the optional built-in AI with an OpenAI-compatible endpoint, the key is stored on desktop in a file encrypted with AES-256-GCM, where the encryption key comes from a per-install master key held in your OS keychain. On the web build, it sits in localStorage. Either way, it never touches Udaan's SQLite database. Connecting an assistant needs no key in Udaan.",
  ],
  [
    "Can I move my data to another machine?",
    "Settings has a Backup & Restore page that exports your full database as JSON. It deliberately excludes your API keys, so restoring on a new machine still asks you to re-enter those.",
  ],
  [
    "What happens to my data when I update the app?",
    "An update replaces the app bundle but never touches your existing database. On launch, a migration step alters your database in place to match the new schema, so it's a no-op once you're already current.",
  ],
  [
    "Does it support European CV conventions, like a photo?",
    "German and EU conventions are the default, not an add-on. Your profile carries optional fields for a photo, nationality, date of birth, work authorization, and hobbies, and there's a Lebenslauf template (details table and portrait photo) plus an Anschreiben cover-letter style. When the job is EU-based, the tailoring follows German rules: two pages rather than a crammed one, no first-person pronouns, CEFR language levels, no skill bars. Paste a US posting and you get a US résumé instead.",
  ],
  [
    "Can I use it without AI at all?",
    "You can write and edit a resume by hand start to finish, with PDF/TXT export, templates, and the deterministic proofread checks all working with no model configured. Tailoring needs your assistant or the optional built-in AI, but both are optional. The sample run needs neither.",
  ],
  [
    "What does the MCP server actually let my assistant do?",
    "It exposes Udaan's own flows as tools your assistant can call directly: reading a job posting, listing your jobs and profiles, tailoring and editing a resume, checking your resume rules, searching jobs (with the separate free jobsearch plugin), and exporting PDFs. Your assistant runs the conversation on the plan you already have; Udaan only reads and writes your local database.",
  ],
  [
    "Does Udaan phone home?",
    "The app itself has no telemetry. This marketing site runs a cookieless Cloudflare beacon (page views and Core Web Vitals) and, only if you accept it in the cookie banner, Google Analytics. The desktop app you actually use has neither.",
  ],
];
