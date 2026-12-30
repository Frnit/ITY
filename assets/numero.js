"use strict";

// Numeron tiedot luetaan kansion numero.json-tiedostosta, joten sama koodi palvelee kaikkia numeroita.
function openIssue(settings) {
  const {issue,goal} = settings;
  if (!/^[1-9]\/20\d\d$/.test(issue) || !Number.isInteger(goal) || goal<1) throw Error("Numeron asetukset");
  const code = issue.replace("/20","");
  const texts = {issue,goal:new Intl.NumberFormat("fi").format(goal),stories:settings.stories};
  for (const [name,text] of Object.entries(texts))
    for (const node of document.querySelectorAll("[data-"+name+"]")) node.textContent = text;
  document.title += " "+issue;
  return {...settings,code,prefix:"ITY"+code,base:"https://frnit.github.io/ITY/"+code+"/"};
}

// Yhteinen tilarivi. Alisivut toimivat myös silloin, kun vain niiden oma aineisto on saatavilla.
function showIssueSummary(sources, news, offline = false) {
  const format = iso => iso.split("-").reverse().map(Number).join(".");
  const sourceDate = sources?.updated;
  const newsDate = news?.updated;
  let stamp;
  if (sourceDate && newsDate && sourceDate !== newsDate) {
    stamp = "Lähteet " + format(sourceDate) + " · Luonnokset " + format(newsDate);
  } else {
    const label = !news ? "Lähteet " : !sources ? "Luonnokset " : "Päivitetty ";
    stamp = label + format(sourceDate || newsDate);
  }
  const totals = [];
  if (sources) {
    const count = sources.entries.length;
    totals.push(count + (count === 1 ? " havainto" : " havaintoa"));
  }
  if (news) {
    const count = news.items.filter(t => !t.mergedInto).length;
    totals.push(count + (count === 1 ? " luonnos" : " luonnosta"));
  }
  document.getElementById("stamp").textContent = (offline ? "Offline · " : "") + stamp;
  document.getElementById("status").textContent = totals.join(" · ");
}

// Tyhjä aineisto on sallittu vain numerossa, jonka asetuksissa on waiting-teksti. Muuten se on virhe.
function showWaiting(title, text) {
  const box = document.getElementById("waiting");
  box.querySelector("h2").textContent = title;
  box.querySelector("p").textContent = text;
  box.hidden = false;
  document.getElementById("stamp").textContent = "Valmisteilla";
  document.getElementById("status").textContent = "";
}
