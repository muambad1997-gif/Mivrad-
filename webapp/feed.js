(function(){
var token="";
var origFetch=window.fetch;
window.fetch=function(url,opts){
  try{
    var h=opts&&opts.headers;
    if(h){
      var a=h.Authorization||h.authorization;
      if(a)token=a.replace("Bearer ","");
    }
  }catch(e){}
  return origFetch.apply(this,arguments);
};
function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function api(path,opts){
  opts=opts||{};
  opts.headers={"Content-Type":"application/json","Authorization":"Bearer "+token};
  return origFetch("/api"+path,opts).then(function(r){return r.json();});
}
var btn=document.createElement("button");
btn.textContent="💬 Fil";
btn.style.cssText="position:fixed;right:16px;bottom:86px;z-index:99999;background:#1a7f4b;color:#fff;border:none;border-radius:24px;padding:12px 20px;font-size:16px;font-weight:bold;box-shadow:0 4px 14px rgba(0,0,0,.35);display:none";
document.body.appendChild(btn);
var panel=document.createElement("div");
panel.style.cssText="position:fixed;inset:0;z-index:100000;background:#f4f6f5;display:none;overflow-y:auto;padding:16px;font-family:sans-serif";
document.body.appendChild(panel);
setInterval(function(){btn.style.display=token?"block":"none";},1000);
function load(){
  panel.innerHTML="<button id='fclose' style='float:right;font-size:20px;border:none;background:none'>✕</button><h2>Fil du département</h2><textarea id='ftext' placeholder='Écris quelque chose...' style='width:100%;height:80px;border-radius:10px;padding:10px;box-sizing:border-box'></textarea><button id='fsend' style='background:#1a7f4b;color:#fff;border:none;border-radius:10px;padding:10px 22px;margin:10px 0;font-weight:bold'>Publier</button><div id='flist'>Chargement...</div>";
  document.getElementById("fclose").onclick=function(){panel.style.display="none";};
  document.getElementById("fsend").onclick=function(){
    var t=document.getElementById("ftext").value.trim();
    if(!t)return;
    api("/posts",{method:"POST",body:JSON.stringify({text:t})}).then(load);
  };
  api("/posts").then(function(rows){
    var list=document.getElementById("flist");
    if(!Array.isArray(rows)||!rows.length){list.innerHTML="<p>Aucune publication pour le moment. Sois le premier !</p>";return;}
    list.innerHTML=rows.map(function(p){
      var name=p.author_name||p.author||p.name||"Membre";
      var text=p.text||p.body||p.content||"";
      var date=p.created_at?new Date(p.created_at).toLocaleString("fr-FR"):"";
      return "<div style='background:#fff;border-radius:12px;padding:14px;margin-bottom:12px'><b>"+esc(name)+"</b> <span style='color:#888;font-size:12px'>"+esc(date)+"</span><p style='white-space:pre-wrap'>"+esc(text)+"</p></div>";
    }).join("");
  }).catch(function(){document.getElementById("flist").innerHTML="Erreur de chargement.";});
}
btn.onclick=function(){panel.style.display="block";load();};
})();
