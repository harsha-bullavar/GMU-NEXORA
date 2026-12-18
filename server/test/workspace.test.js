import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { validateItem } from "../src/workspaceRoutes.js";
import { answerQuestion } from "../src/assistantService.js";
import { fixture } from "./workspaceFixture.js";

test("workspace validates plain text, dates, priorities, labels and zones", () => {
  for (const fields of [{title:" "},{content:" "},{title:"t".repeat(121)},{content:"x".repeat(10001)},
    {category:"Other"},{color_label:"invalid"}]) {
    assert.throws(()=>validateItem("notes",{title:"OK",content:"OK",...fields}));
  }
  for (const fields of [{title:" "},{title:"t".repeat(151)},{due_date:"2027-02-29"},
    {due_time:"24:01"},{timezone:"not/real"},{priority:"urgent"},{description:"a".repeat(2001)}]) {
    assert.throws(()=>validateItem("reminders",{title:"OK",due_date:"2028-02-29",timezone:"UTC",...fields}));
  }
});

test("workspace API with session-local PostgreSQL tables and simulated authentication",
  { skip:process.env.NEXORA_TEST_DB !== "local" }, async t=>{
  const {a,b,request:r,query,close} = await fixture();
  t.after(close);
  const overview = ()=>r("/workspace/overview");
  const ask = question => answerQuestion({query,owner:a},question);
  const patch = (path,body)=>r(path,"PATCH",body);
  const create = (path,body)=>r(path,"POST",body);
  const drop = path=>r(path,"DELETE");

  await t.test("authentication, initial counts, owner checks and bookmark uniqueness",async()=>{
    assert.equal((await r("/workspace/overview","GET",null,"invalid")).status,401);
    assert.equal((await overview()).bookmarks,0);
    assert.equal((await create("/bookmarks",{document_id:3})).status,409);
    assert.equal((await create("/bookmarks",{faculty_id:b})).status,409);
    assert.equal((await create("/bookmarks",{faculty_id:a,document_id:1})).status,400);
    const results=await Promise.all([1,2].map(()=>create("/bookmarks",{document_id:1})));
    assert.deepEqual(results.map(x=>x.status).sort(),[201,409]);
    const doc=results.find(x=>x.id);
    const link=await create("/bookmarks",{document_id:2});
    const faculty=await create("/bookmarks",{faculty_id:a});
    assert.equal((await overview()).bookmarks,3);
    assert.equal((await r("/bookmarks","GET",null,b)).total,0);
    assert.equal((await r("/bookmarks/"+doc.id,"DELETE",null,b)).status,404);
    assert.equal((await patch("/bookmarks/"+doc.id,{is_pinned:true})).status,200);
    assert.equal((await overview()).pinned.length,1);
    await patch("/bookmarks/"+doc.id,{is_pinned:false});
    assert.equal((await overview()).pinned.length,0);
    assert.equal((await ask("Show my bookmarked faculty")).sources.length,1);
    assert.equal((await ask("Show my bookmarks")).sources.length,3);
    assert.match((await ask("How many bookmarks do I have?")).answer,/3/);
    await query("UPDATE pg_temp.profiles SET role='Other' WHERE id=$1",[a]);
    assert.equal((await r("/bookmarks/"+faculty.id)).status,404);
    await query("DELETE FROM pg_temp.documents WHERE id=1");
    assert.equal((await r("/bookmarks/"+doc.id)).status,404);
    assert.equal((await drop("/bookmarks/"+link.id)).status,200);
    assert.equal((await overview()).bookmarks,0);
  });

  await t.test("note lifecycle, idempotency, private content and read-only assistant",async()=>{
    const note={title:"Draft",content:"Line one\nLine two",category:"Project",request_id:randomUUID()};
    const res=await create("/notes",note);
    assert.equal(res.status,201);
    assert.equal((await create("/notes",note)).status,409);
    const path="/notes/"+res.id;
    assert.equal((await r(path)).item.content,note.content);
    for(const method of ["GET","PATCH","DELETE"]) {
      assert.equal((await r(path,method,method==="PATCH"?{title:"Changed"}:undefined,b)).status,404);
    }
    assert.equal((await patch(path,{user_id:b})).status,400);
    assert.equal((await patch(path,{title:"Revised",is_pinned:true})).status,200);
    assert.equal((await overview()).pinned[0].title,"Revised");
    assert.equal((await ask("Show my notes")).intent,"notes_clarify");
    assert.equal((await ask("Show my uploaded notes")).intent,"document_search");
    for(const q of ["Show my pinned resources","Find my project notes","Show my pinned notes","Show my quick notes"]) {
      const result=await ask(q);
      assert.equal(result.sources.length,1);
      assert.ok(!JSON.stringify(result).includes(note.content));
    }
    assert.equal((await ask("Delete my notes")).intent,"workspace_readonly");
    assert.match((await ask("How many quick notes do I have?")).answer,/1/);
    await patch(path,{is_archived:true});
    assert.equal((await overview()).pinned.length,0);
    await patch(path,{is_archived:false,is_pinned:false});
    assert.equal((await r(path)).item.is_archived,false);
    assert.equal((await drop(path)).status,200);
    assert.equal((await overview()).notes,0);
  });

  await t.test("local calendar dates, timed deadlines, completion, reopening and privacy",async()=>{
    const date = days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
    const make = fields=>create("/reminders",{title:"Review",timezone:"UTC",due_date:date(0),...fields});
    const today=await make({});
    const old=await make({due_date:date(-1)});
    const later=await make({due_date:date(2),priority:"High"});
    const path="/reminders/"+old.id;
    const initial=await overview();
    assert.equal(initial.pending,3);
    assert.equal(initial.overdue,1);
    assert.equal(initial.attention,2);
    assert.deepEqual(initial.reminders.map(x=>x.id),[old.id,today.id,later.id]);
    assert.equal(initial.reminders[1].due_at,null);
    assert.equal(new Date(initial.reminders[1].deadline).toISOString(),date(1)+"T00:00:00.000Z");
    for(const q of ["What is due today?","Show my upcoming deadlines","Do I have overdue reminders?"])
      assert.equal((await ask(q)).sources.length,1);
    assert.match((await ask("How many pending reminders do I have?")).answer,/3/);
    assert.equal((await ask("Show my reminders")).sources.length,3);
    for(const method of ["GET","PATCH","DELETE"]) {
      assert.equal((await r(path,method,method==="PATCH"?{is_completed:true}:undefined,b)).status,404);
    }
    await patch(path,{is_completed:true});
    await patch(path,{is_completed:true});
    assert.equal((await overview()).overdue,0);
    assert.equal((await overview()).attention,1);
    assert.equal((await ask("Show my completed tasks")).sources.length,1);
    assert.equal((await query("SELECT 1 FROM activity_logs WHERE activity_type='reminder_completed'")).rowCount,1);
    await patch(path,{is_completed:false});
    assert.equal((await overview()).overdue,1);
    await patch(path,{due_date:"2024-01-03",due_time:"09:30",timezone:"Asia/Kolkata"});
    assert.equal((await r(path)).item.due_at,"2024-01-03T04:00:00.000Z");
    assert.equal((await r(path)).item.status,"Overdue");
    assert.equal((await patch(path,{due_date:"2026-03-08",due_time:"02:15",timezone:"America/New_York"})).status,400);
    assert.equal((await drop(path)).status,200);
    assert.equal((await overview()).pending,2);
    const spring = await make({due_date:"2026-03-08",timezone:"America/New_York"});
    const day = (await r("/reminders/"+spring.id)).item;
    assert.equal(Date.parse(day.deadline)-Date.parse(day.starts),23*3600000);
    const timed = await make({due_date:date(0),due_time:"00:00"});
    assert.equal((await r("/reminders/"+timed.id)).item.status,"Overdue");
    assert.equal((await r("/reminders/"+today.id)).item.status,"Due Today");
    assert.equal((await r("/workspace/overview","GET",null,b)).pending,0);
    assert.equal((await r("/reminders","GET",null,b)).total,0);
    assert.equal((await make({description:"x".repeat(2001)})).status,400);
  });
});
