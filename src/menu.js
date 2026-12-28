const menus = {
 home:{title:'🏠 SUDDA BOT | MAIN MENU',body:'ඔබට අවශ්‍ය සේවාව තෝරන්න 👇',buttons:[['menu_sticker','🎨 Sticker Maker'],['menu_media','🎬 Video & Image'],['menu_ai','🤖 AI Features']]},
 more:{title:'📚 MORE FEATURES',body:'තවත් සේවාවක් තෝරන්න 👇',buttons:[['menu_download','📥 Download Center'],['menu_utils','🧰 Daily Utilities'],['menu_group','👥 Group Management']]},
 extras:{title:'✨ EXTRA FEATURES',body:'අමතර සේවා තෝරන්න 👇',buttons:[['menu_voice','🎙️ Sinhala Voice'],['menu_music','🎵 Music & Audio'],['menu_story','📱 Story Downloader']]},
 account:{title:'👑 ACCOUNT & SETTINGS',body:'ගිණුම් සේවා තෝරන්න 👇',buttons:[['menu_premium','💎 Premium Membership'],['menu_auto','💬 Auto Reply & Welcome'],['menu_owner','⚙️ Owner Admin Panel']]}
};
const pages={
 menu_sticker:['🎨 STICKER MAKER','• .sticker — image/video එකක් sticker කරන්න\n• .take — sticker pack/name දෙන්න\n• .toimg — sticker එක image කරන්න'],
 menu_media:['🎬 VIDEO & IMAGE TOOLS','• .toaudio — video එක audio කරන්න\n• .tomp3 — audio extract කරන්න\n• .compress — media compress කරන්න\n• .resize — image resize කරන්න'],
 menu_ai:['🤖 AI FEATURES','• .ai [question] — AI chat\n• .imagine [prompt] — AI image\n• .translate [text] — translate'],
 menu_download:['📥 DOWNLOAD CENTER','• .yt [url] — YouTube download\n• .ig [url] — Instagram media\n• .fb [url] — Facebook media\n• .tt [url] — TikTok media'],
 menu_utils:['🧰 DAILY UTILITIES','• .weather [city] — weather\n• .calc [expression] — calculator\n• .qr [text] — QR code'],
 menu_group:['👥 GROUP MANAGEMENT','• .welcome on/off\n• .antilink on/off\n• .kick @user\n• .promote / .demote'],
 menu_voice:['🎙️ SINHALA VOICE','• .tts [text] — text to speech\n• .transcribe — voice to text'],
 menu_music:['🎵 MUSIC & AUDIO','• .play [song] — search/play\n• .lyrics [song] — lyrics\n• .bass / .nightcore — audio effects'],
 menu_story:['📱 STORY DOWNLOADER','• .status — save supported status media\n• .igstory [url] — supported public story link'],
 menu_premium:['💎 PREMIUM MEMBERSHIP','• .plan — view plans\n• .mypremium — membership status'],
 menu_auto:['💬 AUTO REPLY & WELCOME','• .setwelcome [text]\n• .setgoodbye [text]\n• .autoreply on/off'],
 menu_owner:['⚙️ OWNER ADMIN PANEL','• .broadcast [text]\n• .addprem [number] [days]\n• .delprem [number]\n• .stats — bot statistics']
};
const makeButtons = pairs => pairs.map(([buttonId,label])=>({buttonId,buttonText:{displayText:label},type:1}));
async function sendHome(sock,jid){
 const m=menus.home;
 await sock.sendMessage(jid,{text:'*'+m.title+'*\n\n'+m.body,footer:'SUDDA BOT • Select a category',buttons:makeButtons(m.buttons),headerType:1});
 await sock.sendMessage(jid,{text:'*MORE MENU*\nතවත් සේවාවක් තෝරන්න 👇',buttons:makeButtons([['menu_more','📚 More Features'],['menu_extras','✨ Extra Features'],['menu_account','👑 Account & Settings']]),headerType:1});
}
async function sendCategory(sock,jid,id,isOwner){
 if(id==='menu_home'||id==='menu_back') return sendHome(sock,jid);
 if(['menu_more','menu_extras','menu_account'].includes(id)){
  const m=menus[id.slice(5)];
  return sock.sendMessage(jid,{text:'*'+m.title+'*\n\n'+m.body,footer:'SUDDA BOT',buttons:makeButtons([...m.buttons,['menu_home','🏠 Home']]),headerType:1});
 }
 if(id==='menu_owner'&&!isOwner) return sock.sendMessage(jid,{text:'⛔ මෙම menu එක Bot Ownerට පමණයි.'});
 const p=pages[id]; if(!p) return false;
 return sock.sendMessage(jid,{text:'*'+p[0]+'*\n\n'+p[1],footer:'SUDDA BOT',buttons:makeButtons([['menu_back','⬅️ Back'],['menu_home','🏠 Home']]),headerType:1});
}
module.exports={sendHome,sendCategory};
