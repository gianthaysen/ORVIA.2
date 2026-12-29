/* ORVIA · Ein Wind für die ganze Welt (v8-542)
   Schnee am Berg, Schneefahne am Grat, Wellen auf dem See und Flocken vor der Terrasse lesen hier dieselbe Richtung, Stärke und Böe.
   Alles hängt nur an der laufenden Uhr. Deshalb geht die Bewegung beim Wechsel der Bühne ohne Sprung weiter.
   Der Wind ist Gestaltung, keine Wettermessung. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var A=[[.30,.41,0],[.22,1.13,1.7],[.10,2.9,.6]];
  function grund(d){d=d||new Date();var n=Math.floor((d.getTime()-d.getTimezoneOffset()*6e4)/864e5),q=Math.sin(n*78.233)*43758.5453;return .45+.45*(q-Math.floor(q));}   /* je Tag etwas anders */
  function stark(t,s){return s*A.reduce(function(a,w){return a+w[0]*Math.sin(w[1]*t+w[2]);},1);}
  function weg(t,s){return s*(t-A.reduce(function(a,w){return a+w[0]/w[1]*Math.cos(w[1]*t+w[2]);},0));}      /* zurückgelegte Strecke, Stammfunktion von stark */
  var s0=grund(),jetzt=function(){return performance.now()/1000;};
  root.ORVIA.wind={richtung:1,grund:grund,rechne:stark,strecke:weg,get stark(){return stark(jetzt(),s0);},get weg(){return weg(jetzt(),s0);}};
})(typeof window!=='undefined'?window:globalThis);
