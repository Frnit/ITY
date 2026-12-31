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

function start(settings,data) {
  if(data.issue !== settings.issue || (!data.items.length && !settings.waiting))throw Error("Aineisto");
  if(!data.items.length){
    showWaiting("Luonnoksia ei vielä ole","Numeron "+settings.issue+" uutisluonnokset tulevat tälle sivulle, kun ensimmäiset jutut on kirjoitettu.");
    return;
  }
  const items = data.items.slice();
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
  showIssueSummary(null, data);
  const total=items.filter(t=>!t.mergedInto).length;
  // Täydennä otsake estämättä luonnosten avaamista.
  fetch("../lahteet.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(sources=>{
    if(sources?.issue===data.issue && Array.isArray(sources.entries))
      showIssueSummary(sources, data);
  }).catch(()=>{});
  const topics = [...new Set(items.map(t=>t.topic))].sort((a,b)=>a.localeCompare(b,"fi"));
  topics.forEach(t=>$("topic").add(new Option(t,t)));
  let current, hits=items, timer;
  const text = (a,b) => a.localeCompare(b,"fi",{sensitivity:"base",numeric:true});
  const byId = (a,b) => text(a.id,b.id);
  // Lajittelu toimii kuten lähdetaulukossa: ensin nouseva, toisella painalluksella laskeva.
  const orders = {
    id:()=>0,
    date:(a,b)=>text(a.date,b.date),
    title:(a,b)=>text(a.title,b.title),
    chars:(a,b)=>characters(a)-characters(b)
  };
  let sort="date", descending=true;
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
      meta.textContent=t.id+" · "+fmt(t.date)+(t.mergedInto?"":" · "+characters(t)+" merkkiä");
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
    const found=hits.filter(t=>!t.mergedInto).length;
    $("matches").textContent=hits.length===items.length?"Kaikki "+total+" luonnosta":found+" / "+total+" luonnosta";
    $("browseLabel").textContent="Selaa ja hae ("+found+")";
    $("clear").hidden=!$("query").value&&!$("topic").value;
  }
  function show(t,move=false,missing=false){
    current=t;
    if(move)browse(false);
    contents(true);
    $("story").hidden=!t;
    $("noMatch").hidden=!!t;
    document.title=t?t.title+" · "+t.id+" · ITY Uutistutka "+settings.issue:title;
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
    $("chars").textContent=t.mergedInto?"":characters(t)+" merkkiä";
    $("mark").textContent=t.mergedInto?"Yhdistetty":"Luonnos";
    $("openMedia").href="../media/#"+t.id;
    $("openMedia").hidden=!!t.mergedInto;
    $("openSelector").hidden=$("references").hidden=!!t.mergedInto;
    $("category").textContent=t.topic;
    $("copyLabel").textContent="Kopioi linkki";
    $("address").hidden=true;
    $("body").replaceChildren(...t.paragraphs.map(p=>{
      const el=document.createElement("p");el.textContent=p;return el;
    }));
    if(t.mergedInto)$("body").append(link("#"+t.mergedInto,"Avaa "+t.mergedInto));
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
  function arrange(){
    const sign=descending?-1:1;
    items.sort((a,b)=>sign*(orders[sort](a,b)||byId(a,b)));
    hits=items.filter(t=>hits.includes(t));
    for(const button of $("columns").children){
      const active=button.dataset.sort===sort,name=button.textContent;
      button.className=active?(descending?"descending":"ascending"):"";
      button.setAttribute("aria-pressed",String(active));
      button.setAttribute("aria-label",name+(active?(descending?", laskeva järjestys":", nouseva järjestys"):""));
      button.querySelector("use").setAttribute("href",active?"#down":"#updown");
    }
    if(current)show(current);else contents(false);
    $("titles").scrollTop=0;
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
  $("columns").onclick=e=>{
    const button=e.target.closest("button");if(!button)return;
    descending=button.dataset.sort===sort&&!descending;
    sort=button.dataset.sort;
    arrange();
  };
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
  arrange();
  locate(false);
}
Promise.all(["numero","uutiset"].map(name=>fetch("../"+name+".json",{cache:"no-cache"}).then(r=>{
  if(!r.ok)throw Error("Aineiston lataus");
  return r.json();
}))).then(([settings,data])=>start(openIssue(settings),data)).catch(()=>{
  $("reader").hidden=true;$("failure").hidden=false;$("stamp").textContent="Lataus epäonnistui";
});
