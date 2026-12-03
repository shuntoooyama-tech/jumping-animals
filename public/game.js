import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';

const root = document.querySelector('#game');
const socket = io();
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b7dced');
scene.fog = new THREE.Fog('#b7dced', 24, 75);
const stageWorld=new THREE.Group();scene.add(stageWorld);stageWorld.visible=false;
const lobbyWorld=new THREE.Group();scene.add(lobbyWorld);
const camera = new THREE.PerspectiveCamera(57, innerWidth / innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
root.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight('#f1fbff', '#637d8e', 2.1));
const sun = new THREE.DirectionalLight('#fff2d2', 3.1);
sun.position.set(-8, 17, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -35; sun.shadow.camera.right = 35; sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30; scene.add(sun);

const mat = (color, roughness = .8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const mats = {
  island: mat('#e8b56f'), islandSide: mat('#b87853'), grass: mat('#6ba98b'), stone: mat('#e7f0e8'),
  accent: mat('#55d6be', .35, { emissive: '#1c715f', emissiveIntensity: .27 }),
  switch: mat('#ffcc68', .35, { emissive: '#c77913', emissiveIntensity: .5 }),
  bridge: mat('#73dbc8', .45, { transparent: true, opacity: .78, emissive: '#2b9a86', emissiveIntensity: .35 }),
  wind: mat('#b0edff', .35, { transparent: true, opacity: .24, emissive: '#68d8ff', emissiveIntensity: .35 }),
  cloud: mat('#fffaf0', 1)
};
function box(name, x, y, z, w, h, d, material, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name; mesh.position.set(x, y, z); mesh.castShadow = options.castShadow ?? true; mesh.receiveShadow = true; stageWorld.add(mesh); return mesh;
}
const platforms = [];
function platform(name, x, z, w, d, top = 0, material = mats.island) {
  const p = box(name, x, top - .42, z, w, .84, d, material); p.userData.top = top; p.userData.width = w; p.userData.depth = d; platforms.push(p); return p;
}

const lobbyFloor=new THREE.Mesh(new THREE.BoxGeometry(40,.84,28),mat('#344b61'));
lobbyFloor.position.set(0,-.42,-1);lobbyFloor.receiveShadow=true;lobbyWorld.add(lobbyFloor);
lobbyFloor.userData.top=0;lobbyFloor.userData.width=40;lobbyFloor.userData.depth=28;lobbyFloor.userData.lobby=true;platforms.push(lobbyFloor);
const lobbyGatePositions={2:{x:-10,z:-4,r:1.65,color:'#55d6be'},3:{x:0,z:-4,r:2.1,color:'#ffc56f'},4:{x:10,z:-4,r:2.55,color:'#bb9bff'}};
const lobbyGateVisuals=new Map();
function makeGateSign(size,gate){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
  const ctx=canvas.getContext('2d');const texture=new THREE.CanvasTexture(canvas);
  const sign=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));
  sign.position.set(gate.x,4.15,gate.z);sign.scale.set(4.3,1.35,1);lobbyWorld.add(sign);
  const visual={canvas,ctx,texture,sign,size,gate};updateGateSign(visual,0);return visual;
}
function updateGateSign(visual,count){
  const {canvas,ctx,texture,size,gate}=visual;ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='rgba(13,27,42,.88)';ctx.beginPath();ctx.roundRect(8,8,496,144,22);ctx.fill();
  ctx.fillStyle=gate.color;ctx.font='bold 52px sans-serif';ctx.textAlign='center';ctx.fillText(size+'人 GATE',256,67);
  ctx.fillStyle='#ffffff';ctx.font='bold 38px sans-serif';ctx.fillText(count+' / '+size+' 人',256,122);texture.needsUpdate=true;
}
for(const size of [2,3,4]){
  const gate=lobbyGatePositions[size],color=mat(gate.color,.35,{emissive:gate.color,emissiveIntensity:.6});
  const pad=new THREE.Mesh(new THREE.CylinderGeometry(gate.r,gate.r,.12,48),mat('#263b50',.65,{emissive:gate.color,emissiveIntensity:.12}));
  pad.position.set(gate.x,-.08,gate.z);lobbyWorld.add(pad);
  const floorRing=new THREE.Mesh(new THREE.TorusGeometry(gate.r,.09,10,56),color);floorRing.rotation.x=Math.PI/2;floorRing.position.set(gate.x,.04,gate.z);lobbyWorld.add(floorRing);
  const arch=new THREE.Mesh(new THREE.TorusGeometry(1.45,.12,10,48),color);arch.position.set(gate.x,2,gate.z);lobbyWorld.add(arch);
  for(const dx of [-1.52,1.52]){const post=new THREE.Mesh(new THREE.BoxGeometry(.22,2.6,.22),color);post.position.set(gate.x+dx,1.3,gate.z);lobbyWorld.add(post)}
  const beam=new THREE.Mesh(new THREE.BoxGeometry(3.25,.22,.24),color);beam.position.set(gate.x,3.25,gate.z);lobbyWorld.add(beam);
  lobbyGateVisuals.set(size,makeGateSign(size,gate));
}
const nameKiosk=new THREE.Mesh(new THREE.BoxGeometry(3.4,1.9,.5),mat('#20384e'));nameKiosk.position.set(0,1.25,4.6);lobbyWorld.add(nameKiosk);
const kioskScreen=new THREE.Mesh(new THREE.BoxGeometry(3.05,1.45,.12,1,1,1),mat('#55d6be',.28,{emissive:'#176d69',emissiveIntensity:.35}));kioskScreen.position.set(0,1.42,4.28);lobbyWorld.add(kioskScreen);
const kioskLabelCanvas=document.createElement('canvas');kioskLabelCanvas.width=512;kioskLabelCanvas.height=160;
const kioskLabelTexture=new THREE.CanvasTexture(kioskLabelCanvas),kioskLabel=new THREE.Sprite(new THREE.SpriteMaterial({map:kioskLabelTexture,transparent:true}));
kioskLabel.position.set(0,1.45,4.18);kioskLabel.scale.set(3,.85,1);lobbyWorld.add(kioskLabel);
const kioskLabelCtx=kioskLabelCanvas.getContext('2d');kioskLabelCtx.fillStyle='#102b3a';kioskLabelCtx.font='bold 44px sans-serif';kioskLabelCtx.textAlign='center';kioskLabelCtx.fillText('NAME / NICKNAME',256,94);kioskLabelTexture.needsUpdate=true;

