"use strict";

const $ = id => document.getElementById(id);
let issue, goal, base, prefix, waiting;
const embedded = $("edition");
const cleanPage = embedded ? null : document.documentElement.cloneNode(true);
const date = iso => iso.split("-").reverse().map(Number).join(".");
const nfc = text => text.normalize("NFC");
const count = text => Array.from(nfc(text)).length;
const number = n => new Intl.NumberFormat("fi").format(n);
const fold = text => text.toLocaleLowerCase("fi").normalize("NFD")
  .replace(/[\u0300-\u036f]/g,"").replace(/uut[\s-]+(?=\d)/g,"uut");
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const link = (url, label) => {
  const a = el("a",label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer nofollow";
  return a;
};
const invalid = text => /[<>\u0000-\u001f\u007f\u2028\u2029]/.test(text);
const plain = text => typeof text === "string" && !!text.trim() && !invalid(text);
const isNews = id => /^UUT-\d{3,6}$/.test(id);
const isSource = id => /^S\d{3,6}$/.test(id);
const length = t => t.paragraphs.reduce((sum,p) => sum + count(p),0);

// Keep the printable text and the counts tied to the same fields.
function compose(items, title, lead, word) {
  const body = items.reduce((sum,t) => sum + length(t),0);
  const total = items.length ? body + count(title) + count(lead) +
    items.reduce((sum,t) => sum + count(t.title),0) : 0;
  const block = t => "<VÄLIOTSIKKO>" + (word ? "" : t.id+" | ") + t.title +
    "</VÄLIOTSIKKO>\n" + t.paragraphs.join("\n\n");
  const text = "<OTSIKKO>" + title + "</OTSIKKO>\n<INGRESSI>" + lead +
    "</INGRESSI>\n<LEIPÄTEKSTI>\n" + items.map(block).join("\n\n") + "</LEIPÄTEKSTI>";
  return {body, total, text:nfc(text)};
}

function references(items) {
  return items.map(t => [t.id+" | "+t.title,
    ...(isNews(t.id) ? [length(t)+" merkkiä · "+t.observations.join(", ")] : [t.topic+" · "+t.date]),
    ...t.links.map(l => l.label+"\n"+l.url)].join("\n")).join("\n\n");
}

function download(name, text, type="text/plain") {
  const url = URL.createObjectURL(new Blob([text.replace(/\r?\n/g,"\r\n")],{type:type+";charset=utf-8"}));
  const a = el("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url),30000);
}

function collect(news, sources) {
  if (news.issue !== issue || sources.issue !== issue || !sources.entries.length || (!news.items.length && !waiting))
    throw Error("Väärä tai tyhjä aineisto");
  const entries = new Map(), used = new Set(), stories = [], ideas = [];
  const allIds = new Set(sources.entries.map(s => s.id));
  const add = (t,list,day) => {
    if (entries.has(t.id) || !plain(t.title) || !plain(t.topic)) throw Error("Virhe aineistossa");
    for (const l of t.links) {
      const url = new URL(l.url);
      if (url.protocol !== "https:" || url.username || url.password || !l.label)
        throw Error("Lähdeosoite");
    }
    const terms = fold([t.id,t.title,t.topic,...t.observations,...t.paragraphs,
      ...t.links.map(l=>l.label)].join(" "));
    const record = {t,terms,day,version:JSON.stringify(t),complete:t.links.length>0 &&
      t.observations.length>0 && t.observations.every(id => allIds.has(id))};
    entries.set(t.id,record);
    list.push(record);
  };
  for (const t of news.items) {
    // Yhdistetty luonnos säilyy aineistossa vain, jotta sen tunnusta ei käytetä uudelleen.
    if (t.mergedInto) continue;
    if (!isNews(t.id) || !t.paragraphs.length || !t.paragraphs.every(plain) ||
        !t.observations.every(isSource)) throw Error("Luonnos");
    t.observations.forEach(id => used.add(id));
    add(t, stories, t.date);
  }
  for (const e of sources.entries.slice().reverse()) {
    if (!isSource(e.id)) throw Error("Havainto");
    if (used.has(e.id)) continue;
    add({id:e.id,title:e.label,topic:sources.subjects[e.subject],paragraphs:[],observations:[e.id],
      date:(e.flag==="arvio" ? "Arvio " : "") + (e.dates.map(date).join(", ") || "Aika avoin"),
      links:e.links.map(k => ({label:sources.sources[k].name,url:sources.sources[k].url}))}, ideas, e.dates.slice().sort().at(-1) || "");
  }
  return {entries,stories,ideas,used};
}

// Build a self-contained, unselected copy. It never includes session data.
async function offline(data) {
  const page = cleanPage.cloneNode(true);
  const read = async url => {
    const response = await fetch(url);
    if (!response.ok) throw Error("Resurssi");
    return response.text();
  };
  const assets = [...page.querySelectorAll('link[rel="stylesheet"],script[src]')];
  const info = el("script",JSON.stringify(data).replace(/</g,"\\u003c"));
  info.id = "edition";
  info.type = "application/json";
  page.querySelector("script[src]").before(info);
  await Promise.all(assets.map(async asset => asset.replaceWith(asset.tagName === "LINK" ?
    el("style",await read(asset.href)) : el("script",await read(asset.src)))));
  page.querySelector('meta[http-equiv]').content =
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
  for (const a of page.querySelectorAll("a[href]")) {
    if (a.hasAttribute("aria-current")) a.href="#top";
    else if (!a.getAttribute("href").startsWith("#")) a.href=new URL(a.getAttribute("href"),base+"koosta/").href;
  }
  download(prefix+"_uutisvalitsin.html","<!doctype html>\n"+page.outerHTML,"text/html");
}

function start(data) {
  const [settings,news,sources] = data;
  ({issue,goal,base,prefix,waiting} = openIssue(settings));
  if (waiting && news.issue===issue && sources.issue===issue && !news.items.length && !sources.entries.length) {
    showWaiting("Valittavaa ei vielä ole","Valitsin avautuu, kun numeron "+issue+" lähdetaulukossa on ensimmäiset havainnot.");
    return;
  }
  const {entries,stories,ideas,used} = collect(news,sources);
  const lists = {stories,ideas};
  const picks = {stories:new Map(),ideas:new Map()};
  let mode = "stories", selected = picks.stories, file, refs;
  const workTitle = $("headline"), lead = $("lead");
  workTitle.defaultValue = settings.title;
  lead.defaultValue = settings.lead;
  $("progress").max = goal;
  // Lajittelu toimii kuten lähdetaulukossa. Rivit, joilta päivä puuttuu, ovat aina viimeisinä.
  const alpha = (a,b) => a.localeCompare(b,"fi",{sensitivity:"base",numeric:true});
  const orders = {
    id:() => 0,
    date:(a,b) => alpha(a.day,b.day),
    topic:(a,b) => alpha(a.t.topic,b.t.topic),
    title:(a,b) => alpha(a.t.title,b.t.title),
    chars:(a,b) => length(a.t)-length(b.t)
  };
  const sorting = {stories:{key:"id",descending:false},ideas:{key:"id",descending:true}};
  const marks = new Map();
  let subset = null;
  const storage = kind => prefix+".koosta.1."+kind;
  const updatePhotos = PrintPackage.setup(prefix,issue,news,!!embedded);
  const packet = kind => ({
    schema:1,issue,kind,updated:{news:news.updated,sources:sources.updated},
    ...(kind==="stories" ? {title:workTitle.value,lead:lead.value} : {}),
    items:Array.from(picks[kind], ([id,version]) => ({id,version}))
  });
  const restore = raw => {
    const state = JSON.parse(raw);
    const kind = state?.kind;
    if (state?.schema !== 1 || state.issue !== issue || !["stories","ideas"].includes(kind) ||
        !Array.isArray(state.items) || !state.updated || (kind==="stories" &&
        [state.title,state.lead].some(t => typeof t !== "string" || /[\r\n]/.test(t)))) throw Error("Tiedosto");
    const result = new Map();
    for (const {id,version} of state.items) {
      if (typeof id !== "string" || !(kind==="stories" ? isNews(id) : isSource(id)) ||
          result.has(id) || typeof version !== "string" || JSON.parse(version)?.id !== id) throw Error("Valinta");
      result.set(id,version);
    }
    return {state,kind,result};
  };
  function apply({state,kind,result}) {
    picks[kind] = result;
    if (kind==="stories") {
      workTitle.value = state.title;
      lead.value = state.lead;
      $("work").checked = true;
    }
  }
  function persist() {
    try { sessionStorage.setItem(storage(mode),JSON.stringify(packet(mode))); }
    catch { $("message").textContent="Selain ei säilytä valintoja. Tallenna valinnat tiedostoon."; }
  }
  for (const kind of Object.keys(lists)) {
    try {
      const raw = sessionStorage.getItem(storage(kind));
      if (raw) {
        const saved = restore(raw);
        if (saved.kind===kind) apply(saved);
      }
    } catch { /* Storage is optional, including on file:// */ }
    $(kind).querySelector("span").textContent=lists[kind].length;
    $(kind).onclick=()=>switchTo(kind);
  }

  function arrange() {
    const {key,descending}=sorting[mode], sign=descending ? -1 : 1;
    lists[mode].sort((a,b)=>(key==="date" && !a.day-!b.day) || sign*(orders[key](a,b) || alpha(a.t.id,b.t.id)));
    for (const button of $("columns").children) {
      const active=button.dataset.sort===key;
      button.hidden=button.dataset.sort==="chars" && mode==="ideas";
      button.className=active ? (descending ? "descending" : "ascending") : "";
      button.setAttribute("aria-pressed",String(active));
      button.setAttribute("aria-label",button.textContent+(active ? (descending ? ", laskeva järjestys" : ", nouseva järjestys") : ""));
      button.querySelector("use").setAttribute("href",active ? "#down" : "#updown");
    }
    $("rows").append(...lists[mode].map(({t})=>marks.get(t.id).row));
  }

  function makeRow({t,complete,day}) {
    const id = t.id;
    const newsItem = isNews(id);
    const row = el("article",undefined,"pick");
    row.id=id;
    const label = el("label"), box = el("input");
    box.type="checkbox";
    box.checked=selected.has(id);
    box.setAttribute("aria-label",id+" | "+t.title);
    box.onchange=() => toggle(id,box.checked);
    const copy=el("span"), meta=el("span",undefined,"meta");
    meta.append(el("b",id),el("span",t.topic));
    meta.append(el("span",(day ? (t.date.startsWith("Arvio ") ? "Arvio " : "")+date(day) : "Päivä puuttuu")+(newsItem ? " · "+number(length(t))+" merkkiä" : ""),"size"));
    copy.append(meta,el("span",t.title,"title"));
    if (!complete) copy.append(el("span","Lähdeviite puuttuu","warning"));
    label.append(box,copy);
    const button=el("button"), panel=el("div",undefined,"full");
    panel.hidden=true;
    panel.id="body-"+id;
    button.setAttribute("aria-controls",panel.id);
    button.setAttribute("aria-expanded","false");
    button.setAttribute("aria-label","Teksti ja lähteet · "+id);
    button.innerHTML='<svg aria-hidden="true"><use href="#down"/></svg>';
    button.onclick=()=>{
      panel.hidden=!panel.hidden;
      button.setAttribute("aria-expanded",String(!panel.hidden));
      if (panel.childElementCount) return;
      panel.append(el("span",newsItem ? "Luonnos "+date(t.date) : t.date,"version"));
      for (const p of t.paragraphs) panel.append(el("p",p));
      const links=el("div",undefined,"originals");
      for (const l of t.links) links.append(link(l.url,l.label+" ↗"));
      panel.append(links);
      for (const s of t.observations) panel.append(link(base+"#"+s,s+" →"));
    };
    row.append(label,button,panel);
    marks.set(id,{row,box,button});
    return row;
  }

  function filter() {
    const tokens=fold($("query").value.trim()).split(/\s+/), topic=$("topic").value;
    let hits=0, remaining=0;
    for (const {t,terms} of lists[mode]) {
      const {row,box}=marks.get(t.id);
      box.checked=selected.has(t.id);
      row.hidden=(subset && !subset.has(t.id)) || (!box.checked && $("only").checked) || (!!topic && topic!==t.topic) ||
        !tokens.every(token=>terms.includes(token));
      if (!row.hidden) hits++;
      if (!row.hidden && !box.checked) remaining++;
    }
    $("results").textContent=hits+" / "+lists[mode].length+(mode==="stories" ? " luonnosta" : " havaintoa");
    $("empty").hidden=hits>0;
    $("selectAll").hidden=$("only").checked;
    $("selectAll").disabled=!remaining;
    $("clear").hidden=!$("query").value&&!topic&&!$("only").checked&&!subset;
    $("subset").hidden=!subset;
    if (subset) {
      const missing=[...subset].filter(id=>!marks.has(id));
      $("subset").textContent="Linkillä rajattu lista ("+subset.size+")."+
        (missing.length ? " Osa havainnoista on poistunut tai jo mukana luonnoksissa ("+missing.join(", ")+").":"");
    }
  }

  function showRow(id) {
    if (marks.get(id).row.hidden) $("clear").click();
    const {row,button}=marks.get(id);
    if (button.getAttribute("aria-expanded")!=="true") button.click();
    row.scrollIntoView({block:"start"});
    button.focus({preventScroll:true});
  }
  function switchTo(kind,limit=null) {
    subset=limit;
    mode=kind;
    selected=picks[mode];
    const isIdeas=mode==="ideas";
    $("stories").setAttribute("aria-pressed",String(!isIdeas));
    $("ideas").setAttribute("aria-pressed",String(isIdeas));
    $("ideaIntro").hidden=!isIdeas;
    for (const id of ["editor","meter","refs","common"]) $(id).hidden=isIdeas;
    $("basketTitle").firstChild.nodeValue=isIdeas ? "Aiheet " : "Kooste ";
    $("startHint").textContent=isIdeas ? "Rastita aiheet, joista haluat tehdä uutisia." :
      "Rastita uutiset. Nuolesta näet tekstin ja lähteet.";
    $("download").querySelector("span").textContent=isIdeas ? "Lataa aiheet" : "Lataa TXT";
    $("message").textContent="";
    marks.clear();
    $("topic").replaceChildren(new Option("Kaikki aihepiirit",""));
    const topics=[...new Set(lists[mode].map(r=>r.t.topic))].sort((a,b)=>a.localeCompare(b,"fi"));
    for (const t of topics) $("topic").add(new Option(t,t));
    $("query").value="";
    $("only").checked=false;
    $("rows").replaceChildren(...lists[mode].map(makeRow));
    arrange();
    refresh();
  }

  function toggle(id,on) {
    if (on) selected.set(id,entries.get(id).version);
    else selected.delete(id);
    refresh(true);
  }
  function move(id,delta) {
    const ids=[...selected.keys()];
    const from=ids.indexOf(id), to=from+delta;
    if (to<0 || to>=ids.length) return;
    [ids[to],ids[from]]=[ids[from],ids[to]];
    selected=picks[mode]=new Map(ids.map(key=>[key,selected.get(key)]));
    refresh(true);
    const buttons=$("order").children[to].querySelectorAll("button");
    const focus=buttons[delta<0 ? 1 : 2];
    (focus.disabled ? buttons[0] : focus).focus();
  }
  function order() {
    const rows=[];
    let i=0;
    for (const [id,version] of selected) {
      const current=entries.get(id);
      const li=el("li");
      const action=(text,label,handler,disabled=false)=>{
        const button=el("button",text);
        button.title=label;
        button.setAttribute("aria-label",label+" · "+id);
        button.disabled=disabled;
        button.onclick=handler;
        li.append(button);
        return button;
      };
      const title=current ? current.t.title : id;
      const name=action(title,title,()=>showRow(id),!current);
      name.className="nameButton";
      action("↑","Siirrä ylemmäs",()=>move(id,-1),i===0);
      action("↓","Siirrä alemmas",()=>move(id,1),i===selected.size-1);
      action("×","Poista",()=>toggle(id,false));
      if (current?.version!==version) {
        const problem=el("div",undefined,"changed");
        if (current) {
          const accept=el("button","Käytä uutta versiota","text");
          accept.onclick=()=>toggle(id,true);
          problem.append(id+" on muuttunut. ",accept);
        } else {
          const related=stories.filter(r=>r.t.observations.includes(id)).map(r=>r.t.id);
          problem.textContent=used.has(id) ? "Mukana luonnoksessa "+related.join(", ")+". Poista listalta." :
            "Puuttuu aineistosta. Poista listalta.";
        }
        li.append(problem);
      }
      rows.push(li);
      i++;
    }
    $("order").replaceChildren(...rows);
    $("order").hidden=rows.length===0;
    $("qty").textContent=rows.length;
    $("startHint").hidden=!!rows.length;
    $("resetList").disabled=!rows.length;
  }

  function update() {
    const items=[...selected.keys()].map(id=>entries.get(id)?.t).filter(Boolean);
    const pending=[...selected].filter(([id,version])=>entries.get(id)?.version!==version).map(([id])=>id);
    const incomplete=items.filter(t=>!entries.get(t.id).complete).map(t=>t.id);
    const word=$("word").checked;
    const isIdeas=mode==="ideas";
    const title=workTitle.value, intro=lead.value;
    const problems=[];
    let printTotal=0;
    refs=references(items);
    $("review").hidden=!pending.length;
    $("review").textContent="Tarkista muuttuneet ja puuttuvat valinnat ennen lataamista ("+pending.join(", ")+").";
    if (isIdeas) {
      file={name:prefix+"_aiheet.txt",text:refs};
      $("jump").textContent="Aiheet ("+selected.size+")";
    } else {
      const result=compose(items,title,intro,word);
      const {total}=result;
      printTotal=total;
      file={name:word ? prefix+"_Word-malliin.txt" : prefix+"_tyo.txt",text:result.text};
      $("bodyCount").textContent="Leipäteksti "+number(result.body);
      $("total").textContent=number(total);
      $("progress").value=total;
      $("meter").classList.toggle("over",total>goal);
      $("balance").textContent=total>goal ? "Yli "+number(total-goal) : "Tilaa "+number(goal-total);
      $("jump").textContent="Kooste ("+selected.size+") · "+number(total)+" merkkiä";
      const size=count(intro);
      $("leadSize").textContent=size+" / 100";
      $("leadSize").classList.toggle("warning",size>100);
      $("formatNote").textContent=word ? "Ilman UUT-tunnuksia. Tarkista lähteet ennen viimeistelyä Wordissa." :
        "UUT-tunnukset säilyvät väliotsikoissa.";
      if (!title.trim() || !intro.trim()) problems.push("Täytä otsikko ja ingressi.");
      if (invalid(title) || invalid(intro)) problems.push("Poista kulmasulkeet, rivinvaihdot ja ohjausmerkit otsikosta ja ingressistä.");
      if (size>100) problems.push("Lyhennä ingressiä "+(size-100)+" merkkiä Word-mallia varten.");
      if (incomplete.length) problems.push("Lähdeviite puuttuu ("+incomplete.join(", ")+"). Tarkista valinta.");
    }
    const blocked=!selected.size || !!pending.length;
    $("refs").disabled=blocked;
    $("download").disabled=$("preview").disabled=blocked || (!isIdeas &&
      (!plain(title) || !plain(intro) || (word && (count(intro)>100 || !!incomplete.length))));
    updatePhotos({isIdeas,blocked:$("download").disabled,items,title,text:file.text,total:printTotal});
    $("validation").hidden=!problems.length;
    $("validation").textContent=problems.join(" ");
  }
  function refresh(changed=false) {
    filter();
    order();
    update();
    if (changed) {
      $("message").textContent="";
      persist();
    }
  }

  $("query").oninput=$("topic").onchange=$("only").onchange=filter;
  $("selectAll").onclick=()=>{
    for (const {t:{id}} of lists[mode]) {
      if (!marks.get(id).row.hidden && !selected.has(id)) selected.set(id,entries.get(id).version);
    }
    refresh(true);
  };
  $("columns").onclick=event=>{
    const button=event.target.closest("button");
    if (!button) return;
    const {key,descending}=sorting[mode];
    sorting[mode]={key:button.dataset.sort,descending:button.dataset.sort===key && !descending};
    arrange();
  };
  $("clear").onclick=()=>{
    subset=null;
    $("query").value="";
    $("only").checked=false;
    $("topic").value="";
    filter();
  };
  $("resetList").onclick=()=>{
    if (confirm("Poistetaanko kaikki tämän listan valinnat?")) {
      selected.clear();
      refresh(true);
    }
  };
  workTitle.oninput=lead.oninput=()=>{update();persist()};
  $("word").onchange=$("work").onchange=update;
  new IntersectionObserver(([entry])=>{$("jump").hidden=entry.isIntersecting}).observe($("basket"));
  $("jump").onclick=()=>{$("basket").scrollIntoView();$("basket").focus({preventScroll:true})};
  $("backList").onclick=()=>{$("pool").scrollIntoView();$("pool").focus({preventScroll:true})};
  $("preview").onclick=()=>{
    $("previewText").textContent=file.text;
    $("previewName").textContent=file.name;
    $("dialog").showModal();
    $("previewText").scrollTop=0;
  };
  $("close").onclick=()=>$("dialog").close();
  $("downloadPreview").onclick=$("download").onclick=()=>download(file.name,file.text);
  $("refs").onclick=()=>download(prefix+"_lahteet.txt",refs);
  $("save").onclick=()=>download(mode==="stories" ? prefix+"_valinnat.json" : prefix+"_aihevalinnat.json",
    JSON.stringify(packet(mode),null,2),"application/json");
  $("load").onclick=()=>$("file").click();
  $("file").onchange=async()=>{
    const input=$("file").files[0];
    if (!input) return;
    $("file").value="";
    try {
      if (input.size>5000000) throw Error("Koko");
      const saved=restore(await input.text());
      const target=saved.kind==="ideas" ? "lisäaiheiden" : "uutisten";
      const edits=saved.kind==="stories" &&
        (workTitle.value!==workTitle.defaultValue || lead.value!==lead.defaultValue);
      if ((edits || picks[saved.kind].size) && !confirm("Korvataanko "+target+" nykyiset valinnat tiedoston valinnoilla?")) return;
      apply(saved);
      switchTo(saved.kind);
      $("only").checked=selected.size>0;
      filter();
      persist();
      $("message").textContent="Tiedostosta avattiin "+selected.size+" valintaa.";
    } catch { $("message").textContent="Tiedosto ei kelpaa. Avaa numeron "+issue+" valintatiedosto (JSON)."; }
  };

  showIssueSummary(sources, news, !!embedded);
  $("workspace").hidden=false;
  $("offline").hidden=!!embedded;
  $("offline").onclick=async()=>{
    $("offline").disabled=true;
    try { await offline(data); }
    catch { alert("Offline-tiedostoa ei saatu ladattua. Tarkista verkkoyhteys."); }
    finally { $("offline").disabled=false; }
  };
  function openLink() {
    const id=location.hash.slice(1).toUpperCase();
    const ids=id.startsWith("AIHEET=") ? id.slice(7).split(",") : [];
    const limit=ids.length && ids.every(isSource) ? new Set(ids) : null;
    switchTo(limit || !stories.length || id==="AIHEET" || (isSource(id) && entries.has(id)) ? "ideas" : "stories",limit);
    if (marks.has(id)) showRow(id);
  }
  openLink();
  window.addEventListener("hashchange",()=>{if (location.hash!=="#top") openLink()});
}

function help(show) {
  $("help").hidden=!show;
  $("about").setAttribute("aria-expanded",String(show));
}
$("about").onclick=()=>help($("help").hidden);
$("closeHelp").onclick=()=>{help(false);$("about").focus()};
async function init() {
  try {
    const data=embedded ? JSON.parse(embedded.textContent) :
      await Promise.all(["numero","uutiset","lahteet"].map(async name=>{
        const response=await fetch("../"+name+".json",{cache:"no-cache"});
        if (!response.ok) throw Error("Lataus");
        return response.json();
      }));
    start(data);
  } catch {
    $("failure").hidden=false;
    $("workspace").hidden=true;
    $("stamp").textContent="Aineiston avaaminen epäonnistui";
  }
}
init();
