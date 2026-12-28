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
    const s=raw.toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9.+ -]/g," ").replace(/\\s+/g," ").trim();
    const m=s.match(/^(?:hey )?(?:jarvis[, ]+)?(?:please )?(?:open|launch|start|run) (?:my )?(?:the )?(.+?)(?: in (?:my )?(?:chrome |edge )?browser)?$/);
    if(m){
      let target=m[1].replace(/\\s+(?:app|application|program|desktop app|website|site)$/,"").trim();
      const aliases={
        "calc":"calculator","windows calculator":"calculator","ms paint":"paint",
        "file explorer":"explorer","windows explorer":"explorer","files":"explorer",
        "cmd":"command prompt","terminal":"command prompt","windows terminal":"command prompt",
        "task manager app":"task manager","snip":"snipping tool","screenshot tool":"snipping tool",
        "ms word":"word","microsoft word":"word","word app":"word",
        "ms excel":"excel","microsoft excel":"excel",
        "ms powerpoint":"powerpoint","microsoft powerpoint":"powerpoint","ppt":"powerpoint",
        "mail":"outlook","microsoft outlook":"outlook",
        "vs code":"vscode","visual studio code":"vscode","code":"vscode",
        "teams":"teams","microsoft teams":"teams",
        "google chrome":"chrome","chrome browser":"chrome",
        "microsoft edge":"edge","edge browser":"edge",
        "whatsapp desktop":"whatsapp","whatsapp":"whatsapp",
        "spotify app":"spotify","discord app":"discord",
        "camera app":"camera","photos app":"photos"
      };
      target=aliases[target]||target;
      const allowed=["notepad","calculator","paint","explorer","command prompt","task manager","snipping tool","powershell","word","excel","powerpoint","outlook","vscode","notepad++","vlc","spotify","discord","zoom","obs","roblox","edge","whatsapp","teams","settings","camera","photos","chrome"];
      if(allowed.includes(target))return {action:"launch_app",args:{name:target}};
    }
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