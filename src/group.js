const settings = new Map();

function getSettings(jid) {
  if (!settings.has(jid)) settings.set(jid, { antiLink: false, welcome: true });
  return settings.get(jid);
}

async function isGroupAdmin(sock, jid, sender) {
  const metadata = await sock.groupMetadata(jid);
  const member = metadata.participants.find(p => p.id === sender);
  return !!member && (member.admin === 'admin' || member.admin === 'superadmin');
}

async function handleGroupCommand(sock, msg, jid, sender, command, args) {
  if (!jid.endsWith('@g.us')) return false;
  const config = getSettings(jid);
  const adminCommands = ['.antilink', '.welcome', '.kick', '.promote', '.demote'];
  if (!adminCommands.includes(command)) return false;
  if (!await isGroupAdmin(sock, jid, sender)) {
    await sock.sendMessage(jid, { text: '⛔ මේ command එක භාවිතා කරන්න Group Admin කෙනෙක් වෙන්න ඕනේ.' });
    return true;
  }
  if (command === '.antilink' || command === '.welcome') {
    const enabled = args.toLowerCase() === 'on';
    if (!['on', 'off'].includes(args.toLowerCase())) {
      await sock.sendMessage(jid, { text: 'භාවිතය: ' + command + ' on/off' });
      return true;
    }
    if (command === '.antilink') config.antiLink = enabled;
    else config.welcome = enabled;
    await sock.sendMessage(jid, { text: (command === '.antilink' ? '🔗 Anti-link ' : '👋 Welcome ') + (enabled ? 'ON' : 'OFF') });
    return true;
  }
  const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.participant;
  const target = mentions[0] || quoted;
  if (!target) {
    await sock.sendMessage(jid, { text: 'User කෙනෙක් mention කරන්න, නැත්නම් එයාගේ message එකට reply කරලා command එක යවන්න.' });
    return true;
  }
  const action = command === '.kick' ? 'remove' : command === '.promote' ? 'promote' : 'demote';
  await sock.groupParticipantsUpdate(jid, [target], action);
  await sock.sendMessage(jid, { text: '✅ Group action completed: ' + action });
  return true;
}

async function checkAntiLink(sock, msg, jid, sender) {
  if (!jid.endsWith('@g.us')) return;
  const config = getSettings(jid);
  if (!config.antiLink) return;
  const body = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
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
