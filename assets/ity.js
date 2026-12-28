"use strict";
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const tag=s=>'<span class="tag">'+esc(s)+'</span>';
const fmt=s=>s?s.split("-").reverse().map(Number).join("."):"—";
const norm=s=>s.toLocaleLowerCase("fi").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[’'–-]/g," ");
const num=24;
const mnames=["tammikuu","helmikuu","maaliskuu","huhtikuu","toukokuu","kesäkuu","heinäkuu","elokuu","syyskuu","lokakuu","marraskuu","joulukuu"];
const options=(id,v)=>{for(const [k,l] of v)$(id).add(new Option(l,k))};
function help(show){$("help").hidden=!show;$("about").setAttribute("aria-expanded",String(show))}
$("about").onclick=()=>help($("help").hidden);
$("closeHelp").onclick=()=>{help(false);$("about").focus()};
$("topLink").onclick=e=>{e.preventDefault();scrollTo(0,0)};
function start(settings,data){
 if(data.issue!==settings.issue)throw Error("Väärä numero");
 if(!data.entries.length){
   if(!settings.waiting)throw Error("Tyhjä aineisto");
   showWaiting("Tiedonkeruu ei ole vielä alkanut",settings.waiting);
   return;
 }
 const {entries,types,subjects,sources}=data;
 const lookup=new Map(entries.map(e=>[e.id,e]));
 const drafts=new Map();
 function storyLinks(id,full=false){
   return (drafts.get(id)||[]).map(t=>'<a class="storyref" href="./uutiset/#'+t.id+'" title="'+esc(t.title)+'">'+(full?'Lue luonnos '+t.id+' · '+esc(t.title):t.id)+' ↗</a>').join(' ');
 }
 // Sarakkeet: otsikko, luokka, nouseva ja laskeva lajittelu (arvot ovat samat kuin Järjestä-valikossa).
 const columns={
   obs:[["Tunnus","id","id","desc"],["Viitepäivä","date","old","new"],["Aihe","","az","za"],["Lähde","source","src","srcdesc"]],
   refs:[["Lähde","pub","az","za"],["Viitepäivä","date","old","new"],["Havainto","","obsaz","obsza"],["Lähdetyyppi","cats","type","typedesc"]]
 };
 let mode="obs",page=0,current="",results=[];
 const compare=(a,b)=>a.localeCompare(b,'fi',{sensitivity:'base',numeric:true});
 const sorted=obj=>Object.entries(obj).sort((a,b)=>compare(a[1],b[1]));
 const srcText={},entryText={},allRefs={},summaries=new Map();
 for(const [id,s] of Object.entries(sources)){
   const u=new URL(s.url);
   if(u.protocol!=="https:"||u.username||u.password)throw Error('URL');
   s.short=u.hostname.replace(/^www\./,'')+u.pathname+u.search+u.hash;
   srcText[id]=norm([s.name,s.short,types[s.kind]].join(" "));
   allRefs[id]=[];
 }
 entries.forEach((e,i)=>{
   e.dates.sort();e.date=e.dates.at(-1)||"";
   e.links.forEach(id=>allRefs[id].push(e.id));
   e.i=i;
   entryText[e.id]=norm([e.id,settings.prefix+"-"+e.id,e.label,subjects[e.subject],e.dates.map(fmt).join(" "),e.dates.join(' ')].join(" "));
 });
 const months=Array.from(new Set(entries.flatMap(e=>e.dates.map(d=>d.slice(0,7))))).sort().reverse();
 options("subject",sorted(subjects));options("kind",sorted(types));
 options("month",[...months.map(d=>[d,mnames[Number(d.slice(5))-1]+" "+d.slice(0,4)]),["none","Päivä puuttuu"]]);
 $("stamp").textContent="Päivitetty "+fmt(data.updated);
 $("status").textContent=Object.keys(subjects).length+" aihepiiriä";
 $("obs").querySelector("span").textContent=entries.length;
 $("refs").querySelector("span").textContent=Object.keys(sources).length;

 const ext=(id,label="")=>{
   const s=sources[id];
   return '<a class="out" target="_blank" rel="noopener noreferrer nofollow" href="'+esc(s.url)+'" title="'+esc(s.short)+'">'+esc(label||s.name)+icon('ext')+'</a>';
 };
 function sorts(){
   const old=$("sort").value;
   $("sort").replaceChildren();
   options("sort",[["new","Uusin päivä ensin"],["old","Vanhin päivä ensin"],...(mode==="obs"?[["az","Aihe A–Ö"],["za","Aihe Ö–A"],["src","Lähde A–Ö"],["srcdesc","Lähde Ö–A"],["id","Tunnus S001–"],["desc","Suurin tunnus ensin"]]
     :[["az","Julkaisija A–Ö"],["za","Julkaisija Ö–A"],["obsaz","Havainto A–Ö"],["obsza","Havainto Ö–A"],["type","Lähdetyyppi A–Ö"],["typedesc","Lähdetyyppi Ö–A"],["uses","Eniten havaintoja"]])]);
   if(Array.from($("sort").options).some(o=>o.value===old))$("sort").value=old;
 }
 function filter(){
   const words=norm($("q").value.trim()).replace(/\buut\s+(?=\d{3,6}\b)/g,"uut").split(/\s+/).filter(Boolean);
   const subject=$("subject").value,kind=$("kind").value,month=$("month").value,sort=$("sort").value;
   const tmp=[],bySource=new Map();
   for(const e of entries){
     if(subject&&e.subject!==subject)continue;
     if(month&&(month==="none"?e.dates.length:!e.dates.some(d=>d.startsWith(month))))continue;
     const missing=words.filter(w=>!entryText[e.id].includes(w));
     const links=e.links.filter(id=>(!kind||sources[id].kind===kind)&&missing.every(w=>srcText[id].includes(w)));
     if(!links.length)continue;
     tmp.push({...e,match:links});
     for(const id of links){
       const s=sources[id];
       if(!bySource.has(id))bySource.set(id,{id,date:"",label:s.name,related:[],flag:""});
       const item=bySource.get(id);item.related.push(e.id);
       if(item.date<e.date){item.date=e.date;item.flag=e.flag==="arvio"?"arvio":""}
     }
   }
   $("obs").querySelector("span").textContent=tmp.length;
   $("refs").querySelector("span").textContent=bySource.size;
   results=mode==="obs"?tmp:Array.from(bySource.values());
   const text={az:e=>e.label,src:e=>sources[e.match[0]].name,obsaz:e=>lookup.get(e.related[0]).label,type:e=>types[sources[e.id].kind]};
   const reversed={za:"az",srcdesc:"src",obsza:"obsaz",typedesc:"type"};
   const key=text[reversed[sort]||sort],dir=reversed[sort]?-1:1;
   results.sort((a,b)=>{
     if(key)return dir*compare(key(a),key(b))||compare(a.label,b.label)||compare(a.id,b.id);
     if(sort==="id")return compare(a.id,b.id);
     if(sort==="desc")return compare(b.id,a.id);
     if(sort==="uses")return b.related.length-a.related.length||compare(a.label,b.label);
     if(!a.date!==!b.date)return !a.date?1:-1;
     return (sort==="old"?compare(a.date,b.date):compare(b.date,a.date))||(mode==="obs"?compare(b.id,a.id):compare(a.label,b.label));
   });
   for(const k of ["month","subject","kind"])$(k).classList.toggle("active",!!$(k).value);
   $("reset").disabled=!words.length&&!subject&&!kind&&!month;
 }
 const dateCell=e=>'<td class="date">'+fmt(e.date)+(e.flag==="arvio"?" *":"")+(e.dates?.length>1?'<small>+'+(e.dates.length-1)+(e.dates.length===2?' muu päivä':' muuta päivää')+'</small>':'')+'</td>';
 function row(e){
   const open=current===e.id,isObs=mode==="obs";
   let body;
   if(isObs){
     const n=e.links.length-1;
     body='<td class="id">'+e.id+'</td>'+dateCell(e)+'<td class="label"><span class="name">'+esc(e.label)+'</span><span class="tag">'+esc(subjects[e.subject])+' '+storyLinks(e.id)+'</span></td><td class="source">'+ext(e.match[0])+(n?'<span class="more">+'+n+'</span>':'')+'</td>';
   }else{
     const s=sources[e.id],first=lookup.get(e.related[0]);
     body='<td class="source">'+ext(e.id)+'<span class="suburl">'+esc(s.short)+'</span></td>'+dateCell(e)+'<td class="label"><span class="name">'+esc(first.label)+'</span>'+tag(e.related.join(" · "))+'</td><td class="cats">'+esc(types[s.kind])+'</td>';
   }
   return '<tr class="main '+(open?'open ':'')+(isObs?'':'ref')+'" id="'+e.id+'" data-id="'+e.id+'">'+body+'<td class="expand"><button class="fold" aria-expanded="'+open+'" aria-label="'+esc((open?'Sulje ':'Avaa ')+e.label)+'">'+icon('down')+'</button></td></tr>'+(open?detail(e):'');
 }
 function detail(e){
   const isObs=mode==="obs",s=sources[e.id];
   let h='<tr class="detail"><td colspan="5"><div class="panel">';
   h+='<div class="detailshead"><span>'+(isObs?(e.links.length===1?"1 lähde":e.links.length+" lähdettä"):"Lähteeseen liittyvät havainnot")+'</span><a href="#'+e.id+'" class="perma">Pysyvä linkki</a></div>';
   if(isObs){
     if(summaries.has(e.id))h+='<p class="summary">'+esc(summaries.get(e.id))+'</p>';
     if(drafts.has(e.id))h+='<div class="mini">'+storyLinks(e.id,true)+'</div>';
     if(e.dates.length>1)h+='<div class="mini">Kirjatut julkaisupäivät '+e.dates.map(fmt).join(", ")+'</div>';
     if(e.flag==="arvio")h+='<div class="mini">* Päivä on arvioitu.</div>';
     if(!e.date)h+='<div class="mini">Julkaisupäivää ei ole vahvistettu.</div>';
     const related=new Set();
     for(const id of e.links){
       const l=sources[id];
       h+='<div class="linkrow"><div>'+ext(id)+'<span class="suburl">'+esc(l.short)+'</span></div>'+tag(types[l.kind])+'</div>';
       allRefs[id].filter(r=>r!==e.id).forEach(r=>related.add(r));
     }
     if(related.size)h+='<div class="mini">Samoja lähteitä käyttävät '+Array.from(related,r=>'<a class="jump" href="#'+r+'">'+r+'</a>').join(" ")+'</div>';

   }else{
     h+='<p class="suburl">'+esc(s.url)+'</p>';
     for(const id of allRefs[e.id]){
       const z=lookup.get(id);
       h+='<div class="linkrow"><div><a class="jump" href="#'+id+'">'+id+' · '+esc(z.label)+'</a> '+storyLinks(id)+'</div>'+tag(z.dates.map(fmt).join(", ")||"Päivä puuttuu")+'</div>';
     }
   }
   return h+'</div></td></tr>';
 }
 function heading([title,cls,asc,desc]){
   const sort=$("sort").value,state=sort===asc?"ascending":sort===desc?"descending":"";
   return '<th scope="col"'+(cls?' class="'+cls+'"':'')+(state?' aria-sort="'+state+'"':'')+'><button type="button" data-sort="'+(state==="ascending"?desc:asc)+'">'+title+icon(state?'down':'updown')+'</button></th>';
 }
 function paint(){
   const isObs=mode==="obs";
   $("obs").setAttribute("aria-pressed",isObs);$("refs").setAttribute("aria-pressed",!isObs);
   const n=results.length,pages=Math.ceil(n/num),start=page*num;
   $("head").innerHTML='<tr>'+columns[mode].map(heading).join("")+'<th class="expand" aria-label="Lisätiedot"></th></tr>';
   $("list").innerHTML=results.slice(start,start+num).map(row).join("");
   $("amount").innerHTML=(n?'<b>'+(start+1)+'–'+Math.min(start+num,n)+'</b> / ':'')+n+(isObs?(n===1?' havainto':' havaintoa'):(n===1?' lähde':' lähdettä'));
   $("empty").hidden=!!n;$("pages").hidden=pages<=1;
   $("page").replaceChildren();options("page",Array.from({length:pages},(_,i)=>[String(i),"Sivu "+(i+1)+" / "+pages]));$("page").value=String(page);
   $("prev").disabled=page===0;$("next").disabled=page+1>=pages;
 }
 function clearHash(){if(location.hash)history.replaceState(null,"",location.href.split("#")[0])}
 function update(){clearHash();page=0;current="";filter();paint()}
 function blank(){for(const k of ["month","subject","kind","q"])$(k).value=""}
 function goto(i){
   if(i<0||i*num>=results.length)return;
   current="";clearHash();page=i;paint();$("app").scrollIntoView({block:"start"});
 }
 function locate(){
   const id=location.hash.slice(1).replace(/^s(?=\d{3}$)/,'S');
   if(/^UUT-\d{3,6}$/i.test(id)){location.replace('./uutiset/#'+id.toUpperCase());return}
   if(!lookup.has(id)&&!Object.hasOwn(sources,id)){current="";paint();return}
   mode=lookup.has(id)?"obs":"refs";sorts();blank();filter();const i=results.findIndex(r=>r.id===id);if(i<0)return;
   current=id;page=Math.floor(i/num);paint();
   $(id).scrollIntoView({block:"start"});$(id).querySelector('button').focus({preventScroll:true});
 }
 $("list").onclick=event=>{
   if(event.target.closest('a,details')||String(window.getSelection()))return;
   const tr=event.target.closest('tr.main');if(!tr)return;
   const id=tr.dataset.id,opening=current!==id,wasClick=!!event.target.closest("button");
   const before=tr.getBoundingClientRect().top;
   current=opening?id:"";
   if(location.protocol!=="file:")history.replaceState(null,"",location.pathname+location.search+(current?"#"+current:""));
   paint();const after=$(id).getBoundingClientRect().top;
   if(after<0||Math.abs(after-before)>100)$(id).scrollIntoView({block:"start"});
   if(wasClick)$(id).querySelector('button').focus({preventScroll:true});
 };
 $("head").onclick=event=>{
   const button=event.target.closest("button");if(!button)return;
   const index=button.parentElement.cellIndex;
   $("sort").value=button.dataset.sort;update();
   $("head").rows[0].cells[index].querySelector("button").focus({preventScroll:true});
 };
 $("prev").onclick=()=>goto(page-1);$("next").onclick=()=>goto(page+1);
 $("page").onchange=()=>goto(Number($("page").value));
 $("obs").onclick=$("refs").onclick=e=>{mode=e.currentTarget.id;sorts();update()};
 $("q").oninput=update;
 for(const k of ["month","subject","kind","sort"])$(k).onchange=update;
 $("reset").onclick=$("clear").onclick=()=>{blank();update();$("q").focus()};
 $("app").hidden=false;
 sorts();filter();paint();window.addEventListener("hashchange",locate);
 if(location.hash)locate();
 function repaint(){
   if($('q').value)filter();
   const focused=document.activeElement.closest('tr.main');
   paint();
   if(focused)$(focused.id)?.querySelector('button').focus({preventScroll:true});
 }
 // Hakemisto toimii myös silloin, kun luonnoksia tai tiivistelmiä ei saada ladattua.
 fetch('./tiivistelmat.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(extra=>{
   if(!extra||extra.issue!==data.issue||!Array.isArray(extra.items))return;
   for(const {id,summary} of extra.items){
     if(!lookup.has(id)||typeof summary!=="string"||!summary)continue;
     summaries.set(id,summary);
     entryText[id]+=' '+norm(summary);
   }
   repaint();
 }).catch(()=>{});
 fetch('./uutiset.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(news=>{
   if(!news||news.issue!==data.issue||!Array.isArray(news.items))return;
   for(const t of news.items){
     if(!/^UUT-\d{3,6}$/.test(t.id)||!Array.isArray(t.observations))continue;
     for(const id of t.observations){
       if(!lookup.has(id))continue;
       if(!drafts.has(id))drafts.set(id,[]);
       drafts.get(id).push(t);
       entryText[id]+=' '+norm(t.id.replace("-","")+' '+t.title);
     }
   }
   const total=document.querySelector('.draftTotal');
   if(total){total.textContent=news.items.filter(t=>!t.mergedInto).length;total.hidden=false}
   repaint();
 }).catch(()=>{});
}
function fail(err){$("failure").hidden=false;$("stamp").textContent="Lataus epäonnistui";$("app").hidden=true;console.error(err)}
Promise.all(["numero","lahteet"].map(name=>fetch("./"+name+".json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()})))
  .then(([settings,data])=>start(openIssue(settings),data)).catch(fail);