// The route: the start island, a raised rest island, the wind valley and the goal island.
platform('start island', 0, 5, 15, 13, 0);
platform('high island', 10, -3.5, 4.6, 4.6, 1.1);
platform('far island', 39.1, -5, 8, 12, 0);
platform('goal island', 58.5, -6, 8, 8, 0);
for (const [x, z, w, d, top] of [[0,5,15,13,0],[10,-3.5,4.6,4.6,1.1],[39.1,-5,8,12,0],[58.5,-6,8,8,0]]) {
  box('grass top', x, top + .025, z, w - .3, .08, d - .3, mats.grass, { castShadow:false });
  for (let i=0;i<4;i++) box('island rock layer', x, top - .4 - i*.11, z, w - .15, .045, d - .15, i%2 ? mats.islandSide : mats.island, {castShadow:false});
}

// Two-player pressure plate on the start island.
const weightBase = box('weight switch base', -4.5, .13, 5, 2.1, .26, 2.1, mats.stone);
const weightTop = new THREE.Mesh(new THREE.CylinderGeometry(.72,.72,.13,32), mats.switch); weightTop.position.set(-4.5,.33,5); stageWorld.add(weightTop);
const weightRing = new THREE.Mesh(new THREE.TorusGeometry(.96,.06,8,40), mats.switch); weightRing.rotation.x=Math.PI/2; weightRing.position.set(-4.5,.42,5); stageWorld.add(weightRing);
const holdSwitchBase=box('hold switch base',3,.13,5,1.5,.26,1.5,mats.stone);
const holdSwitchTop=new THREE.Mesh(new THREE.CylinderGeometry(.48,.58,.16,8),mats.accent);holdSwitchTop.position.set(3,.34,5);stageWorld.add(holdSwitchTop);
const holdSwitchRing=new THREE.Mesh(new THREE.TorusGeometry(.72,.05,8,32),mats.accent);holdSwitchRing.rotation.x=Math.PI/2;holdSwitchRing.position.set(3,.43,5);stageWorld.add(holdSwitchRing);
// The three stepping stones exist physically only while their shared timer is active.
const timedPads = [
  platform('timed stepping stone', 7.1, -.35, 1.5, 1.5, .35, mats.accent),
  platform('timed stepping stone', 8.25, -1.9, 1.5, 1.5, 1.05, mats.accent),
  platform('timed stepping stone', 9.35, -3.15, 1.5, 1.5, 1.75, mats.accent)
];
timedPads.forEach(p=>{p.visible=false;p.userData.timed=true});
const timedPadBaseZ=[-.35,-1.9,-3.15];
const timedPadBaseTop=[.35,1.05,1.75];

// A lever moves this platform across part of the valley.
const leverBase = box('lever base', 9.2, 1.23, -2.8, .62, .25, .62, mats.stone);
const leverArm = new THREE.Mesh(new THREE.BoxGeometry(.11,.78,.11), mats.switch); leverArm.position.set(9.2,1.68,-2.8); leverArm.rotation.z=-.35; stageWorld.add(leverArm);
const movingPlatform = platform('moving platform', 13.15, -4.1, 2.6, 1.8, 1.2, mats.accent);
movingPlatform.userData.moving = true;
const movingPlatformBaseZ=-4.1;

// Tall translucent wind ribbons make the crosswind visible.
const windRibbons=[];
for(let i=0;i<6;i++){
  const ribbon=new THREE.Mesh(new THREE.TorusGeometry(1.25,.045,8,28),mats.wind);
  ribbon.rotation.y=Math.PI/2; ribbon.position.set(12.5+i*.85,1.3+(i%2)*.7,-4.2+(i%3)*.38); ribbon.scale.set(1,.62,1); stageWorld.add(ribbon); windRibbons.push(ribbon);
}
// The synchronized player bridge and the far switch bridge are separate.
const energyBridge=[];
for(let i=0;i<20;i++){const p=box('light bridge piece',11.25+i*1.35,.05,-4.15,.96,.18,1.65,mats.bridge);p.userData.top=.14;p.userData.width=.96;p.userData.depth=1.65;platforms.push(p);p.visible=false;energyBridge.push(p)}
const finalBridge=[];
for(let i=0;i<15;i++){const p=box('goal bridge piece',42.25+i*1.07,.05,-6,1.02,.18,1.8,mats.bridge);p.userData.top=.14;p.userData.width=1.02;p.userData.depth=1.8;platforms.push(p);p.visible=false;finalBridge.push(p)}
const finalSwitchBase=box('final switch base',38.3,.12,-6.2,1.6,.24,1.6,mats.stone);
const finalSwitch=new THREE.Mesh(new THREE.CylinderGeometry(.52,.52,.12,32),mats.switch); finalSwitch.position.set(38.3,.32,-6.2); stageWorld.add(finalSwitch);
const finalRing=new THREE.Mesh(new THREE.TorusGeometry(.72,.055,8,40),mats.switch); finalRing.rotation.x=Math.PI/2; finalRing.position.set(38.3,.4,-6.2); stageWorld.add(finalRing);
const goalMarker=new THREE.Mesh(new THREE.TorusGeometry(1.15,.1,10,44),mats.accent);goalMarker.rotation.x=Math.PI/2;goalMarker.position.set(58.5,.2,-6);stageWorld.add(goalMarker);
const goalBeam=new THREE.Mesh(new THREE.CylinderGeometry(.4,.75,3.4,24,1,true),new THREE.MeshBasicMaterial({color:'#8ffff0',transparent:true,opacity:.16,side:THREE.DoubleSide}));goalBeam.position.set(58.5,1.7,-6);stageWorld.add(goalBeam);

