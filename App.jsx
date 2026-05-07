import { useState, useEffect } from "react";

const PAYPAL     = "https://paypal.me/cathrynrippelbeck";
const GRUNDPREIS = 85;
const FINANZAMT  = 0.35;
const KM_SCHWELLE= 23;
const MWST       = 0.19;
const SPRIT      = 2.10;
const RECHNUNGS_NR_PREFIX = "CR";
const CATHRYN = {name:"Cathryn Rippelbeck",strasse:"Wiechmanns Ecke 3",plzOrt:"49565 Bramsche",ustId:"DE 292852647",email:"crdressur@gmail.com",phone:"4915157006587"};
const ANZAHLUNG = 35; // € Anzahlung für Ferntouren
const KMH    = 60;
const zone = km=>({preis:GRUNDPREIS,inkl:km<=KM_SCHWELLE,label:km<=KM_SCHWELLE?"bis 30 min":"ab 30 min"});
const fmt    = n  => (Math.round(n*100)/100).toFixed(2).replace(".",",");
const fmtD   = d  => new Date(d).toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"});
const sg          = (km)=>Math.round(km*1.3*2*FINANZAMT*100)/100;
const fahrtAnteil = (km,n)=>km<=KM_SCHWELLE?0:Math.round(km*1.3*2*FINANZAMT/Math.max(n,1)*100)/100;
const fahrtSolo   = km=>km<=KM_SCHWELLE?0:Math.round(km*1.3*2*FINANZAMT*100)/100;
const VDAYS  = ["Mo","Di","Mi","Do","Fr","Sa","So"];
const verfGet= (r,d)=>{ if(!r?.verf) return true; if(typeof r.verf==="object") return !!r.verf[d]; const i=VDAYS.indexOf(d); return i>=0 && r.verf[i]==="1"; };
const sa     = (km,n)=>fahrtAnteil(km,n);
const gesamtProReiter=(km,n)=>Math.round((GRUNDPREIS+fahrtAnteil(km,n))*100)/100;
const fzMin  = km => Math.max(10,Math.round((km/KMH)*60));
const fzTxt  = m  => m<60?m+" min":Math.floor(m/60)+"h "+(m%60?m%60+"min":"");
const mUrl   = (stops,riders) => {
  const pts=stops.map(s=>{const r=riders.find(x=>x.id===s.riderId);return r?encodeURIComponent(r.addr):null;}).filter(Boolean);
  if(!pts.length)return "https://maps.google.com";
  const o=encodeURIComponent("Bramsche, Niedersachsen"),d=pts[pts.length-1],via=pts.slice(0,-1).join("/");
  return "https://www.google.com/maps/dir/"+o+"/"+(via?via+"/":"")+d;
};

const RS={I:"interessiert",A:"angefragt",B:"bestätigt",P:"bezahlt",X:"abgesagt"};

const C={bg:"#faf8f6",bgD:"#f2ede9",card:"#fff",b:"#e8e0db",bs:"#f0e8e4",
  txt:"#1e1614",ts:"#5a4a42",mu:"#9a8880",
  pink:"#c0546e",pl:"#fce8ed",
  gr:"#3a8a5a",grl:"#e8f5ed",
  or:"#c06a2a",orl:"#fef0e8",
  bl:"#4a6a9a",bll:"#e8eef8",
  pu:"#7a5aaa",pul:"#f0ebfa",
  er:"#c83030",erl:"#fce8e8"};

// ── Storage helpers ───────────────────────────────────────────────────────────
const storeSave=(key,val)=>{try{if(typeof window!=="undefined"&&window.storage)window.storage.set(key,typeof val==="string"?val:JSON.stringify(val));}catch(_){}};
const storeLoad=async(key)=>{try{if(typeof window!=="undefined"&&window.storage){const r=await window.storage.get(key);return r?.value||null;}}catch(_){}return null;};

// ── Nachrichten Templates ─────────────────────────────────────────────────────
const TEMPLATES=[
  {id:"bestaetigung",icon:"✓", label:"Terminbestätigung",
   text:"Hallo [Vorname],\ndein Termin am [Datum] um [Zeit] Uhr ist bestätigt!\n\nKosten: [Preis]€ + [Spritanteil]€ Spritanteil = [Gesamt]€\nPayPal: https://paypal.me/cathrynrippelbeck/[Gesamt]\n\nIn-Ears (3,5mm) nicht vergessen! Bis dann! Cathryn"},
  {id:"zahlung",    icon:"💳",label:"Zahlungslink",
   text:"Hallo [Vorname],\ndeine Route am [Datum] ist gesetzt!\nBitte zahle [Gesamt]€:\nhttps://paypal.me/cathrynrippelbeck/[Gesamt]\n\nFrist: 48h — danach erhältst du deine Uhrzeit. Cathryn"},
  {id:"uhrzeit",   icon:"🕐",label:"Uhrzeit freigeben",
   text:"Hallo [Vorname],\nZahlung eingegangen ✓\n\nDein Termin am [Datum]:\nUhrzeit: [Zeit] Uhr\nAdresse: [Adresse]\n\nBis [Wochentag]! Cathryn"},
  {id:"erinnerung",icon:"🔔",label:"Erinnerung morgen",
   text:"Hallo [Vorname],\nkurze Erinnerung: Morgen bin ich um ca. [Zeit] Uhr bei dir!\n\nIn-Ears (3,5mm) bereithalten. Bis morgen! Cathryn"},
  {id:"verzoegerung",icon:"⏱",label:"Verspätung",
   text:"Hallo [Vorname],\nich bin leider ca. [Verspaetung] Minuten später. Tut mir leid!\nBis gleich! Cathryn"},
  {id:"absage",    icon:"✕", label:"Stornierung",
   text:"Hallo [Vorname],\nleider muss ich den Termin am [Datum] absagen.\nDu bist beim nächsten Termin bevorzugt. LG Cathryn"},
  {id:"warteliste",icon:"⏳",label:"Route voll",
   text:"Hallo [Vorname],\ngenug Reiter zusammen für [Datum]! Zahlungslink kommt in Kürze. LG Cathryn"},
  {id:"vip",       icon:"⭐",label:"VIP-Anfrage",
   text:"Hallo [Vorname],\nfür [Datum] gibt es noch freie Plätze. Als VIP kannst du den Termin durch Übernahme der Spritkosten ([Spritanteil]€) sichern. Interesse? Cathryn"},
  {id:"gastgeber", icon:"🏠",label:"Gastgeber-Info",
   text:"Hallo [Vorname],\nals Gastgeber am [Datum] erhältst du: 10% der Tageseinnahmen ODER eine 30-Min-Einheit gratis. LG Cathryn"},
];

