const baileys=require('@whiskeysockets/baileys');
const makeWASocket=baileys.default;
const {useMultiFileAuthState,DisconnectReason}=baileys;
const {Boom}=require('@hapi/boom');
const pino=require('pino'); const qrcode=require('qrcode-terminal');
const {botName,ownerNumber,prefix}=require('./config');
const {sendHome,sendCategory}=require('./menu');
const {makeSticker,stickerToImage}=require('./media');
const {askAI,imagine}=require('./ai');
const {calculate,makeQR,weather}=require('./utilities');
const {handleGroupCommand,checkAntiLink,handleWelcome}=require('./group');
const {handleAutoCommand,checkAutoReply}=require('./autoreply');
const {downloadVideo,cleanupDownload}=require('./downloader');

async function startBot(){
 const {state,saveCreds}=await useMultiFileAuthState('auth_info');
 const sock=makeWASocket({auth:state,logger:pino({level:'silent'}),printQRInTerminal:false,browser:[botName,'Chrome','1.0.0']});
 sock.ev.on('connection.update',({connection,lastDisconnect,qr})=>{
  if(qr) qrcode.generate(qr,{small:true});
  if(connection==='open') console.log('✅ '+botName+' connected!');
  if(connection==='close'){
   const code=new Boom(lastDisconnect?.error)?.output?.statusCode;
   if(code!==DisconnectReason.loggedOut) setTimeout(startBot,3000);
   else console.log('Logged out. Remove auth_info and scan QR again.');
  }
 });
 sock.ev.on('creds.update',saveCreds);
 sock.ev.on('group-participants.update',async update=>{try{await handleWelcome(sock,update);}catch(error){console.error('Welcome handler failed:',error);}});
 sock.ev.on('messages.upsert',async({messages,type})=>{
  if(type!=='notify') return;
  for(const msg of messages){
   if(!msg.message||msg.key.fromMe) continue;
   const jid=msg.key.remoteJid; const sender=(msg.key.participant||jid).split('@')[0].replace(/\D/g,'');
   const isOwner=!!ownerNumber&&sender===ownerNumber; const c=msg.message;
   try{await checkAntiLink(sock,msg,jid,(msg.key.participant||jid));}catch(error){console.error('Anti-link check failed:',error.message);}
   const input=(c.conversation||c.extendedTextMessage?.text||c.imageMessage?.caption||c.videoMessage?.caption||c.documentMessage?.caption||c.buttonsResponseMessage?.selectedButtonId||c.templateButtonReplyMessage?.selectedId||c.listResponseMessage?.singleSelectReply?.selectedRowId||c.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson||'').trim();
   if(!input) continue;
   const command=input.split(/\s+/)[0].toLowerCase();
   const args=input.slice(command.length).trim();
   try{
    if([prefix+'menu','menu','hi','hello'].includes(input.toLowerCase())){await sendHome(sock,jid);continue;}
    if(input.startsWith('menu_')){await sendCategory(sock,jid,input,isOwner);continue;}
    if(jid.endsWith('@g.us') && await handleGroupCommand(sock,msg,jid,(msg.key.participant||jid),command,args)) continue;
    if(await handleAutoCommand(sock,jid,command,args)) continue;
    if(command===prefix+'download'||command===prefix+'dl'){
     if(!args){await sock.sendMessage(jid,{text:'භාවිතය: '+prefix+'dl [video link]'});continue;}
     await sock.sendMessage(jid,{text:'📥 Video එක download කරමින් ඉන්නවා...'});
     let result;
     try{
      result=await downloadVideo(args);
      await sock.sendMessage(jid,{video:{url:result.file},caption:'🎬 '+result.title+'\\nDownloaded by SUDDA BOT',mimetype:'video/mp4'});
     }finally{if(result) cleanupDownload(result.dir);}
     continue;
    }
    if(command===prefix+'sticker'){await makeSticker(sock,msg,jid);continue;}
    if(command===prefix+'toimg'){await stickerToImage(sock,msg,jid);continue;}
    if(command===prefix+'ai'){
     await sock.sendMessage(jid,{text:'🤖 SUDDA AI හිතමින් ඉන්නවා...'});
     await sock.sendMessage(jid,{text:await askAI(args)}); continue;
    }
    if(command===prefix+'imagine'){
     await sock.sendMessage(jid,{text:'🎨 Image එක හදමින් ඉන්නවා...'});
     await sock.sendMessage(jid,{image:await imagine(args),caption:'✨ Created by SUDDA BOT'}); continue;
    }
    if(command===prefix+'calc'){await sock.sendMessage(jid,{text:await calculate(args)});continue;}
    if(command===prefix+'qr'){
     const image=await makeQR(args);
     await sock.sendMessage(jid,{image,caption:'📱 QR created by SUDDA BOT'}); continue;
    }
    if(command===prefix+'weather'){await sock.sendMessage(jid,{text:await weather(args)});continue;}
    if(command===prefix+'ping'){await sock.sendMessage(jid,{text:'🏓 Pong! SUDDA BOT is online.'});continue;}
    if(command===prefix+'about'){await sock.sendMessage(jid,{text:'*'+botName+'*\nWhatsApp multi-purpose bot.\nOwner: '+(ownerNumber||'Not configured')});continue;}
    if(command===prefix+'help') { await sendHome(sock,jid); continue; }
    await checkAutoReply(sock,msg,jid,input);
   }catch(err){
    console.error('Message handler error:',err);
    const message=err.message?.includes('OPENAI_API_KEY')?'⚙️ AI API key එක configure කරලා නැහැ. Ownerට Railway Variables වල OPENAI_API_KEY එක add කරන්න කියන්න.':(command===prefix+'dl'||command===prefix+'download')?'⚠️ '+String(err.message||'Download failed').slice(0,220):'⚠️ වැඩේ කරද්දී ගැටලුවක් ආවා. නැවත උත්සාහ කරන්න.';
    await sock.sendMessage(jid,{text:message});
   }
  }
 });
}
startBot().catch(console.error);
