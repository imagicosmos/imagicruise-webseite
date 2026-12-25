/* Seite „So geht’s“: Ein Video wird erst nach dem Klick geladen (von YouTube, erweiterter Datenschutzmodus) und beim Schließen wieder entfernt.
   Ohne JavaScript öffnet der Link das Video auf YouTube. data-datei (nur im Entwurf): Video aus einer Datei statt von YouTube. */
(function () {
  "use strict";
  var fenster = document.getElementById("film"), flaeche = document.getElementById("film-flaeche");
  if (!fenster || typeof fenster.showModal !== "function") return;
  document.querySelectorAll("a.video-bild").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      var datei = a.getAttribute("data-datei"), f = document.createElement(datei ? "video" : "iframe");
      if (datei) { f.controls = true; f.autoplay = true; f.playsInline = true; f.src = datei; }
      else {
        f.allow = "autoplay; fullscreen; picture-in-picture"; f.allowFullscreen = true;
        f.referrerPolicy = "strict-origin-when-cross-origin";   // YouTube spielt ohne Herkunftsangabe nicht ab (Fehler 153)
        f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(a.getAttribute("data-youtube")) + "?autoplay=1&rel=0&playsinline=1&hl=de";
      }
      f.title = a.getAttribute("data-titel");
      fenster.classList.toggle("quer", a.hasAttribute("data-quer"));
      flaeche.replaceChildren(f);
      fenster.showModal();
    });
  });
  document.getElementById("film-zu").addEventListener("click", function () { fenster.close(); });
  fenster.addEventListener("click", function (e) { if (e.target === fenster) fenster.close(); });
  fenster.addEventListener("close", function () { flaeche.replaceChildren(); });   // damit läuft und lädt nichts weiter
})();
