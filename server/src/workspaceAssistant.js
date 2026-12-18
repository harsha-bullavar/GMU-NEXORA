import { listWorkspace } from "./workspaceData.js";

export function workspacePlan(text) {
  const count = /\b(how many|count|number of|total)\b/.test(text);
  const pinned = /\bpinned\b/.test(text);
  const notes = /\bnotes?\b/.test(text) && !/\b(uploaded|documents?|files?|pdfs?)\b/.test(text);
  const bookmarks = /\b(bookmarks?|bookmarked|favou?rites?)\b/.test(text);
  const reminders = /\b(reminders?|tasks?|overdue|due today|upcoming deadlines?|my deadlines?)\b/.test(text);
  if (!(notes || bookmarks || reminders || (pinned && text.includes("resources")))) return null;
  if (/\b(create|make|edit|delete|remove|update|mark|archive|restore|complete|pin|unpin|add|schedule|reopen)\b/.test(text)) {
    return { intent: "workspace_readonly" };
  }
  if (/^(show |list |find |search )?(my )?notes?$/.test(text)) return { intent: "notes_clarify" };
  const kind = bookmarks ? "bookmarks" : reminders ? "reminders" : notes ? "notes" : "pinned";
  const filter = bookmarks ? (text.includes("faculty") ? "faculty" : pinned ? "pinned" : "") :
    reminders ? text.match(/\b(overdue|today|upcoming|completed|pending)\b/)?.[0] :
    notes ? (text.includes("archived") ? "archived" : pinned ? "pinned" : count ? "" : "active") : "";
  const terms = text.split(" ").filter(word => !/^(a|all|and|are|any|bookmarks?|bookmarked|count|completed|deadlines?|do|does|due|faculty|favou?rites?|find|for|get|have|how|i|in|is|list|many|me|my|notes?|number|of|overdue|pending|pinned|please|quick|reminders?|resources?|search|show|tasks?|the|today|total|upcoming|what|which|archived|personalized|saved)$/.test(word));
  return { intent: "workspace_" + kind, kind, terms, filter, count };
}

export async function workspaceAnswer(query, owner, plan) {
  const { intent, kind, count } = plan;
  const base = { intent, sources: [] };
  if (intent === "workspace_readonly") return { ...base, answer: "I can look up your workspace. Open My Workspace to make changes." };
  if (intent === "notes_clarify") return { ...base, answer: "Do you mean personal Quick Notes or uploaded documents categorized as notes?",
    suggestions: ["Show my quick notes", "Show my uploaded notes"] };
  const rows = await listWorkspace(query,owner,kind,{ ...plan, limit: 10 });
  const total = rows[0]?.total || 0;
  const labels = { notes:"quick notes", reminders:"reminders", bookmarks:"bookmarks", pinned:"pinned resources" };
  const answer = "Matching " + labels[kind] + ": " + total + (total > rows.length && !count ? " · First 10 shown" : "");
  return { ...base, answer, sources: count ? [] : rows.map(row => ({
    kind: "workspace", id: row.id, title: row.title,
    tab: kind === "pinned" ? (row.kind === "Quick note" ? "notes" : "bookmarks") : kind,
    detail: [row.kind || (kind === "notes" ? "Quick note" : "Reminder"),row.category,
      row.status,row.due_date,row.due_time,row.due_time && row.timezone].filter(Boolean).join(" · "),
  })) };
}
