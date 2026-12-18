import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowUp, BookOpen, Check, Copy, Download, FileText, History, LoaderCircle, RotateCcw, Sparkles, Trash2, UserRound, Users } from "lucide-react";
import { useInstitution } from "../components/institutionContext";
import { backendFetch, openOwnedDocument } from "@/lib/apiClient";

type Source = { id: number | string; kind: "document" | "faculty" | "workspace" | "resource"; tab?: string; title: string; detail: string; actionable?: boolean };
type Question = { question: string; requestId: string; facultyId?: string };
type Turn = Question & { answer: string; timestamp: string; intent: string; sources: Source[]; suggestions?: string[] };
const starters = [
  ["Show my documents", FileText], ["List current faculty", Users],
  ["Find a faculty member", BookOpen], ["Show my profile", UserRound],
  ["Recent uploads", History], ["What can you do?", Sparkles],
] as const;
const chip = "rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white hover:border-[#F4E4B7] hover:bg-white/15 disabled:opacity-50";
const time = (stamp: string) => new Date(stamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function QueryAssistantPage() {
  const {current,ready,failed}=useInstitution();
  if(!ready&&!failed) return <p role="status">Loading assistant?</p>;
  return <Conversation key={String(current?.id)+current?.reviewer} scope={current?"?department="+current.id:""}/>;
}
function Conversation({scope}:{scope:string}) {
  const [params] = useSearchParams();
  const [history, setHistory] = useState<Turn[]>([]);
  const [input, setInput] = useState((params.get("ask") || "").slice(0, 400));
  const [pending, setPending] = useState<Question>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState("");
  const [expired, setExpired] = useState(false);
  const [reload, setReload] = useState(0);
  const active = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);

  function resetSession() {
    active.current?.abort();
    setHistory([]);
    setInput("");
    setPending(undefined);
    setExpired(true);
    setLoading(false);
    setError("Please sign in again to access your conversation.");
  }

  function report(reason: unknown) {
    const status = (reason as { status?: number })?.status;
    if (status === 401) return resetSession();
    if (status === 400 || status === 403) setPending(undefined);
    setError(status === 400 ? "Use a short question without credentials or URLs." :
      status === 403 ? "Your profile does not have access to this feature." :
      status === 429 ? "Please wait a minute before trying again." :
      "I couldn't complete that request. Check your connection and try again.");
  }

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === "nexora_token") resetSession();
    };
    window.addEventListener("storage", onStorage);
    backendFetch("/assistant/history"+scope, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setHistory(data.history);
    }).catch(reason => {
      if (!controller.signal.aborted) report(reason);
    }).finally(() => {
      if (!controller.signal.aborted) {
        active.current = null;
        setLoading(false);
      }
    });
    return () => {
      window.removeEventListener("storage", onStorage);
      active.current?.abort();
    };
  }, [reload]);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [history, pending, error]);

  async function send(question: string, facultyId?: string, requestId: string = crypto.randomUUID()) {
    if (active.current || expired || !question.trim()) return;
    const controller = new AbortController();
    active.current = controller;
    const payload = { question: question.trim(), requestId, facultyId };
    setPending(payload);
    setLoading(true);
    setError("");
    setInput("");
    try {
      const turn: Turn = await backendFetch("/assistant"+scope, {
        method: "POST", body: JSON.stringify(payload), signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setHistory(previous => [...previous.filter(t => t.requestId !== requestId), turn].slice(-20));
        setPending(undefined);
      }
    } catch (reason) {
      if (!controller.signal.aborted) report(reason);
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setLoading(false);
        editor.current?.focus();
      }
    }
  }

  async function clear() {
    if (active.current || !window.confirm("Clear your saved NEXORA conversation? This cannot be undone.")) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    try {
      await backendFetch("/assistant/history", { method: "DELETE", signal: controller.signal });
      setHistory([]);
      setPending(undefined);
      setError("");
      setInput("");
    } catch (reason) {
      if (!controller.signal.aborted) report(reason);
    } finally {
      active.current = null;
      setLoading(false);
    }
  }

  async function openDocument(id: Source["id"]) {
    try {
      await openOwnedDocument(id);
    } catch (reason) {
      if ((reason as { status?: number }).status === 401) resetSession();
      else setError("This document is no longer available. Refresh your results.");
    }
  }

  async function copy(turn: Turn) {
    try {
      await navigator.clipboard.writeText([turn.answer, ...turn.sources.map(s => s.title + " · " + s.detail)].join("\n"));
      setCopied(turn.requestId);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      setError("Clipboard unavailable. Select the answer to copy it.");
    }
  }

  const disabled = loading || expired;
  return (
    <section aria-label="NEXORA Assistant" className="mx-auto flex h-dvh max-w-5xl flex-col p-2 text-white sm:p-5 lg:p-8">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/20 bg-[#260f19]/85 shadow-2xl backdrop-blur-xl">
        <header className="flex items-center justify-between gap-2 border-b border-white/15 bg-[#7B3034]/80 px-4 py-4 sm:px-6">
          <h1 className="flex items-center gap-2 text-lg font-semibold text-[#F4E4B7] sm:text-2xl"><Sparkles size={22} /> NEXORA Assistant</h1>
          <button aria-label="Clear conversation" title="Clear conversation" className="flex items-center gap-2 rounded-lg p-2 text-sm hover:bg-white/10 disabled:opacity-40"
            disabled={disabled || (!history.length && !pending)} onClick={clear}><Trash2 size={17}/><span className="hidden sm:inline">Clear conversation</span></button>
        </header>

        <div ref={scroller} role="log" aria-label="Conversation" aria-live="polite"
          className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 [scrollbar-color:#b7a4a5_transparent] [scrollbar-width:thin] sm:p-6">
          {!history.length && !pending && !loading && !error && (
            <div className="mx-auto flex min-h-full max-w-xl flex-col justify-center py-3">
              <div className="mb-5 w-fit rounded-2xl bg-[#F4E4B7] p-3 text-[#7B3034]"><Sparkles size={26}/></div>
              <h2 className="text-2xl font-semibold sm:text-3xl">How can I help?</h2>
              <p className="mb-6 mt-2 leading-relaxed text-white/85">Find faculty information, search your documents and explore academic resources.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {starters.map(([text, Icon]) => <button key={text} onClick={() => send(text)} className={chip + " flex items-center gap-3 text-left"}>
                  <Icon className="shrink-0 text-[#F4E4B7]" size={17}/>{text}
                </button>)}
              </div>
            </div>
          )}
          {history.map((turn, index) => (
            <article key={turn.requestId} className="space-y-4 [overflow-wrap:anywhere]">
              <div className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-[#F4E4B7] px-4 py-3 text-[#542127]">
                {turn.question}<time dateTime={turn.timestamp} className="ml-3 text-xs opacity-80">{time(turn.timestamp)}</time>
              </div>
              <div className="max-w-2xl rounded-2xl rounded-bl-sm border border-white/15 bg-white/10 p-4">
                <p className="whitespace-pre-line leading-relaxed">{turn.answer}</p>
                {turn.sources.map(source => (
                  <div key={source.id} className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-black/20 p-3 text-sm">
                    {source.kind === "faculty" ? <UserRound size={18}/> : <FileText size={18}/>}
                    <div className="min-w-28 flex-1"><strong>{source.title}</strong><div className="mt-1 text-white/80">{source.detail}</div></div>
                    {source.kind === "faculty" ? <>
                      <Link className="text-[#F4E4B7] underline" to={"/dashboard/faculty/" + source.id}>View</Link>
                      {turn.sources.length > 1 && <button disabled={disabled} className={chip}
                        onClick={() => send("Who is " + source.title + "?", String(source.id))}>Select</button>}
                    </> : source.kind === "resource" ? <Link className="text-[#F4E4B7] underline" to={"/dashboard/resources?tab="+source.tab+"&item="+source.id}>View resource</Link> : source.kind === "workspace" ? <Link className="text-[#F4E4B7] underline" to={"/dashboard/workspace?tab=" + source.tab + "&item=" + source.id}>View in workspace</Link> : source.actionable && <button className={chip + " flex items-center gap-2"} onClick={() => openDocument(source.id)}><Download size={14}/>Open</button>}
                  </div>
                ))}
                <div className="mt-3 flex items-center gap-3 text-xs text-white/75">
                  <time dateTime={turn.timestamp}>{time(turn.timestamp)}</time>
                  <button aria-label="Copy response" className="flex items-center gap-1 hover:text-white" onClick={() => copy(turn)}>
                    {copied === turn.requestId ? <><Check size={14}/>Copied</> : <><Copy size={14}/>Copy</>}
                  </button>
                </div>
              </div>
              {index === history.length - 1 && !pending && <div className="flex flex-wrap gap-2">
                {turn.suggestions?.map(text => <button className={chip} disabled={disabled} key={text} onClick={() => send(text)}>{text}</button>)}
              </div>}
            </article>
          ))}
          {pending && <p className="ml-auto w-fit max-w-[90%] rounded-xl bg-[#F4E4B7] p-3 text-[#542127] [overflow-wrap:anywhere]">{pending.question}</p>}
          {loading && <p role="status" className="flex items-center gap-2 text-[#F4E4B7]"><LoaderCircle className="animate-spin" size={18}/>{pending ? "Finding an answer…" : "Updating conversation…"}</p>}
          {error && <div role="alert" className="space-y-3 rounded-xl border border-white/20 p-4"><p>{error}</p>
            {expired ? <Link to="/login" className="underline">Sign in</Link> :
              <button className={chip + " flex items-center gap-2"} disabled={loading}
                onClick={() => pending ? send(pending.question, pending.facultyId, pending.requestId) : setReload(n => n + 1)}>
                <RotateCcw size={14}/>{pending ? "Retry" : "Refresh conversation"}
              </button>}
          </div>}
        </div>

        <form className="border-t border-white/15 p-3 sm:p-5" onSubmit={e => { e.preventDefault(); send(input); }}>
          <div className="flex items-end gap-2 rounded-2xl bg-[#fff9ea] p-2 focus-within:ring-2 focus-within:ring-[#F4E4B7]">
            <textarea autoFocus={params.has("focus") || params.has("ask")} ref={editor} aria-label="Ask NEXORA" maxLength={400} disabled={expired} rows={2}
              className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-[#38161a] outline-none placeholder:text-[#765758]"
              placeholder="Ask about faculty, documents or your profile…" value={input} onChange={event => setInput(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  if (!disabled) send(input);
                }
              }}/>
            <button type="submit" aria-label="Send question" disabled={disabled || !input.trim()} className="rounded-xl bg-[#7B3034] p-3 text-white disabled:opacity-40"><ArrowUp size={20}/></button>
          </div>
          <div className="mt-2 flex justify-between gap-2 px-1 text-xs text-white/75"><span>Last 20 questions saved · Never share credentials</span><span>{input.length}/400</span></div>
        </form>
      </div>
    </section>
  );
}
