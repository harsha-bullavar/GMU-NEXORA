import { workspacePlan } from "./workspaceAssistant.js";
// Keep interpretation independent of storage and transport.
export function cleanQuestion(value) {
  if (typeof value !== "string" || value.length > 400) return "";
  const text = value.normalize("NFKC").replace(/[\p{C}\s]+/gu, " ").trim();
  if (text.length > 400 || !/[\p{L}\p{N}]/u.test(text)) return "";
  // Do not persist credentials, pasted URLs, or token-like strings.
  if (/\b(passwords?|passcodes?|passwd|bearer|secrets?|tokens?|api[ _-]?key|access[ _-]?token|refresh[ _-]?token|authorization|otp|credentials?)\b|https?:|[^\s]+@[^\s]+|[a-z0-9_+-]{32,}|eyJ[\w-]+\.|(?:ghp_|sk-|sb_secret_)\S+/i.test(text)) return "";
  return text;
}

export function normalize(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[’']s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const ignore = new Set(("a an all any are available about at be by can could count current currently " +
  "do does for from find get give has have i in is list many me members member my of on please " +
  "recent recently latest last newest most show search the their there to us what which who how " +
  "belong belonging belongs to tell details information info uploaded upload uploads saved " +
  "display locate provide named called number total with you would for just only").split(" "));

const directory = new Set(("faculty teachers teacher staff professors professor prof lecturer dr mr ms mrs " +
  "department dept designation subjects subject teaches teach teaching contact contacts email phone " +
  "resume cv status his her he she they him them person").split(" "));

export function documentTerms(text) {
  const singular = { projects: "project", notes: "note", assignments: "assignment", references: "reference",
    lectures: "lecture", exams: "exam", materials: "material", resumes: "resume" };
  return normalize(text).split(" ").filter(word => !ignore.has(word) &&
    !/^(documents?|docs?|files?|pdfs?|images?|pictures?|photos?|links?|materials?|resources?)$/.test(word))
    .map(word => Object.hasOwn(singular, word) ? singular[word] : word).filter(Boolean);
}

export function interpret(question) {
  const text = normalize(question)
    .replace(/\b(faculties|faculity|facutly|faculy|facalty|faclty)\b/g, "faculty")
    .replace(/\b(documets|documnts|docments|documens)\b/g, "documents")
    .replace(/\b(dept|departement|departmnt)\b/g, "department")
    .replace(/\bproflie\b/g, "profile").replace(/\bgit hub\b/g, "github")
    .replace(/\bc v\b/g, "cv").replace(/^(hi|hello|hey) (?!nexora$|there$)(nexora )?/, "");
  const has = pattern => pattern.test(text);
  if (!text || has(/^(hi|hello|hey|good (morning|evening|afternoon))( nexora| there)?$/)) return { intent: "greeting" };
  if (has(/^(thanks|thank you|thank u)\b/)) return { intent: "thanks" };
  if (has(/^(help|who are you|what can you|how can you|what do you do|can you help)/)) return { intent: "help" };
  if (has(/^(which|what) department(s)? do i belong to$/)) return {intent:"institution_departments"};
  if (has(/^(show|list) faculty in my department$/)) return {intent:"institution_faculty"};
  if (has(/^(show|list) my department academic resources$/)) return {intent:"academic_resources",terms:[]};
  if (has(/^(show|list) my pending contributions$/)) return {intent:"academic_resources",mine:true,submitted:true,terms:[]};
  if (has(/^what resources are awaiting my review$/)) return {intent:"academic_resources",review:true,terms:[]};
  if (has(/\b(academic resources?|department resources?|my contributions|lab materials?|question banks?|lecture notes|course materials?|project resources?|^find (?!my ).+ notes)\b/) &&
      !has(/\b(my (?!contributions|academic resources)|quick|pinned|bookmarks?|uploaded|documents?|files?)\b/)) {
    const terms=text.replace(/\bquestion banks\b/g,"question bank").split(" ")
      .filter(word=>!/^(show|my|me|find|list|department|academic|resources?|contributions|all|the|for|in|search)$/.test(word));
    return {intent:"academic_resources",mine:text.includes("my contributions"),terms};
  }
  const workspace = workspacePlan(text);
  if (workspace) return workspace;
  if (has(/\b(notices?|announcements?|deadlines?|exam schedules?|timetables?)\b/)) return { intent: "notices" };
  if (has(/\b(gmail|inbox|messages?|cricket|world cup)\b/)) return { intent: "unknown" };
  if (has(/\bwho am i\b|\bmy (own |registered |full )?(profile|name|department|college ?id|email|role|phone|designation)\b/)) {
    return { intent: "profile", field: text.match(/\b(college ?id|department|email|role|designation|phone|name)\b/)?.[0] };
  }
  const count = has(/\b(how many|count|number of|total)\b/);
  const follow = has(/\b(he|she|his|her|they|their|him|them)\b/) || has(/^(which |what )?(department|subjects?|resume|contact|designation|status)$/);
  const faculty = has(/\b(faculty|professors?|prof|teachers?|lecturers?|staff|department|teach|teaches|subjects?|designation|contact)\b/);
  if (follow || faculty || has(/^who is |^who s |^tell me about |^(find |show )?(the )?(resume|cv) of /)) {
    const terms = text.split(" ").filter(w => !ignore.has(w) && !directory.has(w));
    return { intent: count ? "faculty_count" : (terms.length || follow) ? "faculty_detail" : "faculty_list",
      terms, follow, previous: has(/\b(former|previous|past|old|retired|ex faculty)\b/),
      current: has(/\bcurrent(ly)?\b/), askName: has(/^(find|search for) (a )?faculty( member)?$/),
      field: text.match(/\b(department|subjects?|teach|teaches|contact|phone|email|resume|cv|status|designation)\b/)?.[0] };
  }
  if (has(/\b(documents?|files?|notes?|pdfs?|images?|photos?|pictures?|projects?|references?|links?|uploads?|uploaded|github|assignments?|lectures?|docs?|materials?)\b|^(find|search|show) (for )?my /)) {
    const period = text.match(/\b(today|yesterday|this week|this month|this year)\b/)?.[0];
    return { intent: count ? "document_count" : "document_search", period,
      terms: documentTerms(period ? text.replace(period, "") : text),
      pdf: has(/\bpdfs?\b/), image: has(/\b(images?|photos?|pictures?)\b/),
      link: has(/\blinks?\b/), recent: has(/\b(recent|recently|latest|newest|last)\b/) };
  }
  return { intent: "unknown" };
}
