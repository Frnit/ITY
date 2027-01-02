"use strict";

// Yhteinen kuvaluettelo ja valintajärjestys. Vain tämän numeron ajantasaiset kuvat kelpaavat.
const MediaBank = (() => {
  const key = prefix => prefix+".media.1";
  const disclaimer="The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.";
  const needsNotice = p=>p.notice==="DoW";
  const graphic = p => p.type==="graphic";
  const picture = p => graphic(p) || p.type==="event" || p.type==="illustration";
  const kind = p => graphic(p) ? "Grafiikka" : p.type==="event" ? "Tapahtumakuva" : "Kuvituskuva";
  // Tiedotekuvan käyttöoikeus koskee tiettyä uutista. Tiedostoa ei peilata
  // galleriaan. Selain noutaa sen julkaisijalta vasta uutisen ZIP-viennissä.
  const editorial = p => p.delivery==="editorial";
  const extension = p => editorial(p) ? p.format : p.preview.split(".")[1];
  function pressPhoto(p) {
    if (p.stories.length!==1 || p.preview || !p.note) return false;
    return (p.license==="Media Use" && p.format==="jpg" && p.terms===p.source &&
      /^https:\/\/www\.mynewsdesk\.com\/forsvarsmakten\/images\/[\w-]+$/.test(p.source) &&
      /^https:\/\/mnd-assets\.mynewsdesk\.com\/image\/upload\/fl_attachment\/[\w-]+$/.test(p.original)) ||
      (p.license==="© ICEYE · mediakäyttö" && p.format==="png" &&
      p.terms==="https://www.iceye.com/newsroom/media-assets" &&
      /^https:\/\/www\.iceye\.com\/newsroom\/press-releases\/[\w-]+$/.test(p.source) &&
      /^https:\/\/www\.iceye\.com\/hubfs\/Press_Releases\/(?:[\w.-]|%20)+\.png(?:\?hsLang=en)?$/.test(p.original));
  }
  // DVIDSin julkinen kuvatiedosto ei salli selaimen suoraa ZIP-hakua.
  // Säilytä lähdeosoite ja tarjoa tarkistettu kopio tämän numeron kansiosta.
  function localCopy(p) {
    const id = /^https:\/\/www\.dvidshub\.net\/image\/(\d+)\//.exec(p.source)?.[1];
    const photo = /^https:\/\/d1ldvf68ux039x\.cloudfront\.net\/thumbs\/photos\/\d{4}\/(\d+)\/2000w_q95\.jpg$/.exec(p.original);
    return !!photo && photo[1]===id && p.preview===p.id+".jpg" &&
      p.license==="Public domain" && p.notice==="DoW" && p.terms==="https://www.dvidshub.net/about/copyright";
  }
  const graphicPath = p => "../media/"+p.original.split("/media/").pop();
  const downloadURL = p => graphic(p) ? graphicPath(p)+"?v="+p.sha1.slice(0,10) : localCopy(p)
    ? new URL("../media/tiedostot/"+p.preview+"?v="+p.sha1.slice(0,10),location.href).href
    : p.original;
  const external = u => {
    const url = new URL(u);
    return url.protocol==="https:" && !url.username && !url.password &&
      !/^(?:docs|drive)\.google\.com$/.test(url.hostname);
  };
  async function load(issue,news) {
    const response = await fetch("../media.json",{cache:"no-cache"});
    if (!response.ok) throw Error("Kuvaluetteloa ei saatu.");
    const bank = await response.json();
    if (bank.issue!==issue || news.issue!==issue || !Array.isArray(bank.items))
      throw Error("Väärä numero");
    const drafts = new Set(news.items.filter(t=>!t.mergedInto).map(t=>t.id)), ids=new Set();
    for (const p of bank.items) {
      if (!/^KUV-\d{3,6}$/.test(p.id) || ids.has(p.id) || !p.stories?.length ||
          !p.stories.every(id=>drafts.has(id)) || !p.credit || !p.title || !external(p.source))
        throw Error("Kuvatiedot");
      ids.add(p.id);
      if (p.type==="link" && p.note && !p.original && !p.preview && !p.delivery &&
          (!p.terms || external(p.terms))) continue;
      if (!picture(p) || !p.caption || !p.license || !external(p.terms) || !external(p.original) ||
          (p.origin && !external(p.origin)) || !/^[a-f0-9]{40}$/.test(p.sha1))
        throw Error("Kuvan lähde tai oikeudet");
      if (graphic(p)) {
        const code = issue.replace("/20","");
        const root = "https://frnit.github.io/ITY/"+code+"/media/";
        if (!/^\d{3}$/.test(code) || !p.original.startsWith(root) ||
            !/^(kartat|grafiikka)\/[A-Za-z0-9_-]+\.png$/.test(p.original.slice(root.length)) ||
            p.preview!==p.id+".png" || p.source!==p.original || p.delivery || !p.note ||
            ![p.width,p.height].every(n=>Number.isSafeInteger(n) && n>0))
          throw Error("Oman grafiikan tiedot");
        continue;
      }
      if (editorial(p)) {
        if (!pressPhoto(p)) throw Error("Tiedotekuvan käyttöehdot");
        continue;
      }
      if (p.delivery || (!localCopy(p) && !/^https:\/\/(?:upload\.wikimedia\.org\/wikipedia\/commons|api\.army\.mil\/e2\/c\/images)\//.test(p.original)) ||
          !/^KUV-\d{3,6}\.(jpg|png|webp)$/.test(p.preview) ||
          !p.preview.startsWith(p.id+".")) throw Error("Kuvan lähde tai oikeudet");
    }
    return bank;
  }

  function store(prefix,images) {
    // Tallennetaan myös kuvateksti ja oikeustiedot. Muuttunut kortti valitaan uudelleen.
    sessionStorage.setItem(key(prefix),JSON.stringify(images));
  }
  function restore(prefix,bank) {
    const byId = new Map(bank.items.filter(picture).map(p=>[p.id,p]));
    const active = new Map();
    const previous = JSON.parse(sessionStorage.getItem(key(prefix)) || "[]");
    for (const old of previous) {
      const current = byId.get(old.id);
      if (current && JSON.stringify(current)===JSON.stringify(old)) active.set(old.id,current);
    }
    return {active,changed:previous.length-active.size};
  }

  const name = title => title.normalize("NFC").replace(/[<>:"/\\|?*\x00-\x1f]+/g," ")
    .replace(/\s+/g," ").trim().slice(0,100).replace(/[ .]+$/,"") || "Ilmapuolustuksen uutisia";
  const filename = (p,i,title) => name(title)+" "+String(i+1).padStart(2,"0")+"."+extension(p);
  function manifest(images,title) {
    const blocks = images.map((p,i)=>[
      filename(p,i,title),kind(p)+". "+p.caption,
      "Kuva – "+p.credit+" · "+p.license,
      p.work,p.origin,p.source,p.source===p.terms ? "" : p.terms,p.changes,
      graphic(p) ? "" : p.original,p.width+" × "+p.height+" px",
      graphic(p) || editorial(p) || localCopy(p) || p.note?.includes("rajattu") || p.note?.includes("rajaus tiedostosta") ? p.note : ""
    ].filter(Boolean).join("\n"));
    if (images.some(needsNotice)) blocks.push(disclaimer);
    return [title+" – kuvat",...blocks].join("\n\n")+"\n";
  }
  function save(blob,title) {
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download=title;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  const bytes = s=>new TextEncoder().encode(s.replace(/\r?\n/g,"\r\n"));
  function saveText(images,title) {
    save(new Blob(["\ufeff",bytes(manifest(images,title))],{type:"text/plain;charset=utf-8"}),
      name(title)+" – kuvatekstit.txt");
  }
  return {graphic,needsNotice,disclaimer,load,store,restore,kind,picture,editorial,extension,localCopy,downloadURL,name,filename,manifest,save,saveText,bytes};
})();
