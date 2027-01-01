/* Baustein „zaehler“ – Seitenaufrufe und Klicks (z. B. „App laden“) der Webseiten mit GoatCounter zählen.
   Auftrag #73 (Mario, 30.11.2026). Kein fremder Code: Zählen ist ein einfacher Abruf von
   https://<code>.goatcounter.com/count?p=… (wie es GoatCounter für Seiten ohne count.js beschreibt).

   Einbinden (die Webseiten erlauben kein Skript im HTML, daher startet der Baustein über data-code von selbst):
     <script src="bausteine/zaehler.js" data-code="imagicosmos" defer></script>
   oder per Programm:  Zaehler.start({ code: "imagicosmos" })
   Ereignis zählen:    Zaehler.ereignis("imagicosmos-app")
   Knöpfe und Links mit data-zaehler="imagiclique-app" zählen beim Klick von selbst; der Download läuft normal weiter.

   Gesendet wird nur: Seite (Pfad ohne ?… und #…), Herkunft (nur Adresse der fremden Seite, ohne ?… und #…),
   Bildschirmgröße. Keine Cookies, nichts im Speicher außer dem Schalter „aus“ (localStorage, nur in diesem Browser).
   Gezählt wird nicht: auf localhost und Datei-Seiten, bei „Do Not Track“ oder „Global Privacy Control“, und wenn
   in diesem Browser mit #zaehler-aus ausgeschaltet (#zaehler-an schaltet wieder ein; kurze Meldung auf der Seite).
   Gesendet wird per navigator.sendBeacon, sonst fetch – beides fällt unter connect-src der Content-Security-Policy.
   Unter Node (Tests) gehen alle Teile mit einem nachgebauten Fenster: Zaehler.erstelle(fenster). */
