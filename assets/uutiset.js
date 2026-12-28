"use strict";

const $ = id => document.getElementById(id);
const small = matchMedia("(max-width: 800px)");
const fmt = iso => iso.split("-").reverse().map(Number).join(".");
const normalize = str => str.toLocaleLowerCase("fi").normalize("NFD")
  .replace(/[\u0300-\u036f]/g,"").replace(/[–—-]/g," ");
const characters = t => Array.from(t.paragraphs.join("").normalize("NFC")).length;
const requested = () => location.hash.slice(1).toUpperCase();
const link = (href,label) => {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = label;
  return a;
};
const icon = name => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  const use = document.createElementNS(svg.namespaceURI,"use");
  use.setAttribute("href","#"+name);
  svg.setAttribute("aria-hidden","true");
  svg.append(use);
  return svg;
};
function help(show) {
  $("help").hidden = !show;
  $("about").setAttribute("aria-expanded",String(show));
}
$("about").onclick = () => help($("help").hidden);
$("closeHelp").onclick = () => {help(false);$("about").focus()};
$("topLink").onclick = e => {e.preventDefault();scrollTo(0,0);$("about").focus({preventScroll:true})};

function start(data) {
  if(data.issue !== "1/2027" || !data.items.length)throw Error("Aineisto");
  const items = data.items.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  const terms = new Map();
  for(const t of items){
    if(!/^UUT-\d{3,6}$/.test(t.id) || terms.has(t.id) || !t.title ||
       !t.paragraphs.length || !t.observations.every(s=>/^S\d{3,6}$/.test(s)))throw Error("Tunnus tai teksti");
    for(const l of t.links){
      const u = new URL(l.url);
      if(u.protocol!=="https:"||u.username||u.password)throw Error("Lähde");
    }
    terms.set(t.id,normalize([t.id,t.id.replace("-",""),t.title,t.topic,...t.observations,
      ...t.paragraphs,...t.links.map(l=>l.label)].join(" ")));
  }
  $("stamp").textContent="Päivitetty "+fmt(data.updated);
  $("status").textContent=items.length+" luonnosta";
  const topics = [...new Set(items.map(t=>t.topic))].sort((a,b)=>a.localeCompare(b,"fi"));
  topics.forEach(t=>$("topic").add(new Option(t,t)));
  let current, hits=items, timer;
  const title = document.title;

  function browse(open) {
    $("browse").setAttribute("aria-expanded",String(open));
    $("catalog").hidden=small.matches&&!open;
    if(open)$("query").focus({preventScroll:true});
  }
  $("browse").onclick=()=>browse($("catalog").hidden);
  small.addEventListener("change",()=>browse(false));
  browse(false);

  function contents(reveal){
    const labels = hits.map(t=>{
      const a = link("#"+t.id,"");
      const meta=document.createElement("span");
      meta.textContent=t.id+"  ·  "+fmt(t.date);
      a.append(meta,document.createTextNode(t.title));
      if(t===current)a.setAttribute("aria-current","page");
      return a;
    });
    const list=$("titles");
    list.replaceChildren(...labels);
    const active=list.querySelector("[aria-current]");
    if(active && reveal && !small.matches){
      const y=active.getBoundingClientRect().top-list.getBoundingClientRect().top;
      if(y<0||y+active.offsetHeight>list.clientHeight)list.scrollTop+=y-12;
    }
    $("matches").textContent=hits.length===items.length?"Kaikki "+items.length+" luonnosta":hits.length+" / "+items.length+" luonnosta";
    $("browseLabel").textContent="Selaa ja hae ("+hits.length+")";
    $("clear").hidden=!$("query").value&&!$("topic").value;
  }
  function show(t,move=false,missing=false){
    current=t;
    if(move)browse(false);
    contents(true);
    $("story").hidden=!t;
    $("noMatch").hidden=!!t;
    document.title=t?t.title+" · "+t.id+" · ITY 1/2027":title;
    if(!t){
      $("noMatch").querySelector("h2").textContent=missing?"Luonnosta ei löytynyt":"Ei osumia";
      $("noMatch").querySelector("p").textContent=missing?"Tarkista linkin UUT-tunnus.":"Kokeile toista hakusanaa tai muuta aihepiiriä.";
      return;
    }
    $("uut").textContent=t.id;
    $("openSelector").href="../koosta/#"+t.id;
    $("headline").textContent=t.title;
    $("version").dateTime=t.date;
    $("version").textContent=fmt(t.date);
    $("chars").textContent=characters(t)+" merkkiä";
    $("category").textContent=t.topic;
    $("copyLabel").textContent="Kopioi linkki";
    $("address").hidden=true;
    $("body").replaceChildren(...t.paragraphs.map(p=>{
      const el=document.createElement("p");el.textContent=p;return el;
    }));
    $("observations").replaceChildren(...t.observations.map(id=>{
      const a=link("../#"+id,id);a.append(icon("arrow"));return a;
    }));
    $("originals").replaceChildren(...t.links.map(l=>{
      const li=document.createElement("li"),a=link(l.url,l.label);
      a.target="_blank";a.rel="noopener noreferrer nofollow";
      a.append(icon("ext"));li.append(a);return li;
    }));
    const i=hits.indexOf(t);
    $("position").textContent=(i+1)+" / "+hits.length;
    for(const [id,n] of [["before",i-1],["after",i+1]]){
      const a=$(id);
      if(hits[n]){
        a.href="#"+hits[n].id;a.title=hits[n].title;a.removeAttribute("aria-disabled");
      }else{
        a.removeAttribute("href");a.removeAttribute("title");a.setAttribute("aria-disabled","true");
      }
    }
    if(move){
      $("headline").focus({preventScroll:true});
      const top=$("reader").getBoundingClientRect().top;
      if(top<0||top>innerHeight*.45)$("reader").scrollIntoView({block:"start"});
    }
  }
  function reset(){
    $("query").value="";$("topic").value="";hits=items;
  }
  function filter(){
    const tokens=normalize($("query").value.trim()).replace(/\buut\s+(?=\d{3,6}\b)/g,"uut").split(/\s+/).filter(Boolean);
    hits=items.filter(t=>(!$("topic").value||$("topic").value===t.topic)
      &&tokens.every(w=>terms.get(t.id).includes(w)));
    $("titles").scrollTop=0;
    const t=hits[0];
    history.replaceState(null,"",location.pathname+location.search+(t?"#"+t.id:""));
    show(t);
  }
  function locate(move){
    const id=requested();
    if(!id)reset();
    const t=id?items.find(t=>t.id===id):items[0];
    if(!hits.includes(t))reset();
    show(t,move,!t);
  }
  $("query").oninput=$("topic").onchange=filter;
  $("clear").onclick=()=>{reset();filter();$("query").focus()};
  $("all").onclick=()=>{reset();filter();browse(false)};
  $("titles").onclick=e=>{
    const a=e.target.closest("a");
    if(a&&a.hash===location.hash&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
      e.preventDefault();show(current,true);
    }
  };
  $("query").onkeydown=e=>{
    if(e.key==="Enter"&&current){e.preventDefault();show(current,true)}
    if(e.key==="Escape"&&!$("query").value&&small.matches){browse(false);$("browse").focus()}
  };
  $("copy").onclick=async()=>{
    const draft=current,url=new URL("#"+draft.id,location.href).href;
    clearTimeout(timer);
    try{
      await navigator.clipboard.writeText(url);
      if(current!==draft)return;
      $("copyLabel").textContent="Kopioitu";
      timer=setTimeout(()=>{$("copyLabel").textContent="Kopioi linkki"},2400);
    }catch{
      if(current!==draft)return;
      $("address").value=url;$("address").hidden=false;$("address").select();
      $("copyLabel").textContent="Kopioi osoite alta";
    }
  };
  window.addEventListener("hashchange",()=>locate(true));
  $("reader").hidden=false;
  locate(false);
}
fetch("../uutiset.json").then(r=>{
  if(!r.ok)throw Error("Aineiston lataus");
  return r.json();
}).then(start).catch(()=>{
  $("reader").hidden=true;$("failure").hidden=false;$("stamp").textContent="Lataus epäonnistui";
});
