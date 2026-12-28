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

// Tyhjä aineisto on sallittu vain numerossa, jonka asetuksissa on waiting-teksti. Muuten se on virhe.
function showWaiting(title, text) {
  const box = document.getElementById("waiting");
  box.querySelector("h2").textContent = title;
  box.querySelector("p").textContent = text;
  box.hidden = false;
  document.getElementById("stamp").textContent = "Valmisteilla";
  document.getElementById("status").textContent = "";
}
