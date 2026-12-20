/* Runs the CrewMind workspace: workflow runs, history, copy and draft comparison. */
const $ = id => document.getElementById(id);
const root = document.documentElement;
function labelTheme() {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  $("theme").title = "Switch to " + next + " mode";
  $("theme").setAttribute("aria-label", $("theme").title);
}
labelTheme();
$("theme").onclick = () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("crewmind.theme", root.dataset.theme); } catch {}
  labelTheme();
};
const names = ["Planner","Writer","Reviewer"];
const jobs = ["Defines the audience, goals and constraints.","Turns the brief and plan into a first draft.","Checks the draft against the brief and edits it."];
const icons = [
  "M6 4h12a2 2 0 0 1 2 2v14H4V6a2 2 0 0 1 2-2ZM8 2v4m8-4v4M8 10h8M8 14h5",
  "M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4M4 16l4 4",
  "M12 2 3 6v6q1 7 9 10 8-3 9-10V6ZM8 12l3 3 5-6"
];
const handoffs = ["Planner → Writer · Work plan based on the brief", "Writer → Reviewer · Draft based on the brief and plan", "Reviewer · Edited against the brief and plan"];
fetch("/api/health").then(r => r.json()).then(data => {
  $("model").textContent = data.configured ? data.model.split("/").pop().replaceAll("-", " ") : "Setup required";
}).catch(() => { $("model").textContent = "Offline"; });
const titles = ["Work plan","First draft","Final answer"];
const field = $("brief");
const article = document.querySelector("article");
const dialog = document.querySelector("dialog");
let records = [], outputs = [], selected = -1, busy = false;
try {
  const data = JSON.parse(localStorage.getItem("crewmind.history"));
  if (Array.isArray(data)) records = data;
} catch {}

function progress() {
  $("agents").replaceChildren();
  names.forEach((name,i) => {
    const button = document.createElement("button");
    const done = i < outputs.length;
    const active = busy && i === outputs.length;
    button.disabled = !done;
    button.classList.toggle("working",active);
    button.setAttribute("aria-pressed",i === selected);
    const state = done ? "Complete" : active ? "Working" : busy ? "Queued" : "";
    button.innerHTML = `<svg class="avatar" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>
      <span><strong>${name}</strong><small>${jobs[i]}</small></span><b>${state || "0"+(i+1)}</b>`;
    button.onclick = () => {
      show(i);
      if (matchMedia("(max-width: 850px)").matches) article.scrollIntoView({block:"nearest"});
    };
    $("agents").append(button);
  });
  $("progress").textContent = busy && outputs.length < 3 ? names[outputs.length]+" working" :
    outputs.length === 3 ? (outputs === example?.outputs ? "Recorded example" : "3 of 3 complete") :
    document.body.classList.contains("active") ? "Stopped" : "Ready";
}

// Only create known elements. Model output and browser history are untrusted text.
function readablePlan(text) {
  try {
    const data = JSON.parse(text);
    const plan = data.task || data;
    if (typeof plan !== "object" || Array.isArray(plan)) return text;
    return Object.entries(plan).map(([key,value]) => {
      const label = key.replaceAll("_"," ").replace(/^./, c => c.toUpperCase());
      const detail = Array.isArray(value) ? value.join(", ") :
        typeof value === "object" ? JSON.stringify(value) : value;
      return "- **"+label+"** — "+detail;
    }).join("\n");
  } catch { return text; }
}

