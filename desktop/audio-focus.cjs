'use strict';
// Audio focus belongs to a single WebContents, not a cookie partition.
// The immediate WebContents mute is the safety net for protected players/frames
// which cannot be paused through the standard HTMLMediaElement interface.
const PAUSE_SCRIPT = `(() => { let n = 0; for (const media of document.querySelectorAll('audio, video')) { try { if (!media.paused) { media.pause(); n++; } } catch {} } try { if (document.pictureInPictureElement) document.exitPictureInPicture().catch(()=>{}); } catch {} try { if (document.fullscreenElement) document.exitFullscreen().catch(()=>{}); } catch {} return n; })()`;
const alive=wc=>wc&&!wc.isDestroyed();
function silence(wc){
  if(!alive(wc))return;
  wc.setAudioMuted(true);
  try { Promise.resolve(wc.executeJavaScriptInIsolatedWorld(1001,[{code:PAUSE_SCRIPT}])).catch(()=>{}); } catch {}
}
function applyAudioFocus(views,active,{pauseInactive=false}={}){
  // First mute everyone else, then unmute the active view. No auto-play/resume.
  for(const [id,v] of views){const wc=v.webContents;if(id!==active&&alive(wc)){if(pauseInactive)silence(wc);else wc.setAudioMuted(true);}}
  const wc=views.get(active)?.webContents;if(alive(wc))wc.setAudioMuted(false);
}
function bindAudioFocus(wc,id,isActive){
  wc.setAudioMuted(!isActive(id));
  const guard=()=>{if(!isActive(id))silence(wc);};
  wc.on('media-started-playing',guard);
  wc.on('did-finish-load',guard);
}
module.exports={PAUSE_SCRIPT,silence,applyAudioFocus,bindAudioFocus};
