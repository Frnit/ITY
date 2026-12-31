"use strict";

// JPEG, PNG ja WebP on jo pakattu. Tavallinen ZIP ilman uudelleenpakkausta
// säilyttää alkuperäisten tiedostojen tavut ja UTF-8-tiedostonimet.
const PrintPackage = (() => {
  const table = Uint32Array.from({length:256},(_,c)=>{
    for (let i=0;i<8;i++) c=(c>>>1)^((c&1) ? 0xedb88320 : 0);
    return c;
  });
  function zip(files) {
    const records=[], directory=[];
    const date=new Date();
    const day=((date.getFullYear()-1980)<<9) | ((date.getMonth()+1)<<5) | date.getDate();
    let offset=0, size=0;
    for (const [filename,data] of files) {
      const label=new TextEncoder().encode(filename);
      let crc=0xffffffff;
      for (const n of data) crc=table[(crc^n)&255]^(crc>>>8);
      const local=new Uint8Array(30), central=new Uint8Array(46);
      const header=new DataView(local.buffer), entry=new DataView(central.buffer);
      header.setUint32(0,0x04034b50,true);
      header.setUint16(4,20,true);
      header.setUint16(6,0x0800,true);
      header.setUint16(12,day,true);
      header.setUint32(14,~crc,true);
      header.setUint32(18,data.length,true);
      header.setUint32(22,data.length,true);
      header.setUint16(26,label.length,true);
      entry.setUint32(0,0x02014b50,true);
      entry.setUint16(4,20,true);
      central.set(local.subarray(4),6);
      entry.setUint32(42,offset,true);
      records.push(local,label,data);
      directory.push(central,label);
      offset+=local.length+label.length+data.length;
      size+=central.length+label.length;
    }
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,files.length,true);
    end.setUint16(10,files.length,true);
    end.setUint32(12,size,true);
    end.setUint32(16,offset,true);
    return new Blob([...records,...directory,end],{type:"application/zip"});
  }

  async function pack(title,text,images,progress) {
    const {name,bytes,filename,manifest,save}=MediaBank;
    const files=[
      [name(title)+(/^kuvatekstit ja lähteet$/i.test(name(title))?" – artikkeli":"")+".txt",bytes(text)],
      ["Kuvatekstit ja lähteet.txt",bytes("\ufeff"+manifest(images,title))]
    ];
    let total=0;
    for (const [i,p] of images.entries()) {
      progress("Haetaan alkuperäistä kuvaa "+(i+1)+"/"+images.length+" · "+p.id);
      if (i) await new Promise(resolve=>setTimeout(resolve,3000));
      const response=await fetch(p.original,{credentials:"omit",referrerPolicy:"no-referrer",
        redirect:"error",signal:AbortSignal.timeout(60000)});
      if (!response.ok) throw Error(response.status===429 ? "Lähde pyytää odottamaan." : "");
      const data=new Uint8Array(await response.arrayBuffer());
      total+=data.length;
      if (total>300*1024*1024) throw Error("Paketin koko ylittää 300 Mt.");
      // Commonsin tiedostoversioon sidottu tarkiste. Muuttunutta kuvaa ei toimiteta vanhoilla tiedoilla.
      const hash=await crypto.subtle.digest("SHA-1",data);
      const value=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
      if (p.sha1!==value) throw Error("Kuvan tiedosto on muuttunut.");
      files.push([filename(p,i,title),data]);
    }
    save(zip(files),name(title)+".zip");
  }

  function setup(prefix,issue,news,offline) {
    const section=document.getElementById("photos"), counter=document.getElementById("photoCount");
    const button=document.getElementById("zip"), status=document.getElementById("photoProgress");
    let bank=null, busy=false, state=null;
    const report=t=>{status.textContent=t};
    function render() {
      if (!bank || !state) return;
      const {isIdeas,blocked,items,total}=state;
      section.hidden=isIdeas;
      if (isIdeas) return;
      let saved;
      try { saved=MediaBank.restore(prefix,bank); }
      catch { button.disabled=true; counter.textContent="Kuvavalintoja ei saatu avattua.";return; }
      const images=[...saved.active.values()];
      const chosen=new Set(items.map(t=>t.id));
      const extra=images.filter(p=>!p.stories.some(id=>chosen.has(id)));
      const estimate=((total+images.length*1500)/5000).toLocaleString("fi",{maximumFractionDigits:1});
      counter.textContent=images.length+(images.length===1?" kuva":" kuvaa")+(total ? " · sivuarvio "+estimate+" s." : "")+
        (saved.changed ? " Kuvatiedot ovat muuttuneet. Tarkista valinnat Mediapankissa." :
          extra.length ? " Koosteen ulkopuolisia kuvia ("+extra.map(p=>p.id).join(", ")+"). Tarkista valinnat." : "");
      button.disabled=busy || blocked || !images.length || !!extra.length || !!saved.changed;
    }
    if (!offline) {
      MediaBank.load(issue,news).then(data=>{bank=data;render()}).catch(()=>{
        section.hidden=false;
        counter.textContent="Kuvatiedot eivät ole saatavilla. Tekstin voi ladata erikseen.";
      });
      window.addEventListener("pageshow",render);
      button.onclick=async()=>{
        render();
        if (button.disabled) return;
        const {title,text}=state;
        const images=[...MediaBank.restore(prefix,bank).active.values()];
        busy=true;
        render();
        try {
          await pack(title,text,images,report);
          report("ZIP luotu. Tarkista kuvat ja kuvatekstit ennen toimitusta.");
        } catch(e) {
          const message=e.name==="Error" ? e.message : "";
          report("Pakettia ei luotu. "+message+" Lataa teksti erikseen ja kuvat Mediapankin alkuperäislinkeistä.");
        } finally { busy=false;render(); }
      };
    }
    return current=>{state=current;if(!busy) report("");render()};
  }
  return {setup};
})();
