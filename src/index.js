const fs=require('node:fs');
const {Boom}=require('@hapi/boom');
const pino=require('pino'); const qrcode=require('qrcode-terminal');
const {botName,ownerNumber,prefix}=require('./config');
const {sendHome,sendCategory,handleMenuInput}=require('./menu');
const {makeSticker,stickerToImage}=require('./media');
const {askAI,imagine}=require('./ai');
const {calculate,makeQR,weather}=require('./utilities');
const {handleGroupCommand,checkAntiLink,handleWelcome}=require('./group');
const {handleAutoCommand,checkAutoReply}=require('./autoreply');
const {downloadVideo,downloadAudio,searchMusic,cleanupDownload}=require('./downloader');
const {handleAdminCommand}=require('./admin');
const {tts,transcribe,toAudio,asVoiceNote}=require('./audio');
const {offerSong,songChoice,sendSong}=require('./song');
const {rememberStatuses,sendLatestStory}=require('./story');
const {box,clean,fancy,videoCaption}=require('./style');
const {findAttachment,loadAttachment}=require('./attachment');

let reconnectTimer = null;
let starting = false;
let shuttingDown = false;
let activeSocket = null;

async function startBot(){
 if (starting || shuttingDown) return;
 starting = true;
 try {
 const baileys = await import('@whiskeysockets/baileys');
 const makeWASocket = baileys.default;
 const { useMultiFileAuthState, DisconnectReason, fetchLatestWaWebVersion, fetchLatestBaileysVersion } = baileys;
 let version;
 try {
  const latest = await fetchLatestWaWebVersion();
  version = latest.version;
  console.log('Using live WhatsApp Web version:', version.join('.'));
 } catch (liveVersionError) {
  console.warn('Live WhatsApp Web version lookup failed; trying Baileys fallback:', liveVersionError.message);
  try {
   const fallback = await fetchLatestBaileysVersion();
   version = fallback.version;
   console.log('Using Baileys fallback WhatsApp version:', version.join('.'));
  } catch (fallbackError) {
   console.error('Could not fetch a WhatsApp Web version:', fallbackError);
   throw fallbackError;
  }
 }
 const authDir=process.env.AUTH_DIR||'auth_info';
 const {state,saveCreds}=await useMultiFileAuthState(authDir);
 const sock=makeWASocket({auth:state,version,logger:pino({level:process.env.LOG_LEVEL||'warn'}),printQRInTerminal:false,browser:[botName,'Chrome','1.0.0']});
 activeSocket = sock;
 starting = false;
 // Pairing-code login: set PAIRING_NUMBER in Railway (international format, digits only).
 const pairingNumber = String(process.env.PAIRING_NUMBER || '').replace(/\D/g, '');
 sock.ev.on('connection.update',({connection,lastDisconnect,qr})=>{
  if(qr && !pairingNumber) { console.log('📲 WhatsApp QR received. Scan this QR to pair:'); qrcode.generate(qr,{small:true}); }
  if(connection) console.log('WhatsApp connection state:',connection);
  if(connection==='open') console.log('✅ '+botName+' connected!');
  if(connection==='close'){
   const code=new Boom(lastDisconnect?.error)?.output?.statusCode;
   console.error('WhatsApp disconnected:', { statusCode: code, message: lastDisconnect?.error?.message || 'unknown', error: String(lastDisconnect?.error || 'unknown') });
   activeSocket = null;
   if(shuttingDown) return;
   if(code===DisconnectReason.loggedOut) {
    // Set the dead session aside, so that the next start can pair again.
    try { fs.renameSync(authDir, authDir+'.logged-out-'+Date.now()); }
    catch(error) { console.error('Could not move the old session:', error.message); }
    console.log('Logged out. Restart the service once to pair again.');
   } else if(pairingNumber && !state.creds.registered && code!==DisconnectReason.restartRequired) {
    // Reconnecting here would ask for a new code every few minutes until WhatsApp rate-limits the number.
    console.log('Pairing not completed. Restart the service once to get a new code.');
   } else if(!reconnectTimer) {
    reconnectTimer = setTimeout(()=>{ reconnectTimer=null; startBot().catch(console.error); },5000);
   }
  }
 });
 sock.ev.on('creds.update',saveCreds);
 if (!state.creds.registered && pairingNumber) {
  setTimeout(async () => {
   try {
    if (state.creds.registered || shuttingDown) return;
    const code = await sock.requestPairingCode(pairingNumber);
    console.log('🔐 WhatsApp pairing code:', code);
    console.log('Open WhatsApp → Linked devices → Link a device → Link with phone number instead.');
   } catch (error) {
    console.error('Could not generate WhatsApp pairing code:', error.message || error);
   }
  }, 3000);
 } else if (!state.creds.registered) {
  console.log('Set PAIRING_NUMBER in Railway Variables (country code + number, digits only) to receive a pairing code.');
 }
 sock.ev.on('group-participants.update',async update=>{try{await handleWelcome(sock,update);}catch(error){console.error('Welcome handler failed:',error);}});
 sock.ev.on('messages.upsert',async({messages,type})=>{
  rememberStatuses(messages);
  console.log('📩 Incoming WhatsApp event:', { type, count: messages?.length || 0 });
  if(type!=='notify') return;
  for(const msg of messages){
   if(!msg.message) { console.log('⚠️ Incoming message has no content'); continue; }
   if(msg.key.fromMe) { console.log('↩️ Ignoring own outgoing message'); continue; }
   const jid=msg.key.remoteJid;
   if(!jid || jid==='status@broadcast' || jid.endsWith('@broadcast')) continue;
   const sender=(msg.key.participant||jid).split('@')[0].replace(/\D/g,'');
   console.log('📨 Message received, types:', Object.keys(msg.message));

   const isOwner=!!ownerNumber&&sender===ownerNumber; const c=msg.message;
   try{await checkAntiLink(sock,msg,jid,(msg.key.participant||jid));}catch(error){console.error('Anti-link check failed:',error.message);}
   const input=extractMessageInput(c);
   if(!input) { console.log('⚠️ Message received but no text/caption could be extracted'); continue; }
   const command=input.split(/\s+/)[0].toLowerCase();
   const args=input.slice(command.length).trim();
   // Log command names only: never chat text, command arguments or who sent it.
   const isCommand=/^menu(_[a-z]+)?$/.test(command)||(command.startsWith(prefix)&&/^[a-z][a-z0-9]*$/.test(command.slice(prefix.length)));
   if(isCommand) console.log('🧾 Command:', command);
   try{
    const song=songChoice(jid,input);
    if(song){console.log('🧾 Command: song',song.format);await sendSong(sock,jid,song);continue;}
    if(await handleMenuInput(sock,jid,input,isOwner,msg.pushName)) continue;
    if(await handleAdminCommand(sock,msg,jid,command,args,isOwner)) continue;
    if(input.startsWith('menu_')){await sendCategory(sock,jid,input,isOwner,msg.pushName);continue;}
    if(jid.endsWith('@g.us') && await handleGroupCommand(sock,msg,jid,(msg.key.participant||jid),command,args)) continue;
    if(await handleAutoCommand(sock,jid,command,args)) continue;
    if(['mp4','video','dl','download'].some(name=>command===prefix+name)){
     if(!args){await sock.sendMessage(jid,{text:'💡 *භාවිතය:* '+prefix+'mp4 [video link]'});continue;}
     await sock.sendMessage(jid,{text:'📥 Video එක download වෙනවා... ⏳\nපොඩ්ඩක් ඉන්න 😊'});
     let result;
     try{
      result=await downloadVideo(args);
      await sock.sendMessage(jid,{video:{url:result.file},caption:videoCaption(result),mimetype:'video/mp4'});
     }finally{if(result) cleanupDownload(result.dir);}
     continue;
    }
    if(command===prefix+'song'){await offerSong(sock,jid,args);continue;}
    if(command===prefix+'music'){
     await sock.sendMessage(jid,{text:await searchMusic(args)});
     continue;
    }
    if(command===prefix+'mp3'){
     if(!args){await sock.sendMessage(jid,{text:'💡 *භාවිතය:* '+prefix+'mp3 [public video link]'});continue;}
     await sock.sendMessage(jid,{text:'🎵 MP3 එක හදනවා... ⏳\nපොඩ්ඩක් ඉන්න 😊'});
     let result;
     try{
      result=await downloadAudio(args);
      await sock.sendMessage(jid,{audio:{url:result.file},mimetype:'audio/mpeg',fileName:'sudda-audio.mp3',caption:'🎵 '+result.title+'\nOnly download audio you own or have permission to use.'});
     }finally{if(result) cleanupDownload(result.dir);}
     continue;
    }
    if(command===prefix+'sticker'){await makeSticker(sock,msg,jid);continue;}
    if(command===prefix+'toimg'){await stickerToImage(sock,msg,jid);continue;}
    if(command===prefix+'ai'){
     const found=findAttachment(msg);
     if(found?.once){await sock.sendMessage(jid,{text:'🔒 View once photo / voice මම බලන්නේ නැහැ.'});continue;}
     if(found) await sock.sendMessage(jid,{text:found.kind==='photo'?'🖼️ Photo එක බලනවා... 👀':'🎧 Voice එක අහනවා... 👂'});
     else if(args) await sock.sendMessage(jid,{text:'🤖 '+fancy('SUDDA AI')+' හිතනවා... 💭'});
     const media=found&&await loadAttachment(sock,found);
     await sock.sendMessage(jid,{text:await askAI(args,jid,media)}); continue;
    }
    if(command===prefix+'imagine'){
     await sock.sendMessage(jid,{text:'🎨 ඔයාගේ image එක අඳිනවා... ✨'});
     await sock.sendMessage(jid,{image:await imagine(args),caption:'🎨 '+fancy('SUDDA AI Art')+'\n✨ _Created by SUDDA BOT_'}); continue;
    }
    if(command===prefix+'tts'){
     await sock.sendMessage(jid,{text:'🎙️ Voice එක හදනවා... ⏳'});
     const speech=await tts(args);
     await sock.sendMessage(jid,{audio:speech,mimetype:'audio/mpeg',fileName:'sudda-voice.mp3'});
     continue;
    }
    if(command===prefix+'transcribe'){
     const transcript=await transcribe(sock,msg);
     await sock.sendMessage(jid,{text:'📝 '+fancy('Transcription')+'\n\n'+transcript});
     continue;
    }
    if(command===prefix+'toaudio'){
     const audio=await toAudio(sock,msg);
     await sock.sendMessage(jid,{audio,mimetype:'audio/mpeg',fileName:'sudda-audio.mp3'});
     continue;
    }
    if(command===prefix+'tovoice'){
     const audio=await toAudio(sock,msg);
     const voice=await asVoiceNote(audio);
     await sock.sendMessage(jid,{audio:voice,mimetype:'audio/ogg; codecs=opus',ptt:true});
     continue;
    }
    if(command===prefix+'story'){
     if(/^https?:\/\//i.test(args)){
      let result;
      try{
       result=await downloadVideo(args);
       const ext=result.file.split('.').pop().toLowerCase();
       const caption='📲 '+fancy('Public Story')+'\n'+clean(result.title);
       if(['jpg','jpeg','png','webp'].includes(ext)) await sock.sendMessage(jid,{image:{url:result.file},caption});
       else await sock.sendMessage(jid,{video:{url:result.file},caption,mimetype:'video/mp4'});
      }finally{if(result) cleanupDownload(result.dir);}
     }else{
      await sendLatestStory(sock,jid,args);
     }
     continue;
    }
    if(command===prefix+'calc'){await sock.sendMessage(jid,{text:await calculate(args)});continue;}
    if(command===prefix+'qr'){
     const image=await makeQR(args);
     await sock.sendMessage(jid,{image,caption:'🔳 '+fancy('QR Code')+'\n✨ _Created by SUDDA BOT_'}); continue;
    }
    if(command===prefix+'weather'){await sock.sendMessage(jid,{text:await weather(args)});continue;}
    if(command===prefix+'ping'){await sock.sendMessage(jid,{text:'🏓 *Pong!*\n🟢 SUDDA BOT online ⚡'});continue;}
    if(command===prefix+'about'){
     const lines=['💬 WhatsApp multi-purpose bot',...(ownerNumber?['👑 Owner: '+ownerNumber]:[]),'📋 Commands බලන්න: *.menu*'];
     await sock.sendMessage(jid,{text:box('🤖',botName,lines)});continue;
    }
    if(command===prefix+'help') { await sendHome(sock,jid,msg.pushName); continue; }
    await checkAutoReply(sock,msg,jid,input);
   }catch(err){
    console.error('Message handler error:',err);
    const message=err.message?.includes('OPENAI_API_KEY')?'⚙️ AI API key එක configure කරලා නැහැ. Ownerට Railway Variables වල GEMINI_API_KEY (free) එක add කරන්න කියන්න.':'⚠️ '+String(err.message||'වැඩේ කරද්දී ගැටලුවක් ආවා.').slice(0,220);
    await sock.sendMessage(jid,{text:message});
   }
  }
 });
 } catch(error) {
  starting = false;
  console.error('Bot startup failed:',error);
  if(!shuttingDown && !reconnectTimer) reconnectTimer=setTimeout(()=>{reconnectTimer=null;startBot().catch(console.error);},10000);
 }
}

