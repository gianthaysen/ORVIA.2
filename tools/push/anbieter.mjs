// ORVIA · Push vom Server (Entwurf, nicht ausgeliefert, nicht aktiv)
// Schnittstelle für einen späteren Dienst mit bezahltem Apple-Entwicklerkonto. Der Schlüssel liegt nur auf dem Server.
// Ohne Schlüssel läuft ausschließlich der Testanbieter. Er stellt nichts zu und meldet das auch so.
import {createHash,createPrivateKey,sign} from 'node:crypto'
export const ARTEN=new Set(['plan','einheit','medaillen','garmin','konto','leistung','zentrale'])
const HOST={entwicklung:'api.sandbox.push.apple.com',produktion:'api.push.apple.com'}
/** Fachliche Kennung: gleiches Ereignis im gleichen Konto ergibt immer dieselbe Kennung */
export const kennung=(konto,typ,ref,fassung='')=>createHash('sha256').update([konto,typ,ref,fassung].join('\u0001')).digest('hex').slice(0,40)
/** Nur das Nötigste. Name, Werte, Strecke und Beschwerden lädt die App nach der Anmeldung selbst. */
export function nachricht({konto,typ,ref,fassung,ziel,ablauf=6*3600},jetzt=Date.now()){
  if(!konto||!ref)throw Error('Konto und Bezug fehlen');if(!ziel||!ARTEN.has(ziel.art))throw Error('Ziel unbekannt')
  const z={art:ziel.art};if(/^\d{4}-\d\d-\d\d$/.test(ziel.datum||''))z.datum=ziel.datum;for(const k of ['einheit','aktivitaet'])if(typeof ziel[k]==='string'&&/^[\w:.\-]{1,120}$/.test(ziel[k]))z[k]=ziel[k]
  const id=kennung(konto,typ,ref,fassung),koerper={aps:{alert:{title:'ORVIA',body:'Du hast eine neue Mitteilung.'},'thread-id':'orvia.'+typ,'interruption-level':'active','mutable-content':1},v:1,id,ziel:z}
  if(Buffer.byteLength(JSON.stringify(koerper))>4096)throw Error('Nachricht zu groß');return {id,koerper,kopf:{'apns-push-type':'alert','apns-priority':'5','apns-expiration':String(Math.floor(jetzt/1000)+ablauf),'apns-collapse-id':id}}}
/** Geräteverzeichnis je Konto. Beim Abmelden und bei Kontowechsel verliert das alte Konto das Gerät. */
export class Geraete{
  #g=new Map();melde(konto,token,umgebung){if(!konto)throw Error('nicht angemeldet');if(!/^[0-9a-f]{64,200}$/.test(token))throw Error('Token ungültig');if(!HOST[umgebung])throw Error('Umgebung unbekannt');this.#g.set(token,{konto,umgebung})}
  entferne(token){this.#g.delete(token)}abmelden(konto,token){if(this.#g.get(token)?.konto===konto)this.#g.delete(token)}
  von(konto,umgebung){return [...this.#g].filter(([,g])=>g.konto===konto&&g.umgebung===umgebung).map(([t])=>t)}}
/** Testanbieter: nimmt Antworten vor, stellt nichts zu */
export class Testanbieter{simuliert=true;gesendet=[];constructor(antwort=()=>({status:200})){this.antwort=antwort}async sende(token,n,umgebung){this.gesendet.push({token,id:n.id,umgebung,koerper:n.koerper});return this.antwort(token,n,this.gesendet.length)}}
/** Apples HTTP/2-Dienst. Nur auf dem Server, nur mit Schlüssel aus der Umgebung. */
export class Apple{
  simuliert=false;#jwt=null;#seit=0;constructor({schluessel,schluesselId,teamId,paket}){if(!schluessel||!schluesselId||!teamId||!paket)throw Error('APNs ist nicht eingerichtet');this.k=createPrivateKey(schluessel);Object.assign(this,{schluesselId,teamId,paket})}
  jwt(jetzt=Date.now()){if(this.#jwt&&jetzt-this.#seit<30*6e4)return this.#jwt;const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),t=b({alg:'ES256',kid:this.schluesselId})+'.'+b({iss:this.teamId,iat:Math.floor(jetzt/1000)});this.#seit=jetzt;return this.#jwt=t+'.'+sign('sha256',Buffer.from(t),{key:this.k,dsaEncoding:'ieee-p1363'}).toString('base64url')}
  async sende(token,n,umgebung){const {connect}=await import('node:http2');return new Promise((ok,nein)=>{const c=connect('https://'+HOST[umgebung]);c.on('error',nein);const r=c.request({':method':'POST',':path':'/3/device/'+token,authorization:'bearer '+this.jwt(),'apns-topic':this.paket,...n.kopf});let s=0,d='';r.on('response',h=>s=h[':status']);r.setEncoding('utf8');r.on('data',x=>d+=x);r.on('end',()=>{c.close();let grund='';try{grund=JSON.parse(d).reason}catch{}ok({status:s,grund})});r.on('error',nein);r.end(JSON.stringify(n.koerper))})}}
/** Versand: einmal je Ereignis und Gerät, begrenzte Wiederholung, ungültige Geräte werden ausgemustert.
    lokal(konto,id): true, wenn das Gerät diese Mitteilung schon selbst geplant hat. */
export class Versand{
  #fertig=new Set();constructor({geraete,anbieter,umgebung,warte=ms=>new Promise(r=>setTimeout(r,ms)),lokal=()=>false,versuche=3}){Object.assign(this,{geraete,anbieter,umgebung,warte,lokal,versuche})}
  async ereignis(e){const n=nachricht(e),aus={id:n.id,angenommen:0,verworfen:0,ausgemustert:0,fehler:0,simuliert:this.anbieter.simuliert};if(this.lokal(e.konto,n.id)){aus.verworfen++;return aus}
    for(const t of this.geraete.von(e.konto,this.umgebung)){const k=t+n.id;if(this.#fertig.has(k)){aus.verworfen++;continue}let gut=false
      for(let i=0;i<this.versuche&&!gut;i++){let r;try{r=await this.anbieter.sende(t,n,this.umgebung)}catch{r={status:0}}
        if(r.status===200){gut=true;this.#fertig.add(k);aus.angenommen++;break}
        if(r.status===410||r.grund==='BadDeviceToken'||r.grund==='Unregistered'){this.geraete.entferne(t);aus.ausgemustert++;gut=true;break}
        if(r.status>=400&&r.status<500&&r.status!==429)break;if(i<this.versuche-1)await this.warte(500*2**i)}
      if(!gut)aus.fehler++}
    return aus}}                                                        // „angenommen“ heißt: vom Dienst angenommen. Ob iOS sie zeigt, weiß der Server nicht.
