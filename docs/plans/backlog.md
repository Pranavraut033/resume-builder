# Backlog and product decisions

Short log of decisions and later items from the lean, MCP-first overhaul (December 2026). The working plan
for the overhaul itself is `.claude/plans/lean-overhaul.md` in the worktree that builds it.

## Decisions

- **German market first.** Defaults, checks, prompts, sample data and copy assume Germany unless a job says
  otherwise: gap-free timeline, photo / date of birth / nationality as per-profile choices with a per-job
  override, explicit work-permit and German-level (CEFR) lines, the `lebenslauf` template and German cover
  letter form by default.
- **Audit the profile once, tailor small.** Tailoring only selects and rephrases what the profile says, so the
  profile is audited at setup: map the user's resume in, run code checks, review substance, fix (mechanical
  fixes together behind one diff, content fixes one at a time), then set resume rules and stamp the profile
  as audited. Per-job tailoring then picks, reorders and mirrors the ad's terms.
- **MCP first.** The user's own assistant does the AI work through Udaan's tools. The app keeps a small
  built-in path (one OpenAI-compatible endpoint or Ollama).
- **Reader persona per job**, and **one Review** read from the rendered PDF with two sections (fit, fixes).

## Later, not now

- **Language switch (de / en) for the app UI.** Wanted, not scheduled. Nothing is built for it yet; when new
  UI text is written, keep it in plain strings that are easy to extract.
- Uploading a resume made elsewhere for review (the review reads only Udaan's own render for now).
- Candidate personas per target role (only the reader persona is in scope).
- A job-search tab inside the app (search is an MCP tool only).