function show(i) {
  $("diff").hidden = true;
  $("output").hidden = false;
  $("compare").hidden = outputs.length !== 3;
  $("compare").textContent = "Compare edits";
  selected = i;
  $("title").textContent = titles[i];
  $("handoff").textContent = handoffs[i];
  $("copy").textContent = "Copy text";
  const out = $("output");
  out.replaceChildren();
  let list, code;
  const content = i === 0 ? readablePlan(outputs[i]) : outputs[i];
  for (const line of content.split("\n")) {
    if (line.startsWith("```")) {
      if (code) code = null;
      else { code = document.createElement("pre"); out.append(code); }
      list = null;
      continue;
    }
    if (code) { code.textContent += line+"\n"; continue; }
    if (!line.trim()) continue;
    const marker = line.match(/^\s*([-*+]|\d+[.)])\s+/);
    const kind = marker && (/\d/.test(marker[1]) ? "ol" : "ul");
    if (kind && list?.localName !== kind) { list = document.createElement(kind); out.append(list); }
    if (!kind) list = null;
    const node = document.createElement(kind ? "li" : /^#+ /.test(line) ? "h3" : "p");
    const value = marker ? line.slice(marker[0].length) : line.replace(/^#+ /,"");
    for (const part of value.split(/(\*\*.+?\*\*|`[^`]+`)/g)) {
      const size = part.startsWith("**") && part.endsWith("**") ? 2 : part.startsWith("`") && part.endsWith("`") ? 1 : 0;
      if (!size) node.append(part);
      else {
        const el = document.createElement(size === 2 ? "strong" : "code");
        el.textContent = part.slice(size,-size);
        node.append(el);
      }
    }
    (list || out).append(node);
  }
  article.hidden = false;
  progress();
}

function count() {
  $("count").textContent = field.value.length+" / 2500";
  field.setCustomValidity("");
}
field.oninput = () => {
  count();
  if (outputs.length && !busy) {
    outputs = [];
    selected = -1;
    article.hidden = true;
    document.body.classList.remove("active");
    progress();
  }
};
const shortcut = document.createElement("span");
shortcut.id = "shortcut";
shortcut.innerHTML = "<kbd>" + (/Mac/.test(navigator.platform) ? "⌘" : "Ctrl") + "</kbd> + <kbd>Enter</kbd>";
$("run").before(shortcut);
field.onkeydown = event => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
    event.preventDefault();
    if (!busy) $("form").requestSubmit();
  }
};
for (const button of document.querySelectorAll("[data-task]")) {
  button.onclick = () => { field.value = button.dataset.task; count(); field.focus(); };
}
function lock(value) {
  busy = value;
  field.readOnly = value;
  for (const id of ["history","new","run"]) $(id).disabled = value;
  $("run").firstChild.textContent = value ? "Running… " :  "Run workflow ";
  progress();
}

$("form").onsubmit = async e => {
  e.preventDefault();
  const brief = field.value.trim();
  if (busy) return;
  if (!brief) { field.setCustomValidity("Enter a task."); field.reportValidity(); return; }
  outputs = [];
  selected = -1;
  article.hidden = true;
  document.body.classList.add("active");
  $("status").textContent = "";
  lock(true);
  try {
    const response = await fetch("/api/run",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({brief})});
    if (!response.ok) throw new Error("Cannot start the crew. Check the brief and server settings.");
    let buffer = "";
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.agent !== names[outputs.length]?.toLowerCase()) throw new Error("Unexpected agent response.");
        outputs.push(event.text);
        show(outputs.length-1);
      }
    }
    if (outputs.length !== 3) throw new Error("Connection interrupted. Run the task again.");
    records = [{brief,outputs},...records].slice(0,10);
    try { localStorage.setItem("crewmind.history",JSON.stringify(records)); }
    catch { $("status").textContent = "History is available for this tab only."; }
  } catch (error) { $("status").textContent = error.message; }
  finally { lock(false); }
};

$("new").onclick = () => {
  document.body.classList.remove("active");
  field.value = $("status").textContent = "";
  count();
  outputs = [];
  selected = -1;
  article.hidden = true;
  progress();
  field.focus();
};
$("copy").onclick = async () => {
  const text = $("diff").hidden ? $("output").innerText : $("after").innerText;
  try { await navigator.clipboard.writeText(text); $("copy").textContent = "Copied"; }
  catch { $("copy").textContent = "Select text to copy"; }
};
let example;
fetch("/example.json").then(r => r.json()).then(data => {
  example = data;
  $("demo").hidden = false;
}).catch(() => {});

function restore(record) {
  document.body.classList.add("active");
  $("status").textContent = "";
  field.value = record.brief;
  count();
  outputs = record.outputs;
  show(2);
  window.scrollTo(0,0);
}
$("demo").onclick = () => restore(example);

// Align words using longest common subsequence. The model output budget bounds both lists.
$("compare").onclick = () => {
  if (!$("diff").hidden) {
    show(2);
    article.scrollIntoView({block:"nearest"});
    return;
  }
  const rendered = [1,2].map(index => {
    show(index);
    return $("output").innerText.trim().split(/(\n+)|[ \t]+/).filter(Boolean);
  });
  const [a,b] = rendered;
  const rows = Array.from({length:a.length+1}, () => new Uint16Array(b.length+1));
  for (let i=a.length-1;i>=0;i--) {
    for (let j=b.length-1;j>=0;j--) {
      rows[i][j] = a[i] === b[j] ? rows[i+1][j+1]+1 : Math.max(rows[i+1][j],rows[i][j+1]);
    }
  }
  const left = $("before"), right = $("after");
  left.replaceChildren();
  right.replaceChildren();
  const changes = [];
  let group = null;
  function append(target, word, changed) {
    if (!changed) group = null;
    if (changed && !group) {
      group = [];
      changes.push(group);
    }
    if (changed && target.lastChild?.nodeName === "MARK") {
      const mark = target.lastChild;
      const gap = word.startsWith("\n") || mark.textContent.endsWith("\n") ? "" : " ";
      mark.append(gap + word);
      return;
    }
    if (target.lastChild && !word.startsWith("\n") && !target.lastChild.textContent.endsWith("\n")) target.append(" ");
    if (!changed) return target.append(word);
    const mark = document.createElement("mark");
    mark.textContent = word;
    group.push(mark);
    target.append(mark);
  }
  let i=0, j=0;
  while (i<a.length || j<b.length) {
    if (i<a.length && a[i]===b[j]) {
      append(left,a[i++],false);
      append(right,b[j++],false);
    } else if (j===b.length || (i<a.length && rows[i+1][j]>=rows[i][j+1])) {
      append(left,a[i++],true);
    } else append(right,b[j++],true);
  }
  $("title").textContent = "Reviewer edits";
  const removed = a.length - rows[0][0];
  const added = b.length - rows[0][0];
  const summary = $("handoff");
  summary.replaceChildren();
  if (!removed && !added) {
    summary.textContent = "No text changes. The draft and final answer have the same wording.";
  } else {
    for (const [kind, total] of [["removed", removed], ["added", added]]) {
      const badge = document.createElement("span");
      badge.className = "changes " + kind;
      badge.textContent = (kind === "added" ? "+ " : "− ") + total + " " + kind;
      summary.append(badge);
    }
    const jump = document.createElement("button");
    jump.type = "button";
    jump.textContent = changes.length === 1 ? "Find change" : "Next change (1 of " + changes.length + ")";
    let index = 0;
    jump.onclick = () => {
      for (const mark of $("diff").querySelectorAll(".current")) mark.classList.remove("current");
      const pair = changes[index];
      for (const mark of pair) mark.classList.add("current");
      const target = pair[0];
      const position = target.getBoundingClientRect();
      if (position.top < summary.getBoundingClientRect().bottom || position.bottom > innerHeight) {
        target.scrollIntoView({block:position.height > innerHeight / 2 ? "start" : "center"});
      }
      index = (index + 1) % changes.length;
      if (changes.length > 1) jump.textContent = "Next change (" + (index + 1) + " of " + changes.length + ")";
    };
    summary.append(jump);
  }
  $("compare").textContent = "Show final";
  $("copy").textContent = "Copy final";
  $("output").hidden = true;
  $("diff").hidden = false;
};
$("history").onclick = () => {
  $("entries").textContent = "";
  for (const record of example ? [example,...records] : records) {
    const button = document.createElement("button");
    button.textContent = record === example ? "Recorded example · Python meetup invitation" : (record.practice ? "Legacy demo · " : "") + record.brief.slice(0,100);
    button.onclick = () => {
      dialog.close();
      restore(record);
    };
    $("entries").append(button);
  }
  dialog.showModal();
};
$("close").onclick = () => dialog.close();
progress();
