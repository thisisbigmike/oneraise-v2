import { describe, expect, it } from "vitest";
import { renderMail, sendMail } from "./mail";

const mail = {
  to: "donor@example.org",
  subject: "Review stage 02",
  heading: `Stage 02 of "Ink & Iron" <is ready>`,
  paragraphs: ["First paragraph.", "Second & last."],
  action: { label: "Review the evidence", href: "/donor" },
  footnote: "Why you got this.",
};

describe("renderMail", () => {
  it("escapes text in the HTML version", () => {
    const { html } = renderMail(mail);
    expect(html).toContain("Stage 02 of &quot;Ink &amp; Iron&quot; &lt;is ready&gt;");
    expect(html).not.toContain("<is ready>");
    expect(html).toContain("Second &amp; last.");
  });

  it("makes links absolute and puts them in both versions", () => {
    const { html, text } = renderMail(mail);
    expect(html).toContain('href="http://localhost:3000/donor"');
    expect(text).toContain("Review the evidence: http://localhost:3000/donor");
  });

  it("keeps full URLs as they are", () => {
    const { text } = renderMail({ ...mail, action: { label: "Open", href: "https://example.com/x" } });
    expect(text).toContain("Open: https://example.com/x");
  });

  it("gives a plain-text version with every paragraph and the footnote", () => {
    const { text } = renderMail(mail);
    for (const line of [mail.heading, ...mail.paragraphs, mail.footnote]) expect(text).toContain(line);
  });
});

describe("sendMail", () => {
  it("sends nothing without an API key", async () => {
    expect(await sendMail(mail)).toBe(false);
  });
});