function extractMessageInput(c) {
 // WhatsApp may wrap text inside ephemeral, view-once, or document-with-caption containers.
 for (let i=0; i<5 && c; i++) {
  const wrapped = c.ephemeralMessage?.message || c.viewOnceMessage?.message ||
   c.viewOnceMessageV2?.message || c.viewOnceMessageV2Extension?.message ||
   c.documentWithCaptionMessage?.message;
  if (!wrapped) break;
  c = wrapped;
 }
 const nativeParams = c.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
 let nativeId = '';
 if (nativeParams) {
  try {
   const parsed = typeof nativeParams === 'string' ? JSON.parse(nativeParams) : nativeParams;
   nativeId = parsed.id || parsed.selectedId || parsed.selectedRowId || parsed.rowId || parsed.row_id || parsed.button_id || '';
  } catch { nativeId = ''; }
 }
 return String(c.conversation || c.extendedTextMessage?.text || c.imageMessage?.caption ||
  c.videoMessage?.caption || c.documentMessage?.caption ||
  c.buttonsResponseMessage?.selectedButtonId || c.templateButtonReplyMessage?.selectedId ||
  c.listResponseMessage?.singleSelectReply?.selectedRowId || nativeId || '').trim();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
function shutdown() {
 shuttingDown = true;
 if(reconnectTimer) clearTimeout(reconnectTimer);
 reconnectTimer = null;
 try { activeSocket?.end?.(new Error('Process shutting down')); } catch {}
}

startBot().catch(console.error);
