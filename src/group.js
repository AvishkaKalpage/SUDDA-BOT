const store = require('./store');
const { prefix } = require('./config');

function getSettings(jid) {
  return store.get('groups', jid, { antiLink: false, welcome: true });
}

async function isGroupAdmin(sock, jid, sender) {
  const metadata = await sock.groupMetadata(jid);
  const member = metadata.participants.find(p => p.id === sender);
  return !!member && (member.admin === 'admin' || member.admin === 'superadmin');
}

async function handleGroupCommand(sock, msg, jid, sender, command, args) {
  if (!jid.endsWith('@g.us')) return false;
  const config = getSettings(jid);
  const adminCommands = [prefix + 'antilink', prefix + 'welcome', prefix + 'kick', prefix + 'promote', prefix + 'demote'];
  if (!adminCommands.includes(command)) return false;
  if (!await isGroupAdmin(sock, jid, sender)) {
    await sock.sendMessage(jid, { text: '⛔ මේ command එක භාවිතා කරන්න Group Admin කෙනෙක් වෙන්න ඕනේ.' });
    return true;
  }
  if (command === prefix + 'antilink' || command === prefix + 'welcome') {
    const enabled = args.toLowerCase() === 'on';
    if (!['on', 'off'].includes(args.toLowerCase())) {
      await sock.sendMessage(jid, { text: 'භාවිතය: ' + command + ' on/off' });
      return true;
    }
    if (command === prefix + 'antilink') config.antiLink = enabled;
    else config.welcome = enabled;
    store.set('groups', jid, config);
    await sock.sendMessage(jid, { text: (command === prefix + 'antilink' ? '🔗 Anti-link ' : '👋 Welcome ') + (enabled ? 'ON' : 'OFF') + ' (saved)' });
    return true;
  }
  const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.participant;
  const target = mentions[0] || quoted;
  if (!target) {
    await sock.sendMessage(jid, { text: 'User කෙනෙක් mention කරන්න, නැත්නම් එයාගේ message එකට reply කරලා command එක යවන්න.' });
    return true;
  }
  const action = command === prefix + 'kick' ? 'remove' : command === prefix + 'promote' ? 'promote' : 'demote';
  await sock.groupParticipantsUpdate(jid, [target], action);
  await sock.sendMessage(jid, { text: '✅ Group action completed: ' + action });
  return true;
}

async function checkAntiLink(sock, msg, jid, sender) {
  if (!jid.endsWith('@g.us')) return;
  const config = getSettings(jid);
  if (!config.antiLink) return;
  const body = msg.message?.conversation || msg.message?.extendedTextMessage?.text || msg.message?.imageMessage?.caption || msg.message?.videoMessage?.caption || '';
  if (!/(https?:\/\/|www\.|chat\.whatsapp\.com\/)/i.test(body)) return;
  try {
    if (await isGroupAdmin(sock, jid, sender)) return;
    await sock.sendMessage(jid, { delete: msg.key });
    await sock.sendMessage(jid, { text: '🚫 Link posting is disabled in this group.' });
  } catch (error) {
    console.error('Anti-link action failed:', error.message);
  }
}

async function handleWelcome(sock, update) {
  const jid = update.id;
  if (!jid.endsWith('@g.us')) return;
  const config = getSettings(jid);
  if (!config.welcome || update.action !== 'add') return;
  for (const participant of update.participants) {
    await sock.sendMessage(jid, { text: '👋 Welcome @' + participant.split('@')[0] + ' to the group!', mentions: [participant] });
  }
}
module.exports = { handleGroupCommand, checkAntiLink, handleWelcome };
