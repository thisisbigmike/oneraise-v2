import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { SubmitButton } from "@/components/ui/form-status";
import { AdminPage, FilterChips, adminCard } from "@/components/admin/admin-page";
import { setMessageStatus } from "@/server/actions/admin";
import type { InboxMessage } from "@/lib/view-models";

export function Inbox({ messages, filter, openCount }: { messages: InboxMessage[]; filter: "open" | "handled" | "all"; openCount: number }) {
  return (
    <AdminPage eyebrow="Queue" title="Inbox" summary={`${openCount} open`}>
      <FilterChips
        items={[
          { label: "Open", href: "/admin/inbox", active: filter === "open" },
          { label: "Handled", href: "/admin/inbox?status=handled", active: filter === "handled" },
          { label: "All", href: "/admin/inbox?status=all", active: filter === "all" },
        ]}
      />
      {messages.length === 0 && (
        <div style={{ ...adminCard, padding: "32px 20px", textAlign: "center", fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
          {filter === "open" ? "Nothing waiting. New contact-form messages land here and are emailed to every admin." : "No messages."}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {messages.map((m) => (
          <article key={m.id} style={{ ...adminCard, padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <Badge variant={m.status === "open" ? "warning" : "neutral"}>{m.status === "open" ? "Open" : `Handled ${m.handled ?? ""}`}</Badge>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{m.topic}</span>
              <span className="numeric" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", marginLeft: "auto" }}>
                {m.received}
              </span>
            </div>
            <div style={{ fontSize: 14 }}>
              <strong>{m.name}</strong>{" "}
              <span style={{ color: "hsl(var(--muted-foreground))" }}>&lt;{m.email}&gt;</span>
              {m.accountUrl && (
                <a href={m.accountUrl} style={{ marginLeft: 10, fontSize: 13 }}>
                  View account
                </a>
              )}
            </div>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.message}</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic}`)}`} className="ms-btn ms-btn--secondary ms-btn--md">
                <Icon name="mail" size={14} style={{ width: 14, height: 14 }} />
                Reply by email
              </a>
              <form action={setMessageStatus}>
                <input type="hidden" name="message" value={m.id} />
                <input type="hidden" name="status" value={m.status === "open" ? "handled" : "open"} />
                <SubmitButton className={`ms-btn ms-btn--${m.status === "open" ? "primary" : "ghost"} ms-btn--md`} pendingLabel="Saving…">
                  {m.status === "open" ? "Mark handled" : "Reopen"}
                </SubmitButton>
              </form>
            </div>
          </article>
        ))}
      </div>
    </AdminPage>
  );
}
