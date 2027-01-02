const store = require('./store');
const { prefix } = require('./config');

function config(jid) {
  return store.get('autoReplies', jid, { enabled: false, replies: {} });
}

async function handleAutoCommand(sock, jid, command, args) {
  const state = config(jid);
  if (command === prefix + 'autoreply') {
    if (!['on', 'off'].includes(args.toLowerCase())) {
      await sock.sendMessage(jid, { text: '💡 *භාවිතය:* ' + prefix + 'autoreply on/off' });
      return true;
    }
    state.enabled = args.toLowerCase() === 'on';
    store.set('autoReplies', jid, state);
    await sock.sendMessage(jid, { text: '💬 Auto reply ' + (state.enabled ? '*ON* ✅' : '*OFF* ❌') + ' (saved)' });
    return true;
  }
  if (command === prefix + 'setreply') {
    const split = args.split('|');
    if (split.length < 2 || !split[0].trim() || !split.slice(1).join('|').trim()) {
      await sock.sendMessage(jid, { text: '💡 *භාවිතය:* ' + prefix + 'setreply trigger | reply message' });
      return true;
    }
    state.replies[split[0].trim().toLowerCase()] = split.slice(1).join('|').trim().slice(0, 1000);
    store.set('autoReplies', jid, state);
    await sock.sendMessage(jid, { text: '✅ Auto reply එක save කළා.' });
    return true;
  }
  return false;
}

async function checkAutoReply(sock, msg, jid, text) {
  const state = config(jid);
  if (!state.enabled || !text || text.startsWith(prefix)) return;
  const lower = text.toLowerCase();
  const match = Object.entries(state.replies).find(([trigger]) => lower.includes(trigger));
  if (match) await sock.sendMessage(jid, { text: match[1] }, { quoted: msg });
}
module.exports = { handleAutoCommand, checkAutoReply };
