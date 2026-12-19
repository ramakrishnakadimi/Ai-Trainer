'use strict';
const $ = id => document.getElementById(id);
const video = $('video'), canvas = $('pose'), ctx = canvas.getContext('2d');
const chart = $('chart').getContext('2d');
const modes = {
  5: ['Squats · Outdoor', 23, 160, 173],
  4: ['Squats · Slow tempo', 24, 150, 170],
  squat: ['Squats', 24, 130, 165],
  curl: ['Arm curls', 12, 70, 150]
};
let live = false, mode, config=modes[5], records = [], fps, generation = 0;
let counter, stream, detector, loading, lastFrame = -1, index = -1, opening = false;
function fresh() { return {reps:0, phase:'Ready'}; }
function measure(points) {
  const [,joint,low,high] = config;
  const [a,b,c] = [joint,joint+2,joint+4].map(i=>points[i]);
  if (!a || !b || !c || !Math.hypot(a[0]-b[0],a[1]-b[1]) || !Math.hypot(c[0]-b[0],c[1]-b[1])) {
    counter.phase = 'Ready';
    return {points, reps:counter.reps, phase:'Tracking paused', angle:null, bend:0};
  }
  const direction = p => Math.atan2(p[1]-b[1], p[0]-b[0]);
  const angle = Math.acos(Math.cos(direction(a)-direction(c))) * 180 / Math.PI;
  let completed = false;
  if (angle >= high) {
    if (counter.phase === 'Return') { counter.reps++; completed = true; }
    counter.phase = 'Bend';
  } else if (angle <= low && counter.phase === 'Bend') counter.phase = 'Return';
  const bend = Math.round(100*Math.max(0,Math.min(1,(high-angle)/(high-low))));
  return {points, ...counter, angle, bend, completed};
}
function skeleton(points) {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if ($('overlay').ariaPressed !== 'true') return;
  const joint=config[1], size=Math.max(canvas.width,canvas.height)/640;
  ctx.lineCap='round';
  ctx.shadowColor='#001614'; ctx.shadowBlur=3*size;
  for(const [a,b] of [[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[24,26],[26,28]]) {
    if (!points[a] || !points[b]) continue;
    const selected=(a===joint || a===joint+2) && b===a+2;
    ctx.strokeStyle=selected?'#baff59':'#75f9ee';
    ctx.lineWidth=(selected?4:2)*size;
    ctx.beginPath(); ctx.moveTo(...points[a]); ctx.lineTo(...points[b]); ctx.stroke();
  }
  for(const key of Object.keys(points)) {
    ctx.beginPath(); ctx.arc(...points[key],3*size,0,Math.PI*2);
    ctx.fillStyle=Number(key)===joint+2?'#baff59':'white'; ctx.fill();
  }
}
function graph() {
  chart.clearRect(0,0,700,144);
  const x = i => 12 + 676*i/Math.max(1,records.length-1);
  const y = angle => 13+118*(180-angle)/(mode==='curl'?150:90);
  chart.lineWidth=2;
  for (const threshold of config.slice(2)) {
    chart.strokeStyle='#cadbd3'; chart.beginPath();
    chart.moveTo(0,y(threshold)); chart.lineTo(700,y(threshold)); chart.stroke();
  }
  let prev;
  records.forEach((r,i)=>{
    if(r.angle!==null && prev && prev.angle!==null) {
      chart.strokeStyle=i<=index?'#04765a':'#adc7bc';chart.lineWidth=4;
      chart.beginPath();chart.moveTo(x(i-1),y(prev.angle));chart.lineTo(x(i),y(r.angle));chart.stroke();
    }
    if (r.completed && i<=index) {
      chart.fillStyle='#122d27';chart.beginPath();chart.arc(x(i),y(r.angle),7,0,2*Math.PI);chart.fill();
    }
    prev=r;
  });
  if(index>=0)chart.fillRect(x(index)-1,0,2,144);
}
function paint(i) {
  index=i;
  const r=records[i];
  $('count').textContent=String(r?.reps??0).padStart(2,'0');
  $('angle').textContent=r?.angle!=null?Math.round(r.angle)+'°':'—';
  $('bend').value=r?.bend||0;
  $('percent').textContent=$('bend').value+'% bend';
  $('phase').textContent=r?.phase||'Ready';
  skeleton(r?.points||{});graph();
}
const clock=t=>'0:'+String(Math.floor(t||0)).padStart(2,'0');
function sync() {
  if(live || !records.length) return;
  const i=Math.min(records.length-1,Math.floor(video.currentTime*fps));
  if(i!==index)paint(i);
  $('seek').value=1000*video.currentTime/video.duration||0;
  $('time').textContent=clock(video.currentTime);
  $('end').textContent=clock(video.duration);
}
function message(text='') { $('prompt').textContent=text; $('prompt').hidden=!text; }
function closeInput(){
  generation++;
  if(video.src.startsWith('blob:')) URL.revokeObjectURL(video.src);
  $('badge').textContent=live?'CAMERA OFF':'SAMPLE';
  stream?.getTracks().forEach(t=>t.stop());
  stream=null; opening=false;
  video.pause();video.srcObject=null;video.removeAttribute('src');video.load();
  records=[];counter=fresh();paint(-1);lastFrame=-1;
  $('camera').disabled=false;$('camera').textContent='Start camera';
  $('big').hidden=true;
}
async function switchMode(key) {
  closeInput();
  const token=generation;
  mode=key;config=modes[key];
  document.body.classList.toggle('portrait',key==='4');
  $('badge').textContent=live?'CAMERA OFF':'SAMPLE';
  $('side').textContent=(config[1]===23?'Left ':'Right ')+(key==='curl'?'elbow':'knee');
  $('joint').textContent=key==='curl'?'Elbow angle':'Knee angle';
  $('threshold').textContent='Extended ≥ '+config[3]+'° · Bent ≤ '+config[2]+'°. These settings are specific to the selected movement and viewing angle.';
  $('hint').textContent=live?'Stand side-on with your right '+(key==='curl'?'shoulder, elbow and wrist':'hip, knee and ankle')+' visible. The model downloads on first use. Video stays on your device.':'Play the sample or drag the timeline. The highlighted leg drives the count. Each dot marks a completed rep.';
  if(live){ message('Start the camera when you’re ready.');return; }
  message('Loading sample…');
  try{
    const data=window.samples?.[key]||await fetch('web/'+key+'.json').then(r=>r.json());
    if(token!==generation)return;
    canvas.width=data.width;canvas.height=data.height;fps=data.fps;
    records=data.frames.map(measure);
    const movie=window.movies?.[key]||await fetch('videos/'+key+'g.mp4').then(r=>{
      if(!r.ok)throw new Error('Missing sample');
      return r.blob();
    });
    if(token!==generation)return;
    video.src=typeof movie==='string'?movie:URL.createObjectURL(movie);
    video.playbackRate=Number($('speed').value);
    paint(0);
  }catch{if(token===generation)message('Sample unavailable. Reload the page to retry.');}
}
function tabs(camera) {
  live=camera;
  $('demo').ariaPressed=String(!live);$('live').ariaPressed=String(live);
  $('camera').hidden=!live;$('playback').hidden=live;
  $('exercise').replaceChildren(...(live?['squat','curl']:['5','4']).map(k=>new Option(modes[k][0],k)));
  switchMode($('exercise').value);
}
$('exercise').onchange=e=>switchMode(e.target.value);
$('demo').onclick=()=>tabs(false);$('live').onclick=()=>tabs(true);
$('overlay').onclick=e=>{const b=e.currentTarget;b.ariaPressed=String(b.ariaPressed!=='true');paint(index);};
$('reset').onclick=()=>{
  if(live){records=[];counter=fresh();paint(-1);}
  else {video.pause();video.currentTime=0;sync();}
};
$('speed').onchange=e=>video.playbackRate=Number(e.target.value);
$('seek').oninput=e=>{if(Number.isFinite(video.duration))video.currentTime=e.target.value*video.duration/1000;sync();};
function toggle(){
  if(live||!records.length)return;
  if(video.paused)video.play().catch(()=>{if(!live)message('Unable to play. Try a browser with MP4 support.');});
  else video.pause();
}
$('big').onclick=$('play').onclick=video.onclick=toggle;
video.onloadeddata=()=>{if(!live){message();sync();$('big').hidden=!video.paused;}};
video.onerror=()=>{if(!live && video.hasAttribute('src'))message('Could not load MP4. Check the connection and reload.');};
video.onplay=()=>{$('play').textContent='Ⅱ';$('big').hidden=true;};
video.onpause=()=>{$('play').textContent='▶︎';$('big').hidden=live||!records.length||video.currentTime>0;};
video.onended=()=>{if(!live){sync();$('play').textContent='↻';$('phase').textContent='Complete';}};
video.onseeked=sync;
async function loadModel(){
  const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
  const {FilesetResolver,PoseLandmarker}=await import(base+'/vision_bundle.mjs');
  return PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base+'/wasm'),{
    baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'},
    runningMode:'VIDEO',numPoses:1
  });
}
$('camera').onclick=async()=>{
  if(stream||opening){switchMode(mode);return;}
  const token=generation;
  opening=true;$('camera').textContent='Cancel';message('Allow camera access to start.');
  try{
    const input=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
    if(token!==generation){input.getTracks().forEach(t=>t.stop());return;}
    stream=input;input.getVideoTracks()[0].onended=()=>{if(token===generation)switchMode(mode);};
    message('Loading pose model…');
    loading??=loadModel().catch(e=>{loading=null;throw e;});
    detector=await loading;
    if(token!==generation)return;
    video.srcObject=input;await video.play();
    if(token!==generation)return;
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    $('camera').textContent='Stop camera';$('badge').textContent='LIVE';message();opening=false;
  }catch(e){
    if(token===generation){closeInput();message(e.name==='NotAllowedError'?'Camera permission denied. Allow access or select a sample.':'Camera or model unavailable. Check your connection or try a sample.');}
  }
};
function tick(){
  if(!live)sync();
  else if(stream && !opening && video.readyState>=2 && video.currentTime!==lastFrame){
    lastFrame=video.currentTime;
    try{
      const pose=detector.detectForVideo(video,performance.now()).landmarks[0];
      const points={};
      for(const k of [11,12,13,14,15,16,23,24,25,26,27,28]){
        const p=pose?.[k];
        if(p && p.visibility>=.5)points[k]=[p.x*canvas.width,p.y*canvas.height];
      }
      records.push(measure(points));if(records.length>160)records.shift();paint(records.length-1);
    }catch(error){console.error(error);closeInput();message('Tracking interrupted. Restart the camera.');}
  }
  requestAnimationFrame(tick);
}
window.addEventListener('pagehide',()=>{if(live)switchMode(mode);});
document.addEventListener('visibilitychange',()=>{if(document.hidden && live)switchMode(mode);});
tabs(false);tick();