for(let i=0;i<10;i++){
  const x=((i*17)%39)-18,z=-17-(i%4)*8,y=4+(i%3)*2,c=new THREE.Group();
  for(let j=0;j<3;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(1.25-j*.12,16,12),mats.cloud);puff.position.set(j*.8,Math.sin(j)*.18,0);puff.scale.set(1.5,.64,.8);c.add(puff)}
  c.position.set(x,y,z);stageWorld.add(c);
}
for(let i=0;i<13;i++){const rock=box('floating rock',-15+(i*13)%34,-4-(i%3),-18-(i%5)*8,1+(i%2),.8,1,mats.islandSide);rock.rotation.set(.15*i,.35*i,.08*i)}

const players=new Map(); let myId=null; let localGate=null; let nameSaved=false; let bridgeActive=false; let finalBridgeActive=false;
let cameraMode=2;
const cameraNames=['一人称','正面視点','三人称'];
let cameraYaw=0,cameraYawTarget=0,cameraPitch=.24,cameraPitchTarget=.24,ignoreNextMouseMove=false;
let currentStage=1, timedPadsUntil=0, movingPlatformActive=false, movingPlatformX=13.15, movingPlatformStartX=13.15, movingPlatformTravel=3.8, laneShift=0, stageLocked=false;
let stageWindDirection=-1,stageWindForce=2.1,stageJumpPower=8.3,stageGravity=19;
let stageMechanics=new Set(['teamGoal']),heldPadsActive=false;
function createNameTag(body,text){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=112;
  const context=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));
  sprite.position.set(0,1.55,0);sprite.scale.set(2.1,.46,1);body.add(sprite);
  const tag={canvas,context,texture,sprite};drawNameTag(tag,text);return tag;
}
function drawNameTag(tag,text){
  const {canvas,context}=tag;context.clearRect(0,0,canvas.width,canvas.height);
  context.fillStyle='rgba(13,27,42,.82)';context.beginPath();context.roundRect(8,10,496,92,24);context.fill();
  context.fillStyle='#ffffff';context.font='bold 44px sans-serif';context.textAlign='center';context.textBaseline='middle';
  context.fillText(String(text||'プレイヤー').slice(0,14),256,57,460);tag.texture.needsUpdate=true;
}
function setPlayerName(player,name){player.name=name;if(player.nameTag)drawNameTag(player.nameTag,name)}
function makePlayer(data,local=false){
  if(players.has(data.id))return players.get(data.id);
  const color=new THREE.Color(data.color||'#ff7795');
  const body=new THREE.Group();
  const torso=new THREE.Mesh(new THREE.BoxGeometry(.58,.62,.4),mat(color,.7,{emissive:color,emissiveIntensity:.04}));torso.position.set(0,-.06,0);torso.castShadow=true;body.add(torso);
  const head=new THREE.Mesh(new THREE.BoxGeometry(.42,.42,.42),mat('#ffe0c2'));head.position.set(0,.48,0);head.castShadow=true;body.add(head);
  const eyeWhite=mat('#ffffff',.35),eyeDark=mat('#26313a',.3);
  for(const side of [-1,1]){const white=new THREE.Mesh(new THREE.BoxGeometry(.09,.09,.035),eyeWhite);white.position.set(side*.095,.51,.222);head.add(white);const pupil=new THREE.Mesh(new THREE.BoxGeometry(.04,.05,.025),eyeDark);pupil.position.set(side*.095,.51,.249);head.add(pupil)}
  const nose=new THREE.Mesh(new THREE.BoxGeometry(.07,.07,.06),mat('#f2b89c'));nose.position.set(0,.44,.24);head.add(nose);
  const scarf=new THREE.Mesh(new THREE.BoxGeometry(.61,.14,.44),mat('#f7d36b',.65));scarf.position.set(0,.19,0);body.add(scarf);
  for(const side of [-1,1]){const arm=new THREE.Mesh(new THREE.BoxGeometry(.18,.46,.24),mat(color));arm.position.set(side*.38,-.04,0);body.add(arm);const leg=new THREE.Mesh(new THREE.BoxGeometry(.22,.34,.27),mat('#30465d'));leg.position.set(side*.16,-.49,0);body.add(leg);const foot=new THREE.Mesh(new THREE.BoxGeometry(.25,.14,.34),mat('#233244'));foot.position.set(side*.16,-.69,.035);body.add(foot)}
  const marker=new THREE.Mesh(new THREE.BoxGeometry(.16,.16,.32),mat('#ffffff'));marker.position.set(0,.84,.29);body.add(marker);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.49,24),new THREE.MeshBasicMaterial({color:'#293b44',transparent:true,opacity:.22}));shadow.rotation.x=-Math.PI/2;shadow.position.y=-.82;body.add(shadow);
  const p={id:data.id,name:data.name||'プレイヤー',color:data.color||'#55d6be',mesh:body,target:new THREE.Vector3(data.x??0,data.y??.9,data.z??5),yaw:data.yaw||0,frozen:Boolean(data.frozen),grounded:data.grounded!==false,local};
  p.nameTag=createNameTag(body,p.name);body.position.copy(p.target);scene.add(body);players.set(p.id,p);return p;
}
const state={pos:new THREE.Vector3(0,.9,8),vel:new THREE.Vector3(),yaw:Math.PI,onGround:true,onMovingPlatform:false,frozen:false,fallen:false,started:false,inLobby:true};
const keys=new Set(); let eDown=false,gDown=false;
window.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  keys.add(e.code);
  if(e.code==='KeyF'&&state.started&&!e.repeat)freezePlayer();
  if(e.code==='KeyR'&&state.started&&!e.repeat)respawn();
  if(e.code==='KeyE'&&state.started&&!e.repeat)pullLever();
  if(e.code==='KeyG'&&state.started&&!e.repeat)requestRescue();
  if(e.code==='KeyQ'&&(state.started||state.inLobby)&&!e.repeat)cycleCamera();
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
function showToast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>el.classList.remove('show'),2300)}
function freezePlayer(){
  if(state.fallen)return;
  if(state.frozen){state.frozen=false;showToast('空中足場を解除したよ');return}
  if(state.onGround){showToast('ジャンプ中にFで足場になれるよ');return}
  state.frozen=true;state.vel.set(0,0,0);showToast('空中で停止！ 仲間の足場になったよ');
}
function respawn(){state.pos.set(0,.9,5);state.vel.set(0,0,0);state.yaw=Math.PI;state.onGround=true;state.frozen=false;state.onMovingPlatform=false;state.fallen=false;showToast('スタート地点に戻ったよ')}
function pullLever(){
  if(!stageMechanics.has('movingLever')){showToast('このステージの足場はレバーなしで動きます');return}
  if(Math.hypot(state.pos.x-9.2,state.pos.z+2.8)>2.5||state.pos.y>4.3){showToast('レバーの近くでEを押してね');return}
  socket.emit('lever-pulled');
}
function requestRescue(){
  if(!stageMechanics.has('rescueRope')){showToast('このステージには救助ロープがありません');return}
  const target=[...players.values()].find(p=>!p.local&&p.target.y<-3.5);
  if(!target){showToast('助けを待つ仲間はいないよ');return}
  socket.emit('rescue-request',target.id);showToast(`${target.name} に救助ロープを投げたよ`);
}
function cycleCamera(){
  cameraMode=(cameraMode+1)%3;
  if(cameraMode<2)state.yaw=Math.PI-cameraYawTarget;
  document.querySelector('#camera-label').textContent=cameraNames[cameraMode];
  showToast(`視点を${cameraNames[cameraMode]}に切り替えたよ`);
}
renderer.domElement.addEventListener('click',()=>{
  if((state.started||state.inLobby)&&document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock();
});
document.addEventListener('pointerlockchange',()=>{ignoreNextMouseMove=document.pointerLockElement===renderer.domElement;if(!document.pointerLockElement)keys.clear()});
document.addEventListener('mousemove',e=>{
  if((!state.started&&!state.inLobby)||document.pointerLockElement!==renderer.domElement)return;
  if(ignoreNextMouseMove){ignoreNextMouseMove=false;return}
  // Browsers can report a very large first delta after pointer lock; cap each input step.
  const dx=THREE.MathUtils.clamp(e.movementX,-80,80),dy=THREE.MathUtils.clamp(e.movementY,-80,80);
  cameraYawTarget=Math.atan2(Math.sin(cameraYawTarget+dx*.0025),Math.cos(cameraYawTarget+dx*.0025));
  cameraPitchTarget=THREE.MathUtils.clamp(cameraPitchTarget-dy*.002,-1.48,1.48);
});
const clock=new THREE.Clock();let sendTimer=0;let weightSent=false;let finalTouch=false;let platformProgress=0;
function inside(x,z,cx,cz,rx,rz){return Math.abs(x-cx)<rx&&Math.abs(z-cz)<rz}
function timedPadsActive(){return heldPadsActive||Date.now()<timedPadsUntil||(!stageMechanics.has('weightSwitch')&&!stageMechanics.has('holdPads'))}
function collideGround(previousY){
  state.onGround=false;state.onMovingPlatform=false;
  for(const p of platforms){
    if(state.inLobby?!p.userData.lobby:Boolean(p.userData.lobby))continue;
    if(!p.visible)continue;
    if(p.userData.timed&&!timedPadsActive())continue;
    const top=p.userData.top,w=p.userData.width,d=p.userData.depth;
    if(state.pos.x>p.position.x-w/2-.35&&state.pos.x<p.position.x+w/2+.35&&state.pos.z>p.position.z-d/2-.35&&state.pos.z<p.position.z+d/2+.35&&state.pos.y<=top+.91&&previousY>=top+.88&&state.vel.y<=0){
      state.pos.y=top+.9;state.vel.y=0;state.onGround=true;state.frozen=false;
      if(p.userData.moving)state.onMovingPlatform=true;
    }
  }
  for(const other of players.values())if(!other.local&&other.frozen){const q=other.mesh.position;if(Math.abs(state.pos.x-q.x)<.66&&Math.abs(state.pos.z-q.z)<.66&&state.pos.y<=q.y+1.03&&previousY>=q.y+.84&&state.vel.y<=0){state.pos.y=q.y+.9;state.vel.y=0;state.onGround=true;state.frozen=false}}
}
function setStageUI(stage){
  currentStage=stage;
  const labels={weightSwitch:'2人スイッチ',holdPads:'保持足場',windShield:'風の谷',freezeBridge:'光の橋',movingLever:'レバー足場',rescueRope:'救助ロープ',teamGoal:'全員ゴール'};
  const activeLabels=[...stageMechanics].map(key=>labels[key]).filter(Boolean);
  document.querySelector('.mission-number').textContent=`${String(stage).padStart(2,'0')} / 50`;
  document.querySelector('#mission-status').textContent=`${String(stage).padStart(2,'0')} / 50`;
  document.querySelector('#mission-state').textContent=activeLabels.join(' ・ ');
  document.querySelector('#progress-fill').style.width=`${Math.max(3,stage*2)}%`;
  const hue=((stage-1)*.137)%1;
  scene.background.setHSL(hue,.42,.78);scene.fog.color.setHSL(hue,.28,.84);
  mats.bridge.color.setHSL((hue+.46)%1,.55,.62);mats.bridge.emissive.setHSL((hue+.46)%1,.68,.24);
  mats.accent.color.setHSL((hue+.16)%1,.55,.62);mats.accent.emissive.setHSL((hue+.16)%1,.65,.22);
  document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">◎</span><span>仲間と協力して<b>ゴール</b>へ進もう</span>';
}
function updateTimedPads(){const active=timedPadsActive();for(const p of timedPads)p.visible=active;return active}
function applyStageLayout(stage){
  const n=stage-1;
  const mode=Math.floor(n/10),step=n%10;
  laneShift=Math.sin(n*1.731)*2.2;
  stageWindDirection=mode===1?1:(n%2===0?-1:1);
  stageWindForce=[1.7,2.6,1.8,2.2,2.9][mode]+(step%4)*.2;
  stageJumpPower=[8.1,7.9,8.8,7.4,8.5][mode]+step*.04;
  stageGravity=[18.5,18.2,18.3,21.4,20.2][mode]+(step%5)*.25;
  const padLift=[.04,.08,.34,.15,.28][mode]+step*.025;
  timedPads.forEach((p,i)=>{p.position.z=timedPadBaseZ[i]+laneShift+Math.sin(n*.83+i*1.4)*.58;p.userData.top=timedPadBaseTop[i]+padLift;p.position.y=p.userData.top-.42});
  const bridgeBend=1.05+(step%4)*.42;
  energyBridge.forEach((p,i)=>{p.position.x=11.25+i*1.35;p.position.z=-4.15+laneShift+Math.sin(n*.79+i*.51)*bridgeBend});
  finalBridge.forEach((p,i)=>{p.position.x=42.25+i*1.07;p.position.z=-6+laneShift*.62+Math.cos(n*.67+i*.48)*(bridgeBend*.82)});
  movingPlatformStartX=13.15+(n%5)*.18;
  movingPlatformTravel=26+(n%11)*.18;
  movingPlatformX=movingPlatformStartX;
  movingPlatform.position.x=movingPlatformStartX;
  movingPlatform.position.z=movingPlatformBaseZ+laneShift+Math.sin(n*.61)*.5;
  windRibbons.forEach((r,i)=>{r.position.z=-4.2+(i%3)*.38+laneShift});
}
function showPieces(pieces){pieces.forEach((piece,i)=>{piece.visible=true;piece.scale.y=.01;setTimeout(()=>{const start=performance.now(),rise=()=>{const t=Math.min((performance.now()-start)/360,1);piece.scale.y=.01+.99*t;if(t<1)requestAnimationFrame(rise)};rise()},i*70)})}
function openEnergyBridge(announce=true){if(bridgeActive)return;bridgeActive=true;showPieces(energyBridge);document.querySelector('#mission-state').textContent='光の橋を渡ろう';document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">✦</span><span><b>光の橋が出現！</b> 向こう岸のスイッチへ</span>';if(announce)showToast('息ぴったり！ 光の橋が伸びたよ')}
function openFinalBridge(announce=true){if(finalBridgeActive)return;finalBridgeActive=true;showPieces(finalBridge);document.querySelector('#mission-state').textContent='全員でゴールに集合！';document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">✦</span><span><b>ゴールへの橋が出現！</b> 全員で集まろう</span>';if(announce)showToast('スイッチ起動！ ゴールへの橋が出現したよ')}
function resetCourse(spawn={x:0,y:.9,z:5,yaw:Math.PI},mechanics=['teamGoal']){
  stageMechanics=new Set([...mechanics,'teamGoal']);heldPadsActive=false;
  state.pos.set(spawn.x,spawn.y,spawn.z);state.vel.set(0,0,0);state.yaw=spawn.yaw;state.onGround=true;state.onMovingPlatform=false;state.frozen=false;state.fallen=false;
  timedPadsUntil=0;timedPads.forEach(p=>p.visible=false);bridgeActive=false;finalBridgeActive=false;energyBridge.forEach(p=>p.visible=false);finalBridge.forEach(p=>p.visible=false);
  const hasWeight=stageMechanics.has('weightSwitch'),hasHold=stageMechanics.has('holdPads');
  weightBase.visible=hasWeight;weightTop.visible=hasWeight;weightRing.visible=hasWeight;
  holdSwitchBase.visible=hasHold;holdSwitchTop.visible=hasHold;holdSwitchRing.visible=hasHold;
  movingPlatformActive=!stageMechanics.has('movingLever');platformProgress=0;applyStageLayout(currentStage);movingPlatform.position.y=.78;stageLocked=false;weightSent=false;finalTouch=false;
  if(!stageMechanics.has('freezeBridge'))openEnergyBridge(false);
  updateTimedPads();
  setStageUI(currentStage);showToast(currentStage===50?'最終ステージ！ ゴールを目指そう':`ステージ ${currentStage} スタート！`);
}
function tick(dt){
  const time=performance.now();
  const cameraBlend=Math.min(1,dt*10);
  const yawDifference=Math.atan2(Math.sin(cameraYawTarget-cameraYaw),Math.cos(cameraYawTarget-cameraYaw));
  cameraYaw=Math.atan2(Math.sin(cameraYaw+yawDifference*cameraBlend),Math.cos(cameraYaw+yawDifference*cameraBlend));
  cameraPitch+=(cameraPitchTarget-cameraPitch)*cameraBlend;
  const mouseAiming=document.pointerLockElement===renderer.domElement;
  if((state.started||state.inLobby)&&(cameraMode<2||mouseAiming))state.yaw=Math.PI-cameraYaw;
  if((state.started||state.inLobby)&&!state.fallen){
    const forward=keys.has('KeyW')||keys.has('ArrowUp'),back=keys.has('KeyS')||keys.has('ArrowDown'),left=keys.has('KeyA')||keys.has('ArrowLeft'),right=keys.has('KeyD')||keys.has('ArrowRight');
    if(!state.frozen){
      const side=(right?1:0)-(left?1:0),advance=(forward?1:0)-(back?1:0);
      const moveX=Math.sin(cameraYaw)*advance+Math.cos(cameraYaw)*side;
      const moveZ=-Math.cos(cameraYaw)*advance+Math.sin(cameraYaw)*side;
      const len=Math.hypot(moveX,moveZ)||1,speed=5.3;
      if(side||advance){state.pos.x+=moveX/len*speed*dt;state.pos.z+=moveZ/len*speed*dt;if(!mouseAiming&&cameraMode===2)state.yaw=Math.atan2(moveX,moveZ)}
      if(keys.has('Space')&&state.onGround){state.vel.y=stageJumpPower;state.onGround=false;state.onMovingPlatform=false;keys.delete('Space')}
      const prev=state.pos.y;state.vel.y-=stageGravity*dt;state.pos.y+=state.vel.y*dt;collideGround(prev);
    }
    // Crosswind pushes toward the start unless a frozen teammate stands between the wind and the player.
    if(stageMechanics.has('windShield')&&state.started&&state.pos.x>12&&state.pos.x<17.7&&state.pos.z>-7.5+laneShift&&state.pos.z<-.8+laneShift&&!state.frozen&&!state.onGround){
      const shielded=[...players.values()].some(p=>!p.local&&p.frozen&&p.mesh.position.x>state.pos.x&&p.mesh.position.x-state.pos.x<2.7&&Math.abs(p.mesh.position.z-state.pos.z)<1.6);
      if(!shielded)state.pos.x+=stageWindDirection*stageWindForce*dt;
    }
    if(state.pos.y < -3.7){state.pos.y=-4.5;state.vel.set(0,0,0);state.frozen=false;state.fallen=true;socket.emit('move',{x:state.pos.x,y:state.pos.y,z:state.pos.z,yaw:state.yaw,frozen:false,grounded:false});showToast('落下！ 仲間にGで助けてもらうかRで戻ろう')}
    const me=players.get(myId);if(me){me.mesh.position.copy(state.pos);me.mesh.rotation.y=state.yaw;me.frozen=state.frozen}
    if(stageMechanics.has('weightSwitch')&&inside(state.pos.x,state.pos.z,-4.5,5,1.1,1.1)&&players.size>=2&&!weightSent){weightSent=true;showToast('2人でスイッチを踏んだ！ 足場が出現！')}
    if(inside(state.pos.x,state.pos.z,38.3,-6.2,1.2,1.2)&&!finalTouch){finalTouch=true;showToast('ゴールスイッチを押したよ！');}
    if(state.pos.x>56&&state.pos.x<62.5&&state.pos.z>-8.5&&state.pos.z<-3&&state.pos.y<2.5)socket.emit('goal-check');
    sendTimer+=dt;if(sendTimer>.06&&socket.connected){sendTimer=0;if(state.started)socket.emit('move',{x:state.pos.x,y:state.pos.y,z:state.pos.z,yaw:state.yaw,frozen:state.frozen,grounded:state.onGround});else if(state.inLobby)socket.emit('lobby-move',{x:state.pos.x,y:state.pos.y,z:state.pos.z,yaw:state.yaw})}
  }
  // E toggles the ferry; interpolation keeps the ride smooth and carries a player standing on it.
  const platformOldX=movingPlatformX;
  const platformProgressSpeed=3.2/Math.max(1,movingPlatformTravel);
  if(movingPlatformActive)platformProgress=Math.min(platformProgress+dt*platformProgressSpeed,1);else platformProgress=Math.max(platformProgress-dt*platformProgressSpeed,0);
  movingPlatformX=movingPlatformStartX+platformProgress*movingPlatformTravel;movingPlatform.position.x=movingPlatformX;
  if(state.started&&state.onGround&&state.onMovingPlatform&&!state.frozen)state.pos.x+=movingPlatformX-platformOldX;
  movingPlatform.position.y=.78+Math.sin(time*.002)*.09;
  updateTimedPads();
  for(const p of players.values())if(!p.local){p.mesh.position.lerp(p.target,Math.min(1,dt*12));p.mesh.rotation.y=p.yaw;const pulse=p.frozen?1+Math.sin(time*.006)*.045:1;p.mesh.scale.set(1,pulse,1)}
  weightTop.position.y=.33+Math.sin(time*.002)*.035;weightRing.rotation.z=time*.00045;holdSwitchTop.position.y=heldPadsActive?.24:.34;holdSwitchRing.material.emissiveIntensity=heldPadsActive?.9:.35;finalSwitch.position.y=.32+Math.sin(time*.002)*.045;finalRing.rotation.z=time*.00045;goalMarker.rotation.z=time*.0005;goalBeam.material.opacity=.13+Math.sin(time*.003)*.06;
  windRibbons.forEach((r,i)=>{r.position.x=12.5+i*.85+Math.sin(time*.0015+i)*.18;r.rotation.z=Math.sin(time*.001+i)*.18});
  if(state.started||state.inLobby){
    const forward=new THREE.Vector3(Math.sin(cameraYaw),0,-Math.cos(cameraYaw));
    let cameraTarget,lookTarget;
    if(cameraMode===0){
      cameraTarget=state.pos.clone().add(new THREE.Vector3(0,.58,0));
      lookTarget=cameraTarget.clone().add(forward.clone().multiplyScalar(Math.cos(cameraPitch)*9)).add(new THREE.Vector3(0,Math.sin(cameraPitch)*9,0));
    }else if(cameraMode===1){
      cameraTarget=state.pos.clone().add(forward.clone().multiplyScalar(5.4*Math.cos(cameraPitch))).add(new THREE.Vector3(0,Math.max(.8,2.2+Math.sin(cameraPitch)*3.5),0));
      lookTarget=state.pos.clone().add(new THREE.Vector3(0,.35,0));
    }else{
      const focus=state.pos.clone().add(new THREE.Vector3(0,.58,0));
      const orbitPitch=THREE.MathUtils.clamp(cameraPitch,-.75,1.35),distance=6.8,horizontal=distance*Math.cos(orbitPitch);
      cameraTarget=focus.clone().add(new THREE.Vector3(-Math.sin(cameraYaw)*horizontal,distance*Math.sin(orbitPitch),Math.cos(cameraYaw)*horizontal));
      cameraTarget.y=Math.max(.45,cameraTarget.y);
      lookTarget=focus;
    }
    camera.position.lerp(cameraTarget,1-Math.exp(-dt*(cameraMode===0?16:12)));
    camera.lookAt(lookTarget);
    const me=players.get(myId);if(me)me.mesh.visible=cameraMode!==0;
  }
  document.querySelector('#camera-label').textContent=cameraNames[cameraMode];
  const me=players.get(myId);if(me){document.querySelector('#player-state').textContent=state.fallen?'救助待ち':state.frozen?'空中で足場中':state.onGround?'冒険中':'ジャンプ中';document.querySelector('#player-count').textContent=`${players.size} 人`}
  document.querySelector('#mission-state').title=`ステージ ${currentStage} / 50`;
}
function animate(){requestAnimationFrame(animate);tick(Math.min(clock.getDelta(),.05));renderer.render(scene,camera)}
function resize(){renderer.setSize(root.clientWidth,root.clientHeight);camera.aspect=root.clientWidth/root.clientHeight;camera.updateProjectionMatrix()}window.addEventListener('resize',resize);resize();animate();

socket.on('connect',()=>{document.querySelector('#connection').textContent='オンライン';document.querySelector('.live-dot').style.background='#55d6be'});
socket.on('disconnect',()=>{document.querySelector('#connection').textContent='再接続中';document.querySelector('.live-dot').style.background='#ffc05f';keys.clear()});
socket.on('welcome',data=>{
  myId=data.id;document.querySelector('#player-name').textContent=data.name;document.querySelector('#player-avatar').style.background=data.color;
  document.querySelector('#nickname-input').value='';document.querySelector('#lobby-overlay').hidden=false;
  state.started=false;state.inLobby=true;state.pos.set(0,.9,8);state.vel.set(0,0,0);stageWorld.visible=false;lobbyWorld.visible=true;document.body.classList.add('lobby-mode');
  makePlayer({...data,x:0,y:.9,z:8,yaw:Math.PI},true);
});
socket.on('name-saved',data=>{
  nameSaved=true;document.querySelector('#nickname-input').value=data.name;document.querySelector('#nickname-status').textContent='名前を保存しました。ゲートを選べます。';
  document.querySelectorAll('.gate-button').forEach(button=>button.disabled=false);showToast('ニックネームを保存しました');
});
socket.on('name-error',message=>{document.querySelector('#nickname-status').textContent=message});
socket.on('lobby-state',data=>{
  localGate=data.lobbyPlayers.find(p=>p.id===myId)?.gate??null;
  for(const size of [2,3,4]){
    const gate=data.gates[size],slots=document.querySelector('#gate-'+size+'-slots'),count=document.querySelector('#gate-'+size+'-count');
    updateGateSign(lobbyGateVisuals.get(size),gate.slots.length);
    slots.replaceChildren();
    for(let i=0;i<size;i++){
      const player=gate.slots[i],slot=document.createElement('span');slot.className='gate-slot'+(player?' filled':'');
      slot.textContent=player?player.name:'空き';if(player)slot.title=player.name;slots.append(slot);
    }
    count.textContent=gate.slots.length+' / '+size+' 人'+(gate.ready?'・開始準備完了':'');
    const button=document.querySelector('.gate-button[data-gate="'+size+'"]');
    button.disabled=!nameSaved;button.textContent=localGate===size?'このゲートから出る':'このゲートに入る';
  }
  const status=document.querySelector('#lobby-status');
      status.textContent=data.activeMatch?'\u4ed6\u306e\u30c1\u30fc\u30e0\u304c\u30d7\u30ec\u30a4\u4e2d\u3067\u3059':(!nameSaved?'\u30cb\u30c3\u30af\u30cd\u30fc\u30e0\u3092\u5148\u306b\u4fdd\u5b58\u3057\u3066\u306d':(localGate?'\u30b2\u30fc\u30c8\u306e\u5186\u3067\u4ef2\u9593\u3092\u5f85\u3063\u3066\u3044\u307e\u3059':'WASD\u3067\u6b69\u3044\u3066\u30b2\u30fc\u30c8\u306e\u5186\u306b\u5165\u3063\u3066\u306d'));
  if(state.inLobby){
    const activeIds=new Set(data.lobbyPlayers.map(player=>player.id));
    for(const p of [...players.values()])if(!activeIds.has(p.id)){scene.remove(p.mesh);players.delete(p.id)}
    for(const d of data.lobbyPlayers){
      const p=players.get(d.id)||makePlayer(d,d.id===myId);setPlayerName(p,d.name);p.target.set(d.x,.9,d.z);p.yaw=d.yaw;
      if(p.id===myId){state.pos.set(d.x,.9,d.z);state.yaw=d.yaw}
    }
  }});
document.querySelector('#nickname-form').addEventListener('submit',event=>{
  event.preventDefault();const name=document.querySelector('#nickname-input').value.trim();
  if(!name){document.querySelector('#nickname-status').textContent='ニックネームを入力してください。';return}
  nameSaved=false;document.querySelectorAll('.gate-button').forEach(button=>button.disabled=true);socket.emit('set-name',name);
});
document.querySelectorAll('.gate-button').forEach(button=>button.addEventListener('click',()=>{
  const size=Number(button.dataset.gate);if(!nameSaved)return;
  if(localGate===size)socket.emit('leave-gate');else socket.emit('choose-gate',size);
}));
socket.on('lobby-moved',data=>{if(!state.inLobby||data.id===myId)return;const p=players.get(data.id)||makePlayer(data);p.target.set(data.x,data.y,data.z);p.yaw=data.yaw;if(p.name!==data.name)setPlayerName(p,data.name)});
socket.on('player-moved',data=>{if(data.id===myId)return;const p=players.get(data.id)||makePlayer(data);p.target.set(data.x,data.y,data.z);p.yaw=data.yaw;p.frozen=data.frozen;p.grounded=data.grounded;if(p.name!==data.name)setPlayerName(p,data.name)});
socket.on('player-left',id=>{const p=players.get(id);if(p){scene.remove(p.mesh);players.delete(id)}});
socket.on('timed-pads',data=>{timedPadsUntil=data.until;updateTimedPads();showToast('時間制限の足場が出現！急いで渡ろう')});
socket.on('held-pads',data=>{heldPadsActive=Boolean(data.active);updateTimedPads()});
socket.on('energy-bridge',()=>openEnergyBridge());
socket.on('final-bridge',()=>openFinalBridge());
socket.on('lever-state',data=>{movingPlatformActive=data.active;leverArm.rotation.z=data.active?-.8:-.35;showToast(data.active?'動く足場が動き始めた！':'動く足場が戻っていく')});
socket.on('player-rescued',data=>{const p=players.get(data.id);if(!p)return;p.target.set(data.x,data.y,data.z);p.frozen=false;if(data.id===myId){state.pos.set(data.x,data.y,data.z);state.vel.set(0,0,0);state.fallen=false;state.frozen=false;state.onGround=false;showToast('仲間のロープで復帰！')}});
socket.on('stage-start',data=>{
  currentStage=data.stage;const localSpawn=data.players.find(p=>p.id===myId);
  const stageIds=new Set(data.players.map(player=>player.id));for(const p of [...players.values()])if(!stageIds.has(p.id)){scene.remove(p.mesh);players.delete(p.id)}
  for(const d of data.players){const p=players.get(d.id)||makePlayer(d,d.id===myId);setPlayerName(p,d.name);p.target.set(d.x,d.y,d.z);p.frozen=false;if(d.id!==myId)p.mesh.position.copy(p.target)}
  if(!localSpawn)return;
  document.querySelector('#lobby-overlay').hidden=true;state.inLobby=false;state.started=true;stageWorld.visible=true;lobbyWorld.visible=false;document.body.classList.remove('lobby-mode');resetCourse(localSpawn,data.mechanics||['teamGoal']);
  const me=players.get(myId);if(me){document.querySelector('#player-name').textContent=me.name;document.querySelector('#player-avatar').style.background=me.color}
});
socket.on('campaign-complete',()=>{stageLocked=true;showToast('50ステージクリア！おめでとう！');document.querySelector('#mission-state').textContent='50ステージクリア';document.querySelector('#objective-chip').innerHTML='<span class="objective-icon">★</span><span><b>全50ステージクリア！</b> おめでとう！</span>'});
socket.on('return-lobby',data=>{
  state.started=false;state.inLobby=true;state.frozen=false;state.fallen=false;state.pos.set(0,.9,8);state.vel.set(0,0,0);stageWorld.visible=false;lobbyWorld.visible=true;document.body.classList.add('lobby-mode');keys.clear();
  for(const p of players.values())scene.remove(p.mesh);players.clear();
  document.querySelector('#lobby-overlay').hidden=false;document.querySelector('#lobby-status').textContent=data.completedStage+'ステージクリア！次のチームもゲートから参加できます。';
});
document.querySelector('#help-button').addEventListener('click',()=>document.querySelector('#help-overlay').hidden=false);
document.querySelector('#close-help').addEventListener('click',()=>document.querySelector('#help-overlay').hidden=true);
document.querySelector('#start-button')?.addEventListener('click',()=>document.querySelector('#help-overlay').hidden=true);
