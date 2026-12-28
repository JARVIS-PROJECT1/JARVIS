/* JARVIS Desktop Companion bridge. */
(() => {
  const BASE="http://127.0.0.1:8765", KEY="jarvisDesktopToken";
  let connected=false;
  const token=()=>sessionStorage.getItem(KEY)||"";
  async function post(path,body,auth=false){
    const headers={"Content-Type":"application/json"};
    if(auth) headers.Authorization="Bearer "+token();
    const r=await fetch(BASE+path,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(65000)});
    const d=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(d.error||"Desktop companion request failed.");
    return d;
  }
  async function pair(){
    const code=prompt("Enter the 6-digit code shown in the JARVIS Desktop Companion window:");
    if(!code)return;
    try{const d=await post("/pair",{code:code.trim()});sessionStorage.setItem(KEY,d.token);connected=true;addMessage("Desktop link connected. Windows will ask you to approve every action.","bot");setState("DESKTOP LINK CONNECTED");update();}
    catch(e){addMessage("Desktop link: "+e.message,"bot");}
  }
  function update(){const b=document.getElementById("desktop-link-button");if(b){b.textContent=connected?"PC LINK: ON":"PC LINK";b.title=connected?"Disconnect desktop companion":"Connect desktop companion";b.setAttribute("aria-pressed",String(connected));}}
  async function execute(action,args={}){
    if(!token())return "Desktop control is not connected. Start the JARVIS Desktop Companion, click PC LINK, and enter its pairing code.";
    try{return (await post("/execute",{action,args},true)).message;}
    catch(e){if(/Pair JARVIS/.test(e.message)){sessionStorage.removeItem(KEY);connected=false;update();}return e.message;}
  }
  function parse(raw){
    const s=raw.toLowerCase().replace(/[’']/g,"").replace(/\s+/g," ").trim();
    let m=s.match(/^(?:jarvis[, ]+)?(?:open|launch|start) (notepad|calculator|calc|paint|file explorer|explorer|command prompt|task manager|chrome|google chrome|edge|microsoft edge|whatsapp)$/);
    if(m){const a={calc:"calculator","file explorer":"explorer","google chrome":"chrome","microsoft edge":"edge"};return {action:"launch_app",args:{name:a[m[1]]||m[1]}};}
    if(/^(?:jarvis[, ]+)?(?:turn|volume) up$|^(?:jarvis[, ]+)?increase volume$/.test(s))return {action:"volume_up"};
    if(/^(?:jarvis[, ]+)?(?:turn|volume) down$|^(?:jarvis[, ]+)?decrease volume$/.test(s))return {action:"volume_down"};
    if(/^(?:jarvis[, ]+)?(?:mute|toggle mute)$/.test(s))return {action:"volume_mute"};
    return null;
  }
  window.JarvisDesktopControl={async handle(raw){const p=parse(raw);return p?execute(p.action,p.args||{}):null;}};
  window.addEventListener("DOMContentLoaded",()=>{
    const form=document.getElementById("chat-form");if(!form||document.getElementById("desktop-link-button"))return;
    const b=document.createElement("button");b.type="button";b.id="desktop-link-button";b.className="hand-control-icon";b.textContent="PC";b.title="Connect desktop companion";b.setAttribute("aria-label","Connect desktop companion");b.style.cssText="font-size:.72rem;font-weight:800;letter-spacing:.06em;width:54px";
    b.addEventListener("click",async()=>{
      if(token()){sessionStorage.removeItem(KEY);connected=false;update();addMessage("Desktop link disconnected.","bot");return;}
      try{const r=await fetch(BASE+"/health",{signal:AbortSignal.timeout(1800)});if(!r.ok)throw Error();await pair();}
      catch(_){addMessage("Start desktop-companion/jarvis_desktop.py on your Windows laptop first, then click PC LINK.","bot");}
    });
    form.insertBefore(b,document.getElementById("message-input"));update();
  });
})();