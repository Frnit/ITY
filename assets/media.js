"use strict";

const $ = id=>document.getElementById(id);
const el = (tag,text,cls)=>{
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (cls) node.className=cls;
  return node;
};
const link = (url,text,cls)=>{
  const a=el("a",text,cls);
  a.href=url;
  if (url.startsWith("https://")) {
    a.target="_blank";
    a.rel="noopener noreferrer nofollow";
    a.append(" ↗");
  }
  return a;
};
const fold = s=>s.toLocaleLowerCase("fi").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
  .replace(/\b(uut|kuv)[ -]+(?=\d)/g,"$1");
const fiDate = s=>s.split("-").reverse().map(Number).join(".");
const storyURL = id=>"../uutiset/#"+id;

function start(settings,news,bank) {
  const {issue,prefix,title}=settings;
  const stories=new Map(news.items.filter(t=>!t.mergedInto).map(t=>[t.id,t]));
  const all=bank.items, pictures=all.filter(MediaBank.picture);
  const related=new Set(all.flatMap(p=>p.stories));
  $("stamp").textContent="Päivitetty "+fiDate(bank.updated);
  $("status").textContent=pictures.length+(pictures.length===1?" kuva":" kuvaa")+" · "+(all.length-pictures.length)+(all.length-pictures.length===1?" linkki":" linkkiä");
  if (pictures.some(MediaBank.needsNotice)) {
    const bottom=document.querySelector(".coda"), note=el("p",MediaBank.disclaimer);
    note.lang="en";
    bottom.append(note,link("https://www.dvidshub.net/about/copyright","DVIDSin käyttöehdot"));
  }
  if (!all.length) {
    showWaiting("Kuvat tulevat tähän",settings.waiting || "Numerossa ei vielä ole kuvaehdokkaita.");
    return;
  }
  const filters=Array.from(document.querySelectorAll("[data-show]"));
  let mode="all", active=new Map(), own=new Set(), storage=true;
  const cards=[];
  const storageError=()=>{
    storage=false;
    $("notice").textContent="Valinnat eivät siirry sivulta toiselle. Voit ladata kuvatekstit tästä näkymästä.";
  };
  function readSession(){
    try {
      const result=MediaBank.restore(prefix,bank);
      active=result.active;
      if (result.changed) {
        $("notice").textContent="Kuvatiedot muuttuivat. Tarkista ja valitse muuttuneet kuvat uudelleen.";
        MediaBank.store(prefix,[...active.values()]);
      }
      const state=JSON.parse(sessionStorage.getItem(prefix+".koosta.1.stories") || "null");
      own=new Set();
      if (state?.issue===issue && state.kind==="stories" && Array.isArray(state.items)) {
        for (const p of state.items) if (stories.has(p.id)) own.add(p.id);
        if (typeof state.title==="string" && state.title.trim()) $("art").value=state.title;
      }
    } catch { storageError(); }
  }
  function persist(){
    try { MediaBank.store(prefix,[...active.values()]); }
    catch { storageError(); }
    render();
  }

  function refs(p) {
    const row=el("div",undefined,"refs");
    row.append(link("#"+p.id,p.id));
    for (const id of p.stories) row.append(link(storyURL(id),id));
    return row;
  }
  function sourceRefs(p) {
    const row=el("div",undefined,"refs");
    const observations=new Set(p.stories.flatMap(id=>stories.get(id).observations));
    row.append(el("span","Jutun lähteet"));
    for (const s of observations) row.append(link("../#"+s,s));
    return row;
  }
  function usage(p) {
    if (p.license==="Army.mil") return "Nimeä kuvaaja ja U.S. Army. Noudata lähdesivun käyttöehtoja.";
    if (p.license==="Public domain" || p.license==="CC0") return "Säilytä kuvalähde ja tekijä kuvatekstissä.";
    return "Nimeä tekijä ja lähde, linkitä lisenssiin ja kerro muutoksista."+
      (p.license.includes("BY-SA") ? " Jaa muunnelma samalla tai yhteensopivalla lisenssillä." : "");
  }
  function photoButton(p,caption,credit,full) {
    const open=el("button",undefined,"photo");
    open.setAttribute("aria-label","Suurenna kuva – "+p.title);
    const img=el("img");
    img.loading="lazy";
    img.alt=p.caption;
    img.src="kuvat/"+p.preview+"?v="+p.sha1.slice(0,10);
    const icon=el("span");
    icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#magn"/><path d="M7.5 10.6h6.2m-3.1-3v6"/></svg>';
    open.append(img,icon);
    open.onclick=()=>{
      $("pictureTitle").textContent=p.title;
      const big=img.cloneNode();
      big.loading="eager";
      if (MediaBank.graphic(p)) big.src=MediaBank.downloadURL(p);
      $("large").replaceChildren(big);
      $("legend").replaceChildren(caption.cloneNode(true),credit.cloneNode(true),link(p.source,p.work),full.cloneNode(true));
      $("light").showModal();
    };
    return open;
  }
  function pressInfo(p) {
    const info=el("div",undefined,"pressInfo");
    info.append(el("strong","Vain uutiskäyttöön"),el("p",p.note),link(p.source,"Katso kuva julkaisijan sivulla"));
    return info;
  }
  function shot(p,card) {
    const editorial=MediaBank.editorial(p), graphic=MediaBank.graphic(p);
    const box=el("div",undefined,"inside");
    const heading=el("h3",p.title), sub=el("div",undefined,"sub");
    for (const id of p.stories) sub.append(link(storyURL(id),stories.get(id).title));
    const caption=el("p",undefined,"caption");
    caption.append(el("b",MediaBank.kind(p)+". "),p.caption);
    const credit=el("div",undefined,"credit");
    if (graphic) credit.append(p.credit);
    else credit.append(p.credit+" · ",link(p.terms,p.license));
    const details=el("details");
    details.append(el("summary","Kuvan käyttö ja lähteet"));
    if (!editorial) {
      if (p.note) details.append(el("p",p.note));
      if (p.origin) details.append(link(p.origin,"Alkuperäinen video"));
      if (p.changes) details.append(el("p",p.changes));
      if (graphic) details.append(link(p.terms,"Aineiston käyttöehdot"));
      else details.append(el("p",usage(p)));
    }
    const method=editorial ? "Kuva haetaan julkaisijalta uutisen ZIP-pakettiin." : "Lähteen pienoiskuva ilman lisärajausta.";
    if (!graphic) details.append(link(p.source,p.work));
    details.append(el("p",(graphic ? p.license+". " : method)+" Tarkistettu "+fiDate(p.checked)+"."),sourceRefs(p));
    const choose=el("div",undefined,"pickbar"), label=el("label");
    const check=el("input"), mark=el("span");
    check.type="checkbox";
    check.setAttribute("aria-label","Valitse kuva – "+p.title);
    check.onchange=()=>{
      if (check.checked) active.set(p.id,p);
      else active.delete(p.id);
      persist();
    };
    label.append(check,mark);
    choose.append(label,editorial || graphic ? link(storyURL(p.stories[0]),"Avaa uutinen") : link(p.source,"Kuvasivu"));
    const full=el("div",undefined,"full");
    const local=MediaBank.localCopy(p);
    const format=MediaBank.extension(p).toUpperCase();
    if (editorial) {
      full.append(el("span",format+" · uutisen ZIP-pakettiin"));
    } else {
      const file=link(MediaBank.downloadURL(p),local || graphic ? "Lataa "+format :"Alkuperäinen "+format);
      if (local || graphic) file.download=p.preview;
      full.append(file);
    }
    full.append(el("span",p.width+" × "+p.height+" px"));
    box.append(refs(p),heading,sub,caption,credit,details,choose,full);
    card.append(editorial ? pressInfo(p) : photoButton(p,caption,credit,full),box);
    return {check,mark};
  }
  function reference(p,card){
    const summary=el("div");
    summary.append(refs(p),el("h3",p.title));
    for (const id of p.stories) summary.append(link(storyURL(id),stories.get(id).title,"related"));
    summary.append(el("div",p.credit,"credit"),sourceRefs(p));
    const terms=el("div"), links=el("div",undefined,"otherlinks");
    links.append(link(p.source,"Katso lähdesivulla"));
    if (p.terms) links.append(link(p.terms,"Käyttöoikeuden peruste"));
    terms.append(el("div",p.status,"condition"),el("p",p.note),links);
    card.append(summary,terms);
  }
  for(const p of all) {
    const hasImage=MediaBank.picture(p);
    const card=el("article",undefined,hasImage?"shot":"refonly");
    card.id=p.id;
    const controls=hasImage ? shot(p,card) : reference(p,card);
    const terms=fold([p.id,p.title,p.caption,p.note,p.work,p.credit,p.license,p.status,
      hasImage?MediaBank.kind(p):"",...p.stories.flatMap(id=>{
        const t=stories.get(id);
        return [id,t.title,t.topic,...t.observations];
      })].join(" "));
    cards.push({p,card,terms,controls,hasImage});
    $(hasImage?"tiles":"links").append(card);
  }

  const labels={all:"Kaikki",pics:"Kuvat",links:"Vain linkki",stories:"Omat uutiset",chosen:"Valitut kuvat"};
  function render() {
    const words=fold($("query").value.trim()).split(/\s+/);
    const counts={all:0,pics:0,links:0,stories:0,chosen:0};
    const ids=[...active.keys()];
    let pics=0, links=0;
    for(const {card,p,terms,controls,hasImage} of cards) {
      const flags={all:true,pics:hasImage,links:!hasImage,stories:p.stories.some(id=>own.has(id)),chosen:active.has(p.id)};
      const match=words.every(word=>terms.includes(word));
      if (match) for(const [key,flag] of Object.entries(flags)) if (flag) counts[key]++;
      card.hidden=!match || !flags[mode];
      if (!card.hidden) { if (hasImage) pics++;else links++; }
      if (controls) {
        card.classList.toggle("chosen",flags.chosen);
        controls.check.checked=flags.chosen;
        controls.mark.textContent=flags.chosen?"Valittu · "+(ids.indexOf(p.id)+1):"Valitse";
      }
    }
    for (const b of filters) {
      const key=b.dataset.show;
      b.setAttribute("aria-pressed",String(key===mode));
      b.textContent=labels[key]+" ("+counts[key]+")";
    }
    $("count").textContent=active.size;
    $("openExport").disabled=$("deselect").hidden=!active.size;
    $("tiles").hidden=!pics;
    $("refsOnly").hidden=!links;
    $("empty").hidden=!!(pics+links);
    $("empty").querySelector("h3").textContent=mode==="stories"&&!own.size ?
      "Valitse ensin jutut Uutisvalitsimessa." : mode==="chosen"&&!active.size ?
      "Et ole vielä valinnut kuvia." : "Ei hakua vastaavia kuvia";
    $("feedback").textContent=(pics+links)+" / "+all.length+" ehdokasta · Uutisia, joilla on kuva tai linkki "+related.size+" / "+stories.size;
  }
  function navigate(){
    const hash=location.hash.slice(1).toUpperCase();
    if (hash==="TOP") return;
    $("query").value=/^(?:(?:UUT|KUV)-|S)\d{3,6}$/.test(hash)?hash:"";
    mode=hash==="VALITUT" && own.size ? "stories" : "all";
    render();
  }
  function clearHash(){if (location.hash) history.replaceState(null,"",location.pathname+location.search);}
  $("query").oninput=()=>{clearHash();render()};
  for (const b of filters) b.onclick=()=>{mode=b.dataset.show;clearHash();render()};
  $("clearFilter").onclick=()=>{clearHash();navigate();$("query").focus()};
  $("deselect").onclick=()=>{active.clear();persist()};
  $("art").value=title;
  const heading=()=>$("art").value.trim()||title;
  const preview=()=>{$("manifest").textContent=MediaBank.manifest([...active.values()],heading())};
  $("art").oninput=preview;
  $("openExport").onclick=()=>{preview();$("exportBox").showModal()};
  $("download").onclick=()=>MediaBank.saveText([...active.values()],heading());
  for(const button of document.querySelectorAll("dialog .x")) button.onclick=()=>button.closest("dialog").close();
  window.addEventListener("hashchange",navigate);
  window.addEventListener("pageshow",e=>{if(e.persisted && storage){readSession();render()}});
  readSession();
  navigate();
  $("gallery").hidden=false;
}

$("about").onclick=()=>{
  const help=$("help");
  help.hidden=!help.hidden;
  $("about").setAttribute("aria-expanded",String(!help.hidden));
};
$("closeHelp").onclick=()=>{$("about").click();$("about").focus()};
async function init(){
  const [settings,news]=await Promise.all(["numero","uutiset"].map(async k=>{
    const r=await fetch("../"+k+".json",{cache:"no-cache"});
    if(!r.ok) throw Error("Aineisto puuttuu");
    return r.json();
  }));
  start(openIssue(settings),news,await MediaBank.load(settings.issue,news));
}
init().catch(()=>{
  $("failure").hidden=false;
  $("stamp").textContent="Aineiston avaaminen epäonnistui";
});
