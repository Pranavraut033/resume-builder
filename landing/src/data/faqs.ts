// Single source for the home page FAQ and /faq. Keep an answer to two or three
// short sentences, and leave out what another section already shows.
export const faqs: [string, string][] = [
  [
    "Do I need to pay for AI?",
    "Udaan is free. Your AI agent runs on its own plan, which may cost money. Without an agent, Udaan can use a free local Ollama model, or you can write by hand.",
  ],
  [
    "What does my AI agent see?",
    "The profile text, jobs and resumes it asks for. Your email, phone, address and other personal details are hidden unless you turn sharing on. Settings lists what it has read.",
  ],
  [
    "Which AI agents does it work with?",
    "I've tested Claude Desktop, Claude Code, Codex, and ChatGPT and Gemini in the browser. Others that support MCP can connect too, but I haven't tested them.",
  ],
  [
    "Can I try it first?",
    "Yes. The app has a sample you can run with no AI, no account and no setup.",
  ],
  [
    "Does my data leave my computer?",
    "Only when you connect an agent or an AI service, and then it goes to that company. Udaan never uploads your data, and its maker receives none of it.",
  ],
  [
    "Does it work offline?",
    "Mostly. Writing, editing and export run on your computer, and so does a local Ollama model. Most agents need the internet.",
  ],
  [
    "Can applicant tracking systems read the PDF?",
    "It's made for that: real text in a standard layout, with no text hidden in images. I can't test every system out there.",
  ],
  [
    "Will it make things up about me?",
    "It works from your base profile, and Udaan checks what your agent writes against it before saving. Still read the result before you send it.",
  ],
  [
    "Why is the download so big?",
    "It brings its own small server and database, so everything can run on your computer.",
  ],
  [
    "Do I lose anything when I update?",
    "No. An update replaces the app and leaves your data where it is.",
  ],
  [
    "Can I move to another computer?",
    "Yes. Backup & Restore in Settings saves everything to one file. AI keys are left out, so you enter those again.",
  ],
  [
    "Does Udaan track me?",
    "The app has no telemetry. This website counts visits without cookies through Cloudflare, and uses Google Analytics only if you accept it in the cookie banner.",
  ],
];
