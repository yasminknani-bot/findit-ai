"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { assistantAction, type AssistantResult } from "@/app/actions";
import { EMPTY_STATE } from "@/lib/assistant/types";
import { ReportForm } from "./ReportForm";

type Line = { mine: boolean; text: string };
const START: Line[] = [{ mine: false, text: "היי! מה קרה? אפשר לכתוב למשל: ״איבדתי ארנק שחור ליד הספרייה״" }];

export function AssistantChat({ today }: { today: string }) {
  const [lines, setLines] = useState(START);
  const [last, setLast] = useState<AssistantResult | null>(null);
  const [input, setInput] = useState("");
  const [pending, start] = useTransition();

  function send(message: string, label = message) {
    if (!message.trim() || pending) return;
    setLines((l) => [...l, { mine: true, text: label }]);
    setInput("");
    start(async () => {
      try {
        const result = await assistantAction(last?.state ?? EMPTY_STATE, message);
        setLast(result);
        setLines((l) => [...l, { mine: false, text: result.text }]);
      } catch {
        setLines((l) => [...l, { mine: false, text: "משהו השתבש. אפשר לנסות שוב." }]);
      }
    });
  }

  function restart() {
    setLines(START);
    setLast(null);
  }

  const draft = last?.state.draft ?? {};
  const type = last?.state.intent === "found" ? "found" : "lost";
  const formUrl = `/reports/new?${new URLSearchParams({
    ...(last?.state.intent && last.state.intent !== "search" ? { type } : {}),
    ...(draft as Record<string, string>),
  })}`;
  const finished = !!last && last.next !== "ask";

  return (
    <div className="space-y-4">
      <ol aria-live="polite" className="space-y-2">
        {lines.map((l, i) => (
          <li key={i} className={`w-fit max-w-[85%] rounded-xl p-3 break-words ${l.mine ? "bg-brand-soft" : "ms-auto border border-line bg-white"}`}>
            <span className="sr-only">{l.mine ? "אני: " : "העוזר: "}</span>{l.text}
          </li>
        ))}
      </ol>

      {last?.next === "ask" && (
        <div className="flex flex-wrap gap-2">
          {last.options.map((o) => (
            <button key={o.value} disabled={pending} onClick={() => send(o.value, o.label)} className="btn-plain">{o.label}</button>
          ))}
        </div>
      )}

      {!!last?.results.length && (
        <section className="space-y-2">
          {last.next === "draft" && <h2>דיווחים דומים שכבר קיימים</h2>}
          {last.results.map((r) => (
            <Link key={r.id} href={`/reports/${r.id}`} className="panel block hover:bg-brand-soft">
              <span className="font-bold underline">{r.label}</span><br />{r.description}
            </Link>
          ))}
        </section>
      )}

      {last?.next === "draft" && (
        <section className="space-y-2">
          <h2>{type === "lost" ? "טיוטה: חפץ שאבד" : "טיוטה: חפץ שנמצא"}</h2>
          <ReportForm type={type} today={today} values={draft} />
        </section>
      )}
      {last?.next === "form" && <Link href={formUrl} className="btn-primary w-full">מעבר לטופס</Link>}
      {last?.next === "search" && (
        <Link href={`/reports/new?${new URLSearchParams({ type: "lost", ...(draft as Record<string, string>) })}`} className="btn-plain w-full">לדווח על אובדן</Link>
      )}

      {finished ? (
        <button onClick={restart} className="btn-plain">שיחה חדשה</button>
      ) : (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} aria-label="הודעה לעוזר" className="field min-w-0 flex-1" />
          <button disabled={pending} className="btn-primary">שליחה</button>
        </form>
      )}
    </div>
  );
}
