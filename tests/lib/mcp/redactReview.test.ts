// Cases found by the final review of the contact-detail boundary.
import { describe, expect, it } from "vitest";

import { redactText, restoreResume } from "@/mcp/redact";

const stored = {
  header: {
    name: "Katja Brennholz",
    email: "katja@example.com",
    phone: "+49 30 5550142",
    location: "Musterweg 12, 10115 Berlin",
    dateOfBirth: "03.04.1990",
  },
};

describe("contact redaction, review cases", () => {
  it("does not save a placeholder that sits inside other text", () => {
    const incoming = {
      header: { ...stored.header, location: "c/o Meier, [address hidden]" },
    };
    const restored = restoreResume(incoming as never, stored as never) as {
      header: { location: string };
    };
    expect(restored.header.location).toBe(
      "c/o Meier, Musterweg 12, 10115 Berlin"
    );
    expect(restored.header.location).not.toContain("hidden");
  });

  it("hides the date of birth in free text", () => {
    const out = redactText("Born 03.04.1990 in Poznan", stored as never);
    expect(out).not.toContain("03.04.1990");
  });

  it("leaves a bare city alone so job locations survive", () => {
    const cityOnly = { header: { ...stored.header, location: "Berlin" } };
    expect(redactText("Office: Berlin Mitte", cityOnly as never)).toBe(
      "Office: Berlin Mitte"
    );
  });

  it("still hides a full address in free text", () => {
    const out = redactText(
      "Send post to Musterweg 12, 10115 Berlin please",
      stored as never
    );
    expect(out).not.toContain("Musterweg");
  });
});
