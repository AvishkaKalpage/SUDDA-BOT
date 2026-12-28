const baileys=require('@whiskeysockets/baileys');
const makeWASocket=baileys.default;
const {useMultiFileAuthState,DisconnectReason}=baileys;
const {Boom}=require('@hapi/boom');
const pino=require('pino'); const qrcode=require('qrcode-terminal');
const {botName,ownerNumber,prefix}=require('./config');
const {sendHome,sendCategory}=require('./menu');
const {makeSticker,stickerToImage}=require('./media');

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
 sock.ev.on('messages.upsert',async({messages,type})=>{
  if(type!=='notify') return;
  for(const msg of messages){
   if(!msg.message||msg.key.fromMe) continue;
   const jid=msg.key.remoteJid; const sender=(msg.key.participant||jid).split('@')[0].replace(/\\D/g,'');
   const isOwner=!!ownerNumber&&sender===ownerNumber; const c=msg.message;
   const input=(c.conversation||c.extendedTextMessage?.text||c.imageMessage?.caption||c.videoMessage?.caption||c.buttonsResponseMessage?.selectedButtonId||c.templateButtonReplyMessage?.selectedId||c.listResponseMessage?.singleSelectReply?.selectedRowId||'').trim();
   if(!input) continue;
   const command=input.split(/\\s+/)[0].toLowerCase();
   try{
    if([prefix+'menu','menu','hi','hello'].includes(input.toLowerCase())){await sendHome(sock,jid);continue;}
    if(input.startsWith('menu_')){await sendCategory(sock,jid,input,isOwner);continue;}
    if(command===prefix+'sticker'){await makeSticker(sock,msg,jid);continue;}
    if(command===prefix+'toimg'){await stickerToImage(sock,msg,jid);continue;}
    if(command===prefix+'ping'){await sock.sendMessage(jid,{text:'🏓 Pong! SUDDA BOT is online.'});continue;}
    if(command===prefix+'about'){await sock.sendMessage(jid,{text:'*'+botName+'*\\nWhatsApp multi-purpose bot.\\nOwner: '+(ownerNumber||'Not configured')});continue;}
    if(command===prefix+'help') await sendHome(sock,jid);
   }catch(err){console.error('Message handler error:',err);await sock.sendMessage(jid,{text:'⚠️ Error එකක් ආවා. නැවත උත්සාහ කරන්න.'});}
  }
 });
}
startBot().catch(console.error);