const fillVars=(tpl,rider,stop,route,extra={})=>{
  const d=route?.date?new Date(route.date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"}):"[Datum]";
  const wt=route?.date?new Date(route.date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long"}):"[Wochentag]";
  const preis=stop?.preis||(rider?.km?zone(rider.km).preis||85:85);
  const spA=stop?.spritAnteil||5;
  const ges=preis+Math.round(spA);
  return(tpl||"")
    .replace(/\[Vorname\]/g,rider?.name?.split(" ")[0]||"")
    .replace(/\[Name\]/g,rider?.name||"")
    .replace(/\[Datum\]/g,d)
    .replace(/\[Wochentag\]/g,wt)
    .replace(/\[Zeit\]/g,stop?.uhrzeit||"[Zeit]")
    .replace(/\[Preis\]/g,String(preis))
    .replace(/\[Spritanteil\]/g,String(Math.round(spA)))
    .replace(/\[Gesamt\]/g,String(ges))
    .replace(/\[Adresse\]/g,rider?.addr||"")
    .replace(/\[Region\]/g,route?.region||"")
    .replace(/\[Verspaetung\]/g,String(extra.verspaetung||15));
};

const waLink=(phone,text)=>"https://wa.me/"+(phone||"").replace(/\D/g,"")+"?text="+encodeURIComponent(text);
const mailLink=(email,text)=>"mailto:"+(email||"")+"?subject="+encodeURIComponent("CR Tourplan")+"&body="+encodeURIComponent(text);


const RIDERS = [
  {id:1,name:"Amelie Edelhäuser",city:"Bad Dürkheim",addr:"Bruchstraße 83, 67098 Bad Dürkheim",km:323,lat:49.5,lng:8.2,phone:"017634646921",email:"aedelhaeuser1@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reiterverein Bad Dürkheim e.V."},
  {id:2,name:"Mirja Vieweger",city:"Berlin",addr:"Forstweg 40, 13465 Berlin",km:358,lat:52.62,lng:13.29,phone:"01775494574",email:"mirja.vieweger@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:3,name:"Loraine Labus",city:"Aystetten",addr:"Haldenhof 1, 86482 Aystetten",km:478,lat:48.42,lng:10.54,phone:"017630100202",email:"loraine-labus@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Haldenhof"},
  {id:4,name:"Leoni Lüthje",city:"Hannover Sehnde",addr:"Kleifeld 28, 31319 Hannover Sehnde",km:143,lat:52.457,lng:10.112,phone:"015224171429",email:"1lehorn@gmail.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitstall Bödecker"},
  {id:5,name:"Nina",city:"Köln",addr:"Köln",km:178,lat:50.938,lng:6.96,phone:"",email:"lindemann.nina@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:""},
  {id:6,name:"Emily Koprek",city:"Köln",addr:"Köln",km:178,lat:50.938,lng:6.96,phone:"",email:"emik9900@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:""},
  {id:7,name:"Caroline Lücking",city:"Braunschweig",addr:"Braunschweig",km:172,lat:52.268,lng:10.527,phone:"",email:"caroline.luecking@t-online.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:""},
  {id:8,name:"Ilenia Perissinotto",city:"Essen",addr:"Essen",km:126,lat:51.455,lng:7.011,phone:"",email:"ilenia_p@gmx.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:""},
  {id:9,name:"Maike Hambusch",city:"Rheinbach",addr:"Sürst 3, 53359 Rheinbach",km:213,lat:50.56,lng:7.2,phone:"015141438676",email:"maikehambusch@web.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:true,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitstall Pütz"},
  {id:10,name:"Isabell Smak",city:"Genholland",addr:"Genholland 47, 41179 Genholland",km:174,lat:51.179,lng:6.44,phone:"017622547060",email:"isabellsmak@googlemail.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zenzes"},
  {id:11,name:"Chiara Peruzzini",city:"Bergheim",addr:"Hallerhof 1, 50129 Bergheim",km:184,lat:50.96,lng:6.7,phone:"",email:"chiara.peruzzini@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hallerhof"},
  {id:12,name:"Katrin Krumbach",city:"Düsseldorf",addr:"Düsseldorf",km:156,lat:51.228,lng:6.773,phone:"",email:"katrinkrumbach@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:""},
  {id:13,name:"Yvonne",city:"Braunschweig",addr:"Braunschweig",km:172,lat:52.268,lng:10.527,phone:"",email:"yvonnesiedentopp@aol.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Offen"},
  {id:14,name:"Mara Kempken",city:"Essen",addr:"Essen",km:126,lat:51.455,lng:7.011,phone:"",email:"info@mara-freudemitpferden.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:""},
  {id:15,name:"Kristin Brinkmann",city:"Melle",addr:"Melle",km:32,lat:52.203,lng:8.337,phone:"",email:"brinkmannkristin@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:""},
  {id:16,name:"Isabell Seidler",city:"Giengen an der Brenz",addr:"greuthweg 33, 89537 Giengen an der Brenz",km:450,lat:48.62,lng:10.248,phone:"",email:"isabellseidler@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitanlage im Greuth"},
  {id:17,name:"Isabell Seidler",city:"Giengen an der Brenz",addr:"Greuthweg 33, 89537 Giengen an der Brenz",km:450,lat:48.62,lng:10.248,phone:"",email:"isabell.seidler2001@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitanlage im Greuth"},
  {id:18,name:"Jana Müller",city:"Kitzingen",addr:"Im Richthofen Circle, 97318 Kitzingen",km:333,lat:49.73,lng:10.14,phone:"",email:"jana.m99@t-online.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Pferdedorf Richthofen Circle"},
  {id:19,name:"Nicole Hug-Roth",city:"Eschbronn",addr:"Fichtenweg 15, 78664 Eschbronn",km:471,lat:48.18,lng:8.55,phone:"01732589186",email:"nicoleroth47@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Freak Farm"},
  {id:20,name:"Nadine (Bohmte)",city:"Bohmte",addr:"Wird noch angegeben,  Bohmte",km:21,lat:52.373,lng:8.315,phone:"",email:"info@crtourplan.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Wird noch angegeben"},
  {id:21,name:"Jasmin Seide",city:"Eltze",addr:"Eltze",km:143,lat:52.457,lng:10.112,phone:"",email:"jasmin.seide@gmx.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Offen"},
  {id:22,name:"Kim Blömer",city:"Merzen",addr:"Mühlenweg 13, 49586 Merzen",km:12,lat:52.508,lng:7.978,phone:"01523848317",email:"kim@bloemer-merzen.de",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:false,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Ruf Merzen"},
  {id:23,name:"Isabel Schmidt",city:"Arpke/ Lehrte",addr:"Hasendamm 135, 31275 Arpke/ Lehrte",km:143,lat:52.457,lng:10.112,phone:"015737571625",email:"isi-schmidt-97@live.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:false},anf:[],stall:"Voltigier- und Reitverein Arpke e.V."},
  {id:24,name:"Sinikka Friedel",city:"Bremen",addr:"Am Hodenberger Deich 37, 28355 Bremen",km:92,lat:53.079,lng:8.801,phone:"0000000000",email:"sinikkataleaf@gmail.com",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Sündermann"},
  {id:25,name:"Ann-Cathrin Barsuhn",city:"Norderstedt",addr:"Lehmkuhlen 7-13, 22846 Norderstedt",km:194,lat:53.69,lng:9.98,phone:"017685553015",email:"ann-ca1986@hotmail.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:false,Fr:false,Sa:true,So:true},anf:[],stall:"Hof Krohn"},
  {id:26,name:"Svenja  Seebeck",city:"Schwanewede",addr:"Rader Straße 30, 28790 Schwanewede",km:101,lat:53.23,lng:8.64,phone:"01743905050",email:"sv.seebeck@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Morisse/Seebeck"},
  {id:27,name:"Sabine Mittendorf",city:"Bodenwerder",addr:"Buchhagen 8, 37619 Bodenwerder",km:111,lat:51.967,lng:9.47,phone:"015256910000",email:"sabine-mittendorf@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:false,Fr:true,Sa:false,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:28,name:"Emma Zajonc",city:"Barsinghausen",addr:"Zungenstraße 6, 30890 Barsinghausen",km:101,lat:52.37,lng:9.49,phone:"015204463368",email:"e.zajonc@icloud.com",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Hof Voges"},
  {id:29,name:"Mareike Pfeifer",city:"Ganderkesee",addr:"Kreyenhooper Str. 19, 27777 Ganderkesee",km:78,lat:53.03,lng:8.536,phone:"015152593606",email:"mareike.pfeifer@t-online.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],stall:"Hof von Seggern"},
  {id:30,name:"Charlin Knigge",city:"Oebisfelde",addr:"Lindenallee 9A, 39646 Oebisfelde",km:189,lat:52.43,lng:10.793,phone:"015226954323",email:"ch.knigge@yahoo.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Reitstall Bogner"},
  {id:31,name:"Bianca Krüger",city:"Datteln",addr:"Datteln",km:95,lat:51.654,lng:7.342,phone:"",email:"bianca.krueger46@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],stall:"Block"},
  {id:32,name:"Maren Flink",city:"Essen",addr:"Essen",km:126,lat:51.455,lng:7.011,phone:"",email:"flink.maren@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitstall Göken"},
  {id:33,name:"Bianca Krüger",city:"Datteln",addr:"In den Wellen 42, 45711 Datteln",km:95,lat:51.654,lng:7.342,phone:"01722874881",email:"b_doering@gmx.de",status:"pausiert",rhythm:"alle 4 Woche(n)",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:false,Do:true,Fr:false,Sa:true,So:false},anf:[],stall:"Block"},
  {id:34,name:"Pia Wieczorek",city:"Norddeich",addr:"Deichstrasse 2, 25764 Norddeich",km:218,lat:54.29,lng:8.91,phone:"015787633645",email:"pia.wieczorek@googlemail.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Ponyland Norddeich"},
  {id:35,name:"Sandra Mauch",city:"Lienen",addr:"Nigge Weg 11, 49536 Lienen",km:29,lat:52.156,lng:7.879,phone:"",email:"sandra.dellbruegge@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Reitverein Lienen"},
  {id:36,name:"Mascha Doebler",city:"Minden",addr:"Pelikanweg 2, 32425 Minden",km:63,lat:52.29,lng:8.913,phone:"",email:"maschadoebler@googlemail.com",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],stall:"Zuhause"},
  {id:37,name:"Lara Lüxmann",city:"Neuenkirchen Bramsche",addr:"Lünort 2, 49586 Neuenkirchen Bramsche",km:12,lat:52.508,lng:7.978,phone:"+49 176 32595174",email:"laralux15@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitverein Neuenkirchen Bramsche"},
  {id:38,name:"Stephanie Konradt",city:"Holte-Spangen",addr:"Swiensweg 4, 27476 Holte-Spangen",km:164,lat:53.62,lng:9.39,phone:"017656847763",email:"guardian-gm@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Peine"},
  {id:39,name:"Simone",city:"Braunschweig",addr:"Braunschweig",km:172,lat:52.268,lng:10.527,phone:"",email:"monecyrys@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Offen"},
  {id:40,name:"Sandra Hamann",city:"Horst",addr:"Horstreihe, 25358 Horst",km:169,lat:53.62,lng:9.52,phone:"01796853762",email:"sandrahamann@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Aktivstall Bielenberg"},
  {id:41,name:"Luisa Griwatz",city:"Marl",addr:"Rottmannskamp 23a, 45768 Marl",km:105,lat:51.64,lng:7.105,phone:"01775958024",email:"umilio_m@outlook.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitanlage Ostgathe / LZRFV Marl"},
  {id:42,name:"Jessica Marten",city:"Dormagen",addr:"Walter-Reuber Weg 15, 41540 Dormagen",km:166,lat:51.096,lng:6.836,phone:"015789035679",email:"jessicamarten@hotmail.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"RuFV Bayer Dormagen e. V."},
  {id:43,name:"Saskia nyhoff",city:"Osterwald",addr:"Hessinkfeld 6, 49828 Osterwald",km:69,lat:52.432,lng:6.99,phone:"01746165677",email:"saskia.nyhoff@web.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Privat"},
  {id:44,name:"Nele Hormann",city:"Stotel",addr:"Am großen Hamm, 27612 Stotel",km:124,lat:53.47,lng:8.57,phone:"015209021146",email:"nele-lox@kabelmail.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Bode"},
  {id:45,name:"Isabel Schmidt",city:"Solingen",addr:"Balkhauser Weg 106, 42659 Solingen",km:150,lat:51.178,lng:7.093,phone:"01718315962",email:"isabel_schmidt@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Hof Kraner"},
  {id:46,name:"Sarah La Tragna",city:"Bergheim",addr:"Hallerhof 1, 50129 Bergheim",km:184,lat:50.96,lng:6.7,phone:"",email:"s.latragna@plan-production.de",status:"pausiert",rhythm:"alle 2 Woche(n)",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hallerhof"},
  {id:47,name:"Jessica Wolf",city:"Bedburg",addr:"Glescher Weg 11, 50181 Bedburg",km:185,lat:50.99,lng:6.6,phone:"01784669469",email:"j.wolf@mail-cmg.de",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:false,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Reitstall Willi Müller"},
  {id:48,name:"Azra Kan",city:"Ihlienworth",addr:"Schöpfwerkstraße 1, 21775 Ihlienworth",km:170,lat:53.8,lng:9.06,phone:"015203785368",email:"nadjakindlerkan@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:false,Mi:false,Do:true,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"RV Ihlienworth"},
  {id:49,name:"Julia Nitsche",city:"Burgwedel",addr:"Mühlenbruchdamm 7b, 30938 Burgwedel",km:129,lat:52.49,lng:9.9,phone:"015167198725",email:"julia_nitsche@gmx.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:50,name:"Sarakia Koch",city:"Niendorf",addr:"Lindenallee 9a, 39646 Niendorf",km:189,lat:52.43,lng:10.793,phone:"017641620472",email:"kochsarakia@gmail.com",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitsportanlage Bogner"},
  {id:51,name:"Jacline Gehlenbeck",city:"Bohmte",addr:"Schützenstraße 5, 49163 Bohmte",km:21,lat:52.373,lng:8.315,phone:"01722633286",email:"j.gehlenbeck@gmx.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Reitverein Bohmte"},
  {id:52,name:"Lisa Rulof",city:"Nümbrecht",addr:"Oberdorf 2, 51588 Nümbrecht",km:173,lat:50.89,lng:7.46,phone:"015161422624",email:"rulof.lisamarie@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:53,name:"Gesina Meyer-Klages",city:"Hannover",addr:"Hornweg 12, 30457 Hannover",km:108,lat:52.43,lng:9.6,phone:"01733265950",email:"g.meyerklages@googlemail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:false,Fr:true,Sa:false,So:true},anf:[],stall:"Reitanlage Brennecke"},
  {id:54,name:"Corinna Dunker",city:"Essen",addr:"Nöckersberg 15, 45257 Essen",km:126,lat:51.455,lng:7.011,phone:"01715591002",email:"corinna@dunker-hattingen.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:55,name:"Kim Struck",city:"Melsdorf",addr:"Heitholm 4, 24109 Melsdorf",km:256,lat:54.323,lng:10.14,phone:"017671728911",email:"kim_struck@web.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Heitholmer Hof"},
  {id:56,name:"Florentine Krause",city:"Hollenstedt",addr:"Dießelkampsweg 5, 21279 Hollenstedt",km:156,lat:53.35,lng:9.73,phone:"+4917623683082",email:"florentineluna.krause@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:true,Fr:false,Sa:true,So:true},anf:[],stall:"Diestelhof"},
  {id:57,name:"Anabell Werner",city:"Oelde",addr:"Beckumer Str. 50, 59302 Oelde",km:65,lat:51.831,lng:8.155,phone:"017683131881",email:"anabell.werner@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:58,name:"Steffi Reiter",city:"Vettweiß",addr:"Gereonstr. 15, 52391 Vettweiß",km:208,lat:50.76,lng:6.57,phone:"01715173336",email:"reitersteffi85@t-online.de",status:"pausiert",rhythm:"wöchentlich",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:false},anf:[],zweiTage:true,stall:"Gibt keinen"},
  {id:59,name:"Vivian Mulckhuijse",city:"Glandorf",addr:"Up den Brinke 3, 49219 Glandorf",km:37,lat:52.076,lng:7.996,phone:"0173 2869497",email:"v.wess@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Haselmann/Wordtmann"},
  {id:60,name:"Lea Klostermann",city:"Münster",addr:"Münster",km:56,lat:51.96,lng:7.626,phone:"",email:"klostermann-lea@gmx.net",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Hugerlandshof"},
  {id:61,name:"Chantal Dreesmann",city:"Bottrop",addr:"Friedenstr 9, 46244 Bottrop",km:130,lat:51.519,lng:6.771,phone:"01607618589",email:"dreesmann@gmx.net",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Privatstall"},
  {id:62,name:"Luisa Peters",city:"Emsdetten",addr:"Am Teekotten 1, 48282 Emsdetten",km:42,lat:52.17,lng:7.52,phone:"01708101143",email:"luisa_peters2@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Reit- und Fahrverein Emsdetten"},
  {id:63,name:"Vanessa Becherer",city:"Dietmannsried",addr:"Ussenried 3, 87463 Dietmannsried",km:547,lat:47.71,lng:10.31,phone:"015774612640",email:"becherervanessa@googlemail.com",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Balthasarhof"},
  {id:64,name:"Franziska Hasenburg",city:"Wiesbaden",addr:"Adamstal 1, 65189 Wiesbaden",km:256,lat:50.111,lng:8.233,phone:"01624918566",email:"franziska.hasenburg@t-online.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:false,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hofgut Adamstal"},
  {id:65,name:"Nadine Croft",city:"Langenhagen",addr:"Twenge 1, 30855 Langenhagen",km:96,lat:52.431,lng:9.428,phone:"01704636713",email:"n.croft@gmx.de",status:"pausiert",rhythm:"wöchentlich",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:false},anf:[],stall:"Hof Münkel"},
  {id:66,name:"Justine Cordes",city:"Grande",addr:"Feldweg 1, 22946 Grande",km:201,lat:53.65,lng:10.18,phone:"017672112852",email:"justine_cordes@web.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Gestüt am Helkenteich"},
  {id:67,name:"Nadja Laubenstein",city:"Wunstorf",addr:"Am Blumengarten 36, 31515 Wunstorf",km:96,lat:52.431,lng:9.428,phone:"01621341732",email:"nadja.laubenstein@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Koch"},
  {id:68,name:"Fabienne Hopp",city:"Hagenbach",addr:"Am hochufer 1, 76767 Hagenbach",km:380,lat:49.0,lng:8.41,phone:"+4915776943343",email:"fabiennehopp075@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitanlage am bienwald"},
  {id:69,name:"Nadine Schwarz",city:"St.Wendel",addr:"Wendelinushof, 66606 St.Wendel",km:333,lat:49.46,lng:7.172,phone:"",email:"nadine206@yahoo.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Wendelinushof"},
  {id:70,name:"Lisa Oltmanns",city:"Ovelgönne",addr:"Kuhler Straße 10, 26939 Ovelgönne",km:107,lat:53.335,lng:8.417,phone:"017662684729",email:"oltmanns.lisa@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:71,name:"Ann-Carin Böltes",city:"Varel",addr:"Oldenburger Str. 128, 26316 Varel",km:111,lat:53.398,lng:8.138,phone:"017630381046",email:"a.boeltes@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:false,So:false},anf:[],stall:"Zuhause"},
  {id:72,name:"Kim Kathrin Meyer",city:"Lemwerder",addr:"Bargweg 3 a, 27809 Lemwerder",km:90,lat:53.146,lng:8.543,phone:"017658866417",email:"kimkathrin.meyer@gmx.de",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:true,Fr:true,Sa:false,So:false},anf:[],zweiTage:true,stall:"Meyer"},
  {id:73,name:"Desiree Jäger",city:"Melsdorf",addr:"Heitholm 4, 24109 Melsdorf",km:256,lat:54.323,lng:10.14,phone:"017681093373",email:"desiree-jaeger@web.de",status:"pausiert",rhythm:"alle 3 Woche(n)",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Heitholmer Hof"},
  {id:74,name:"Katrin Trapmann",city:"Roßdorf",addr:"Am Tannenbaum 3, 64380 Roßdorf",km:285,lat:49.87,lng:8.65,phone:"01786065473",email:"kati.mailbox@gmx.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:true,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Blauer Stein Hof"},
  {id:75,name:"Dalina Mitzut",city:"Solingen",addr:"Wipperauer Str. 78a, 42699 Solingen",km:152,lat:51.178,lng:7.05,phone:"01621654641",email:"dalina.rothes@web.de",status:"pausiert",rhythm:"wöchentlich",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Gut alte Gosse"},
  {id:76,name:"Lisa Kreuzpaintner",city:"Marklkofen",addr:"Grietzen 4, 84163 Marklkofen",km:522,lat:48.54,lng:12.19,phone:"015120765629",email:"lisakreuzpaintner@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Kreuzpaintner"},
  {id:77,name:"Olivia Rainer",city:"Bremen",addr:"Am Hodenberger Deich 68, 28355 Bremen",km:92,lat:53.079,lng:8.801,phone:"01701739651",email:"o_rainer@yahoo.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],stall:"Ellernhof"},
  {id:78,name:"Lara-Theresa Schlatt Jacobi",city:"Grenzach-Whylen",addr:"Südstraße 4, 79639 Grenzach-Whylen",km:541,lat:47.54,lng:7.68,phone:"00491737339652",email:"ltschlatt@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Aktivstall Paulinenhof"},
  {id:79,name:"Lisa Temmen",city:"Werlte",addr:"Schützenstraße 11, 49757 Werlte",km:54,lat:52.85,lng:7.69,phone:"01712395085",email:"lisa.temmen@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:false},anf:[],zweiTage:true,stall:"Temmen"},
  {id:80,name:"Sabrina Mast",city:"Winterbach",addr:"Kaiserstraße 31, 73650 Winterbach",km:414,lat:48.8,lng:9.463,phone:"017610367002",email:"sabrina.mast@web.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Pferdepension Kaiserhöfle"},
  {id:81,name:"Valerie Ruesch",city:"Kempen",addr:"Schmeddersweg 8, 47906 Kempen",km:159,lat:51.36,lng:6.42,phone:"15222406144",email:"valerie.klotz@gmx.net",status:"pausiert",rhythm:"alle 2 Woche(n)",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:false,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Reitverein Schmalbroich Kempen"},
  {id:82,name:"Julia Plantholt",city:"Westerkappeln",addr:"Am Lauhügel 4, 49492 Westerkappeln",km:18,lat:52.259,lng:7.879,phone:"015736565315",email:"julia.plantholt@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Plantholt"},
  {id:83,name:"Nele Kösters",city:"Rheine-Wadelheim",addr:"Im Hornkenbusch 7, 48432 Rheine-Wadelheim",km:41,lat:52.27,lng:7.441,phone:"01732808426",email:"nelekoes2002@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Rövemeier"},
  {id:84,name:"Melanie Reinke (Reaktiviert)",city:"Minden/Petershagen",addr:"Wird noch angegeben, 32469 Minden/Petershagen",km:66,lat:52.31,lng:8.963,phone:"",email:"melanie.reinke@example.com",status:"pausiert",rhythm:"wöchentlich",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Melanie Reinke (Privat)"},
  {id:85,name:"Stephanie",city:"Ganderkesee",addr:"Vollersweg 45, 27777 Ganderkesee",km:78,lat:53.03,lng:8.536,phone:"015734356086",email:"cool-justy@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:true,Fr:false,Sa:true,So:true},anf:[],stall:"Stall Hafemann"},
  {id:86,name:"Laura Lietz",city:"Rheine",addr:"Bauernschaftsstr. 153, 48432 Rheine",km:41,lat:52.27,lng:7.441,phone:"01784001187",email:"laura.lietz@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Reit-und Fahrverein Rheine Catenhorn"},
  {id:87,name:"Anna Z.",city:"Rheine",addr:"Bauerschaftsstraße 153, 48432 Rheine",km:41,lat:52.27,lng:7.441,phone:"015754054209",email:"annazenkert.neggie@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitverein Rheine-Catenhorn"},
  {id:88,name:"Franziska Vogt",city:"Olfen",addr:"Lützowstraße 17, 59399 Olfen",km:90,lat:51.7,lng:7.37,phone:"017621475253",email:"franziv4121@icloud.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:true,Fr:false,Sa:true,So:false},anf:[],stall:"Reitverein Lützow"},
  {id:89,name:"Claudia Rogowski",city:"Edemissen",addr:"Münzstraße 10, 31226 Edemissen",km:141,lat:52.3,lng:10.08,phone:"01774908618",email:"claudiarogowski@gmx.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:false,Do:false,Fr:false,Sa:false,So:false},anf:[],stall:"Mödesse"},
  {id:90,name:"Nadine Claßen",city:"Selfkant",addr:"An Alfens 1, 52538 Selfkant",km:201,lat:51.075,lng:6.022,phone:"01628381011",email:"nadine.classen@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Equineworld"},
  {id:91,name:"Lia van der Ahe",city:"Rheine",addr:"Bauerschaftsstraße 153, 48431 Rheine",km:41,lat:52.27,lng:7.441,phone:"171 3216295",email:"lia.vdahe@web.de",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Reitverein Catenhorn"},
  {id:92,name:"Meike Reiswich",city:"Klein Offenseth Sparrieshoop",addr:"Horstheider Weg 16, 25365 Klein Offenseth Sparrieshoop",km:188,lat:53.76,lng:9.68,phone:"01792017003",email:"meike.reiswich@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Heiderüter Hof"},
  {id:93,name:"Ulrike Jacobi",city:"Weener",addr:"Weenermoorer Straße 29, 26826 Weener",km:90,lat:53.163,lng:7.54,phone:"017672233819",email:"ulrikejacobi15@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:false,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Zuhause"},
  {id:94,name:"Mona Brinkmann",city:"Westerstede",addr:"Fikensolterfeld, 26655 Westerstede",km:114,lat:53.43,lng:7.92,phone:"015789726911",email:"mona.brinkmann@hotmail.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Stall"},
  {id:95,name:"Marlien Betndt",city:"Lippetal",addr:"Oistinger Feld 66, 59510 Lippetal",km:84,lat:51.646,lng:8.056,phone:"01573 9052822",email:"marlien.berndt09@gmail.com",status:"pausiert",rhythm:"wöchentlich",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:96,name:"Sabine",city:"Rheine",addr:"Gottkenweg 57, 48432 Rheine",km:41,lat:52.27,lng:7.441,phone:"0171 6594910",email:"bienelossau@googlemail.com",status:"pausiert",rhythm:"alle 2 Woche(n)",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:false,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Privat"},
  {id:97,name:"Stefanie Hansmann",city:"Lage",addr:"Hörster Bruch  8B, 32791 Lage",km:72,lat:51.99,lng:8.81,phone:"017654433534",email:"fibi-87@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Stall"},
  {id:98,name:"Finja Rinke",city:"Hemmingen",addr:"Göttinger Str 80, 30966 Hemmingen",km:107,lat:52.33,lng:9.58,phone:"015755902094",email:"finja.rinke@web.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Bünger"},
  {id:99,name:"Hannah Bredefeld",city:"Everswinkel",addr:"Müssingen 25, 48351 Everswinkel",km:50,lat:51.964,lng:7.865,phone:"01711688998",email:"h.bredefeld@hotmail.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Ponyhof Georgenbruch"},
  {id:100,name:"Nadja Brücksken",city:"Hamminkeln",addr:"Mehrhoogerstr 34a, 46499 Hamminkeln",km:121,lat:51.729,lng:6.628,phone:"0178 7269863",email:"nbruecksken@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Von Lützow Hamminkeln"},
  {id:101,name:"Tine Ortmann",city:"Weingarten",addr:"Sohlsiedlung 5, 76356 Weingarten",km:389,lat:48.92,lng:8.54,phone:"01786650723",email:"christina.straesser@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],stall:"Pferde im sohl"},
  {id:102,name:"Marieluis Vogel",city:"Isernhagen",addr:"Mühlenweg 38, 30916 Isernhagen",km:125,lat:52.444,lng:9.85,phone:"01746574120",email:"marieluis.vgl.97@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:false,Mi:true,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitstall Mühlengrund"},
  {id:103,name:"Jessica Pappenheimer",city:"Oettingen",addr:"Lehmingen 60, 86732 Oettingen",km:426,lat:48.94,lng:10.59,phone:"015156976930",email:"jessi.buckel@web.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Pferdeglück Pappenheimer"},
  {id:104,name:"Lena Walther",city:"Garbsen",addr:"Enseburgweg 5b, 30826 Garbsen",km:109,lat:52.42,lng:9.621,phone:"017647398914",email:"lena.waltherr@gmail.com",status:"pausiert",rhythm:"wöchentlich",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Kurek"},
  {id:105,name:"Danika Knörk",city:"Neuruppin",addr:"Regattastraße 11A, 16816 Neuruppin",km:339,lat:52.91,lng:12.96,phone:"015733228512",email:"danika.knoerk@gmx.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Zuhause"},
  {id:106,name:"Patrizia Zameitat",city:"Merzalben",addr:"Kuffenberghof 1, 66978 Merzalben",km:358,lat:49.2,lng:7.6,phone:"017621988829",email:"patrizia.zameitat@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Glade Ranch"},
  {id:107,name:"Ulrike Mohn",city:"Neuenkirchen",addr:"Vogelknapp 1, 49586 Neuenkirchen",km:12,lat:52.508,lng:7.978,phone:"01785550271",email:"ulrike.mohn@icloud.com",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:true,Fr:true,Sa:false,So:true},anf:[],stall:"Ulrike Mohn"},
  {id:108,name:"Marie",city:"Lohmar",addr:"Hausdorp 5, 53797 Lohmar",km:184,lat:50.81,lng:7.29,phone:"015125039641",email:"mariemueller@outlook.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"RG Hausdorp"},
  {id:109,name:"Lea Ristow",city:"Ahrensburg",addr:"Am neuen Teich 39a, 22926 Ahrensburg",km:204,lat:53.675,lng:10.21,phone:"015789528956",email:"lea-ristow@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Eigener Offenstall"},
  {id:110,name:"Anna-Lena",city:"Rotenhain",addr:"Todtenbergerstr. 69, 56459 Rotenhain",km:201,lat:50.6,lng:7.87,phone:"017673971411",email:"annalenakurth@yahoo.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Cattleranch Todtenberg"},
  {id:111,name:"Melanie Reinke",city:"Petershagen",addr:"Bückeburgerstraße 105, 32469 Petershagen",km:66,lat:52.31,lng:8.963,phone:"015733247149",email:"melanie.reinke93@web.de",status:"pausiert",rhythm:"alle 3 Woche(n)",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Melanie Reinke"},
  {id:112,name:"Kaufmann",city:"Köln",addr:"Straberger Weg 153, 41540 Köln",km:166,lat:51.096,lng:6.836,phone:"016096654108",email:"kaufmann_i@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:false,Mi:true,Do:false,Fr:false,Sa:false,So:false},anf:[],stall:"Gut Arff"},
  {id:113,name:"Madleen Dittmer",city:"Scheessel",addr:"Alte Dorfstrasse 6, 27383 Scheessel",km:126,lat:53.1,lng:9.48,phone:"",email:"madleen.dittmer@googlemail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:false,Do:false,Fr:true,Sa:false,So:false},anf:[],stall:"Jokers-Hof"},
  {id:114,name:"Sabine Hürth",city:"Brühl",addr:"Kuhgasse 10, 50321 Brühl",km:191,lat:50.832,lng:6.91,phone:"01732772132",email:"sabineehuerth@gmail.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Ackermann"},
  {id:115,name:"Alina Passerschroer",city:"Borken",addr:"Sonnenbrink 60, 46325 Borken",km:100,lat:51.84,lng:6.86,phone:"+4915787367636",email:"alinapasserschroer@gmail.com",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Aktivlaufstall am Sonnenbrink"},
  {id:116,name:"Janine Begert-Musolf",city:"Angermünde OT Frauenhagen",addr:"Neue Dorfstraße 23, 16278 Angermünde OT Frauenhagen",km:410,lat:53.01,lng:14.02,phone:"01742745019",email:"begertjanine@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Zuhause"},
  {id:117,name:"Lena Sustrath",city:"Walshausen",addr:"Mühlstraße 10, 66484 Walshausen",km:338,lat:49.38,lng:7.612,phone:"+491784119584",email:"lenasustrath@gmail.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitstall Oberer"},
  {id:118,name:"Sophie Astor",city:"Weidenthal",addr:"Klingentalstr.35, 67475 Weidenthal",km:343,lat:49.32,lng:7.99,phone:"",email:"sophie.astor@web.de",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Stall Astor"},
  {id:119,name:"Carolin Prinz",city:"Püttlingen",addr:"In den Kalklöchern 1, 66346 Püttlingen",km:349,lat:49.32,lng:7.056,phone:"01787245843",email:"carolinprinz@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"RSV Püttlingen"},
  {id:120,name:"Svenja Zimmermann",city:"Bottrop",addr:"Hofwiese 25, 46244 Bottrop",km:130,lat:51.519,lng:6.771,phone:"+4917651286478",email:"svenjazimmermann1@gmx.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Reitstall Benien"},
  {id:121,name:"Hanna Kokott",city:"Gönnebek",addr:"Dörpplatz 6, 24610 Gönnebek",km:239,lat:54.15,lng:10.1,phone:"015158801314",email:"hannamkokott@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Knust"},
  {id:122,name:"Julia Nofze",city:"Moormerland",addr:"Altschwoogstr. 26, 26802 Moormerland",km:105,lat:53.3,lng:7.5,phone:"017685085056",email:"julianofze@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Stall Schiller"},
  {id:123,name:"Tatjana Marcon",city:"Überlingen",addr:"Schönbuchstraße 50, 88662 Überlingen",km:525,lat:47.74,lng:9.17,phone:"01759512235",email:"tatjanamarcon@gmx.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Pferdehof Bacher"},
  {id:124,name:"Laura Caroline Schmidl",city:"Köln",addr:"Heinrichshof Weg 4, 50769 Köln",km:172,lat:51.02,lng:6.88,phone:"015737373567",email:"laura.c.schmidl@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],stall:"Heinrichshof Aktivstall"},
  {id:125,name:"Jessica",city:"Warmsen",addr:"Brüninghorstedt 5, 31606 Warmsen",km:60,lat:52.463,lng:8.883,phone:"0176 60475886",email:"j.kreft88@hotmail.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],stall:"Pferderesort Wesling"},
  {id:126,name:"Julia Kruse",city:"Hille",addr:"Holzhauser Str. 119, 32479 Hille",km:51,lat:52.338,lng:8.745,phone:"01731593522",email:"juli_kruse@web.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:true,Fr:false,Sa:false,So:true},anf:[],stall:"Reitstall Schröder"},
  {id:127,name:"Gina Such",city:"Zweibrücken",addr:"Birkhausen 1, 66482 Zweibrücken",km:359,lat:49.2,lng:7.36,phone:"01627602172",email:"ginasuch@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Gestüt Birkhausen"},
  {id:128,name:"Jana Tschornia",city:"Meschede",addr:"Mosebolle 3, 59872 Meschede",km:119,lat:51.35,lng:8.29,phone:"017657786910",email:"jana.tschornia@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Barenstein / Mosebolle"},
  {id:129,name:"Heike Ubben",city:"Bassum",addr:"Diek 1, 27211 Bassum",km:88,lat:52.85,lng:9.08,phone:"01717077297",email:"heike.ubben@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Pferderesidenz Gut Diek"},
  {id:130,name:"Vanessa Kohler",city:"Illingen",addr:"Manfred-Behr-Straße, 75428 Illingen",km:378,lat:49.05,lng:8.9,phone:"017332016714",email:"vkohler1304@googlemail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Pferdehof Larsson"},
  {id:131,name:"Ulrike  Bencke",city:"Düdenbüttel",addr:"Im klamm 21, 21709 Düdenbüttel",km:163,lat:53.62,lng:9.38,phone:"01736240690",email:"ulrike-bencke@web.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Düdenbüttel"},
  {id:132,name:"Chiara Engel",city:"Welver",addr:"Kettlerholz 39, 59514 Welver",km:86,lat:51.63,lng:7.92,phone:"015124207090",email:"engelchiara@gmx.de",rhythm:"alle 4 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Reitanlage Dorfwelver"},
  {id:133,name:"Juliana Ludy",city:"Binzwangen",addr:"Kreuztalerstr. 33/1, 88521 Binzwangen",km:505,lat:48.0,lng:9.75,phone:"",email:"juliana.ludy@gmx.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:false},anf:[],zweiTage:true,stall:"Privat"},
  {id:134,name:"Kim Schmeer",city:"Zweibrücken",addr:"Birkhausen 1, 66482 Zweibrücken",km:359,lat:49.2,lng:7.36,phone:"",email:"kim.schmeer@gmx.de",rhythm:"alle 3 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"RSG Birkhausen"},
  {id:135,name:"Celine Stuhr",city:"Verl",addr:"Grünstraße 133, 33415 Verl",km:68,lat:51.883,lng:8.518,phone:"‎‪+49 1515 0781549‬",email:"celinestuhr@gmx.de",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:true,Mi:true,Do:true,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hirschberg"},
  {id:136,name:"Fallböhmer Katrin",city:"Zweibrücken",addr:"Birkhausen 1, 66482 Zweibrücken",km:359,lat:49.2,lng:7.36,phone:"01708315272",email:"fallboehmer.katrin@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"RSG Gestüt Birkhausen"},
  {id:137,name:"Malene",city:"Lübbecke",addr:"Zum Kleihügel 6, 32312 Lübbecke",km:43,lat:52.32,lng:8.63,phone:"017641067397",email:"malene.fix@gmail.com",rhythm:"alle 2 Woche(n)",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:true,Do:true,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Rv espeklamp"},
  {id:138,name:"Magdalena Klodzinski",city:"Warmsen",addr:"Brüninghorstedt 5, 31606 Warmsen",km:60,lat:52.463,lng:8.883,phone:"015167557477",email:"magdalena1990@hotmail.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:true,Fr:false,Sa:false,So:true},anf:[],stall:"Pferderesort Wesling"},
  {id:139,name:"Petra",city:"Bremen",addr:"Am Großen Moordamm 10, 28357 Bremen",km:94,lat:53.1,lng:8.81,phone:"01735319087",email:"petragalinsky@hotmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:true},anf:[],zweiTage:true,stall:"Hof Klatte"},
  {id:140,name:"Lena Wulfers",city:"Werlte",addr:"Rastdorfer str. 80, 49757 Werlte",km:54,lat:52.85,lng:7.69,phone:"01732187112",email:"lena.wulfers@web.de",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:false,Sa:true,So:false},anf:[],stall:"RUF Werlte"},
  {id:141,name:"Chiara Boron",city:"Bremen",addr:"Jagdweg 13, 28779 Bremen",km:99,lat:53.19,lng:8.7,phone:"017655754086",email:"chiara.boron10@gmail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:true,Di:true,Mi:true,Do:true,Fr:true,Sa:true,So:true},anf:[],zweiTage:true,stall:"Joka Farm"},
  {id:142,name:"Vera Deitert",city:"Ibbenbüren",addr:"Münsterstr 245, 49479 Ibbenbüren",km:24,lat:52.277,lng:7.72,phone:"01716000330",email:"veradeitert@googlemail.com",rhythm:"wöchentlich",status:"aktiv",vip:false,gut:0,verf:{Mo:false,Di:false,Mi:false,Do:false,Fr:true,Sa:true,So:true},anf:[],stall:"Deitert"}
];

const INIT_ROUTES=[];

function kiFind(riders, tag, p) {
  const START_MIN  = 8*60+30;
  const END_MAX    = 18*60+30;
  const MAX_STOP_D = 40;        // max km Luftlinie zwischen zwei Stopps
  const MAX_SPREAD = 60;        // max km zwischen weitesten zwei Reitern
  const MAX_ANG    = 60;        // max Winkelbreite — unter 60° = echter Korridor        // max Winkelbreite des Korridors (Grad)
  const ROAD       = 1.3;       // Straßenfaktor
  const KMH        = 60;
  const UNTERRICHT = 90;
  const BRA        = {lat:52.405, lng:8.008};

  const hdist = (a,b) => {
    const R=6371,dlat=(b.lat-a.lat)*Math.PI/180,dlng=(b.lng-a.lng)*Math.PI/180;
    const x=Math.sin(dlat/2)**2+Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dlng/2)**2;
    return Math.round(R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x)));
  };

  // Richtung eines Reiters von Bramsche aus (0=Nord, 90=Ost, 180=Süd, 270=West)
  const bearing = r => {
    const lat1=BRA.lat*Math.PI/180, lon1=BRA.lng*Math.PI/180;
    const lat2=r.lat*Math.PI/180,   lon2=r.lng*Math.PI/180;
    const x=Math.sin(lon2-lon1)*Math.cos(lat2);
    const y=Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2)*Math.cos(lon2-lon1);
    return (Math.atan2(x,y)*180/Math.PI+360)%360;
  };

  // Winkel-Differenz zwischen zwei Richtungen (kürzester Weg auf dem Kreis)
  const angDiff = (a,b) => {
    const d = Math.abs(a-b)%360;
    return d>180 ? 360-d : d;
  };

  const fzMin = dk => Math.max(10, Math.round(dk*ROAD/KMH*60));

  const pool = riders.filter(r => r.status==="aktiv" && verfGet(r,tag) && r.km<=200 && r.lat && r.lng);
  if (pool.length<2) return [];

  const candidates=[], tried=new Set();

  for (let si=0; si<pool.length; si++) {
    const anchor = pool[si];
    const anchorBearing = bearing(anchor);

    // Nachbarn: nah UND im gleichen Korridor
    const nearby = pool
      .filter((r,i) => i!==si
        && hdist(anchor,r)<=MAX_STOP_D
        && angDiff(bearing(r), anchorBearing) <= MAX_ANG/2  // ±45° vom Anker
      )
      .sort((a,b) => hdist(anchor,a)-hdist(anchor,b));

    if (!nearby.length) continue;

    for (let size=Math.min(5,nearby.length+1); size>=2; size--) {
      const group = [anchor,...nearby.slice(0,size-1)];
      const key   = group.map(r=>r.id).sort().join(",");
      if (tried.has(key)) continue;
      tried.add(key);

      // Alle Reiter im gleichen 90°-Korridor von Bramsche?
      const bearings = group.map(r=>bearing(r));
      let maxAngSpread=0;
      for (let i=0;i<bearings.length;i++)
        for (let j=i+1;j<bearings.length;j++)
          maxAngSpread=Math.max(maxAngSpread,angDiff(bearings[i],bearings[j]));
      if (maxAngSpread>MAX_ANG) continue;

      // Max Spannweite
      let spread=0;
      for (let i=0;i<group.length;i++)
        for (let j=i+1;j<group.length;j++)
          spread=Math.max(spread,hdist(group[i],group[j]));
      if (spread>MAX_SPREAD) continue;

      // Nearest-Neighbour Reihenfolge ab Bramsche
      const ordered=[];
      let rem=[...group], cur=BRA;
      while (rem.length) {
        const nxt=rem.reduce((b,r)=>hdist(cur,r)<hdist(cur,b)?r:b);
        ordered.push(nxt); cur=nxt; rem=rem.filter(r=>r.id!==nxt.id);
      }

      // Kein Schritt > MAX_STOP_D
      let valid=true, prev=BRA;
      for (const r of ordered){if(hdist(prev,r)>MAX_STOP_D){valid=false;break;}prev=r;}
      if (!valid) continue;

      // Echte Routenkm
      let totalKm=0; prev=BRA;
      for (const r of ordered){totalKm+=Math.round(hdist(prev,r)*ROAD);prev=r;}
      totalKm+=Math.round(hdist(prev,BRA)*ROAD);

      // Zeiten + 10h-Limit
      let cumMin=0, timeOk=true;
      const stops=ordered.map((r,i)=>{
        const from=i===0?BRA:ordered[i-1];
        const dk=hdist(from,r);
        const fz=fzMin(dk);
        cumMin+=fz;
        const tot=START_MIN+cumMin;
        if(tot+UNTERRICHT>END_MAX) timeOk=false;
        const h=Math.floor(tot/60),m=tot%60;
        cumMin+=UNTERRICHT;
        return{riderId:r.id,
          uhrzeit:String(h).padStart(2,"0")+":"+String(m).padStart(2,"0"),
          preis:zone(r.km).preis||85,zahlung:"offen",
          fzVor:fz,distKm:Math.round(dk*ROAD),dauerMin:UNTERRICHT};
      });
      if (!timeOk) continue;

      const spG=sg(totalKm);
      const spA=Math.round(spG/Math.max(group.length,1)*100)/100;
      const ein=group.reduce((a,r)=>a+(zone(r.km).preis||0),0);
      candidates.push({
        id:"k"+si+size,
        region:[...new Set(ordered.map(r=>r.city))].join(" / "),
        riders:group,stops,km:totalKm,spG,spA,ein,netto:ein-spG,lohnt:ein-spG>50
      });
    }
  }

  const seen=new Set();
  return candidates
    .sort((a,b)=>b.netto-a.netto)
    .filter(v=>{const k=v.riders.map(r=>r.id).sort().join();if(seen.has(k))return false;seen.add(k);return true;})
    .slice(0,3);
}

function Ico({n,s=18,c="currentColor"}){
  const m={
    route:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>,
    riders:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9"cy="7"r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
    euro:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M4 10h12M4 14h9M19 6a7 7 0 0 0-7 7 7 7 0 0 0 7 7"/></svg>,
    mail:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>,
    plus:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2.5"><line x1="12"y1="5"x2="12"y2="19"/><line x1="5"y1="12"x2="19"y2="12"/></svg>,
    lock:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><rect x="3"y="11"width="18"height="11"rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>,
    unlock:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><rect x="3"y="11"width="18"height="11"rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>,
    check:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>,
    trash:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>,
    edit:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>,
    paypal:<svg width={s}height={s}viewBox="0 0 24 24"fill={c}><path d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106zm14.146-14.42c-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h3.882c.46 0 .85-.334.922-.788l.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471a3.35 3.35 0 0 0-.607-.541z"/></svg>,
    star:<svg width={s}height={s}viewBox="0 0 24 24"fill="#b8864a"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>,
    back:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>,
    close:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2.5"><line x1="18"y1="6"x2="6"y2="18"/><line x1="6"y1="6"x2="18"y2="18"/></svg>,
    clock:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><circle cx="12"cy="12"r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
    calendar:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><rect x="3"y="4"width="18"height="18"rx="2"/><line x1="16"y1="2"x2="16"y2="6"/><line x1="8"y1="2"x2="8"y2="6"/><line x1="3"y1="10"x2="21"y2="10"/></svg>,
    bell:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>,
    user:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12"cy="7"r="4"/></svg>,
    home:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
    logout:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21"y1="12"x2="9"y2="12"/></svg>,
    map:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8"y1="2"x2="8"y2="18"/><line x1="16"y1="6"x2="16"y2="22"/></svg>,
    spark:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M12 2L9 9H2l5.5 4-2 7L12 16l6.5 4-2-7L22 9h-7z"/></svg>,
    board:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><rect x="3"y="3"width="7"height="7"/><rect x="14"y="3"width="7"height="7"/><rect x="14"y="14"width="7"height="7"/><rect x="3"y="14"width="7"height="7"/></svg>,
    switch:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>,
    delay:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><circle cx="12"cy="12"r="10"/><polyline points="12 6 12 12 16 14"/><line x1="2"y1="2"x2="22"y2="22"/></svg>,
    wa:<svg width={s}height={s}viewBox="0 0 24 24"fill={c}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>,
    gift:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2"y="7"width="20"height="5"/><line x1="12"y1="22"x2="12"y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>,
    list:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><line x1="8"y1="6"x2="21"y2="6"/><line x1="8"y1="12"x2="21"y2="12"/><line x1="8"y1="18"x2="21"y2="18"/><line x1="3"y1="6"x2="3.01"y2="6"/><line x1="3"y1="12"x2="3.01"y2="12"/><line x1="3"y1="18"x2="3.01"y2="18"/></svg>,
    chevron:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><polyline points="6 9 12 15 18 9"/></svg>,
    megaphone:<svg width={s}height={s}viewBox="0 0 24 24"fill="none"stroke={c}strokeWidth="2"><path d="M3 11l18-5v12L3 13"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>,
  }[n]||null;
  return m;
}

const Card=({children,style={},onClick,...rest})=><div style={{background:C.card,border:`1px solid ${C.b}`,borderRadius:14,padding:16,...style}} onClick={onClick} {...rest}>{children}</div>;
const PBtn=({children,onClick,disabled=false,style={}})=><button onClick={onClick} disabled={disabled} style={{background:disabled?"#ddd":C.pink,border:"none",borderRadius:10,padding:"13px 20px",cursor:disabled?"not-allowed":"pointer",color:"#fff",fontWeight:700,fontSize:14,width:"100%",fontFamily:"inherit",...style}}>{children}</button>;
const OBtn=({children,onClick,style={}})=><button onClick={onClick} style={{background:C.card,border:`1.5px solid ${C.b}`,borderRadius:10,padding:"11px 16px",cursor:"pointer",color:C.ts,fontWeight:600,fontSize:13,fontFamily:"inherit",...style}}>{children}</button>;
const Lbl=({children})=><div style={{fontSize:11,fontWeight:700,color:C.mu,textTransform:"uppercase",letterSpacing:1.5,marginBottom:7}}>{children}</div>;
const SChip=({s})=>{const m={bezahlt:[C.grl,C.gr,"Bezahlt"],bestätigt:[C.bll,C.bl,"Bestätigt"],angefragt:[C.pul,C.pu,"Angefragt"],interessiert:[C.pl,C.pink,"Interesse"],abgesagt:[C.erl,C.er,"Abgesagt"],offen:[C.orl,C.or,"Offen"]}[s]||[C.bgD,C.mu,s];return <span style={{background:m[0],color:m[1],border:`1px solid ${m[1]}33`,borderRadius:6,padding:"3px 9px",fontSize:11,fontWeight:700,whiteSpace:"nowrap"}}>{m[2]}</span>;};
const Hdr=({right,sub})=><div style={{background:C.card,borderBottom:`1px solid ${C.b}`,padding:"14px 20px",position:"sticky",top:0,zIndex:50,boxShadow:"0 1px 8px #00000008"}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}><div>{sub&&<div style={{fontSize:10,letterSpacing:3,color:C.mu,textTransform:"uppercase",marginBottom:1}}>{sub}</div>}<div style={{fontSize:20,fontWeight:800,letterSpacing:-0.5}}>CR <span style={{color:C.pink}}>Tourplan</span></div></div><div style={{display:"flex",gap:8,alignItems:"center"}}>{right}</div></div></div>;
const Toast=({msg})=>msg?<div style={{position:"fixed",top:68,left:"50%",transform:"translateX(-50%)",background:C.pink,color:"#fff",padding:"10px 22px",borderRadius:10,fontSize:13,fontWeight:600,zIndex:300,whiteSpace:"nowrap",boxShadow:`0 4px 20px ${C.pink}55`}}>{msg}</div>:null;
const Nav=({tabs,active,onChange})=><nav style={{position:"fixed",bottom:0,left:"50%",transform:"translateX(-50%)",width:"100%",maxWidth:420,background:C.card,borderTop:`1px solid ${C.b}`,display:"flex",padding:"8px 0 20px",boxShadow:"0 -2px 12px #00000008"}}>{tabs.map(([id,l,ic])=><button key={id} onClick={()=>onChange(id)} style={{flex:1,background:"none",border:"none",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:3,color:active===id?C.pink:C.mu,fontFamily:"inherit"}}><Ico n={ic} s={20} c={active===id?C.pink:C.mu}/><span style={{fontSize:10,fontWeight:600}}>{l}</span></button>)}</nav>;

function VerspModal({rider,onSend,onClose}){
  const [min,setMin]=useState(null);
  const opts=[10,15,20,30,45,60];
  const txt=min?`Hallo ${rider?.name?.split(" ")[0]}, ich bin ca. ${min} Minuten später bei dir. Bis gleich! Cathryn`:"";
  return <div style={{position:"fixed",inset:0,background:"#00000060",zIndex:200,display:"flex",alignItems:"flex-end"}} onClick={onClose}><div style={{width:"100%",maxWidth:420,margin:"0 auto",background:C.card,borderRadius:"18px 18px 0 0",padding:"24px 20px 40px"}} onClick={e=>e.stopPropagation()}><div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}><div style={{fontWeight:800,fontSize:16}}>Verspätung melden</div><button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",fontFamily:"inherit"}}><Ico n="close" s={20} c={C.mu}/></button></div><div style={{fontSize:13,color:C.mu,marginBottom:14}}>An: <strong style={{color:C.txt}}>{rider?.name}</strong></div><div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:14}}>{opts.map(m=><button key={m} onClick={()=>setMin(m)} style={{background:min===m?C.pink:C.pl,border:`1.5px solid ${min===m?C.pink:C.pink+"44"}`,borderRadius:10,padding:"10px 14px",cursor:"pointer",color:min===m?"#fff":C.pink,fontWeight:700,fontSize:14,fontFamily:"inherit"}}>+{m}</button>)}</div>{min&&<div style={{background:C.orl,border:`1px solid ${C.or}44`,borderRadius:10,padding:"11px",marginBottom:12,fontSize:12,color:C.or,lineHeight:1.6,fontStyle:"italic"}}>{txt}</div>}<div style={{display:"flex",gap:8}}><a href={min?`https://wa.me/${rider?.phone?.replace(/\D/g,"")}?text=${encodeURIComponent(txt)}`:"#"} target="_blank" rel="noreferrer" style={{flex:1,background:min?C.gr:"#ccc",borderRadius:10,padding:"11px",textAlign:"center",color:"#fff",fontSize:13,fontWeight:700,textDecoration:"none",display:"flex",alignItems:"center",justifyContent:"center",gap:6}} onClick={()=>min&&onSend(min)}><Ico n="wa" s={15} c="#fff"/>WA</a><button onClick={()=>min&&onSend(min)} disabled={!min} style={{flex:1,background:min?C.bl:"#ccc",border:"none",borderRadius:10,padding:"11px",cursor:min?"pointer":"not-allowed",color:"#fff",fontSize:13,fontWeight:700,fontFamily:"inherit"}}>SMS</button></div></div></div>;
}


// ─────────────────────────────────────────────────────────────────────────────
// NACHRICHTEN CENTER
// ─────────────────────────────────────────────────────────────────────────────
function NachrichtenCenter({riders, routes, updR}) {
  const [tab,setTab]         = useState("vorlagen");
  const [tplId,setTplId]     = useState(null);
  const [riderId,setRiderId] = useState("");
  const [routeId,setRouteId] = useState("");
  const [vsp,setVsp]         = useState(15);
  const [mRoute,setMRoute]   = useState("");
  const [mTpl,setMTpl]       = useState("anfrage");
  const [mIdx,setMIdx]       = useState(0);
  const [mDone,setMDone]     = useState([]);

  const tpl    = TEMPLATES.find(t=>t.id===tplId);
  const selR   = riders.find(r=>r.id===parseInt(riderId));
  const selRt  = routes.find(r=>r.id===parseInt(routeId));
  const selSt  = selRt?.stops.find(s=>s.riderId===parseInt(riderId));
  const aktiv  = riders.filter(r=>r.status==="aktiv");
  const getText= (rider,stop,route)=>fillVars(tpl?.text||"",rider,stop,route,{verspaetung:vsp});

  // Massen-WA Texte
  const massenText = (type, r, rt) => {
    if(!r||!rt) return "";
    const d = new Date(rt.date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"});
    const ges = gesamtProReiter(r.km, rt.stops.length);
    if(type==="anfrage") return "Hallo "+r.name.split(" ")[0]+"!\n\nIch plane eine Tour in deine Region am "+d+". Wärst du dabei? 🐴\n\nPreis: "+ges+"€\n\nKurze Rückmeldung genügt!\nLG Cathryn";
    if(type==="erinnerung") return "Hallo "+r.name.split(" ")[0]+"!\n\nErinnerung: Morgen, "+d+", bin ich bei dir! 🐴\nIn-Ears (3,5mm) bereit halten.\nBis morgen! Cathryn";
    if(type==="zahlung") return "Hallo "+r.name.split(" ")[0]+"!\n\nTermin am "+d+" bestätigt ✓\nBitte "+ges+"€ zahlen:\npaypal.me/cathrynrippelbeck/"+ges+"\n\nDanach erhältst du deine Uhrzeit.\nLG Cathryn";
    return "";
  };

  const selMRt    = routes.find(r=>r.id===parseInt(mRoute));
  const massenR   = selMRt ? selMRt.stops.map(s=>riders.find(r=>r.id===s.riderId)).filter(Boolean) : [];
  const curR      = massenR[mIdx];
  const curMsg    = curR&&selMRt ? massenText(mTpl,curR,selMRt) : "";
  const waHref    = r => "https://wa.me/49"+(r.phone||"").replace(/^0/,"").replace(/[^0-9]/g,"")+"?text="+encodeURIComponent(massenText(mTpl,r,selMRt));
  const inp       = {width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:10,padding:"11px 13px",color:C.txt,fontSize:14,boxSizing:"border-box",outline:"none",fontFamily:"inherit"};

  return <div style={{padding:"16px 20px"}}>
    <div style={{fontSize:20,fontWeight:800,marginBottom:12}}>Nachrichten</div>

    {/* Tabs */}
    <div style={{display:"flex",background:C.bgD,borderRadius:10,padding:3,marginBottom:16,gap:2}}>
      {[["vorlagen","Vorlagen"],["massen","📣 Massen-WA"]].map(([id,l])=>(
        <button key={id} onClick={()=>setTab(id)}
          style={{flex:1,background:tab===id?C.pink:"transparent",border:"none",borderRadius:8,padding:"9px",cursor:"pointer",color:tab===id?"#fff":C.mu,fontWeight:700,fontSize:13,fontFamily:"inherit"}}>
          {l}
        </button>
      ))}
    </div>

    {/* ── MASSEN-WA ── */}
    {tab==="massen"&&<>
      <Card style={{marginBottom:12}}>
        <Lbl>Route wählen</Lbl>
        <select value={mRoute} onChange={e=>{setMRoute(e.target.value);setMIdx(0);setMDone([]);}}
          style={{...inp,marginBottom:10}}>
          <option value="">— Route —</option>
          {routes.filter(r=>!r.done).map(r=>(
            <option key={r.id} value={r.id}>
              {new Date(r.date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"short"})} · {r.region} ({r.stops.length})
            </option>
          ))}
        </select>
        <Lbl>Typ</Lbl>
        <div style={{display:"flex",gap:6}}>
          {[["anfrage","📋 Anfrage"],["erinnerung","🔔 Erinnerung"],["zahlung","💳 Zahlung"]].map(([id,l])=>(
            <button key={id} onClick={()=>setMTpl(id)}
              style={{flex:1,background:mTpl===id?C.pink:C.bg,border:`1.5px solid ${mTpl===id?C.pink:C.b}`,borderRadius:9,padding:"8px 4px",cursor:"pointer",color:mTpl===id?"#fff":C.ts,fontWeight:600,fontSize:11,fontFamily:"inherit"}}>
              {l}
            </button>
          ))}
        </div>
      </Card>

      {selMRt&&massenR.length>0&&<>
        {/* Fortschritt-Dots */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <span style={{fontSize:13,fontWeight:700,color:C.ts}}>{mDone.length}/{massenR.length} gesendet</span>
          <div style={{display:"flex",gap:4}}>
            {massenR.map((r,i)=>(
              <div key={i} style={{width:28,height:28,borderRadius:"50%",background:mDone.includes(i)?C.gr:i===mIdx?C.pink:C.bgD,display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,color:mDone.includes(i)||i===mIdx?"#fff":C.mu}}>
                {r.name[0]}
              </div>
            ))}
          </div>
        </div>

        {mDone.length<massenR.length&&curR&&<Card style={{marginBottom:10,borderColor:C.pink+"44"}}>
          <div style={{fontWeight:700,fontSize:15,marginBottom:2}}>{curR.name}</div>
          <div style={{fontSize:12,color:C.mu,marginBottom:10}}>{curR.city} · {curR.phone||"❌ Keine Nummer"}</div>
          <div style={{background:C.bgD,borderRadius:9,padding:"11px",fontSize:12,lineHeight:1.7,whiteSpace:"pre-line",marginBottom:10,fontStyle:"italic",color:C.txt}}>
            {curMsg}
          </div>
          <a href={waHref(curR)} target="_blank" rel="noreferrer"
            onClick={()=>{setMDone(p=>[...p,mIdx]);setTimeout(()=>setMIdx(p=>p+1<massenR.length?p+1:p),600);}}
            style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#25D366",borderRadius:10,padding:"12px",textDecoration:"none",color:"#fff",fontWeight:700,fontSize:14,marginBottom:8}}>
            💬 Senden → nächster Reiter
          </a>
          <button onClick={()=>{setMDone(p=>[...p,mIdx]);setMIdx(p=>p+1<massenR.length?p+1:p);}}
            style={{width:"100%",background:C.bgD,border:`1px solid ${C.b}`,borderRadius:9,padding:"9px",cursor:"pointer",color:C.mu,fontSize:12,fontFamily:"inherit"}}>
            ⏭ Überspringen
          </button>
        </Card>}

        {mDone.length===massenR.length&&<Card style={{background:C.grl,borderColor:C.gr+"44",textAlign:"center",padding:24}}>
          <div style={{fontSize:28,marginBottom:8}}>✓</div>
          <div style={{fontWeight:700,color:C.gr,fontSize:15}}>Alle {massenR.length} Reiter angeschrieben!</div>
          <button onClick={()=>{setMDone([]);setMIdx(0);}} style={{background:"none",border:"none",cursor:"pointer",color:C.gr,fontSize:12,marginTop:8,fontFamily:"inherit"}}>Nochmal senden</button>
        </Card>}
      </>}
      {!mRoute&&<div style={{background:C.bgD,borderRadius:10,padding:"24px",textAlign:"center",fontSize:13,color:C.mu}}>Route wählen um zu starten 👆</div>}
    </>}

    {/* ── VORLAGEN ── */}
    {tab==="vorlagen"&&<>
      <Lbl>Vorlage wählen</Lbl>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:14}}>
        {TEMPLATES.map(t=><div key={t.id} onClick={()=>setTplId(t.id)} style={{background:tplId===t.id?C.pl:C.card,border:`1.5px solid ${tplId===t.id?C.pink:C.b}`,borderRadius:12,padding:"11px",cursor:"pointer"}}>
          <div style={{fontSize:18,marginBottom:3}}>{t.icon}</div>
          <div style={{fontSize:12,fontWeight:700}}>{t.label}</div>
        </div>)}
      </div>
      {tpl&&<>
        {tplId==="verzoegerung"&&<Card style={{marginBottom:12}}>
          <Lbl>Verspätung</Lbl>
          <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
            {[10,15,20,30,45,60].map(m=><button key={m} onClick={()=>setVsp(m)} style={{background:vsp===m?C.pink:C.pl,border:`1.5px solid ${vsp===m?C.pink:C.pink+"44"}`,borderRadius:9,padding:"8px 12px",cursor:"pointer",color:vsp===m?"#fff":C.pink,fontWeight:700,fontSize:13,fontFamily:"inherit"}}>+{m} min</button>)}
          </div>
        </Card>}
        <Lbl>Reiter</Lbl>
        <select value={riderId} onChange={e=>setRiderId(e.target.value)} style={{...inp,marginBottom:8}}>
          <option value="">— Reiter wählen —</option>
          {aktiv.map(r=><option key={r.id} value={r.id}>{r.name} · {r.city}</option>)}
        </select>
        <select value={routeId} onChange={e=>setRouteId(e.target.value)} style={{...inp,marginBottom:14}}>
          <option value="">— Route (optional) —</option>
          {routes.filter(r=>!r.done).map(r=><option key={r.id} value={r.id}>{new Date(r.date+"T12:00:00").toLocaleDateString("de-DE",{day:"2-digit",month:"short"})} · {r.region}</option>)}
        </select>
        {selR&&<Card style={{borderColor:C.pink+"44"}}>
          <div style={{fontWeight:700,marginBottom:6}}>{selR.name}</div>
          <div style={{background:C.bgD,borderRadius:9,padding:"11px",fontSize:12,lineHeight:1.7,whiteSpace:"pre-line",marginBottom:10,fontStyle:"italic"}}>{getText(selR,selSt,selRt)}</div>
          <div style={{display:"flex",gap:6}}>
            <a href={waLink(selR.phone,getText(selR,selSt,selRt))} target="_blank" rel="noreferrer"
              style={{flex:2,background:C.gr,borderRadius:9,padding:"10px",textAlign:"center",color:"#fff",fontSize:13,fontWeight:700,textDecoration:"none",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
              💬 WhatsApp
            </a>
            <a href={mailLink(selR.email,getText(selR,selSt,selRt))} target="_blank" rel="noreferrer"
              style={{flex:1,background:C.bl,borderRadius:9,padding:"10px",textAlign:"center",color:"#fff",fontSize:13,fontWeight:700,textDecoration:"none"}}>📧</a>
          </div>
        </Card>}
      </>}
    </>}
  </div>;
}

function Login({onI,onR}){
  const [tab,setTab]=useState("i");
  const [em,setEm]=useState("");
  const inp={width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:10,padding:"13px 14px",color:C.txt,fontSize:14,boxSizing:"border-box",outline:"none",fontFamily:"inherit"};
  const go=()=>{const f=RIDERS.find(r=>r.email.toLowerCase()===em.toLowerCase());f?onR(f):alert("E-Mail nicht gefunden");};
  return <div style={{background:C.bg,minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24,maxWidth:420,margin:"0 auto"}}><div style={{marginBottom:36,textAlign:"center"}}><div style={{fontSize:32,fontWeight:800,letterSpacing:-1}}>CR <span style={{color:C.pink}}>Tourplan</span></div><div style={{fontSize:12,color:C.mu,marginTop:6,letterSpacing:2,textTransform:"uppercase"}}>Mobiler Reitunterricht</div></div><div style={{display:"flex",background:C.bgD,borderRadius:12,padding:3,marginBottom:24,width:"100%"}}>{[["i","Cathryn"],["r","Reiter-Portal"]].map(([id,l])=><button key={id} onClick={()=>setTab(id)} style={{flex:1,background:tab===id?C.pink:"transparent",border:"none",borderRadius:9,padding:"10px",cursor:"pointer",color:tab===id?"#fff":C.mu,fontWeight:700,fontSize:13,fontFamily:"inherit"}}>{l}</button>)}</div>{tab==="i"?<Card style={{width:"100%",boxSizing:"border-box"}}><div style={{fontSize:13,color:C.mu,marginBottom:20,textAlign:"center"}}>Instructor-Zugang · Cathryn Rippelbeck</div><PBtn onClick={onI}>Einloggen als Cathryn</PBtn></Card>:<Card style={{width:"100%",boxSizing:"border-box"}}><Lbl>E-Mail</Lbl><input style={{...inp,marginBottom:14}} placeholder="deine@email.de" value={em} onChange={e=>setEm(e.target.value)} onKeyDown={e=>e.key==="Enter"&&go()}/><PBtn onClick={go}>Einloggen</PBtn><div style={{fontSize:11,color:C.mu,marginTop:12,textAlign:"center"}}>Demo: anna@example.com · lena@example.com</div></Card>}</div>;
}

function InstructorApp({onSwitch}){
  const [tab,setTab]=useState("ki");
  const [riders,setRiders]=useState(RIDERS);
  const [routes,setRoutes]=useState(INIT_ROUTES);
  const [stammrouten,setStammrouten]=useState([]);
  useEffect(()=>{
    (async()=>{
      try{const sr=await storeLoad("cr_routes");if(sr){const p=JSON.parse(sr);if(p?.length)setRoutes(p);}}catch(_){}
      try{const sr=await storeLoad("cr_riders");if(sr){const p=JSON.parse(sr);if(p?.length)setRiders(p);}}catch(_){}
      try{const sr=await storeLoad("cr_stamm");if(sr){const p=JSON.parse(sr);if(p?.length)setStammrouten(p);}}catch(_){}
      setLoaded(true);
    })();
  },[]);
  // Auto-save routes whenever they change (after initial load)
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{if(!loaded)return;try{storeSave("cr_routes",JSON.stringify(routes));}catch(_){};},[routes,loaded]);
  useEffect(()=>{if(!loaded)return;try{storeSave("cr_riders",JSON.stringify(riders));}catch(_){};},[riders,loaded]);
  const [sprit,setSprit]=useState(SPRIT);
  const [toast,setToast]=useState(null);
  const [view,setView]=useState(null);

  // ── Persistence: load saved routes on first open ──
  // storage: to be added with Supabase backend

  // ── Persistence: auto-save whenever routes change ──
  useEffect(()=>{
    
  },[routes]);

  // ── Route mutations (always functional update — no stale closure) ──
  const upd=(id,fn)=>setRoutes(p=>p.map(r=>r.id===id?fn(r):r));
  const saveSprit=v=>{ setSprit(v);  };
  const R=id=>riders.find(r=>r.id===id);
  const nt=msg=>{setToast(msg);setTimeout(()=>setToast(null),3000);};
  const ct=t=>{setTab(t);setView(null);};
  // upd defined above as setRoutes functional update
  const markBez=(rid,si)=>{upd(rid,r=>({...r,stops:r.stops.map((s,i)=>i===si?{...s,zahlung:RS.P}:s)}));nt("Bezahlt ✓");};
  const sendPP=(rid,si)=>{upd(rid,r=>({...r,stops:r.stops.map((s,i)=>i===si?{...s,zahlung:"angefragt"}:s)}));nt("PayPal-Link gesendet ✓");};
  const freiU=rid=>{upd(rid,r=>({...r,uhrzFrei:true}));nt("Uhrzeiten freigegeben ✓");};
  const schlieR=rid=>{upd(rid,r=>({...r,done:true}));nt("Route abgeschlossen ✓");};
  const abzeichnen=rid=>{upd(rid,r=>({...r,abgesegnet:true}));nt("Route abgesegnet ✓");};
  const sagR=rid=>{upd(rid,r=>({...r,done:true,abgesagt:true}));nt("Route abgesagt");};
  const addR=data=>{setRoutes(prev=>{const n=[...prev,{...data,id:Date.now(),uhrzFrei:false,done:false}];try{storeSave("cr_routes",JSON.stringify(n));}catch(_){}return n;});nt("Route übernommen ✓");};
  const saveM=data=>{addR(data);setView(null);nt("Route gespeichert ✓");};
  const updR=(rid,dat,st)=>{setRiders(p=>p.map(r=>r.id===rid?{...r,anf:r.anf.map(a=>a.dat===dat?{...a,st}:a)}:r));nt("Status: "+st);};
  const offn=routes.reduce((s,r)=>s+r.stops.filter(st=>st.zahlung!==RS.P&&st.zahlung!=="angefragt").length,0);
  const neuA=riders.reduce((s,r)=>s+r.anf.filter(a=>a.st===RS.I).length,0);
  return <div style={{fontFamily:"'DM Sans','Helvetica Neue',sans-serif",background:C.bg,minHeight:"100vh",color:C.txt,maxWidth:420,margin:"0 auto"}}>
    <Hdr sub="Instructor" right={<>{neuA>0&&<span style={{background:C.pl,border:`1px solid ${C.pink}44`,borderRadius:8,padding:"4px 9px",fontSize:11,color:C.pink,fontWeight:700}}>{neuA} neu</span>}{offn>0&&<span style={{background:C.orl,border:`1px solid ${C.or}44`,borderRadius:8,padding:"4px 9px",fontSize:11,color:C.or,fontWeight:700,display:"flex",alignItems:"center",gap:3}}><Ico n="lock" s={11} c={C.or}/>{offn}</span>}<button onClick={onSwitch} style={{background:C.bgD,border:`1px solid ${C.b}`,borderRadius:8,padding:"6px 10px",cursor:"pointer",fontFamily:"inherit"}}><Ico n="switch" s={13} c={C.mu}/></button></>}/>
    <Toast msg={toast}/>
    <div style={{paddingBottom:90}}>
      {tab==="ki"&&<KIFinder riders={riders} routes={routes} sprit={sprit} onAdd={addR} stammrouten={stammrouten} setStammrouten={setStammrouten} nt={nt}/>}
      {tab==="routen"&&!view&&<RoutenListe routes={routes} R={R} sprit={sprit} onDetail={id=>setView({t:"d",id})} onManual={()=>setView({t:"m"})}/>}
      {tab==="routen"&&view?.t==="d"&&<RouteDetail route={routes.find(r=>r.id===view.id)} riders={riders} R={R} sprit={sprit} onBack={()=>setView(null)} markBez={markBez} sendPP={sendPP} freiU={freiU} schlieR={schlieR} sagR={sagR} abzeichnen={abzeichnen} nt={nt} setUhrzeit={(rId,si,t)=>upd(rId,r=>({...r,stops:r.stops.map((s,i)=>i===si?{...s,uhrzeit:t}:s)}))} setPreis={(rId,si,p)=>upd(rId,r=>({...r,stops:r.stops.map((s,i)=>i===si?{...s,preis:parseFloat(p)||0}:s)}))} removeStop={(rId,si)=>{upd(rId,r=>({...r,stops:r.stops.filter((_,i)=>i!==si)}));nt("Reiter entfernt");}} moveStop={(rId,from,to)=>{upd(rId,r=>{const s=[...r.stops];const[item]=s.splice(from,1);s.splice(to,0,item);return{...r,stops:s};});nt("Reihenfolge ✓");}} addStopR={(rId,riderId,preis)=>{const r=riders.find(x=>x.id===riderId);upd(rId,route=>({...route,stops:[...route.stops,{riderId,preis:GRUNDPREIS,zahlung:"offen",uhrzeit:null,fzVor:0,dauerMin:90}]}));nt((riders.find(x=>x.id===riderId)?.name||"Reiter")+" hinzugefügt ✓");}}/>}
      {tab==="routen"&&view?.t==="m"&&<ManRoute riders={riders} R={R} sprit={sprit} onSave={saveM} onBack={()=>setView(null)}/>}
      {tab==="board"&&<Board riders={riders} routes={routes} updR={updR} nt={nt}/>}
      {tab==="reiter"&&<ReiterVerwaltung riders={riders} setRiders={setRiders} nt={nt}/>}
      {tab==="msg"&&<NachrichtenCenter riders={riders} routes={routes} updR={updR}/>}
      {tab==="fin"&&<Finanzen routes={routes} riders={riders} sprit={sprit} setSprit={saveSprit} nt={nt}/>}
    </div>
    <Nav tabs={[["ki","KI-Route","spark"],["routen","Routen","route"],["board","Anfragen","board"],["reiter","Reiter","riders"],["msg","Nachrichten","mail"],["fin","Finanzen","euro"]]} active={tab} onChange={ct}/>
  </div>;
}

function KIFinder({riders,routes,sprit,onAdd,stammrouten,setStammrouten,nt}){
  const TAGE=["So","Mo","Di","Mi","Do","Fr","Sa"];
  const [kiMode,setKiMode]=useState("vorschlag");
  const TAGE_KURZ=["So","Mo","Di","Mi","Do","Fr","Sa"];
  const [mode,setMode]=useState("nah");
  const [date,setDate]=useState("2026-04-21");  // Montag als Default
  const [vorsch,setV]=useState([]);
  const [loading,setL]=useState(false);
  const [fernVorsch,setFV]=useState([]);

  // Wochentag direkt aus dem Datum ableiten
  const dayFromDate = d => {
    if(!d) return null;
    const jsDay = new Date(d+"T12:00:00").getDay(); // 0=So,1=Mo,...
    return TAGE_KURZ[jsDay];
  };
  const day = dayFromDate(date);

  // Nächstes Datum für einen bestimmten Wochentag
  const nextDateForDay = tagName => {
    const idx = TAGE_KURZ.indexOf(tagName);
    if(idx<0) return date;
    const d = new Date();
    const diff = (idx - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate()+diff);
    return d.toISOString().slice(0,10);
  };

  // ── Nahtour-Suche ──
  const suchen=(newDate)=>{
    const d=dayFromDate(newDate||date);
    if(!d){setV([]);return;}
    setL(true);setV([]);
    setTimeout(()=>{
      const bookedIds=new Set((routes||[])
        .filter(r=>r.date===(newDate||date)&&!r.done&&!r.abgesagt)
        .flatMap(r=>r.stops.map(s=>s.riderId)));
      const freeRiders=riders.filter(r=>!bookedIds.has(r.id));
      setV(kiFind(freeRiders,d,sprit));
      setL(false);
    },700);
  };

  // ── Ferntour-Cluster ──
  const hdist=(a,b)=>{const R=6371,dlat=(b.lat-a.lat)*Math.PI/180,dlng=(b.lng-a.lng)*Math.PI/180,x=Math.sin(dlat/2)**2+Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dlng/2)**2;return Math.round(R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x)));};
  const BRA={lat:52.405,lng:8.008};

  const calcFernCluster=()=>{
    setL(true);
    setTimeout(()=>{
      const aktiv=riders.filter(r=>r.status==="aktiv"&&r.lat&&r.lng&&r.km>=80);
      const used=new Set(), clusters=[];
      [...aktiv].sort((a,b)=>b.km-a.km).forEach(anchor=>{
        if(used.has(anchor.id)) return;
        const group=[anchor]; used.add(anchor.id);
        aktiv.forEach(r=>{if(!used.has(r.id)&&hdist(anchor,r)<=60){group.push(r);used.add(r.id);}});
        const avgLat=group.reduce((s,r)=>s+r.lat,0)/group.length;
        const avgLng=group.reduce((s,r)=>s+r.lng,0)/group.length;
        const dist=hdist(BRA,{lat:avgLat,lng:avgLng});
        if(dist<80) return; // nicht Ferntour
        const kmRt=Math.round(dist*2*1.3);
        const spritCost=Math.round(kmRt*FINANZAMT);
        const hotel=dist>150?80:0;
        const days=dist>150?2:1;
        // 2-Tages-Tour: each rider pays for 2 lessons
        const zweiTageRider = group.filter(r=>r.zweiTage).length;
        const einzel = group.reduce((s,r)=>s+GRUNDPREIS,0);
        const ein = dist>150 ? (einzel + group.filter(r=>r.zweiTage).reduce((s,r)=>s+GRUNDPREIS,0)) : einzel;
        const netto=ein-spritCost-hotel;
        clusters.push({center:anchor.city,riders:group,dist,kmRt,spritCost,hotel,days,ein,netto,avgLat,avgLng});
      });
      setFV(clusters.sort((a,b)=>b.netto-a.netto).slice(0,8));
      setL(false);
    },700);
  };

  return <div style={{padding:"16px 20px"}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
      <div style={{fontSize:20,fontWeight:800}}>KI-Route</div>
      <div style={{display:"flex",background:C.bgD,borderRadius:10,padding:2,gap:2}}>
        {[["vorschlag","Neu"],["stamm","Stammrouten"]].map(([id,l])=>(
          <button key={id} onClick={()=>setKiMode(id)} style={{background:kiMode===id?C.pink:"transparent",border:"none",borderRadius:8,padding:"6px 12px",cursor:"pointer",color:kiMode===id?"#fff":C.mu,fontWeight:700,fontSize:12,fontFamily:"inherit"}}>
            {l}{id==="stamm"&&stammrouten?.length>0?" ("+stammrouten.length+")":""}
          </button>
        ))}
      </div>
    </div>
    {kiMode==="stamm"&&<StammroutenPlaner riders={riders} routes={routes} stammrouten={stammrouten||[]} setStammrouten={setStammrouten} onAdd={onAdd} nt={nt}/>}
    {kiMode==="vorschlag"&&<>

    {/* Modus-Umschalter */}
    <div style={{display:"flex",background:C.bgD,borderRadius:12,padding:3,marginBottom:16}}>
      {[["nah","🗺 Nahtour","bis 200km"],["fern","✈️ Ferntour","100km+"]].map(([id,l,sub])=>(
        <button key={id} onClick={()=>{setMode(id);if(id==="fern"){setV([]);calcFernCluster();}else setFV([]);}}
          style={{flex:1,background:mode===id?C.pink:"transparent",border:"none",borderRadius:9,padding:"9px 6px",cursor:"pointer",color:mode===id?"#fff":C.mu,fontFamily:"inherit",textAlign:"center"}}>
          <div style={{fontWeight:700,fontSize:13}}>{l}</div>
          <div style={{fontSize:10,opacity:.8}}>{sub}</div>
        </button>
      ))}
    </div>

    {/* ── NAHTOUR ── */}
    {mode==="nah"&&<>
      <Card style={{marginBottom:14}}>
        <Lbl>Datum wählen</Lbl>
        <div style={{fontSize:12,color:C.mu,marginBottom:10}}>Wochentag wird automatisch erkannt. Bereits eingeplante Reiter werden ausgeschlossen.</div>
        <input type="date" value={date}
          onChange={e=>{setDate(e.target.value);suchen(e.target.value);}}
          style={{width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:10,padding:"12px 14px",color:C.txt,fontSize:15,boxSizing:"border-box",outline:"none",fontFamily:"inherit",marginBottom:10}}/>
        {day&&<div style={{display:"flex",alignItems:"center",gap:8}}>
          <span style={{background:C.pink,color:"#fff",borderRadius:8,padding:"5px 14px",fontWeight:700,fontSize:14}}>{day}</span>
          <span style={{fontSize:13,color:C.mu}}>{riders.filter(r=>r.status==="aktiv"&&verfGet(r,day)&&r.km<=200).length} Reiter verfügbar bis 200km</span>
        </div>}
        {/* Schnell-Buttons für nächste Werktage */}
        <div style={{marginTop:12}}>
          <div style={{fontSize:11,color:C.mu,marginBottom:6}}>Schnellauswahl — nächste Termine:</div>
          <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
            {["Mo","Di","Mi","Do","Fr","Sa"].map(t=>{
              const nd=nextDateForDay(t);
              const nah=riders.filter(r=>r.status==="aktiv"&&verfGet(r,t)&&r.km<=200).length;
              const isSelected=day===t;
              return <button key={t} onClick={()=>{setDate(nd);suchen(nd);}}
                style={{background:isSelected?C.pink:C.pl,border:`1.5px solid ${isSelected?C.pink:C.pink+"44"}`,borderRadius:9,padding:"7px 10px",cursor:"pointer",color:isSelected?"#fff":C.pink,fontWeight:700,fontSize:12,fontFamily:"inherit",textAlign:"center"}}>
                <div>{t}</div>
                <div style={{fontSize:9,opacity:.8}}>{nah} Rei.</div>
              </button>;
            })}
          </div>
        </div>
      </Card>
      {loading&&<div style={{textAlign:"center",padding:"30px 0",color:C.mu}}>🔍 Analysiere Routen…</div>}
      {!loading&&vorsch.length===0&&day&&<Card style={{textAlign:"center",padding:"30px 20px"}}><div style={{fontSize:32,marginBottom:8}}>😕</div><div style={{fontSize:14,fontWeight:700,color:C.ts}}>Keine Route für {day}</div><div style={{fontSize:12,color:C.mu,marginTop:6}}>Zu wenig Reiter im gleichen Korridor verfügbar.</div></Card>}
      {vorsch.map((v,vi)=><Card key={v.id} style={{marginBottom:14,borderColor:v.lohnt?C.gr+"55":C.b}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
          <div><div style={{display:"flex",gap:6,marginBottom:3}}><span style={{background:C.pul,color:C.pu,borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:700}}>Vorschlag {vi+1}</span>{v.lohnt&&<span style={{background:C.grl,color:C.gr,borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:700}}>✓ Lohnt</span>}</div><div style={{fontWeight:700,fontSize:15}}>{v.region}</div><div style={{fontSize:12,color:C.mu}}>{v.riders.length} Reiter · {v.km} km · endet ~{v.stops.length>0?v.stops[v.stops.length-1].uhrzeit:"?"}</div></div>
          <div style={{textAlign:"right"}}><div style={{fontSize:20,fontWeight:800,color:v.netto>0?C.gr:C.er}}>{Math.round(v.netto)} €</div><div style={{fontSize:11,color:C.mu}}>Netto</div></div>
        </div>
        <div style={{background:C.bg,borderRadius:9,padding:"9px 12px",marginBottom:10}}>
          {[["Einnahmen",Math.round(v.ein)+" €",C.txt],["Sprit","−"+fmt(v.spG)+" €",C.or],["Netto",Math.round(v.netto)+" €",v.netto>0?C.gr:C.er],["Sprit/Rei.","ca. "+fmt(v.spA)+" €",C.mu]].map(([l,val,col])=><div key={l} style={{display:"flex",justifyContent:"space-between",padding:"3px 0"}}><span style={{fontSize:12,color:C.mu}}>{l}</span><span style={{fontSize:12,fontWeight:700,color:col}}>{val}</span></div>)}
        </div>
        <Lbl>Tagesplan ab Bramsche</Lbl>
        <div style={{position:"relative",marginBottom:10}}>
          <div style={{position:"absolute",left:11,top:8,bottom:8,width:2,background:C.pl,borderRadius:1}}/>
          {v.stops.map((stop,si)=>{const r=v.riders.find(x=>x.id===stop.riderId);const ges=GRUNDPREIS+Math.round(fahrtAnteil(r?.km||50,v.stops?.length||1));const anfSt=r?.anf?.find(a=>a)?.st;return <div key={si} style={{display:"flex",gap:10,marginBottom:8,position:"relative"}}><div style={{width:22,height:22,borderRadius:"50%",background:C.pink,color:"#fff",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,zIndex:1}}>{si+1}</div><div style={{flex:1,background:C.card,border:`1px solid ${C.bs}`,borderRadius:10,padding:"9px 12px"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}><div><div style={{display:"flex",alignItems:"center",gap:5}}><span style={{fontWeight:700,fontSize:13}}>{r?.name}</span>{r?.vip&&<Ico n="star" s={12}/>}</div><div style={{fontSize:11,color:C.mu}}>{r?.city} · {r?.km} km</div></div><div style={{textAlign:"right"}}><div style={{fontSize:13,fontWeight:800,color:C.pink}}>{stop.uhrzeit}</div><div style={{fontSize:11,color:C.gr,fontWeight:600}}>{ges} €</div></div></div><div style={{fontSize:11,color:C.bl,marginTop:5,display:"flex",alignItems:"center",gap:4}}><Ico n="clock" s={11} c={C.bl}/>{fzTxt(stop.fzVor)} Fahrt · {stop.dauerMin} min Unterricht</div>{anfSt&&<div style={{marginTop:5}}><SChip s={anfSt}/></div>}</div></div>;})}
        </div>
        <div style={{display:"flex",gap:8}}><button onClick={()=>onAdd({...v,date,region:v.region,totalKm:v.km,stops:v.stops})} style={{flex:2,background:C.pink,border:"none",borderRadius:10,padding:"11px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>✓ Übernehmen</button><a href={mUrl(v.stops,RIDERS)} target="_blank" rel="noreferrer" style={{flex:1,background:"#1a73e8",borderRadius:10,padding:"11px",textAlign:"center",color:"#fff",fontSize:13,fontWeight:700,textDecoration:"none",display:"flex",alignItems:"center",justifyContent:"center"}}><Ico n="map" s={16} c="#fff"/></a></div>
      </Card>)}
    </>}

    {/* ── FERNTOUR ── */}
    {mode==="fern"&&<>
      {loading&&<div style={{textAlign:"center",padding:"30px 0",color:C.mu}}>🔍 Analysiere Regionen…</div>}
      {!loading&&fernVorsch.length===0&&<div style={{textAlign:"center",padding:"20px",color:C.mu,fontSize:13}}>Tippe auf "Ferntour" um Regionen zu laden.</div>}
      {fernVorsch.map((c,ci)=>{
        const rentabel=c.netto>0;
        const perDay=Math.round(c.netto/c.days);
        return <Card key={ci} style={{marginBottom:14,borderColor:rentabel?C.gr+"55":C.b}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
            <div>
              <div style={{display:"flex",gap:6,marginBottom:4}}>
                <span style={{background:C.pul,color:C.pu,borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:700}}>Region</span>
                {c.days>1&&<span style={{background:C.bll,color:C.bl,borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:700}}>🏨 {c.days}-Tage-Tour</span>}
                {rentabel&&<span style={{background:C.grl,color:C.gr,borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:700}}>✓ Lohnt</span>}
              </div>
              <div style={{fontWeight:800,fontSize:16}}>{c.center}</div>
              <div style={{fontSize:12,color:C.mu,marginTop:2}}>{c.riders.length} Reiter · {c.dist} km · {c.kmRt} km Gesamtfahrt</div>
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{fontSize:20,fontWeight:800,color:rentabel?C.gr:C.er}}>{Math.round(c.netto)} €</div>
              <div style={{fontSize:11,color:C.mu}}>Netto{c.days>1?" gesamt":""}</div>
              <div style={{fontSize:11,fontWeight:700,color:C.bl}}>⚡ {Math.round(c.netto/Math.max(c.riders.length,1))} € Nettoprofit/Rei.</div>
              {c.days>1&&<div style={{fontSize:12,fontWeight:700,color:rentabel?C.gr:C.mu}}>{perDay} €/Tag</div>}
            </div>
          </div>

          {/* Kalkulation */}
          <div style={{background:C.bg,borderRadius:9,padding:"9px 12px",marginBottom:10}}>
            {[
              ["Einnahmen ("+c.riders.length+(c.days>1&&c.zweiTageCount>0?" × 2 Tage":"")+" × Unterricht)",Math.round(c.ein)+" €",C.txt],
              ["Sprit ("+c.kmRt+" km Yeti)","−"+c.spritCost+" €",C.or],
              ...(c.hotel>0?[["Hotel (1 Nacht)","−"+c.hotel+" €",C.pu]]:[]),
              ["Netto",Math.round(c.netto)+" €",rentabel?C.gr:C.er],
            ].map(([l,val,col])=><div key={l} style={{display:"flex",justifyContent:"space-between",padding:"3px 0"}}><span style={{fontSize:11,color:C.mu}}>{l}</span><span style={{fontSize:12,fontWeight:700,color:col}}>{val}</span></div>)}
          </div>

          {/* Reiter-Liste */}
          <Lbl>Reiter in der Region</Lbl>
          <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:12}}>
            {c.riders.map(r=>(
              <div key={r.id} style={{background:C.pinkLight,border:`1px solid ${C.pink}33`,borderRadius:8,padding:"5px 10px"}}>
                <div style={{fontSize:12,fontWeight:600,color:C.txt}}>{r.name.split(" ")[0]}</div>
                <div style={{fontSize:10,color:C.mu}}>{r.city}</div>
              </div>
            ))}
          </div>

          {/* Fehlende Reiter / Warteliste Hinweis */}
          {c.riders.length<3&&<div style={{background:C.orl,borderRadius:9,padding:"9px 12px",marginBottom:8,fontSize:12,color:C.or,fontWeight:600}}>
            ⚠️ Zu wenig Reiter — min. 4 für gute Wirtschaftlichkeit. Noch {6-c.riders.length} gesucht!
          </div>}
          {/* Mindest-Reiter Hinweis */}
          {c.riders.length<6&&<div style={{background:C.orangeLight,borderRadius:9,padding:"8px 12px",marginBottom:10,fontSize:12,color:C.or}}>
            💡 Für bessere Wirtschaftlichkeit: {6-c.riders.length} weitere Reiter in der Region anwerben
          </div>}

          <div style={{display:"flex",gap:8}}>
            <button onClick={()=>{nt("Ferntour "+c.center+" als Route gespeichert ✓");}} style={{flex:1,background:C.pink,border:"none",borderRadius:10,padding:"11px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>
              Als Route planen
            </button>
            <a href={"https://www.google.com/maps/search/"+encodeURIComponent(c.center+", Deutschland")} target="_blank" rel="noreferrer"
              style={{background:"#1a73e8",borderRadius:10,padding:"11px 14px",textDecoration:"none",color:"#fff",display:"flex",alignItems:"center"}}>
              <Ico n="map" s={16} c="#fff"/>
            </a>
          </div>
        </Card>;
      })}
    </>}
  </>}
  </div>;
}


function RoutenListe({routes,R,sprit,onDetail,onManual}){
  const aktiv=routes.filter(r=>!r.done&&!r.abgesagt);
  const done=routes.filter(r=>r.done||r.abgesagt);
  return <div style={{padding:"16px 20px"}}><PBtn onClick={onManual} style={{marginBottom:14}}><span style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8}}><Ico n="plus" s={16} c="#fff"/>Route anlegen</span></PBtn>
  {aktiv.map(r=>{const bez=r.stops.filter(s=>s.zahlung===RS.P).length,allB=bez===r.stops.length&&r.stops.length>0,spG=sg(r.totalKm),ein=r.stops.reduce((s,st)=>s+(st.preis||0),0);return <Card key={r.id} style={{marginBottom:12,cursor:"pointer",borderColor:allB?C.gr+"55":C.b}} onClick={()=>onDetail(r.id)}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}><div><div style={{fontWeight:700,fontSize:14}}>{fmtD(r.date)}</div><div style={{fontSize:12,color:C.mu,marginTop:2}}>{r.region} · {r.totalKm} km</div></div>{r.uhrzFrei?<span style={{background:C.grl,color:C.gr,borderRadius:8,padding:"3px 9px",fontSize:11,fontWeight:700}}>🕐 Zeiten raus</span>:<span style={{background:C.orl,color:C.or,borderRadius:8,padding:"3px 9px",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",gap:3}}><Ico n="lock" s={10} c={C.or}/>Gesperrt</span>}</div>
    <div style={{marginBottom:10}}><div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.mu,marginBottom:4}}><span>Zahlungen</span><span style={{color:allB?C.gr:C.or,fontWeight:700}}>{bez}/{r.stops.length}</span></div><div style={{height:5,background:C.bgD,borderRadius:3,overflow:"hidden"}}><div style={{height:"100%",background:allB?C.gr:C.pink,borderRadius:3,width:`${(bez/Math.max(r.stops.length,1))*100}%`,transition:"width .4s"}}/></div></div>
    {r.stops.map((st,i)=>{const rider=R(st.riderId);return <div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"4px 0",borderBottom:i<r.stops.length-1?`1px solid ${C.bs}`:"none"}}><span style={{fontSize:11,color:C.mu,fontWeight:600,width:38,flexShrink:0}}>{st.uhrzeit||"—"}</span><span style={{flex:1,fontSize:13,fontWeight:500}}>{rider?.name}</span>{rider?.vip&&<Ico n="star" s={12}/>}<SChip s={st.zahlung}/></div>;})}
    <div style={{background:C.bg,borderRadius:9,padding:"8px 12px",display:"flex",justifyContent:"space-between",marginTop:10}}><span style={{fontSize:12,color:C.mu}}>Netto nach Sprit</span><span style={{fontSize:14,fontWeight:800,color:(ein-spG)>0?C.gr:C.er}}>{Math.round(ein-spG)} €</span></div>
  </Card>;})}
  {done.length>0&&<><Lbl>Abgeschlossen</Lbl>{done.map(r=><div key={r.id} style={{background:C.bgD,borderRadius:10,padding:"11px 14px",marginBottom:8,opacity:.65,display:"flex",justifyContent:"space-between"}}><span style={{fontWeight:600,fontSize:13}}>{fmtD(r.date).split(",")[0]} · {r.region}</span><span style={{fontSize:11,color:r.abgesagt?C.er:C.gr,fontWeight:700}}>{r.abgesagt?"Abgesagt":"Fertig"}</span></div>)}</>}
  </div>;
}

function RouteDetail({route,riders,R,sprit,onBack,markBez,sendPP,freiU,schlieR,sagR,nt,setUhrzeit,setPreis,removeStop,addStopR,abzeichnen}){
  const [versp,setVersp]     = useState(null);
  const [cfg,setCfg]         = useState(false);
  const [editPi,setEPi]      = useState(null);
  const [editPv,setEPv]      = useState("");
  const [addMode,setAdd]     = useState(false);
  const [pickId,setPickId]   = useState("");
  const [pickP,setPickP]     = useState("");
  const [startzeit,setStart] = useState("08:30");
  const [confirm,setConfirm] = useState(false); // Absegnen-Dialog

  if(!route) return null;

  // ── Zeiten neu berechnen basierend auf Startzeit + Stoppfolge ──
  const recalcTimes = (sz) => {
    const [h,m] = sz.split(":").map(Number);
    let cumMin = h*60+m;
    return route.stops.map((stop,i) => {
      const rider = riders.find(r=>r.id===stop.riderId);
      const fz = (stop.fzVor||Math.max(10,Math.round((rider?.km||20)*1.3/60*60))) + 15;
      cumMin += fz;
      const th = Math.floor(cumMin/60), tm = cumMin%60;
      const realH = th % 24; // wrap at 24h
      const over = th >= 19;
      const uhrzeit = (over?"⚠️ ":"")+String(realH).padStart(2,"0")+":"+String(tm).padStart(2,"0");
      cumMin += 60; // 45min Unterricht + 15min Puffer
      return {...stop, uhrzeit};
    });
  };

  // Prüfen ob Uhrzeit zum Wunsch passt
  const matchesWunsch = (uhrzeit, wunsch) => {
    if(!uhrzeit||!wunsch||wunsch==="Flexibel") return "ok";
    const [h] = uhrzeit.split(":").map(Number);
    if(wunsch.includes("10-13")&&h>=10&&h<13) return "ok";
    if(wunsch.includes("13-16")&&h>=13&&h<16) return "ok";
    if(wunsch.includes("16-20")&&h>=16&&h<20) return "ok";
    if(wunsch.includes("Vormittag")&&h>=8&&h<13) return "ok";
    if(wunsch.includes("Nachmittag")&&h>=13&&h<17) return "ok";
    if(wunsch.includes("Abend")&&h>=16&&h<21) return "ok";
    return "miss";
  };

  const allB   = route.stops.every(s=>s.zahlung===RS.P);
  const spG    = sg(route.totalKm);
  const spA    = Math.round(sa(route.totalKm, route.stops.length)*100)/100;
  const ein    = route.stops.reduce((s,st)=>s+(st.preis||0),0);
  const netto  = ein - spG;
  const isFern = route.totalKm > 150;
  const avail  = riders.filter(r=>r.status==="aktiv"&&!route.stops.find(s=>s.riderId===r.id));
  const inp    = {background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:9,padding:"9px 12px",color:C.txt,fontSize:13,outline:"none",fontFamily:"inherit"};

  const calcedStops = recalcTimes(startzeit);

  return <div style={{padding:"16px 20px"}}>
    {versp&&<VerspModal rider={versp} onSend={m=>{nt("+"+m+" min ✓");setVersp(null);}} onClose={()=>setVersp(null)}/>}

    <button onClick={onBack} style={{background:"none",border:"none",color:C.mu,cursor:"pointer",fontSize:13,padding:0,marginBottom:14,display:"flex",alignItems:"center",gap:6,fontFamily:"inherit"}}>
      <Ico n="back" s={16} c={C.mu}/>Zurück
    </button>

    {/* Header */}
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
      <div>
        <div style={{fontSize:18,fontWeight:800}}>{fmtD(route.date)}</div>
        <div style={{fontSize:13,color:C.mu,marginTop:2}}>{route.region} · {route.totalKm} km{isFern?" · 🏨 Ferntour":""}</div>
      </div>
      {!route.done&&<button onClick={()=>setCfg(true)} style={{background:C.erl,border:`1px solid ${C.er}33`,borderRadius:8,padding:"7px 12px",cursor:"pointer",color:C.er,fontSize:11,fontWeight:700,fontFamily:"inherit"}}>Absagen</button>}
    </div>

    {cfg&&<Card style={{marginBottom:14,borderColor:C.er+"44",background:C.erl}}>
      <div style={{fontWeight:700,color:C.er,marginBottom:8}}>Route wirklich absagen?</div>
      <div style={{display:"flex",gap:8}}>
        <button onClick={()=>{sagR(route.id);onBack();}} style={{flex:1,background:C.er,border:"none",borderRadius:9,padding:"10px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>Ja, absagen</button>
        <OBtn onClick={()=>setCfg(false)} style={{flex:1}}>Abbrechen</OBtn>
      </div>
    </Card>}

    {/* Google Maps */}
    <a href={mUrl(route.stops,riders)} target="_blank" rel="noreferrer"
      style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#1a73e8",borderRadius:12,padding:"12px",textDecoration:"none",color:"#fff",fontWeight:700,fontSize:14,marginBottom:14}}>
      <Ico n="map" s={18} c="#fff"/>Google Maps — {route.stops.length} Stopps
    </a>

    {/* Kalkulation */}
    <Card style={{marginBottom:14}}>
      <div style={{display:"flex",gap:6}}>
        {[[Math.round(ein)+" €","Einnahmen",C.gr,C.grl],["-"+fmt(spG)+" €","Sprit",C.or,C.orl],[Math.round(netto)+" €","Netto",netto>0?C.gr:C.er,netto>0?C.grl:C.erl]].map(([v,l,col,bg])=>(
          <div key={l} style={{flex:1,background:bg,borderRadius:9,padding:"10px",textAlign:"center"}}>
            <div style={{fontSize:10,color:col,fontWeight:600}}>{l}</div>
            <div style={{fontSize:16,fontWeight:800,color:col}}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop:8,fontSize:11,color:C.mu,textAlign:"center"}}>Sprit/Reiter: {fmt(spA)} € · {route.totalKm} km</div>
    </Card>

    {/* ── STARTZEIT + ZEITEN KALKULIEREN ── */}
    {!route.uhrzFrei&&!route.abgesegnet&&<Card style={{marginBottom:14}}>
      <Lbl>Deine Abfahrtzeit ab Bramsche</Lbl>
      <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:12}}>
        <input type="time" value={startzeit} onChange={e=>setStart(e.target.value)}
          style={{...inp,flex:1,fontSize:16,fontWeight:700}}/>
        <button onClick={()=>{
            calcedStops.forEach((s,i)=>setUhrzeit&&setUhrzeit(route.id,i,s.uhrzeit));
            nt("Zeiten berechnet ✓");
          }}
          style={{background:C.pink,border:"none",borderRadius:9,padding:"10px 16px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>
          Zeiten berechnen
        </button>
      </div>
      <div style={{fontSize:12,color:C.mu,marginBottom:8}}>Vorschau basierend auf Fahrzeiten und Reihenfolge:</div>
      {calcedStops.map((s,i)=>{
        const rider=riders.find(r=>r.id===s.riderId);
        const match=matchesWunsch(s.uhrzeit, rider?.zeit);
        return <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"5px 0",borderBottom:`1px solid ${C.bs}`}}>
          <div>
            <span style={{fontSize:13,fontWeight:600}}>{rider?.name?.split(" ")[0]||"?"}</span>
            {rider?.zeit&&<span style={{fontSize:10,color:C.mu,marginLeft:6}}>{rider.zeit}</span>}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:6}}>
            <span style={{fontSize:13,fontWeight:700,color:C.pink}}>{s.uhrzeit}</span>
            <span style={{fontSize:12}}>{match==="ok"?"✓":"⚠️"}</span>
          </div>
        </div>;
      })}
    </Card>}

    {/* ── ABSEGNEN ── */}
    {!route.uhrzFrei&&!route.abgesegnet&&!route.done&&<Card style={{marginBottom:14,background:C.pul,borderColor:C.pu+"44"}}>
      <div style={{fontWeight:700,fontSize:14,color:C.pu,marginBottom:6}}>Route absegnen</div>
      <div style={{fontSize:12,color:C.ts,marginBottom:12,lineHeight:1.6}}>
        Zeiten eingetragen und Route komplett? Mit "Absegnen" bestätigst du die Route — danach kannst du Uhrzeiten + PayPal-Links mit einem Klick rausgeben.
      </div>
      {!confirm?(
        <button onClick={()=>setConfirm(true)}
          style={{width:"100%",background:C.pu,border:"none",borderRadius:10,padding:"12px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:14,fontFamily:"inherit"}}>
          ✓ Route absegnen
        </button>
      ):(
        <div>
          <div style={{fontSize:13,color:C.pu,fontWeight:600,marginBottom:10,textAlign:"center"}}>Sicher? Danach gehen Zeiten + PayPal raus.</div>
          <div style={{display:"flex",gap:8}}>
            <button onClick={()=>{abzeichnen&&abzeichnen(route.id);setConfirm(false);nt("Route abgesegnet ✓");}}
              style={{flex:2,background:C.pu,border:"none",borderRadius:9,padding:"11px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>
              Ja, absegnen
            </button>
            <OBtn onClick={()=>setConfirm(false)} style={{flex:1}}>Zurück</OBtn>
          </div>
        </div>
      )}
    </Card>}

    {/* ── FREIGABE (nur nach Absegnen) ── */}
    {route.abgesegnet&&!route.uhrzFrei&&!route.done&&<Card style={{marginBottom:14,background:C.grl,borderColor:C.gr+"44"}}>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
        <Ico n="unlock" s={22} c={C.gr}/>
        <div>
          <div style={{fontWeight:700,fontSize:14,color:C.gr}}>Route abgesegnet ✓</div>
          <div style={{fontSize:12,color:C.ts}}>Jetzt Uhrzeiten + PayPal-Links freigeben</div>
        </div>
      </div>
      <button onClick={()=>freiU(route.id)}
        style={{width:"100%",background:C.gr,border:"none",borderRadius:10,padding:"12px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:14,fontFamily:"inherit"}}>
        🔓 Uhrzeiten + PayPal-Links rausgeben
      </button>
    </Card>}

    {route.uhrzFrei&&!allB&&<div style={{background:C.grl,borderRadius:10,padding:"10px 14px",marginBottom:14,fontSize:12,color:C.gr,fontWeight:600}}>
      ✓ Freigegeben — {route.stops.filter(s=>s.zahlung!==RS.P).length} Zahlung(en) ausstehend
    </div>}

    {/* ── STOPPS ── */}
    <Lbl>Stopps</Lbl>
    {route.stops.map((stop,i)=>{
      const rider = R(stop.riderId);
      const bez   = stop.zahlung===RS.P;
      const ges   = GRUNDPREIS + Math.round(fahrtAnteil(rider?.km||50, route.stops.length));
      const match = matchesWunsch(stop.uhrzeit, rider?.zeit);

      return <Card key={i} style={{marginBottom:12,borderColor:bez?C.gr+"55":C.b}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
          <div>
            <div style={{fontWeight:700,fontSize:15,display:"flex",alignItems:"center",gap:6}}>
              {rider?.name}{rider?.vip&&<Ico n="star" s={13}/>}
            </div>
            <div style={{fontSize:11,color:C.mu}}>{rider?.city} · {rider?.km} km</div>
            {rider?.zeit&&<div style={{fontSize:11,color:match==="ok"?C.gr:C.or,marginTop:2}}>
              ⏰ Wunsch: {rider.zeit} {match==="ok"?"✓":"· passt nicht ideal"}
            </div>}
          </div>
          <div style={{display:"flex",gap:6,alignItems:"center"}}>
            <SChip s={stop.zahlung}/>
            {!route.done&&removeStop&&<button onClick={()=>removeStop(route.id,i)}
              style={{background:"none",border:"none",cursor:"pointer",padding:2,fontFamily:"inherit"}}>
              <Ico n="trash" s={15} c={C.er}/>
            </button>}
          </div>
        </div>

        <div style={{fontSize:11,color:C.mu,padding:"5px 9px",background:C.bgD,borderRadius:7,marginBottom:8}}>{rider?.addr}</div>

        {/* Uhrzeit */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:C.bg,border:`1px solid ${C.bs}`,borderRadius:9,padding:"9px 12px",marginBottom:8}}>
          <div style={{display:"flex",alignItems:"center",gap:7}}>
            <Ico n="clock" s={14} c={stop.uhrzeit?C.pink:C.mu}/>
            <span style={{fontSize:14,color:stop.uhrzeit?C.txt:C.mu,fontWeight:stop.uhrzeit?700:400}}>
              {stop.uhrzeit||"—"}
            </span>
          </div>
          {!route.uhrzFrei&&!route.done&&<div style={{display:"flex",gap:5}}>
            <input type="time" defaultValue={stop.uhrzeit||"09:00"}
              onBlur={e=>{if(e.target.value!==stop.uhrzeit){setUhrzeit&&setUhrzeit(route.id,i,e.target.value);nt("Uhrzeit gesetzt ✓");}}}
              style={{background:C.bg,border:`1px solid ${C.b}`,borderRadius:7,padding:"5px 8px",fontSize:12,color:C.txt,outline:"none",fontFamily:"inherit",width:85}}/>
          </div>}
        </div>

        {/* Preis */}
        {editPi===i?(
          <div style={{display:"flex",gap:6,marginBottom:8}}>
            <input type="number" value={editPv} onChange={e=>setEPv(e.target.value)}
              placeholder="Preis €" style={{...inp,flex:1}}/>
            <button onClick={()=>{setPreis&&setPreis(route.id,i,editPv);setEPi(null);nt("Preis ✓");}}
              style={{background:C.pink,border:"none",borderRadius:9,padding:"9px 14px",cursor:"pointer",color:"#fff",fontWeight:700,fontFamily:"inherit"}}>OK</button>
            <button onClick={()=>setEPi(null)} style={{background:C.bgD,border:"none",borderRadius:9,padding:"9px 12px",cursor:"pointer",color:C.mu,fontFamily:"inherit"}}>✕</button>
          </div>
        ):(
          <div style={{display:"flex",gap:6,marginBottom:8}}>
            <div style={{flex:1,background:C.bg,border:`1px solid ${C.bs}`,borderRadius:9,padding:"8px 10px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span style={{fontSize:11,color:C.mu}}>Unterricht</span>
              <div style={{display:"flex",alignItems:"center",gap:5}}>
                <span style={{fontSize:14,fontWeight:700,color:C.pink}}>{stop.preis}€</span>
                {!route.done&&<button onClick={()=>{setEPi(i);setEPv(String(stop.preis));}}
                  style={{background:"none",border:"none",cursor:"pointer",fontFamily:"inherit"}}><Ico n="edit" s={12} c={C.pink}/></button>}
              </div>
            </div>
            <div style={{background:C.orl,borderRadius:9,padding:"8px 10px",textAlign:"center"}}>
              <div style={{fontSize:10,color:C.or}}>Sprit</div>
              <div style={{fontSize:13,fontWeight:700,color:C.or}}>+{fmt(spA)}€</div>
            </div>
            <div style={{background:C.grl,borderRadius:9,padding:"8px 10px",textAlign:"center"}}>
              <div style={{fontSize:10,color:C.gr}}>Ges.</div>
              <div style={{fontSize:14,fontWeight:800,color:C.gr}}>{ges}€</div>
            </div>
          </div>
        )}

        {/* Zahlung — nur nach Freigabe */}
        {route.uhrzFrei&&!bez&&<div>
          {isFern&&<a href={`${PAYPAL}/${ANZAHLUNG}`} target="_blank" rel="noreferrer"
            onClick={()=>sendPP(route.id,i)}
            style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,background:C.pu,borderRadius:9,padding:"9px",textDecoration:"none",color:"#fff",fontSize:12,fontWeight:700,marginBottom:6}}>
            <Ico n="paypal" s={13} c="#fff"/>Anzahlung {ANZAHLUNG} € reservieren
          </a>}
          <div style={{display:"flex",gap:6,marginBottom:6}}>
            <a href={`${PAYPAL}/${ges}`} target="_blank" rel="noreferrer"
              onClick={()=>sendPP(route.id,i)}
              style={{flex:2,background:"#003087",borderRadius:9,padding:"10px",textAlign:"center",color:"#fff",fontSize:13,fontWeight:700,textDecoration:"none",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
              <Ico n="paypal" s={14} c="#fff"/>PayPal {ges} €
            </a>
            <button onClick={()=>markBez(route.id,i)}
              style={{flex:1,background:C.grl,border:`1px solid ${C.gr}44`,borderRadius:9,padding:"10px",cursor:"pointer",color:C.gr,fontSize:13,fontWeight:700,fontFamily:"inherit"}}>✓ Bar</button>
          </div>
          <button onClick={()=>{const v=prompt("Betrag (€):");if(v&&!isNaN(parseFloat(v))){markBez(route.id,i);nt(v+"€ eingetragen ✓");}}}
            style={{width:"100%",background:C.bgD,border:`1px solid ${C.b}`,borderRadius:9,padding:"8px",cursor:"pointer",color:C.ts,fontSize:12,fontWeight:600,fontFamily:"inherit"}}>
            ✎ Manuell eintragen
          </button>
        </div>}

        {bez&&<div style={{background:C.grl,borderRadius:9,padding:"9px 12px",display:"flex",alignItems:"center",gap:8}}>
          <Ico n="check" s={15} c={C.gr}/><span style={{fontSize:13,color:C.gr,fontWeight:700}}>Bezahlt ✓ · {ges} €</span>
        </div>}

        <div style={{marginTop:8}}>
          <button onClick={()=>setVersp(rider)}
            style={{width:"100%",background:C.orl,border:`1.5px solid ${C.or}44`,borderRadius:9,padding:"7px",cursor:"pointer",color:C.or,fontSize:12,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:6,fontFamily:"inherit"}}>
            <Ico n="delay" s={13} c={C.or}/>Verspätung melden
          </button>
        </div>
      </Card>;
    })}

    {/* Reiter hinzufügen */}
    {!route.done&&addStopR&&<>
      {addMode?(
        <Card style={{marginBottom:12,borderColor:C.pink+"44"}}>
          <Lbl>Reiter hinzufügen</Lbl>
          <select value={pickId} onChange={e=>setPickId(e.target.value)}
            style={{width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:9,padding:"11px",color:pickId?C.txt:C.mu,fontSize:13,outline:"none",marginBottom:8,fontFamily:"inherit"}}>
            <option value="">— Reiter wählen —</option>
            {avail.map(r=><option key={r.id} value={r.id}>{r.name} · {r.city} · {zone(r.km).preis||"?"}€ · ⏰{r.zeit||"flexibel"}</option>)}
          </select>
          <div style={{display:"flex",gap:8}}>
            <button onClick={()=>{if(pickId){addStopR(route.id,parseInt(pickId),undefined);setAdd(false);setPickId("");}}}
              disabled={!pickId}
              style={{flex:2,background:pickId?C.pink:"#ccc",border:"none",borderRadius:9,padding:"10px",cursor:pickId?"pointer":"not-allowed",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>
              Hinzufügen
            </button>
            <OBtn onClick={()=>setAdd(false)} style={{flex:1}}>Abbruch</OBtn>
          </div>
        </Card>
      ):(
        <button onClick={()=>setAdd(true)}
          style={{width:"100%",background:C.bg,border:`1.5px dashed ${C.b}`,borderRadius:10,padding:"12px",cursor:"pointer",color:C.pink,fontSize:13,fontWeight:700,marginBottom:12,display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontFamily:"inherit"}}>
          <Ico n="plus" s={15} c={C.pink}/>Reiter hinzufügen
        </button>
      )}
    </>}

    {/* Abschließen */}
    {!route.done&&allB&&route.uhrzFrei&&(
      <PBtn onClick={()=>{schlieR(route.id);onBack();}}>✓ Route abschließen</PBtn>
    )}
  </div>;
}

function ManRoute({riders,R,sprit,onSave,onBack}){
  const BRAMSCHE = {lat:52.405, lng:8.008};
  const [date,setDate]   = useState("");
  const [reg,setReg]     = useState("");
  const [destLat,setDLat]= useState(null);
  const [destLng,setDLng]= useState(null);
  const [stops,setStops] = useState([]);
  const [pid,setPid]     = useState("");
  const [showKI,setShowKI]=useState(false);

  // ── Haversine distance ──────────────────────────────────────────────────────
  const hdist=(a,b)=>{
    const R=6371,dlat=(b.lat-a.lat)*Math.PI/180,dlng=(b.lng-a.lng)*Math.PI/180;
    const x=Math.sin(dlat/2)**2+Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dlng/2)**2;
    return Math.round(R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x)));
  };

  // ── Bearing from Bramsche to point ─────────────────────────────────────────
  const bearing=(from,to)=>{
    const dLng=(to.lng-from.lng)*Math.PI/180;
    const lat1=from.lat*Math.PI/180, lat2=to.lat*Math.PI/180;
    const y=Math.sin(dLng)*Math.cos(lat2);
    const x=Math.cos(lat1)*Math.sin(lat2)-Math.sin(lat1)*Math.cos(lat2)*Math.cos(dLng);
    return (Math.atan2(y,x)*180/Math.PI+360)%360;
  };

  // ── Find KI-suggested riders for this route ─────────────────────────────────
  const kiSuggest = ()=>{
    if(!date||(!destLat&&!reg)) return [];
    const day = ["So","Mo","Di","Mi","Do","Fr","Sa"][new Date(date+"T12:00:00").getDay()];

    // Dest point: use lat/lng if geocoded, else approximate from known cities
    const CITIES = {
      "köln":{lat:50.938,lng:6.96},"cologne":{lat:50.938,lng:6.96},
      "hamburg":{lat:53.55,lng:10.0},"bremen":{lat:53.07,lng:8.8},
      "hannover":{lat:52.37,lng:9.73},"berlin":{lat:52.52,lng:13.4},
      "dortmund":{lat:51.51,lng:7.46},"münster":{lat:51.96,lng:7.63},
      "osnabrück":{lat:52.28,lng:8.05},"bielefeld":{lat:52.02,lng:8.53},
      "minden":{lat:52.29,lng:8.92},"oldenburg":{lat:53.14,lng:8.21},
      "rheine":{lat:52.28,lng:7.44},"lingen":{lat:52.52,lng:7.32},
      "nordhorn":{lat:52.43,lng:7.07},"bad oeynhausen":{lat:52.2,lng:8.8},
      "herford":{lat:52.11,lng:8.67},"detmold":{lat:51.94,lng:8.88},
      "paderborn":{lat:51.72,lng:8.75},"lippstadt":{lat:51.67,lng:8.35},
      "soest":{lat:51.57,lng:8.11},"iserlohn":{lat:51.37,lng:7.7},
      "datteln":{lat:51.65,lng:7.34},"recklinghausen":{lat:51.61,lng:7.2},
      "essen":{lat:51.46,lng:7.01},"düsseldorf":{lat:51.23,lng:6.77},
      "bochum":{lat:51.48,lng:7.22},"duisburg":{lat:51.43,lng:6.76},
      "wuppertal":{lat:51.26,lng:7.15},"krefeld":{lat:51.34,lng:6.55},
      "aachen":{lat:50.78,lng:6.08},"koblenz":{lat:50.35,lng:7.59},
      "kassel":{lat:51.32,lng:9.5},"göttingen":{lat:51.54,lng:9.93},
    };
    const regLower = reg.toLowerCase().trim();
    let dest = destLat&&destLng ? {lat:destLat,lng:destLng} : null;
    if(!dest){
      for(const [k,v] of Object.entries(CITIES)){
        if(regLower.includes(k)){dest=v;break;}
      }
    }
    if(!dest) return [];

    const destBearing = bearing(BRAMSCHE, dest);
    const corridor = 45; // ±45° corridor

    return riders
      .filter(r=>{
        if(r.status!=="aktiv") return false;
        if(!verfGet(r,day)) return false;
        if(stops.find(s=>s.riderId===r.id)) return false;
        if(!r.lat||!r.lng) return false;
        // Must be in corridor between Bramsche and destination
        const rBearing = bearing(BRAMSCHE,{lat:r.lat,lng:r.lng});
        const diff = Math.abs(((rBearing-destBearing)+540)%360-180);
        if(diff > corridor) return false;
        // Must not be further than destination
        const distToR   = hdist(BRAMSCHE,{lat:r.lat,lng:r.lng});
        const distToDest= hdist(BRAMSCHE,dest);
        return distToR <= distToDest*1.2;
      })
      .sort((a,b)=>{
        // Sort by loyalty (wöchentlich first) then by distance
        const score = r => (r.rhythm==="wöchentlich"?3:r.rhythm?.includes("2")?2:1);
        return (score(b)-score(a)) || a.km-b.km;
      });
  };

  const suggested = kiSuggest();
  const usedIds   = stops.map(s=>s.riderId);
  const remaining = suggested.filter(r=>!usedIds.includes(r.id));
  const totalKm   = stops.length>0 ? Math.round(Math.max(...stops.map(s=>{const r=riders.find(x=>x.id===s.riderId);return r?.km||20;}))*2.2) : 0;
  const spA       = fahrtAnteil(totalKm, stops.length);
  const ein       = stops.reduce((s,st)=>s+(st.preis||0),0);
  const netto     = ein - sg(totalKm);

  const addRider  = id=>{
    const r=riders.find(x=>x.id===id);
    if(!r) return;
    setStops(prev=>[...prev,{riderId:id,preis:GRUNDPREIS,zahlung:"offen",uhrzeit:null,fzVor:fzMin(r.km||20)+15,dauerMin:60}]);
  };
  const removeStop = i => setStops(prev=>prev.filter((_,idx)=>idx!==i));

  const day = date ? ["So","Mo","Di","Mi","Do","Fr","Sa"][new Date(date+"T12:00:00").getDay()] : null;
  const inp = {width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:10,padding:"12px 14px",color:C.txt,fontSize:14,boxSizing:"border-box",outline:"none",fontFamily:"inherit"};

  return <div style={{padding:"16px 20px"}}>
    <button onClick={onBack} style={{background:"none",border:"none",color:C.mu,cursor:"pointer",fontSize:13,padding:0,marginBottom:16,display:"flex",alignItems:"center",gap:6,fontFamily:"inherit"}}>
      ← Zurück
    </button>
    <div style={{fontSize:20,fontWeight:800,marginBottom:20}}>Route anlegen</div>

    {/* Datum + Region */}
    <Card style={{marginBottom:14}}>
      <Lbl>Datum</Lbl>
      <input type="date" value={date} onChange={e=>setDate(e.target.value)} style={{...inp,marginBottom:12}}/>
      <Lbl>Zielregion / Stadt</Lbl>
      <input value={reg} onChange={e=>{setReg(e.target.value);}} placeholder="z.B. Köln, Münster, Hannover..." style={inp}/>
      {day&&<div style={{fontSize:12,color:C.bl,marginTop:8}}>📅 {day} — {suggested.length} Reiter im Korridor verfügbar</div>}
    </Card>

    {/* KI Vorschläge */}
    {date&&reg&&suggested.length>0&&<Card style={{marginBottom:14,borderColor:C.pink+"44"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
        <Lbl>KI-Vorschläge für {reg}</Lbl>
        <span style={{fontSize:11,color:C.mu}}>{remaining.length} verfügbar</span>
      </div>
      {remaining.length===0&&<div style={{fontSize:12,color:C.gr,fontWeight:600}}>✓ Alle passenden Reiter bereits hinzugefügt</div>}
      <div style={{display:"flex",flexWrap:"wrap",gap:6,marginBottom:remaining.length>0?10:0}}>
        {remaining.map(r=>(
          <button key={r.id} onClick={()=>addRider(r.id)}
            style={{background:C.pl,border:`1.5px solid ${C.pink}44`,borderRadius:9,padding:"7px 12px",cursor:"pointer",color:C.pink,fontSize:12,fontWeight:700,fontFamily:"inherit",display:"flex",alignItems:"center",gap:5}}>
            + {r.name.split(" ")[0]} <span style={{color:C.mu,fontWeight:400}}>({r.city})</span>
          </button>
        ))}
      </div>
      {remaining.length>0&&<button onClick={()=>{remaining.forEach(r=>addRider(r.id));}}
        style={{width:"100%",background:C.bgD,border:`1px solid ${C.b}`,borderRadius:9,padding:"9px",cursor:"pointer",color:C.ts,fontSize:12,fontWeight:600,fontFamily:"inherit"}}>
        + Alle {remaining.length} hinzufügen
      </button>}
    </Card>}

    {date&&reg&&suggested.length===0&&<div style={{background:C.orl,borderRadius:10,padding:"10px 14px",marginBottom:14,fontSize:12,color:C.or,fontWeight:600}}>
      ⚠️ Keine verfügbaren Reiter im Korridor für diesen {day}. Andere Region oder Datum versuchen.
    </div>}

    {/* Aktuelle Stopps */}
    {stops.length>0&&<>
      <Lbl>Stopps ({stops.length})</Lbl>
      {stops.map((s,i)=>{
        const r=riders.find(x=>x.id===s.riderId);
        return <Card key={i} style={{marginBottom:8,padding:12}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div>
              <div style={{fontWeight:700,fontSize:13}}>{r?.name}</div>
              <div style={{fontSize:11,color:C.mu}}>{r?.city} · {r?.km} km</div>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontWeight:700,color:C.pink}}>{s.preis} €</span>
              <button onClick={()=>removeStop(i)} style={{background:"none",border:"none",cursor:"pointer",color:C.er,fontSize:16}}>✕</button>
            </div>
          </div>
        </Card>;
      })}
      <Card style={{marginBottom:14,background:C.bgD}}>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"3px 0"}}>
          <span style={{color:C.mu}}>Einnahmen</span><span style={{fontWeight:700}}>{Math.round(ein)} €</span>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"3px 0"}}>
          <span style={{color:C.mu}}>Fahrtkosten (ca.)</span><span style={{color:C.or}}>−{Math.round(sg(totalKm))} €</span>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:14,padding:"6px 0 3px",borderTop:`1px solid ${C.b}`,marginTop:4}}>
          <span style={{fontWeight:700}}>Netto</span>
          <span style={{fontWeight:800,color:netto>0?C.gr:C.er}}>{Math.round(netto)} €</span>
        </div>
      </Card>
    </>}

    {/* Manuell Reiter hinzufügen */}
    <Card style={{marginBottom:14}}>
      <Lbl>Reiter manuell hinzufügen</Lbl>
      <div style={{display:"flex",gap:8}}>
        <select value={pid} onChange={e=>setPid(e.target.value)} style={{...inp,flex:1,fontSize:13}}>
          <option value="">— Reiter wählen —</option>
          {riders.filter(r=>r.status==="aktiv"&&!usedIds.includes(r.id)).map(r=>(
            <option key={r.id} value={r.id}>{r.name} · {r.city}</option>
          ))}
        </select>
        <button onClick={()=>{if(pid){addRider(parseInt(pid));setPid("");}}} disabled={!pid}
          style={{background:pid?C.pink:"#ccc",border:"none",borderRadius:9,padding:"12px 16px",cursor:pid?"pointer":"not-allowed",color:"#fff",fontWeight:700,fontFamily:"inherit"}}>
          +
        </button>
      </div>
    </Card>

    <button onClick={()=>{
      if(!date||!reg||stops.length===0) return;
      onSave({date,region:reg,totalKm,stops,uhrzFrei:false,done:false,abgesegnet:false});
    }} disabled={!date||!reg||stops.length===0}
      style={{width:"100%",background:date&&reg&&stops.length>0?C.pink:"#ccc",border:"none",borderRadius:12,padding:"14px",cursor:date&&reg&&stops.length>0?"pointer":"not-allowed",color:"#fff",fontWeight:700,fontSize:15,fontFamily:"inherit"}}>
      Route speichern
    </button>
  </div>;
}

function Board({riders,updR,nt}){
  const [f,setF]=useState("alle");
  const alle=riders.flatMap(r=>r.anf.map(a=>({...a,rider:r}))).sort((a,b)=>b.dat.localeCompare(a.dat));
  const list=f==="alle"?alle:alle.filter(a=>a.st===f);
  const cnt=st=>alle.filter(a=>a.st===st).length;
  return <div style={{padding:"16px 20px"}}><div style={{fontSize:20,fontWeight:800,marginBottom:4}}>Anfragen-Board</div><div style={{fontSize:13,color:C.mu,marginBottom:14,lineHeight:1.5}}>Klarer Status — kein Reiter geht verloren, keine Doppel-Nachrichten.</div>
  <div style={{display:"flex",gap:6,marginBottom:16,overflowX:"auto",paddingBottom:4}}>
    {[["alle","Alle",C.txt],[RS.I,"Interesse",C.pink],[RS.A,"Angefragt",C.pu],[RS.B,"Bestätigt",C.bl],[RS.P,"Bezahlt",C.gr],[RS.X,"Abgesagt",C.er]].map(([id,l,col])=><button key={id} onClick={()=>setF(id)} style={{background:f===id?col:C.card,border:`1.5px solid ${f===id?col:C.b}`,borderRadius:9,padding:"6px 11px",cursor:"pointer",color:f===id?"#fff":C.mu,fontSize:11,fontWeight:700,fontFamily:"inherit",flexShrink:0}}>{l} ({id==="alle"?alle.length:cnt(id)})</button>)}
  </div>
  {list.length===0&&<div style={{textAlign:"center",padding:"30px",color:C.mu,fontSize:13}}>Keine Einträge</div>}
  {list.map((a,i)=>{const z=zone(a.rider.km),ges=(z.preis||85)+5,waMsg=encodeURIComponent(fillVars(TEMPLATES.find(t=>t.id==="warteliste").text, a.rider, null, {date:a.dat,region:"deine Region"}));return <Card key={i} style={{marginBottom:10}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}><div><div style={{display:"flex",alignItems:"center",gap:6,marginBottom:2}}><span style={{fontWeight:700,fontSize:14}}>{a.rider.name}</span>{a.rider.vip&&<Ico n="star" s={13}/>}</div><div style={{fontSize:12,color:C.mu}}>{a.rider.city} · {a.rider.km} km · {z.preis?z.preis+" €":"Anfrage"}</div><div style={{fontSize:11,color:C.mu,marginTop:2}}>📅 {fmtD(a.dat)} · {a.rider.rhythm}</div></div><SChip s={a.st}/></div>
    <div style={{display:"flex",gap:4,marginBottom:10}}>{["Mo","Di","Mi","Do","Fr","Sa"].map(t=><span key={t} style={{background:a.rideverfGet(r,t)?C.grl:C.bgD,color:a.rideverfGet(r,t)?C.gr:C.mu,borderRadius:5,padding:"2px 6px",fontSize:10,fontWeight:600}}>{t}</span>)}</div>
    {a.st===RS.I&&<div style={{display:"flex",gap:6}}><a href={`https://wa.me/${a.rider.phone?.replace(/\D/g,"")}?text=${waMsg}`} target="_blank" rel="noreferrer" onClick={()=>updR(a.rider.id,a.dat,RS.A)} style={{flex:1,background:C.grl,border:`1px solid ${C.gr}44`,borderRadius:9,padding:"9px",textAlign:"center",color:C.gr,fontSize:12,fontWeight:700,textDecoration:"none",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}><Ico n="wa" s={14} c={C.gr}/>Anfrage senden</a><button onClick={()=>updR(a.rider.id,a.dat,RS.X)} style={{background:C.erl,border:`1px solid ${C.er}33`,borderRadius:9,padding:"9px 12px",cursor:"pointer",color:C.er,fontSize:12,fontWeight:700,fontFamily:"inherit"}}>✕</button></div>}
    {a.st===RS.A&&<div style={{display:"flex",gap:6}}><button onClick={()=>updR(a.rider.id,a.dat,RS.B)} style={{flex:1,background:C.grl,border:`1px solid ${C.gr}44`,borderRadius:9,padding:"9px",cursor:"pointer",color:C.gr,fontSize:12,fontWeight:700,fontFamily:"inherit"}}>✓ Zugesagt</button><button onClick={()=>updR(a.rider.id,a.dat,RS.X)} style={{flex:1,background:C.erl,border:`1px solid ${C.er}33`,borderRadius:9,padding:"9px",cursor:"pointer",color:C.er,fontSize:12,fontWeight:700,fontFamily:"inherit"}}>✕ Abgesagt</button></div>}
    {a.st===RS.B&&<div style={{display:"flex",gap:6}}><a href={PAYPAL+"/"+ges} target="_blank" rel="noreferrer" onClick={()=>updR(a.rider.id,a.dat,RS.P)} style={{flex:2,background:"#003087",borderRadius:9,padding:"9px",textAlign:"center",color:"#fff",fontSize:12,fontWeight:700,textDecoration:"none",display:"flex",alignItems:"center",justifyContent:"center",gap:5}}><Ico n="paypal" s={13} c="#fff"/>Zahlungslink {ges} €</a><button onClick={()=>updR(a.rider.id,a.dat,RS.P)} style={{flex:1,background:C.grl,border:`1px solid ${C.gr}44`,borderRadius:9,padding:"9px",cursor:"pointer",color:C.gr,fontSize:12,fontWeight:700,fontFamily:"inherit"}}>Bar ✓</button></div>}
    {a.st===RS.P&&<div style={{background:C.grl,borderRadius:9,padding:"9px 12px",display:"flex",alignItems:"center",gap:8}}><Ico n="check" s={15} c={C.gr}/><span style={{fontSize:12,color:C.gr,fontWeight:700}}>Bezahlt · {ges} €</span></div>}
  </Card>;})}
  </div>;
}

function Finanzen({routes,riders,sprit,setSprit,nt}){
  const [si,setSi]   = useState(String(sprit||SPRIT));
  const [rTab,setRTab]= useState("uebersicht");
  const [rJahr,setRJahr]=useState(new Date().getFullYear().toString());
  const fR = id => riders.find(r=>r.id===id);
  const doSave=()=>{const v=parseFloat(si.replace(",","."));if(!isNaN(v)&&v>0.5&&v<5){setSprit(v);nt(fmt(v)+" €/L ✓");}};
  const openHTML=html=>{const w=window.open("","_blank");w.document.write(html);w.document.close();setTimeout(()=>w.print(),500);};
  const rNr=(rid,si)=>RECHNUNGS_NR_PREFIX+new Date().getFullYear()+"-"+String(rid).padStart(3,"0")+"-"+String(si+1).padStart(2,"0");

  const bezG  = routes.reduce((sum,r)=>sum+r.stops.filter(s=>s.zahlung===RS.P).reduce((s,st)=>s+gesamtProReiter(fR(st.riderId)?.km||50,r.stops.length),0),0);
  const nettoG= Math.round(bezG/(1+MWST)*100)/100;
  const mwstG = Math.round((bezG-nettoG)*100)/100;
  const fahrtG= routes.reduce((s,r)=>s+sg(r.totalKm||0),0);
  const offn  = routes.reduce((s,r)=>s+r.stops.filter(st=>st.zahlung!==RS.P&&st.zahlung!=="angefragt").length,0);

  const bezStopps = routes.flatMap(r=>r.stops.map((s,i)=>({stop:s,idx:i,route:r,rider:fR(s.riderId)})).filter(x=>x.stop.zahlung===RS.P&&x.rider))
    .sort((a,b)=>b.route.date?.localeCompare(a.route.date||"")||0);

  // Statistik data
  const rCounts={};
  routes.forEach(rt=>rt.stops.forEach(s=>{rCounts[s.riderId]=(rCounts[s.riderId]||0)+1;}));
  const topReiter=Object.entries(rCounts).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,n])=>({rider:fR(parseInt(id)),n})).filter(x=>x.rider);
  const byMonth={};
  routes.forEach(rt=>{const m=rt.date?.slice(0,7);if(!m)return;const ein=rt.stops.filter(s=>s.zahlung===RS.P).reduce((s,st)=>s+gesamtProReiter(fR(st.riderId)?.km||50,rt.stops.length),0);byMonth[m]=(byMonth[m]||0)+ein;});
  const months=Object.entries(byMonth).sort((a,b)=>a[0].localeCompare(b[0])).slice(-6);
  const heute=new Date();
  const lastSeen={};
  routes.forEach(rt=>rt.stops.forEach(s=>{const d=new Date(rt.date+"T12:00:00");if(!lastSeen[s.riderId]||d>lastSeen[s.riderId])lastSeen[s.riderId]=d;}));
  const missing=riders.filter(r=>r.status==="aktiv"&&lastSeen[r.id]&&((heute-lastSeen[r.id])/86400000)>42).sort((a,b)=>(lastSeen[a.id]-lastSeen[b.id])).slice(0,5);

  const inp={background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:9,padding:"10px 12px",color:C.txt,fontSize:13,outline:"none",fontFamily:"inherit"};

  return <div style={{padding:"16px 20px"}}>
    <div style={{fontSize:20,fontWeight:800,marginBottom:14}}>Finanzen</div>
    <div style={{display:"flex",background:C.bgD,borderRadius:10,padding:3,marginBottom:16,gap:1,overflowX:"auto"}}>
      {[["uebersicht","Übersicht"],["rechnungen","Rechnungen"],["statistik","📊 Statistik"],["abrechnung","Finanzamt"]].map(([id,l])=>(
        <button key={id} onClick={()=>setRTab(id)}
          style={{flex:1,background:rTab===id?C.pink:"transparent",border:"none",borderRadius:8,padding:"9px 4px",cursor:"pointer",color:rTab===id?"#fff":C.mu,fontWeight:700,fontSize:11,fontFamily:"inherit",whiteSpace:"nowrap"}}>
          {l}
        </button>
      ))}
    </div>

    {/* ÜBERSICHT */}
    {rTab==="uebersicht"&&<>
      <div style={{display:"flex",gap:8,marginBottom:14}}>
        {[[fmt(bezG)+" €","Einnahmen",C.gr,C.grl],[fmt(mwstG)+" €","MwSt",C.pu,C.pul],[offn,"Offen",C.er,C.erl]].map(([v,l,col,bg])=>(
          <div key={l} style={{flex:1,background:bg,borderRadius:12,padding:"12px 8px",textAlign:"center"}}>
            <div style={{fontSize:18,fontWeight:800,color:col}}>{v}</div>
            <div style={{fontSize:10,color:col,fontWeight:700}}>{l}</div>
          </div>
        ))}
      </div>
      <Card style={{marginBottom:14}}>
        <Lbl>MwSt-Übersicht</Lbl>
        {[["Brutto",fmt(bezG)+" €",C.txt],["Netto",fmt(nettoG)+" €",C.ts],["MwSt 19%",fmt(mwstG)+" €",C.pu],["Fahrtkosten","−"+fmt(fahrtG)+" €",C.or],["Gewinn (est.)",fmt(nettoG-fahrtG)+" €",C.gr]].map(([l,v,col])=>(
          <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"7px 0",borderBottom:`1px solid ${C.bs}`}}>
            <span style={{fontSize:13,color:C.ts}}>{l}</span><span style={{fontSize:13,fontWeight:700,color:col}}>{v}</span>
          </div>
        ))}
      </Card>
      <Card>
        <Lbl>Spritpreis (intern)</Lbl>
        <div style={{display:"flex",gap:8}}>
          <input value={si} onChange={e=>setSi(e.target.value)} style={{...inp,flex:1}}/>
          <button onClick={doSave} style={{background:C.pink,border:"none",borderRadius:9,padding:"11px 18px",cursor:"pointer",color:"#fff",fontWeight:700,fontFamily:"inherit"}}>OK</button>
        </div>
      </Card>
    </>}

    {/* RECHNUNGEN */}
    {rTab==="rechnungen"&&<>
      <div style={{fontSize:12,color:C.mu,marginBottom:12}}>Antippen → PDF öffnen</div>
      {bezStopps.length===0&&<Card style={{textAlign:"center",padding:"30px",color:C.mu}}>Noch keine bezahlten Stopps</Card>}
      {bezStopps.map(({stop,idx,route,rider})=>{
        const brutto=gesamtProReiter(rider.km,route.stops.length),nr=rNr(route.id,idx);
        return <Card key={nr} style={{marginBottom:10,cursor:"pointer"}} onClick={()=>openHTML(buildRechnungHTML(route,stop,rider,nr))}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div><div style={{fontWeight:700,fontSize:14}}>{rider.name}</div><div style={{fontSize:12,color:C.mu}}>{route.date?.slice(0,10)} · {rider.city}</div><div style={{fontSize:11,color:C.mu}}>Nr: {nr}</div></div>
            <div style={{textAlign:"right"}}><div style={{fontSize:16,fontWeight:800,color:C.gr}}>{fmt(brutto)} €</div><div style={{fontSize:10,color:C.mu}}>inkl. MwSt</div><div style={{fontSize:11,color:C.bl}}>📄 PDF</div></div>
          </div>
        </Card>;
      })}
    </>}

    {/* STATISTIK */}
    {rTab==="statistik"&&<>
      <div style={{display:"flex",gap:8,marginBottom:14}}>
        {[[routes.length,"Routen gesamt",C.bl,C.bll],[routes.filter(r=>r.done).length,"Abgeschl.",C.gr,C.grl],[riders.filter(r=>r.status==="aktiv").length,"Aktive Rei.",C.pink,C.pl]].map(([v,l,col,bg])=>(
          <div key={l} style={{flex:1,background:bg,borderRadius:12,padding:"12px 6px",textAlign:"center"}}>
            <div style={{fontSize:20,fontWeight:800,color:col}}>{v}</div>
            <div style={{fontSize:9,color:col,fontWeight:600,marginTop:2}}>{l}</div>
          </div>
        ))}
      </div>
      <Card style={{marginBottom:14}}>
        <Lbl>🏆 Treueste Reiter</Lbl>
        {topReiter.length===0&&<div style={{fontSize:12,color:C.mu,textAlign:"center",padding:"10px"}}>Noch keine Buchungen</div>}
        {topReiter.map(({rider,n},i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:`1px solid ${C.bs}`}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{width:24,height:24,borderRadius:"50%",background:i===0?C.pink:C.bgD,color:i===0?"#fff":C.mu,display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,flexShrink:0}}>{i+1}</div>
              <div><div style={{fontWeight:600,fontSize:13}}>{rider.name}</div><div style={{fontSize:11,color:C.mu}}>{rider.city}</div></div>
            </div>
            <span style={{fontSize:13,color:C.pink,fontWeight:700}}>{n}×</span>
          </div>
        ))}
      </Card>
      {months.length>0&&<Card style={{marginBottom:14}}>
        <Lbl>📈 Umsatz nach Monat</Lbl>
        {months.map(([m,val])=>{const maxV=Math.max(...months.map(([,v])=>v));return(
          <div key={m} style={{marginBottom:8}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
              <span style={{fontSize:12,color:C.ts}}>{new Date(m+"-01T12:00:00").toLocaleDateString("de-DE",{month:"short",year:"2-digit"})}</span>
              <span style={{fontSize:12,fontWeight:700,color:C.gr}}>{Math.round(val)} €</span>
            </div>
            <div style={{height:8,background:C.bgD,borderRadius:4}}><div style={{height:"100%",background:C.gr,borderRadius:4,width:(maxV>0?Math.round(val/maxV*100):0)+"%"}}/></div>
          </div>
        );})}
      </Card>}
      {missing.length>0&&<Card>
        <Lbl>⏰ Lange nicht dabei</Lbl>
        <div style={{fontSize:11,color:C.mu,marginBottom:10}}>Über 6 Wochen keine Buchung</div>
        {missing.map((r,i)=>{const days=Math.round((heute-lastSeen[r.id])/86400000);return(
          <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:`1px solid ${C.bs}`}}>
            <div><div style={{fontWeight:600,fontSize:13}}>{r.name}</div><div style={{fontSize:11,color:C.mu}}>{r.city}</div></div>
            <div style={{textAlign:"right"}}>
              <div style={{fontSize:12,color:C.er,fontWeight:600}}>{days} Tage</div>
              <a href={"https://wa.me/49"+(r.phone||"").replace(/^0/,"").replace(/[^0-9]/g,"")+"?text="+encodeURIComponent("Hallo "+r.name.split(" ")[0]+"! Lange nichts gehört 🐴 Wann passt es dir wieder? LG Cathryn")} target="_blank" rel="noreferrer" style={{fontSize:11,color:C.bl,textDecoration:"none"}}>WA senden</a>
            </div>
          </div>
        );})}
      </Card>}
    </>}

    {/* FINANZAMT */}
    {rTab==="abrechnung"&&<>
      <Card style={{marginBottom:14}}>
        <Lbl>Jahr</Lbl>
        <select value={rJahr} onChange={e=>setRJahr(e.target.value)} style={{...inp,width:"100%"}}>
          {["2026","2025","2024"].map(j=><option key={j}>{j}</option>)}
        </select>
      </Card>
      <PBtn onClick={()=>openHTML(buildAbrechnungHTML(routes,riders,rJahr))}>
        📊 Jahresabrechnung {rJahr} drucken
      </PBtn>
      <div style={{fontSize:11,color:C.mu,marginTop:8,textAlign:"center"}}>Öffnet im Browser → Als PDF speichern</div>
    </>}
  </div>;
}

function RiderApp({rider,routes,onLogout}){
  const [tab,setTab]=useState("home");
  const [toast,setToast]=useState(null);
  const [notes,setNotes]=useState([{id:1,title:"Wunschtermin anfragen",text:"Cathryn direkt anfragen — mit sofortiger Preisanzeige!",badge:"Neu",action:"Jetzt anfragen",icon:"megaphone"},{id:2,title:"Wochenend-Touren!",text:"Samstag & Sonntag Ganztagestouren in deiner Region.",badge:"Neu",action:"Platz sichern",icon:"megaphone"},{id:3,title:"Gemeinsam sparen!",text:"Freundin mitbringen — Gruppenrabatt ab 3 Reitern.",badge:"Neu",action:"Anfragen",icon:"gift"}]);
  const [kalTage,setKalTage]=useState([]);
  const [wShow,setWShow]=useState(false),[wDate,setWDate]=useState(""),[wNote,setWNote]=useState("");
  const nt=msg=>{setToast(msg);setTimeout(()=>setToast(null),2800);};
  const z=zone(rider.km);
  const myRoutes=routes.filter(r=>r.stops.some(s=>s.riderId===rider.id));
  const spA=sa(rider.km*2,4);
  const ges=GRUNDPREIS+Math.round(fahrtAnteil(rider?.km||50,myRoutes.length||1));
  const inp={width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:10,padding:"12px 14px",color:C.txt,fontSize:14,boxSizing:"border-box",outline:"none",fontFamily:"inherit"};
  return <div style={{fontFamily:"'DM Sans','Helvetica Neue',sans-serif",background:C.bg,minHeight:"100vh",color:C.txt,maxWidth:420,margin:"0 auto"}}>
    <Hdr right={<><div style={{position:"relative",cursor:"pointer"}} onClick={()=>setTab("home")}><Ico n="bell" s={22} c={C.mu}/>{notes.length>0&&<span style={{position:"absolute",top:-5,right:-5,background:C.pink,color:"#fff",borderRadius:"50%",width:17,height:17,fontSize:9,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center"}}>{notes.length}</span>}</div><button onClick={()=>setTab("profil")} style={{background:"none",border:"none",cursor:"pointer",fontFamily:"inherit"}}><Ico n="user" s={22} c={C.mu}/></button></>}/>
    <Toast msg={toast}/>
    <div style={{paddingBottom:90}}>
      {tab==="home"&&<div style={{padding:"16px 20px"}}>
        <div style={{marginBottom:20}}><div style={{fontSize:13,color:C.mu}}>Hallo,</div><div style={{fontSize:24,fontWeight:800}}>{rider.name.split(" ")[0]} 👋</div></div>
        <Card style={{marginBottom:14,background:C.pl,borderColor:C.pink+"44"}}><div style={{display:"flex",gap:12,alignItems:"flex-start"}}><div style={{width:40,height:40,borderRadius:10,background:C.pink,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><Ico n="calendar" s={20} c="#fff"/></div><div><div style={{fontWeight:700,fontSize:14,marginBottom:4}}>Bitte trage deine Termine ein!</div><div style={{fontSize:12,color:C.ts,lineHeight:1.6,marginBottom:8}}>Markiere Tage an denen du <strong>NICHT</strong> kannst.</div><button onClick={()=>setTab("kalender")} style={{background:"none",border:"none",cursor:"pointer",color:C.pink,fontSize:13,fontWeight:700,padding:0,fontFamily:"inherit"}}>↓ Zum Kalender</button></div></div></Card>
        <Card style={{marginBottom:14}}>
          <button onClick={()=>setWShow(!wShow)} style={{width:"100%",background:"none",border:"none",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",padding:0,fontFamily:"inherit"}}><div style={{display:"flex",alignItems:"center",gap:10}}><Ico n="calendar" s={18} c={C.pink}/><span style={{fontWeight:700,fontSize:14,color:C.txt}}>Wunschtermin anfragen</span></div><Ico n="chevron" s={18} c={C.mu}/></button>
          {wShow&&<div style={{marginTop:16}}>
            <Card style={{marginBottom:12,background:C.pl,borderColor:C.pink+"44"}}><Lbl>Was dich das kostet</Lbl>
              <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:6}}>
                <div style={{textAlign:"center"}}><div style={{fontSize:22,fontWeight:800,color:C.pink}}>{z.preis||"?"} €</div><div style={{fontSize:10,color:C.mu}}>Unterricht</div></div>
                <div style={{fontSize:18,color:C.mu}}>+</div>
                <div style={{textAlign:"center"}}><div style={{fontSize:18,fontWeight:700,color:C.or}}>ca. {Math.round(spA)} €</div><div style={{fontSize:10,color:C.mu}}>Spritanteil</div></div>
                <div style={{fontSize:18,color:C.mu}}>=</div>
                <div style={{textAlign:"center"}}><div style={{fontSize:22,fontWeight:800,color:C.gr}}>{ges} €</div><div style={{fontSize:10,color:C.mu}}>Gesamt</div></div>
              </div>
              <div style={{fontSize:11,color:C.mu}}>Spritanteil bei 6 Reitern auf der Route. Mehr Reiter = günstiger!</div>
            </Card>
            <Lbl>Wunschdatum</Lbl>
            <input type="date" value={wDate} onChange={e=>setWDate(e.target.value)} style={{...inp,marginBottom:10}}/>
            <textarea placeholder="Anmerkungen…" value={wNote} onChange={e=>setWNote(e.target.value)} rows={2} style={{...inp,resize:"none",marginBottom:10}}/>
            <PBtn onClick={()=>{if(wDate){nt("Wunschtermin gesendet! Cathryn meldet sich.");setWShow(false);setWDate("");setWNote("");}}} disabled={!wDate}>Anfrage senden →</PBtn>
          </div>}
        </Card>
        {myRoutes.length>0&&<><Lbl>Mein nächster Termin</Lbl>{myRoutes.slice(0,1).map(r=>{const myStop=r.stops.find(s=>s.riderId===rider.id),rGes=(myStop?.preis||85)+Math.round(spA);return <Card key={r.id} style={{marginBottom:14,borderColor:C.pink+"55",background:C.pl}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:10}}><div><div style={{fontWeight:700,fontSize:15}}>{fmtD(r.date)}</div><div style={{fontSize:12,color:C.mu,marginTop:2}}>{r.region}</div></div><SChip s={myStop?.zahlung||"offen"}/></div>
          {myStop?.uhrzeit&&r.uhrzFrei?<div style={{background:C.card,borderRadius:9,padding:"10px 13px",marginBottom:10,display:"flex",alignItems:"center",gap:8}}><Ico n="clock" s={16} c={C.pink}/><span style={{fontSize:15,fontWeight:800,color:C.pink}}>{myStop.uhrzeit} Uhr</span></div>:<div style={{background:C.bgD,borderRadius:9,padding:"10px 13px",marginBottom:10,display:"flex",alignItems:"center",gap:8}}><Ico n="lock" s={14} c={C.mu}/><span style={{fontSize:12,color:C.mu}}>Uhrzeit folgt nach Zahlung</span></div>}
          {myStop?.zahlung!==RS.P&&<a href={PAYPAL+"/"+rGes} target="_blank" rel="noreferrer" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#003087",borderRadius:9,padding:"11px",textDecoration:"none",color:"#fff",fontWeight:700,fontSize:13}}><Ico n="paypal" s={15} c="#fff"/>Jetzt bezahlen · {rGes} €</a>}
        </Card>;})}</>}
        {notes.map(note=><Card key={note.id} style={{marginBottom:12,position:"relative"}}><button onClick={()=>setNotes(p=>p.filter(n=>n.id!==note.id))} style={{position:"absolute",top:12,right:12,background:"none",border:"none",cursor:"pointer",fontFamily:"inherit"}}><Ico n="close" s={16} c={C.mu}/></button><div style={{display:"flex",gap:12,alignItems:"flex-start",paddingRight:24}}><div style={{width:38,height:38,borderRadius:10,background:C.pl,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><Ico n={note.icon} s={18} c={C.pink}/></div><div><div style={{display:"flex",alignItems:"center",gap:7,marginBottom:5}}><span style={{background:C.pink,color:"#fff",borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:700}}>{note.badge}</span><span style={{fontWeight:700,fontSize:14}}>{note.title}</span></div><div style={{fontSize:12,color:C.ts,lineHeight:1.5,marginBottom:10}}>{note.text}</div><button onClick={()=>{nt(note.action+" — gesendet!");setNotes(p=>p.filter(n=>n.id!==note.id));}} style={{background:C.card,border:`1.5px solid ${C.pink}`,borderRadius:8,padding:"7px 15px",cursor:"pointer",color:C.pink,fontSize:12,fontWeight:700,fontFamily:"inherit"}}>{note.action} →</button></div></div></Card>)}
        <div style={{display:"flex",gap:8,marginTop:8}}>
          {[[myRoutes.length,"Termine",C.pink],[rider.anf?.filter(a=>a.st===RS.P).length||0,"Bezahlt",C.gr],[rider.gut>0?rider.gut+"€":"—","Guthaben",C.gold]].map(([v,l,col])=><Card key={l} style={{flex:1,textAlign:"center",padding:"14px 8px"}}><div style={{fontSize:24,fontWeight:800,color:col,lineHeight:1}}>{v}</div><div style={{fontSize:11,fontWeight:600,marginTop:5,color:C.ts}}>{l}</div></Card>)}
        </div>
      </div>}
      {tab==="kalender"&&<div style={{padding:"16px 20px"}}>
        <div style={{fontSize:20,fontWeight:800,marginBottom:6}}>Verfügbarkeit</div>
        <div style={{fontSize:13,color:C.ts,marginBottom:20,lineHeight:1.6}}>Markiere Tage, an denen du <strong>NICHT</strong> kannst.</div>
        <Card style={{marginBottom:16}}><Lbl>Wochentage sperren</Lbl><div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{["Mo","Di","Mi","Do","Fr","Sa","So"].map(t=><button key={t} onClick={()=>setKalTage(p=>p.includes(t)?p.filter(x=>x!==t):[...p,t])} style={{background:kalTage.includes(t)?C.pink:C.bg,border:`1.5px solid ${kalTage.includes(t)?C.pink:C.b}`,borderRadius:9,padding:"9px 13px",cursor:"pointer",color:kalTage.includes(t)?"#fff":C.ts,fontWeight:600,fontSize:13,fontFamily:"inherit"}}>{t}</button>)}</div>{kalTage.length>0&&<div style={{marginTop:12,padding:"9px 12px",background:C.pl,borderRadius:9,fontSize:12,color:C.pink}}>Gesperrt: {kalTage.join(", ")}</div>}</Card>
        <Card style={{marginBottom:16,background:C.bll,borderColor:C.bl+"33"}}><div style={{display:"flex",gap:10,alignItems:"flex-start"}}><Ico n="calendar" s={20} c={C.bl}/><div><div style={{fontWeight:700,fontSize:13,marginBottom:4,color:C.bl}}>Google Kalender verknüpfen</div><div style={{fontSize:12,color:C.ts,lineHeight:1.5,marginBottom:8}}>Freie Tage ohne Termine gelten automatisch als verfügbar. Kein doppeltes Eintragen!</div><button onClick={()=>nt("Google Kalender — kommt in der nächsten Version!")} style={{background:C.bl,border:"none",borderRadius:8,padding:"7px 14px",cursor:"pointer",color:"#fff",fontSize:12,fontWeight:700,fontFamily:"inherit"}}>Verbinden</button></div></div></Card>
        <PBtn onClick={()=>nt("Verfügbarkeit gespeichert ✓")}>Verfügbarkeit speichern</PBtn>
      </div>}
      {tab==="buchungen"&&<div style={{padding:"16px 20px"}}>
        <div style={{fontSize:20,fontWeight:800,marginBottom:20}}>Meine Buchungen</div>
        {myRoutes.length===0?<Card style={{textAlign:"center",padding:"40px 20px"}}><Ico n="calendar" s={44} c={C.b}/><div style={{fontSize:15,fontWeight:700,marginTop:14,color:C.ts}}>Noch keine Buchungen</div><button onClick={()=>setTab("home")} style={{background:C.pink,border:"none",borderRadius:9,padding:"11px 22px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,marginTop:16,fontFamily:"inherit"}}>Termin anfragen</button></Card>:
        myRoutes.map(r=>{const myStop=r.stops.find(s=>s.riderId===rider.id),rGes=(myStop?.preis||85)+Math.round(spA);return <Card key={r.id} style={{marginBottom:14}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:10}}><div><div style={{fontWeight:700,fontSize:15}}>{fmtD(r.date)}</div><div style={{fontSize:12,color:C.mu,marginTop:2}}>{r.region}</div></div><SChip s={myStop?.zahlung||"offen"}/></div>
          {myStop?.uhrzeit&&r.uhrzFrei?<div style={{background:C.pl,borderRadius:9,padding:"10px 13px",marginBottom:10,display:"flex",alignItems:"center",gap:8}}><Ico n="clock" s={15} c={C.pink}/><span style={{fontSize:14,fontWeight:800,color:C.pink}}>{myStop.uhrzeit} Uhr</span></div>:<div style={{background:C.bgD,borderRadius:9,padding:"10px 13px",marginBottom:10,display:"flex",alignItems:"center",gap:8}}><Ico n="lock" s={14} c={C.mu}/><span style={{fontSize:12,color:C.mu}}>Uhrzeit folgt nach Zahlung</span></div>}
          <div style={{display:"flex",justifyContent:"space-between",padding:"8px 12px",background:C.bgD,borderRadius:9,marginBottom:10}}><span style={{fontSize:12,color:C.mu}}>Unterricht + Spritanteil</span><span style={{fontWeight:700}}>{rGes} €</span></div>
          {myStop?.zahlung!==RS.P?<a href={PAYPAL+"/"+rGes} target="_blank" rel="noreferrer" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#003087",borderRadius:9,padding:"11px",textDecoration:"none",color:"#fff",fontWeight:700,fontSize:13}}><Ico n="paypal" s={15} c="#fff"/>Jetzt bezahlen · {rGes} €</a>:<div style={{background:C.grl,borderRadius:9,padding:"9px 12px",display:"flex",alignItems:"center",gap:8}}><Ico n="check" s={15} c={C.gr}/><span style={{fontSize:13,color:C.gr,fontWeight:700}}>Bezahlt ✓</span></div>}
        </Card>;})}
      </div>}
      {tab==="profil"&&<div style={{padding:"16px 20px"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24}}><div><div style={{fontSize:22,fontWeight:800}}>Mein Profil</div><div style={{fontSize:13,color:C.mu}}>{rider.email}</div></div><button onClick={onLogout} style={{background:C.bgD,border:`1px solid ${C.b}`,borderRadius:9,padding:"8px 14px",cursor:"pointer",display:"flex",alignItems:"center",gap:6,color:C.ts,fontSize:13,fontFamily:"inherit"}}><Ico n="logout" s={14} c={C.ts}/>Abmelden</button></div>
        <Card style={{marginBottom:14}}>{[["Name",rider.name],["Stadt",rider.city],["Adresse",rider.addr],["Entfernung",rider.km+" km ab Bramsche"],["Rhythmus",rider.rhythm]].map(([l,v])=><div key={l} style={{display:"flex",justifyContent:"space-between",padding:"9px 0",borderBottom:`1px solid ${C.bs}`}}><span style={{fontSize:13,color:C.mu}}>{l}</span><span style={{fontSize:13,fontWeight:500,textAlign:"right",maxWidth:"60%"}}>{v}</span></div>)}</Card>
        <Card style={{marginBottom:14}}><div style={{fontWeight:700,fontSize:14,marginBottom:12}}>🐴 Meine Pferde</div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{rider.horses.map(h=><span key={h} style={{background:C.pl,border:`1px solid ${C.pink}33`,borderRadius:9,padding:"8px 13px",fontSize:13,color:C.pink,fontWeight:600}}>🐴 {h}</span>)}</div></Card>
        <Card style={{marginBottom:14,background:C.pl,borderColor:C.pink+"44"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><div><div style={{fontSize:12,color:C.ts,marginBottom:2}}>Meine Preiszone · {z.label}</div><div style={{fontSize:11,color:C.ts}}>Spritanteil ca. {Math.round(spA)} € (6 Reiter)</div></div><div style={{fontSize:28,fontWeight:800,color:C.pink}}>{z.preis?z.preis+" €":"Anfrage"}</div></div></Card>
        <a href={PAYPAL} target="_blank" rel="noreferrer" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#003087",borderRadius:10,padding:"13px",textDecoration:"none",color:"#fff",fontWeight:700,fontSize:14,marginBottom:14}}><Ico n="paypal" s={18} c="#fff"/>PayPal öffnen</a>
      </div>}
    </div>
    <Nav tabs={[["home","Home","home"],["kalender","Kalender","calendar"],["buchungen","Buchungen","list"],["profil","Profil","user"]]} active={tab} onChange={setTab}/>
  </div>;
}



// ─── REITER VERWALTUNG ────────────────────────────────────────────────────────
function ReiterVerwaltung({riders, setRiders, nt}) {
  const [filter,setFilter] = useState("alle");
  const [search,setSearch] = useState("");
  const [editId,setEditId] = useState(null);
  const [adding,setAdding] = useState(false);
  const [form,setForm]     = useState({});
  const TAGE  = ["Mo","Di","Mi","Do","Fr","Sa","So"];
  const ZEITEN= ["Flexibel","Vormittag (10-13 Uhr)","Nachmittag (13-16 Uhr)","Abend (16-20 Uhr)"];
  const RHYTH = ["wöchentlich","alle 2 Woche(n)","alle 3 Woche(n)","alle 4 Woche(n)","flexibel"];
  const list  = riders.filter(r=>filter==="alle"||r.status===filter).filter(r=>!search||r.name.toLowerCase().includes(search.toLowerCase())||r.city.toLowerCase().includes(search.toLowerCase()));
  const startEdit=r=>{setForm({...r});setEditId(r.id);setAdding(false);};
  const startAdd =()=>{setForm({id:Date.now(),name:"",city:"",km:50,phone:"",email:"",rhythm:"wöchentlich",status:"aktiv",vip:false,zeit:"Flexibel",verf:"1111110",anf:[]});setAdding(true);setEditId(null);};
  const saveForm =()=>{if(!form.name?.trim()){nt("Name fehlt");return;}if(adding)setRiders(p=>[...p,{...form}]);else setRiders(p=>p.map(r=>r.id===editId?{...form}:r));nt("Gespeichert ✓");setEditId(null);setAdding(false);};
  const setStatus=(id,st)=>{setRiders(p=>p.map(r=>r.id===id?{...r,status:st}:r));nt("Status: "+st);};
  const inp={width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:9,padding:"10px 12px",color:C.txt,fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box"};
  const F=({label,children})=><div style={{marginBottom:12}}><Lbl>{label}</Lbl>{children}</div>;

  if(editId||adding) return <div style={{padding:"16px 20px"}}>
    <button onClick={()=>{setEditId(null);setAdding(false);}} style={{background:"none",border:"none",color:C.mu,cursor:"pointer",fontSize:13,padding:0,marginBottom:14,display:"flex",alignItems:"center",gap:6,fontFamily:"inherit"}}>← {adding?"Abbrechen":"Zurück"}</button>
    <div style={{fontSize:18,fontWeight:800,marginBottom:20}}>{adding?"Neuer Reiter":"Reiter bearbeiten"}</div>
    <Card style={{marginBottom:14}}>
      {[{l:"Name",k:"name",t:"text",p:"Vor- und Nachname"},{l:"Stadt",k:"city",t:"text",p:"Stadt"},{l:"km ab Bramsche",k:"km",t:"number",p:"km"},{l:"Telefon",k:"phone",t:"tel",p:"+49 ..."},{l:"E-Mail",k:"email",t:"email",p:"email@..."}].map(f=>(
        <div key={f.k} style={{marginBottom:10}}><Lbl>{f.l}</Lbl><input type={f.t} value={form[f.k]||""} onChange={e=>setForm(p=>({...p,[f.k]:f.t==="number"?parseInt(e.target.value)||0:e.target.value}))} placeholder={f.p} style={inp}/></div>
      ))}
    </Card>
    <F label="Zeitwunsch"><select style={inp} value={form.zeit||"Flexibel"} onChange={e=>setForm(p=>({...p,zeit:e.target.value}))}>{ZEITEN.map(z=><option key={z}>{z}</option>)}</select></F>
    <F label="Rhythmus"><div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{RHYTH.map(r=><button key={r} onClick={()=>setForm(p=>({...p,rhythm:r}))} style={{background:form.rhythm===r?C.pink:C.bg,border:`1.5px solid ${form.rhythm===r?C.pink:C.b}`,borderRadius:9,padding:"8px 12px",cursor:"pointer",color:form.rhythm===r?"#fff":C.ts,fontWeight:600,fontSize:12,fontFamily:"inherit"}}>{r}</button>)}</div></F>
    <F label="Verfügbare Tage"><div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{TAGE.map(t=>{const cur=typeof form.verf==="string"?form.verf[TAGE.indexOf(t)]==="1":!!form.verf?.[t];return <button key={t} onClick={()=>{const arr=TAGE.map((tt,i)=>typeof form.verf==="string"?form.verf[i]:(form.verf?.[tt]?"1":"0"));arr[TAGE.indexOf(t)]=cur?"0":"1";setForm(p=>({...p,verf:arr.join("")}));}} style={{background:cur?C.pink:C.bg,border:`1.5px solid ${cur?C.pink:C.b}`,borderRadius:9,padding:"8px 12px",cursor:"pointer",color:cur?"#fff":C.ts,fontWeight:600,fontSize:13,fontFamily:"inherit"}}>{t}</button>;})}</div></F>
    <PBtn onClick={saveForm} style={{marginBottom:8}}>Speichern</PBtn>
    {!adding&&<div style={{display:"flex",gap:8}}>
      <button onClick={()=>{const r=riders.find(x=>x.id===editId);if(r?.status==="pausiert"){setStatus(editId,"aktiv");setEditId(null);}else{const u=prompt("Pause bis:");if(u!==null){setRiders(p=>p.map(x=>x.id===editId?{...x,status:"pausiert",pauseBis:u}:x));nt("Pausiert ✓");setEditId(null);}}}} style={{flex:1,background:riders.find(x=>x.id===editId)?.status==="pausiert"?C.grl:C.orl,border:"none",borderRadius:10,padding:"11px",cursor:"pointer",color:riders.find(x=>x.id===editId)?.status==="pausiert"?C.gr:C.or,fontSize:13,fontWeight:600,fontFamily:"inherit"}}>{riders.find(x=>x.id===editId)?.status==="pausiert"?"✓ Reaktivieren":"⏸ Pausieren"}</button>
      <button onClick={()=>{if(window.confirm("Wirklich löschen?")){setRiders(p=>p.filter(r=>r.id!==editId));setEditId(null);nt("Gelöscht");}}} style={{background:"none",border:`1.5px solid ${C.er}33`,borderRadius:10,padding:"11px 16px",cursor:"pointer",color:C.er,fontSize:13,fontWeight:600,fontFamily:"inherit"}}>🗑</button>
    </div>}
  </div>;

  return <div style={{padding:"16px 20px"}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
      <div style={{fontSize:20,fontWeight:800}}>Reiter</div>
      <button onClick={startAdd} style={{background:C.pink,border:"none",borderRadius:10,padding:"9px 16px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>+ Neu</button>
    </div>
    <input style={{...inp,marginBottom:12}} placeholder="🔍 Name oder Stadt..." value={search} onChange={e=>setSearch(e.target.value)}/>
    <div style={{display:"flex",gap:6,marginBottom:14,overflowX:"auto",paddingBottom:4}}>
      {[["alle","Alle"],["aktiv","Aktiv"],["pausiert","Pausiert"],["abgesagt","Inaktiv"]].map(([id,l])=>{
        const cnt=id==="alle"?riders.length:riders.filter(r=>r.status===id).length;
        return <button key={id} onClick={()=>setFilter(id)} style={{background:filter===id?C.pink:C.card,border:`1.5px solid ${filter===id?C.pink:C.b}`,borderRadius:9,padding:"6px 12px",cursor:"pointer",color:filter===id?"#fff":C.mu,fontSize:12,fontWeight:700,fontFamily:"inherit",flexShrink:0}}>{l} ({cnt})</button>;
      })}
    </div>
    {list.length===0&&<div style={{textAlign:"center",padding:"40px",color:C.mu,fontSize:13}}>Keine Reiter gefunden</div>}
    {list.map(r=><Card key={r.id} style={{marginBottom:10,cursor:"pointer"}} onClick={()=>startEdit(r)}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
        <div style={{flex:1}}>
          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:3}}>
            <span style={{fontWeight:700,fontSize:14}}>{r.name}</span>
            {r.vip&&<span>⭐</span>}
            {r.zweiTage&&<span style={{fontSize:11,color:C.bl}}>📅</span>}
          </div>
          <div style={{fontSize:12,color:C.mu}}>{r.city} · {r.km} km · {r.rhythm}</div>
          {r.status==="pausiert"&&<div style={{fontSize:11,color:C.or,marginTop:2}}>⏸ pausiert{r.pauseBis?" bis "+r.pauseBis:""}</div>}
          <div style={{display:"flex",gap:3,marginTop:5,flexWrap:"wrap"}}>
            {["Mo","Di","Mi","Do","Fr","Sa"].map(t=><span key={t} style={{background:verfGet(r,t)?C.grl:C.bgD,color:verfGet(r,t)?C.gr:C.mu,borderRadius:5,padding:"1px 6px",fontSize:10,fontWeight:600}}>{t}</span>)}
          </div>
        </div>
        <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4}}>
          <SChip s={r.status==="aktiv"?"bestätigt":r.status==="pausiert"?"angefragt":"abgesagt"}/>
          <span style={{fontSize:12,color:C.mu}}>✎</span>
        </div>
      </div>
    </Card>)}
  </div>;
}


// ─── STAMMROUTEN PLANER ───────────────────────────────────────────────────────
function StammroutenPlaner({riders,routes,stammrouten,setStammrouten,onAdd,nt}){
  const [adding,setAdding]=useState(false);
  const [form,setForm]=useState({name:"",tag:"Mi",rhythmus:14,riderIds:[],startDat:""});
  const [pickId,setPickId]=useState("");
  const TAGE=["Mo","Di","Mi","Do","Fr","Sa"];
  const RHYTH=[{l:"wöchentlich",d:7},{l:"alle 2 Wochen",d:14},{l:"alle 3 Wochen",d:21},{l:"alle 4 Wochen",d:28}];
  const tageMap={Mo:1,Di:2,Mi:3,Do:4,Fr:5,Sa:6,So:0};
  const nextDate=sr=>{
    const last=routes.filter(r=>r.stammId===sr.id&&!r.abgesagt).sort((a,b)=>b.date.localeCompare(a.date))[0];
    let next=last?new Date(last.date+"T12:00:00"):new Date(sr.startDat+"T12:00:00");
    if(last){next=new Date(last.date+"T12:00:00");next.setDate(next.getDate()+sr.rhythmus);}
    let tries=0; while(next.getDay()!==tageMap[sr.tag]&&tries<7){next.setDate(next.getDate()+1);tries++;}
    return next.toISOString().slice(0,10);
  };
  const daysTill=d=>Math.round((new Date(d+"T12:00:00")-new Date())/86400000);
  const fmtS=d=>new Date(d+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"short"});
  const planRoute=sr=>{
    const nd=nextDate(sr);
    const rList=sr.riderIds.map(id=>riders.find(r=>r.id===id)).filter(Boolean);
    const stops=rList.map(r=>({riderId:r.id,preis:GRUNDPREIS,zahlung:"offen",uhrzeit:null,fzVor:Math.round(r.km*1.3/60*60)+15,dauerMin:60}));
    onAdd({date:nd,region:sr.name,totalKm:Math.round(Math.max(...rList.map(r=>r.km||20))*1.8),stops,stammId:sr.id});
    nt("Route für "+fmtS(nd)+" angelegt ✓");
  };
  const saveForm=()=>{
    if(!form.name||form.riderIds.length===0){nt("Name und mind. 1 Reiter nötig");return;}
    setStammrouten(p=>[...p,{...form,id:Date.now()}]);
    setForm({name:"",tag:"Mi",rhythmus:14,riderIds:[],startDat:""});
    setAdding(false);nt("Stammroute gespeichert ✓");
  };
  const inp={width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:9,padding:"10px 12px",color:C.txt,fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box"};
  return <div>
    {stammrouten.length===0&&!adding&&<Card style={{textAlign:"center",padding:"30px",marginBottom:14}}>
      <div style={{fontSize:32,marginBottom:8}}>🔄</div>
      <div style={{fontWeight:700,color:C.ts,marginBottom:8}}>Keine Stammrouten</div>
      <div style={{fontSize:12,color:C.mu,lineHeight:1.6}}>Lege z.B. "Bohmte, jeden 2. Mittwoch" an — die App erinnert dich und plant automatisch.</div>
    </Card>}
    {stammrouten.map(sr=>{
      const nd=nextDate(sr),days=daysTill(nd);
      const rList=sr.riderIds.map(id=>riders.find(r=>r.id===id)).filter(Boolean);
      const urgency=days<=3?C.er:days<=7?C.or:C.gr;
      const already=routes.some(r=>r.date===nd&&!r.abgesagt&&sr.riderIds.some(id=>r.stops?.find(s=>s.riderId===id)));
      return <Card key={sr.id} style={{marginBottom:12,borderColor:urgency+"44"}}>
        <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
          <div><div style={{fontWeight:700,fontSize:15}}>{sr.name}</div><div style={{fontSize:12,color:C.mu}}>jeden {sr.tag} · {RHYTH.find(r=>r.d===sr.rhythmus)?.l}</div></div>
          <button onClick={()=>{setStammrouten(p=>p.filter(s=>s.id!==sr.id));nt("Gelöscht");}} style={{background:"none",border:"none",cursor:"pointer"}}><span style={{color:C.er}}>✕</span></button>
        </div>
        <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:10}}>
          {rList.map(r=><span key={r.id} style={{background:C.pl,borderRadius:7,padding:"3px 9px",fontSize:11,color:C.pink,fontWeight:600}}>{r.name.split(" ")[0]}</span>)}
        </div>
        <div style={{background:C.bg,border:`1px solid ${C.bs}`,borderRadius:9,padding:"10px 12px",marginBottom:10,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div><div style={{fontSize:11,color:C.mu}}>Nächste Tour</div><div style={{fontSize:15,fontWeight:800,color:urgency}}>{fmtS(nd)}</div></div>
          <span style={{background:urgency+"22",color:urgency,borderRadius:7,padding:"4px 10px",fontSize:12,fontWeight:700}}>in {days} Tagen</span>
        </div>
        {already?<div style={{background:C.grl,borderRadius:9,padding:"9px 12px",fontSize:12,color:C.gr,fontWeight:600}}>✓ Route für {fmtS(nd)} bereits geplant</div>
        :<button onClick={e=>{e.stopPropagation();planRoute(sr);}} style={{width:"100%",background:C.pink,border:"none",borderRadius:10,padding:"11px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:13,fontFamily:"inherit"}}>
          🗓 Route für {fmtS(nd)} anlegen
        </button>}
      </Card>;
    })}
    {adding?<Card style={{borderColor:C.pink+"44"}}>
      <Lbl>Name</Lbl><input value={form.name} onChange={e=>setForm(p=>({...p,name:e.target.value}))} placeholder="z.B. Bohmte / Espelkamp" style={{...inp,marginBottom:12}}/>
      <Lbl>Wochentag</Lbl>
      <div style={{display:"flex",gap:5,marginBottom:12}}>
        {TAGE.map(t=><button key={t} onClick={()=>setForm(p=>({...p,tag:t}))} style={{flex:1,background:form.tag===t?C.pink:C.pl,border:`1.5px solid ${form.tag===t?C.pink:C.pink+"44"}`,borderRadius:8,padding:"8px 4px",cursor:"pointer",color:form.tag===t?"#fff":C.pink,fontWeight:700,fontSize:12,fontFamily:"inherit"}}>{t}</button>)}
      </div>
      <Lbl>Rhythmus</Lbl>
      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:12}}>
        {RHYTH.map(r=><button key={r.d} onClick={()=>setForm(p=>({...p,rhythmus:r.d}))} style={{background:form.rhythmus===r.d?C.pink:C.bg,border:`1.5px solid ${form.rhythmus===r.d?C.pink:C.b}`,borderRadius:9,padding:"8px 12px",cursor:"pointer",color:form.rhythmus===r.d?"#fff":C.ts,fontWeight:600,fontSize:12,fontFamily:"inherit"}}>{r.l}</button>)}
      </div>
      <Lbl>Startdatum</Lbl><input type="date" value={form.startDat} onChange={e=>setForm(p=>({...p,startDat:e.target.value}))} style={{...inp,marginBottom:12}}/>
      <Lbl>Reiter</Lbl>
      <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:8}}>
        {form.riderIds.map(id=>{const r=riders.find(x=>x.id===id);return r?<span key={id} style={{background:C.pl,borderRadius:7,padding:"4px 10px",fontSize:12,color:C.pink,fontWeight:600,display:"flex",alignItems:"center",gap:5}}>{r.name.split(" ")[0]}<button onClick={()=>setForm(p=>({...p,riderIds:p.riderIds.filter(x=>x!==id)}))} style={{background:"none",border:"none",cursor:"pointer",color:C.pink,fontFamily:"inherit"}}>✕</button></span>:null;})}
      </div>
      <div style={{display:"flex",gap:6,marginBottom:12}}>
        <select value={pickId} onChange={e=>setPickId(e.target.value)} style={{...inp,flex:1}}>
          <option value="">— Reiter hinzufügen —</option>
          {riders.filter(r=>r.status==="aktiv"&&!form.riderIds.includes(r.id)).map(r=><option key={r.id} value={r.id}>{r.name} · {r.city}</option>)}
        </select>
        <button onClick={()=>{if(pickId){setForm(p=>({...p,riderIds:[...p.riderIds,parseInt(pickId)]}));setPickId("");}}} disabled={!pickId} style={{background:pickId?C.pink:"#ccc",border:"none",borderRadius:9,padding:"10px 14px",cursor:pickId?"pointer":"not-allowed",color:"#fff",fontWeight:700,fontFamily:"inherit"}}>+</button>
      </div>
      <div style={{display:"flex",gap:8}}>
        <PBtn onClick={saveForm} style={{flex:2}}>Speichern</PBtn>
        <OBtn onClick={()=>setAdding(false)} style={{flex:1}}>Abbruch</OBtn>
      </div>
    </Card>:<button onClick={()=>setAdding(true)} style={{width:"100%",background:C.bg,border:`1.5px dashed ${C.b}`,borderRadius:10,padding:"13px",cursor:"pointer",color:C.pink,fontSize:13,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontFamily:"inherit"}}>+ Neue Stammroute</button>}
  </div>;
}

// ─── SHARE CARD ───────────────────────────────────────────────────────────────
function buildShareCard(route,riders,spotsNeeded){
  const fR=id=>riders.find(r=>r.id===id);
  const datum=new Date(route.date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"});
  const rList=(route.stops||[]).map(s=>fR(s.riderId)).filter(Boolean);
  const preisVon=rList.length>0?Math.round(gesamtProReiter(Math.max(...rList.map(x=>x.km||50)),route.stops.length+spotsNeeded)):85;
  const appLink=(typeof window!=="undefined"?window.location.origin+window.location.pathname:"")+"?route="+route.id+"&register=1";
  const css=".c{font-family:Arial,sans-serif;background:#fff;border-radius:20px;padding:24px;max-width:380px;margin:20px auto;box-shadow:0 10px 40px rgba(192,84,110,.15)}.h{font-size:24px;font-weight:900;color:#1e1614;margin:8px 0 4px}.r{font-size:16px;color:#c0546e;font-weight:700;margin-bottom:12px}.info{background:#faf8f6;border-radius:10px;padding:12px;margin-bottom:12px}.row{display:flex;justify-content:space-between;padding:4px 0;font-size:13px;border-bottom:1px solid #f0e8e4}.spots{background:linear-gradient(135deg,#c0546e,#e07a8a);border-radius:10px;padding:12px;text-align:center;color:#fff;margin-bottom:12px}.n{font-size:36px;font-weight:900}.t{font-size:11px;opacity:.9}.btn{display:block;background:#c0546e;border-radius:12px;padding:13px;text-align:center;color:#fff;text-decoration:none;font-weight:700;font-size:14px;margin-bottom:8px}.sub{font-size:10px;color:#9a8880;text-align:center}";
  return "<!DOCTYPE html><html><head><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Reitunterricht "+route.region+"</title><style>body{background:linear-gradient(135deg,#fce8ed,#f2ede9);min-height:100vh;display:flex;align-items:center;justify-content:center;padding:10px;margin:0}"+css+"</style></head><body><div class='c'><div style='font-size:11px;color:#c0546e;letter-spacing:2px;text-transform:uppercase;font-weight:700'>CR Dressur</div><div style='font-size:32px;text-align:center;margin:8px 0'>🐴</div><div class='h'>Reitunterricht bei dir</div><div class='r'>"+route.region+"</div><div class='info'><div class='row'><span style='color:#9a8880'>📅 Datum</span><span style='font-weight:700'>"+datum+"</span></div><div class='row' style='border:none'><span style='color:#9a8880'>💶 ab</span><span style='font-weight:700'>"+preisVon+" €</span></div></div><div class='spots'><div class='n'>"+spotsNeeded+"</div><div class='t'>Platz"+(spotsNeeded>1?"e":"")+" noch frei</div></div><a href='"+appLink+"' class='btn'>🐴 Jetzt kostenlos anmelden</a><div class='sub'>Cathryn Rippelbeck · FN Bereiter · 19 Jahre Erfahrung<br>Die Hilfen müssen flüstern</div></div></body></html>";
}

// ─── INVOICE HELPERS ──────────────────────────────────────────────────────────
function buildRechnungHTML(route,stop,rider,rNr){
  const brutto=gesamtProReiter(rider.km,route.stops.length),netto=Math.round(brutto/(1+MWST)*100)/100,mwst=Math.round((brutto-netto)*100)/100;
  const datum=new Date(route.date+"T12:00:00").toLocaleDateString("de-DE");
  const fahrt=fahrtAnteil(rider.km,route.stops.length),fN=Math.round(fahrt/(1+MWST)*100)/100,uN=Math.round(GRUNDPREIS/(1+MWST)*100)/100;
  const s="body{font-family:Arial,sans-serif;max-width:680px;margin:30px auto;padding:20px;font-size:14px}h2{color:#c0546e;border-bottom:2px solid #c0546e;padding-bottom:6px}table{width:100%;border-collapse:collapse;margin:14px 0}th{background:#f5f5f5;padding:8px;text-align:left}td{padding:8px;border-bottom:1px solid #eee}.box{background:#f9f9f9;border:1px solid #eee;padding:14px;border-radius:8px;margin:14px 0}@media print{body{margin:5px}}";
  return "<!DOCTYPE html><html lang='de'><head><meta charset='UTF-8'><style>"+s+"</style></head><body>"
    +"<div style='display:flex;justify-content:space-between;margin-bottom:20px'><div><b style='font-size:18px;color:#c0546e'>CR Dressur</b></div><div style='text-align:right'><b>RECHNUNG</b><br>Nr: "+rNr+"<br>"+new Date().toLocaleDateString("de-DE")+"<br>Leistung: "+datum+"</div></div>"
    +"<div style='display:flex;justify-content:space-between;margin-bottom:16px'><div><b>Rechnungssteller:</b><br>"+CATHRYN.name+"<br>"+CATHRYN.strasse+"<br>"+CATHRYN.plzOrt+"<br>USt-ID: "+CATHRYN.ustId+"</div><div><b>Empfänger:</b><br>"+rider.name+"<br>"+rider.city+"</div></div>"
    +"<h2>Leistung</h2><table><tr><th>Pos.</th><th>Beschreibung</th><th style='text-align:right'>Netto</th></tr><tr><td>1</td><td>Reitunterricht 45 Min. am "+datum+"</td><td style='text-align:right'>"+uN.toFixed(2)+" €</td></tr>"
    +(fahrt>0?"<tr><td>2</td><td>Fahrtkosten 0,35€/km anteilig</td><td style='text-align:right'>"+fN.toFixed(2)+" €</td></tr>":"")+"</table>"
    +"<div class='box'><div style='display:flex;justify-content:space-between;margin-bottom:4px'><span>Netto</span><span>"+netto.toFixed(2)+" €</span></div><div style='display:flex;justify-content:space-between;margin-bottom:4px'><span>MwSt 19%</span><span>"+mwst.toFixed(2)+" €</span></div><div style='display:flex;justify-content:space-between;font-size:15px;font-weight:bold;border-top:1px solid #ddd;padding-top:7px'><span>Gesamt</span><span style='color:#c0546e'>"+brutto.toFixed(2)+" €</span></div></div>"
    +"<div style='font-size:11px;color:#888;margin-top:24px;border-top:1px solid #eee;padding-top:10px'>"+CATHRYN.name+" · "+CATHRYN.strasse+" · "+CATHRYN.plzOrt+" · USt-ID: "+CATHRYN.ustId+"</div></body></html>";
}
function buildAbrechnungHTML(routes,riders,jahr){
  const fR=id=>riders.find(r=>r.id===id);
  const touren=routes.filter(r=>r.date.startsWith(jahr)&&r.done);
  let tB=0,tN=0,tF=0,tM=0;
  const rows=touren.flatMap(rt=>rt.stops.filter(s=>s.zahlung==="bezahlt").map(s=>{
    const r=fR(s.riderId),b=gesamtProReiter(r&&r.km||50,rt.stops.length);
    const n=Math.round(b/(1+MWST)*100)/100,m=Math.round((b-n)*100)/100,f=fahrtAnteil(r&&r.km||50,rt.stops.length);
    tB+=b;tN+=n;tF+=f;tM+=m;
    return "<tr><td>"+new Date(rt.date+"T12:00:00").toLocaleDateString("de-DE")+"</td><td>"+(r&&r.name||"?")+"</td><td style='text-align:right'>"+n.toFixed(2)+" €</td><td style='text-align:right'>"+m.toFixed(2)+" €</td><td style='text-align:right'>"+b.toFixed(2)+" €</td></tr>";
  }));
  const s="body{font-family:Arial,sans-serif;max-width:860px;margin:20px auto;padding:16px;font-size:13px}h1{color:#c0546e}table{width:100%;border-collapse:collapse;margin:10px 0}th{background:#c0546e;color:#fff;padding:7px}td{padding:6px 8px;border-bottom:1px solid #f0f0f0}.s{font-weight:bold;background:#fdf0f0}";
  return "<!DOCTYPE html><html lang='de'><head><meta charset='UTF-8'><style>"+s+"</style></head><body>"
    +"<h1>CR Dressur — "+jahr+"</h1><p>"+CATHRYN.name+" · USt-ID: "+CATHRYN.ustId+"</p>"
    +"<table><tr><th>Datum</th><th>Reiter</th><th>Netto</th><th>MwSt 19%</th><th>Brutto</th></tr>"+rows.join("")
    +"<tr class='s'><td colspan='2'>Gesamt</td><td>"+tN.toFixed(2)+" €</td><td>"+tM.toFixed(2)+" €</td><td>"+tB.toFixed(2)+" €</td></tr></table>"
    +"<h2>Zusammenfassung</h2><table style='max-width:360px'><tr><th>Position</th><th>Betrag</th></tr><tr><td>Bruttoumsatz</td><td><b>"+tB.toFixed(2)+" €</b></td></tr><tr><td>Nettoumsatz</td><td>"+tN.toFixed(2)+" €</td></tr><tr><td>MwSt 19%</td><td>"+tM.toFixed(2)+" €</td></tr><tr><td>Fahrtkosten</td><td>-"+tF.toFixed(2)+" €</td></tr><tr class='s'><td>Gewinn</td><td>"+(tN-tF).toFixed(2)+" €</td></tr></table>"
    +"<p style='font-size:11px;color:#888'>"+new Date().toLocaleDateString("de-DE")+"</p></body></html>";
}


// ─── MINIMAL STUBS FOR MISSING COMPONENTS ─────────────────────────────────────
function KalenderTab({rider,nt}){
  const [kalTage,setKalTage]=useState([]);
  const [sperr,setSperr]=useState([]);
  const [newDate,setNewDate]=useState("");
  const inp={background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:9,padding:"10px 12px",color:C.txt,fontSize:13,outline:"none",fontFamily:"inherit"};
  return <div style={{padding:"16px 20px"}}>
    <div style={{fontSize:20,fontWeight:800,marginBottom:16}}>Verfügbarkeit</div>
    <Card style={{marginBottom:14}}>
      <Lbl>Wochentage sperren</Lbl>
      <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
        {["Mo","Di","Mi","Do","Fr","Sa","So"].map(t=><button key={t} onClick={()=>setKalTage(p=>p.includes(t)?p.filter(x=>x!==t):[...p,t])} style={{background:kalTage.includes(t)?C.pink:C.bg,border:`1.5px solid ${kalTage.includes(t)?C.pink:C.b}`,borderRadius:9,padding:"9px 13px",cursor:"pointer",color:kalTage.includes(t)?"#fff":C.ts,fontWeight:600,fontSize:13,fontFamily:"inherit"}}>{t}</button>)}
      </div>
    </Card>
    <Card style={{marginBottom:14}}>
      <Lbl>Einzelne Daten sperren</Lbl>
      <div style={{display:"flex",gap:8,marginBottom:10}}>
        <input type="date" value={newDate} onChange={e=>setNewDate(e.target.value)} style={{...inp,flex:1}}/>
        <button onClick={()=>{if(newDate&&!sperr.includes(newDate)){setSperr(p=>[...p,newDate].sort());nt("Datum gesperrt ✓");}setNewDate("");}} disabled={!newDate} style={{background:newDate?C.pink:"#ccc",border:"none",borderRadius:9,padding:"10px 16px",cursor:newDate?"pointer":"not-allowed",color:"#fff",fontWeight:700,fontFamily:"inherit"}}>+</button>
      </div>
      {sperr.map(d=><div key={d} style={{display:"flex",justifyContent:"space-between",padding:"8px 0",borderBottom:`1px solid ${C.bs}`}}>
        <span style={{fontSize:13}}>{new Date(d+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"2-digit",month:"long"})}</span>
        <button onClick={()=>setSperr(p=>p.filter(x=>x!==d))} style={{background:"none",border:"none",cursor:"pointer",color:C.er,fontSize:16}}>✕</button>
      </div>)}
    </Card>
    <PBtn onClick={()=>nt("Verfügbarkeit gespeichert ✓")}>Speichern</PBtn>
  </div>;
}

function ProfilTab({rider,setLocalRider,onLogout,spA,z,nt}){
  const [editing,setEditing]=useState(false);
  const [form,setForm]=useState({...rider});
  const TAGE=["Mo","Di","Mi","Do","Fr","Sa","So"];
  const ZEITEN=["Flexibel","Vormittag (10-13 Uhr)","Nachmittag (13-16 Uhr)","Abend (16-20 Uhr)"];
  const inp={width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:9,padding:"10px 12px",color:C.txt,fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box"};
  const save=()=>{setLocalRider(form);setEditing(false);nt("Gespeichert ✓");};
  if(editing) return <div style={{padding:"16px 20px"}}>
    <button onClick={()=>setEditing(false)} style={{background:"none",border:"none",color:C.mu,cursor:"pointer",fontSize:13,padding:0,marginBottom:14,fontFamily:"inherit"}}>← Zurück</button>
    <div style={{fontSize:18,fontWeight:800,marginBottom:16}}>Profil bearbeiten</div>
    {[{l:"Name",k:"name"},{l:"Telefon",k:"phone"},{l:"Adresse",k:"addr"},{l:"Stadt",k:"city"}].map(f=><div key={f.k} style={{marginBottom:10}}><Lbl>{f.l}</Lbl><input value={form[f.k]||""} onChange={e=>setForm(p=>({...p,[f.k]:e.target.value}))} style={inp}/></div>)}
    <Lbl>Verfügbare Tage</Lbl>
    <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:12}}>
      {TAGE.map(t=>{const cur=verfGet(form,t);return <button key={t} onClick={()=>{const arr=TAGE.map((tt,i)=>(verfGet(form,tt)?"1":"0"));arr[TAGE.indexOf(t)]=cur?"0":"1";setForm(p=>({...p,verf:arr.join("")}));}} style={{background:cur?C.pink:C.bg,border:`1.5px solid ${cur?C.pink:C.b}`,borderRadius:9,padding:"9px 13px",cursor:"pointer",color:cur?"#fff":C.ts,fontWeight:600,fontSize:13,fontFamily:"inherit"}}>{t}</button>;})}
    </div>
    <Lbl>Zeitwunsch</Lbl>
    <select value={form.zeit||"Flexibel"} onChange={e=>setForm(p=>({...p,zeit:e.target.value}))} style={{...inp,marginBottom:12}}>
      {ZEITEN.map(z=><option key={z}>{z}</option>)}
    </select>
    <PBtn onClick={save}>Speichern</PBtn>
  </div>;
  return <div style={{padding:"16px 20px"}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
      <div><div style={{fontSize:22,fontWeight:800}}>Mein Profil</div><div style={{fontSize:12,color:C.mu}}>{rider.email}</div></div>
      <button onClick={onLogout} style={{background:C.bgD,border:`1px solid ${C.b}`,borderRadius:9,padding:"8px 14px",cursor:"pointer",display:"flex",alignItems:"center",gap:6,color:C.ts,fontSize:13,fontFamily:"inherit"}}>← Abmelden</button>
    </div>
    <Card style={{marginBottom:14}}>
      {[["Name",rider.name],["Stadt",rider.city],["Rhythmus",rider.rhythm],["Zeitwunsch",rider.zeit||"Flexibel"],["Entfernung",rider.km+" km ab Bramsche"]].map(([l,v])=>(
        <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"9px 0",borderBottom:`1px solid ${C.bs}`}}><span style={{fontSize:13,color:C.mu}}>{l}</span><span style={{fontSize:13,fontWeight:500}}>{v}</span></div>
      ))}
    </Card>
    <Card style={{marginBottom:14}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
        <Lbl>Verfügbarkeit</Lbl>
        <button onClick={()=>setEditing(true)} style={{background:"none",border:"none",cursor:"pointer",color:C.pink,fontSize:12,fontWeight:600,fontFamily:"inherit"}}>✎ Bearbeiten</button>
      </div>
      <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
        {["Mo","Di","Mi","Do","Fr","Sa","So"].map(t=><span key={t} style={{background:verfGet(rider,t)?C.grl:C.bgD,color:verfGet(rider,t)?C.gr:C.mu,borderRadius:6,padding:"4px 9px",fontSize:11,fontWeight:600}}>{t}</span>)}
      </div>
    </Card>
    <Card style={{marginBottom:14,background:C.pl,borderColor:C.pink+"44"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div><div style={{fontSize:12,color:C.ts}}>{z.inkl?"Pauschalpreis":"Unterricht + Fahrtkosten"}</div></div>
        <div style={{fontSize:24,fontWeight:800,color:C.pink}}>{z.preis} €</div>
      </div>
    </Card>
    <button onClick={()=>setEditing(true)} style={{width:"100%",background:C.bg,border:`1.5px solid ${C.b}`,borderRadius:10,padding:"12px",cursor:"pointer",color:C.pink,fontSize:13,fontWeight:700,marginBottom:10,fontFamily:"inherit"}}>✎ Profil bearbeiten</button>
    <a href={PAYPAL} target="_blank" rel="noreferrer" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#003087",borderRadius:10,padding:"13px",textDecoration:"none",color:"#fff",fontWeight:700,fontSize:14}}>💳 PayPal öffnen</a>
  </div>;
}

function OffeneTouren({routes,riders}){
  const fR=id=>riders.find(r=>r.id===id);
  const open=routes.filter(r=>!r.done&&!r.abgesagt&&r.stops.length<6);
  if(open.length===0) return <Card style={{textAlign:"center",padding:"30px"}}><div style={{fontSize:32,marginBottom:8}}>🐴</div><div style={{color:C.ts,fontWeight:700}}>Aktuell keine offenen Touren</div></Card>;
  return <div style={{width:"100%"}}>
    {open.map(r=>{const datum=new Date(r.date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"});const fehlen=6-r.stops.length;return(
      <Card key={r.id} style={{marginBottom:12}}>
        <div style={{fontWeight:800,fontSize:15,marginBottom:2}}>{r.region}</div>
        <div style={{fontSize:12,color:C.mu,marginBottom:8}}>{datum}</div>
        <div style={{background:C.orl,borderRadius:9,padding:"8px 12px",marginBottom:8,fontSize:12,color:C.or,fontWeight:600}}>Noch {fehlen} Platz{fehlen>1?"e":""} frei</div>
        <div style={{fontSize:13,fontWeight:700,color:C.pink}}>ab {gesamtProReiter(85,r.stops.length+1)} €</div>
      </Card>
    );})}
  </div>;
}

function Registrierung({routeId,routes,riders,onDone}){
  const [f,setF]=useState({name:"",email:"",phone:"",city:"",zeit:"Flexibel"});
  const [sent,setSent]=useState(false);
  const route=routes.find(r=>r.id===routeId);
  const datum=route?new Date(route.date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"long",day:"2-digit",month:"long"}):"";
  const inp={width:"100%",background:"#faf8f6",border:"1.5px solid #e8e0db",borderRadius:9,padding:"11px 13px",color:"#1e1614",fontSize:14,boxSizing:"border-box",outline:"none",fontFamily:"inherit",marginBottom:10};
  const submit=()=>{const msg=encodeURIComponent("🐴 Neue Anmeldung\nName: "+f.name+"\nEmail: "+f.email+"\nTel: "+f.phone+"\nOrt: "+f.city+(route?"\nRoute: "+route.region+" am "+datum:""));window.open("https://wa.me/"+CATHRYN.phone+"?text="+msg,"_blank");setSent(true);};
  if(sent) return <div style={{background:"#faf8f6",minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24,textAlign:"center",maxWidth:420,margin:"0 auto"}}><div style={{fontSize:64,marginBottom:16}}>🐴</div><div style={{fontSize:22,fontWeight:800,marginBottom:8}}>Anfrage gesendet!</div><button onClick={onDone} style={{background:"#c0546e",border:"none",borderRadius:12,padding:"13px 28px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:15,fontFamily:"inherit"}}>Zum Login</button></div>;
  return <div style={{background:"#faf8f6",minHeight:"100vh",padding:"24px 20px",maxWidth:420,margin:"0 auto"}}>
    <div style={{textAlign:"center",marginBottom:20}}><div style={{fontSize:26,fontWeight:800}}>CR <span style={{color:"#c0546e"}}>Tourplan</span></div><div style={{fontSize:11,color:"#9a8880",letterSpacing:2,textTransform:"uppercase"}}>Anmeldung</div></div>
    {route&&<div style={{background:"#fce8ed",borderRadius:12,padding:"12px",marginBottom:16,textAlign:"center"}}><div style={{fontWeight:800,color:"#c0546e"}}>{route.region}</div><div style={{fontSize:13,color:"#5a4a42"}}>{datum}</div></div>}
    {[["name","Name","text"],["email","E-Mail","email"],["phone","Telefon","tel"],["city","Ort","text"]].map(([k,l,t])=><div key={k}><div style={{fontSize:11,color:"#9a8880",fontWeight:600,marginBottom:4,letterSpacing:1,textTransform:"uppercase"}}>{l}</div><input type={t} value={f[k]} onChange={e=>setF(p=>({...p,[k]:e.target.value}))} style={inp} autoCapitalize={k==="email"?"none":"words"}/></div>)}
    <button onClick={submit} disabled={!f.name||!f.email||!f.phone} style={{width:"100%",background:f.name&&f.email&&f.phone?"#c0546e":"#ccc",border:"none",borderRadius:12,padding:"14px",cursor:"pointer",color:"#fff",fontWeight:700,fontSize:15,fontFamily:"inherit"}}>Anmeldung absenden</button>
  </div>;
}

export default function App(){
  const [mode,setMode]   = useState("login");
  const [rUser,setRUser] = useState(null);
  const [sharedRoutes,setSharedRoutes] = useState(INIT_ROUTES);
  const urlParams = typeof window!=="undefined"?new URLSearchParams(window.location.search):null;
  const regRouteId=urlParams?.get("route"), isRegister=urlParams?.get("register")==="1";
  if(isRegister&&regRouteId) return <Registrierung routeId={parseInt(regRouteId)} routes={sharedRoutes} riders={RIDERS} onDone={()=>setMode("login")}/>;
  if(mode==="login") return <Login onI={()=>setMode("instructor")} onR={r=>{setRUser(r);setMode("rider");}} routes={sharedRoutes} riders={RIDERS}/>;
  if(mode==="instructor") return <InstructorApp onSwitch={()=>setMode("login")} onRoutesChange={setSharedRoutes}/>;
  if(mode==="rider") return <RiderApp rider={rUser} routes={sharedRoutes} onLogout={()=>setMode("login")}/>;
  return null;
}