(function (wurzel) {
  "use strict";
  var VERSION = "1.0.0";
  var SCHALTER = "zaehler-aus";            // Name im localStorage
  var MELDUNG_MS = 4000;

  // Nur Kleinbuchstaben, Ziffern und Bindestrich: der Code wird Teil der Adresse <code>.goatcounter.com
  function codeGueltig(code) { return typeof code === "string" && /^[a-z0-9][a-z0-9-]{0,62}$/.test(code); }

  // Adresse ohne Anfrage (?…) und Sprungmarke (#…); leer, wenn es keine gültige http(s)-Adresse ist
  function ohneZusatz(adresse) {
    var m = /^(https?:\/\/[^\/?#]+)([^?#]*)/i.exec(String(adresse || ""));
    return m ? m[1] + (m[2] || "/") : "";
  }
  function hostVon(adresse) {
    var m = /^https?:\/\/([^\/?#:]+)/i.exec(String(adresse || ""));
    return m ? m[1].toLowerCase() : "";
  }

  // Die Abrufadresse. angaben: { code, pfad, herkunft, bildschirm, ereignis (true/false) }
  function adresse(angaben) {
    if (!codeGueltig(angaben.code)) throw new Error("zaehler: ungültiger Code „" + angaben.code + "“");
    var teile = ["p=" + encodeURIComponent(angaben.pfad || "/")];
    if (angaben.ereignis) teile.push("e=true");
    if (angaben.herkunft) teile.push("r=" + encodeURIComponent(angaben.herkunft));
    if (angaben.bildschirm) teile.push("s=" + encodeURIComponent(angaben.bildschirm));
    teile.push("rnd=" + Math.random().toString(36).slice(2, 8));   // gegen Zwischenspeicher, wie bei GoatCounter
    return "https://" + angaben.code + ".goatcounter.com/count?" + teile.join("&");
  }

  // Herkunft nur, wenn sie von einer anderen Seite kommt; sonst leer
  function herkunftFuer(referrer, eigenerHost) {
    var h = hostVon(referrer);
    if (!h || h === String(eigenerHost || "").toLowerCase()) return "";
    return ohneZusatz(referrer);
  }

  function istLokal(ort) {
    var host = String(ort.hostname || "").toLowerCase();
    if (!/^https?:$/.test(ort.protocol || "")) return true;
    return host === "" || host === "localhost" || /\.localhost$/.test(host) || /^127\./.test(host) ||
      host === "[::1]" || host === "::1" || host === "0.0.0.0";
  }

  function nichtVerfolgen(fenster) {
    var n = fenster.navigator || {};
    var dnt = n.doNotTrack || fenster.doNotTrack || n.msDoNotTrack;
    return dnt === "1" || dnt === "yes" || n.globalPrivacyControl === true;
  }

  // Befehl aus der Sprungmarke: "aus", "an" oder null
  function hashBefehl(hash) {
    var h = String(hash || "").replace(/^#/, "").toLowerCase();
    return h === "zaehler-aus" ? "aus" : h === "zaehler-an" ? "an" : null;
  }

  function erstelle(fenster) {
    var code = null, klickDran = false, meldungZeit = null;

    function speicher() { try { return fenster.localStorage || null; } catch (e) { return null; } }
    function istAus() { var s = speicher(); try { return !!(s && s.getItem(SCHALTER) === "1"); } catch (e) { return false; } }
    // Gibt zurück, ob der Schalter jetzt wirklich so steht (false, wenn der Browser nichts speichern lässt)
    function setzeAus(aus) {
      var s = speicher();
      try { if (s) { if (aus) s.setItem(SCHALTER, "1"); else s.removeItem(SCHALTER); } } catch (e) { /* privater Modus */ }
      return istAus() === !!aus;
    }
    // Warum nicht gezählt wird (Text) oder null, wenn gezählt werden darf
    function grundGegen() {
      if (!code) return "nicht gestartet";
      if (istLokal(fenster.location || {})) return "lokal";
      if (nichtVerfolgen(fenster)) return "Do Not Track";
      if (istAus()) return "in diesem Browser ausgeschaltet";
      return null;
    }

    function senden(url) {
      var n = fenster.navigator || {};
      try { if (typeof n.sendBeacon === "function" && n.sendBeacon(url)) return true; } catch (e) { /* weiter mit fetch */ }
      if (typeof fenster.fetch === "function") {
        try {
          var p = fenster.fetch(url, { method: "POST", mode: "no-cors", keepalive: true, credentials: "omit", cache: "no-store" });
          if (p && typeof p.catch === "function") p.catch(function () {});
          return true;
        } catch (e) { return false; }
      }
      return false;
    }

    function bildschirm() {
      var s = fenster.screen;
      if (!s || !s.width) return "";
      return s.width + "," + s.height + "," + (fenster.devicePixelRatio || 1);
    }

    function zaehlen(pfad, ereignis) {
      if (grundGegen()) return false;
      var ort = fenster.location || {};
      return senden(adresse({
        code: code, pfad: pfad, ereignis: ereignis, bildschirm: bildschirm(),
        herkunft: herkunftFuer((fenster.document || {}).referrer, ort.hostname),
      }));
    }

    function meldung(text) {
      var d = fenster.document;
      if (!d || !d.createElement || !d.body) return;
      var alt = d.getElementById && d.getElementById("zaehler-meldung");
      if (alt && alt.parentNode) alt.parentNode.removeChild(alt);
      var el = d.createElement("div");
      el.id = "zaehler-meldung";
      el.setAttribute("role", "status");
      el.textContent = text;
      var st = el.style;
      if (st) {
        st.position = "fixed"; st.left = "50%"; st.bottom = "24px"; st.transform = "translateX(-50%)"; st.zIndex = "2147483647";
        st.padding = "10px 16px"; st.borderRadius = "10px"; st.background = "#1f2430"; st.color = "#fff";
        st.font = "15px/1.4 system-ui, sans-serif"; st.boxShadow = "0 4px 16px rgba(0,0,0,.25)"; st.width = "max-content"; st.maxWidth = "calc(100vw - 32px)"; st.boxSizing = "border-box"; st.textAlign = "center";
      }
      d.body.appendChild(el);
      if (meldungZeit) fenster.clearTimeout(meldungZeit);
      meldungZeit = fenster.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, MELDUNG_MS);
    }

    // #zaehler-aus / #zaehler-an auswerten, Meldung zeigen und die Sprungmarke aus der Adresse nehmen
    function hashPruefen() {
      var ort = fenster.location || {};
      var befehl = hashBefehl(ort.hash);
      if (!befehl) return null;
      var geklappt = setzeAus(befehl === "aus");
      meldung(!geklappt ? "Ausschalten ging nicht: Dieser Browser lässt die Seite nichts speichern."
        : befehl === "aus" ? "Zählen ist in diesem Browser ausgeschaltet. Wieder an: #zaehler-an"
        : "Zählen ist in diesem Browser wieder eingeschaltet.");
      var h = fenster.history;
      if (h && typeof h.replaceState === "function") {
        try { h.replaceState(h.state, "", String(ort.pathname || "") + String(ort.search || "")); } catch (e) { /* egal */ }
      }
      return befehl;
    }

    // Klicks auf Elemente mit data-zaehler="…" (auch auf etwas darin)
    function beimKlick(ev) {
      var el = ev && ev.target;
      while (el && el.nodeType !== 1) el = el.parentNode;
      var ziel = el && typeof el.closest === "function" ? el.closest("[data-zaehler]") : null;
      if (!ziel) return;
      var name = ziel.getAttribute("data-zaehler");
      if (name) ereignis(name);
    }

    function start(angaben) {
      angaben = angaben || {};
      if (!codeGueltig(angaben.code)) throw new Error("zaehler: ungültiger Code „" + angaben.code + "“");
      var ersterStart = !code;
      code = angaben.code;
      hashPruefen();
      if (ersterStart) {
        if (typeof fenster.addEventListener === "function") fenster.addEventListener("hashchange", hashPruefen);
        var d = fenster.document;
        if (!klickDran && d && typeof d.addEventListener === "function") { d.addEventListener("click", beimKlick, true); klickDran = true; }
      }
      if (angaben.seite === false) return false;   // nur Ereignisse, kein Seitenaufruf
      return zaehlen(angaben.pfad || (fenster.location || {}).pathname || "/", false);
    }

    function ereignis(name) {
      name = String(name || "").trim();
      if (!name) return false;
      return zaehlen(name, true);
    }

    return {
      VERSION: VERSION,
      start: start,
      ereignis: ereignis,
      istAus: istAus,
      aus: function () { return setzeAus(true); },
      an: function () { return setzeAus(false); },
      grund: grundGegen,
      hashPruefen: hashPruefen,
    };
  }

  var Zaehler = { VERSION: VERSION, adresse: adresse, codeGueltig: codeGueltig, herkunftFuer: herkunftFuer,
    ohneZusatz: ohneZusatz, istLokal: istLokal, nichtVerfolgen: nichtVerfolgen, hashBefehl: hashBefehl, erstelle: erstelle };

  if (typeof module !== "undefined" && module.exports) { module.exports = Zaehler; return; }

  // Im Browser: ein Zähler für die Seite, Start über data-code am <script>
  var seite = erstelle(wurzel);
  for (var k in seite) if (k !== "VERSION") Zaehler[k] = seite[k];
  Zaehler.erstelle = erstelle;
  wurzel.Zaehler = Zaehler;
  var skript = wurzel.document && wurzel.document.currentScript;
  var startCode = skript && skript.getAttribute("data-code");
  if (startCode) {
    var los = function () { try { seite.start({ code: startCode }); } catch (e) { if (wurzel.console) wurzel.console.warn(e.message); } };
    if (wurzel.document.readyState === "loading") wurzel.document.addEventListener("DOMContentLoaded", los); else los();
  }
})(typeof window !== "undefined" ? window : this);
