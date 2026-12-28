const chats = new Map();

function config(jid) {
  if (!chats.has(jid)) chats.set(jid, { enabled: false, replies: {} });
  return chats.get(jid);
}

async function handleAutoCommand(sock, jid, command, args) {
  const state = config(jid);
  if (command === '.autoreply') {
    if (!['on', 'off'].includes(args.toLowerCase())) {
      await sock.sendMessage(jid, { text: 'භාවිතය: .autoreply on/off' });
      return true;
    }
    state.enabled = args.toLowerCase() === 'on';
    await sock.sendMessage(jid, { text: '💬 Auto reply ' + (state.enabled ? 'ON' : 'OFF') });
    return true;
  }
  if (command === '.setreply') {
    const split = args.split('|');
    if (split.length < 2 || !split[0].trim() || !split.slice(1).join('|').trim()) {
      await sock.sendMessage(jid, { text: 'භාවිතය: .setreply trigger | reply message' });
      return true;
    }
    state.replies[split[0].trim().toLowerCase()] = split.slice(1).join('|').trim().slice(0, 1000);
    await sock.sendMessage(jid, { text: '✅ Auto reply එක save කළා.' });
    return true;
  }
  return false;
}

async function checkAutoReply(sock, msg, jid, text) {
  const state = config(jid);
  if (!state.enabled || !text || text.startsWith('.')) return;
  const lower = text.toLowerCase();
  const match = Object.entries(state.replies).find(([trigger]) => lower.includes(trigger));
  if (match) await sock.sendMessage(jid, { text: match[1] }, { quoted: msg });
}
module.exports = { handleAutoCommand, checkAutoReply };
