const store = require('./store');
const { prefix, botName } = require('./config');
const { box, fancy } = require('./style');

function premiumRecord(jid) {
  return store.get('premium', jid, null);
}

function isPremium(jid) {
  const record = premiumRecord(jid);
  return !!record && Number(record.expiresAt) > Date.now();
}

async function handleAdminCommand(sock, msg, jid, command, args, isOwner) {
  if (command === prefix + 'owner') {
    if (!isOwner) {
      await sock.sendMessage(jid, { text: '⛔ මේ panel එක Bot Ownerට පමණයි.' });
      return true;
    }
    await sock.sendMessage(jid, {
      text: box('👑', 'Owner Panel', ['🤖 ' + botName]) + '\n\n' +
        '➕ ' + prefix + 'premium add @user [days] — Premium ලබාදෙන්න\n' +
        '➖ ' + prefix + 'premium remove @user — Premium ඉවත් කරන්න\n' +
        '📋 ' + prefix + 'premium list — Premium members බලන්න\n' +
        '📨 ' + prefix + 'premium requests — Membership requests බලන්න\n' +
        '📊 ' + prefix + 'premium status — ඔබේ status බලන්න\n\n' +
        '⚙️ Premium grants manual owner control යටතේයි.'
    });
    return true;
  }

  if (command !== prefix + 'premium') return false;
  const parts = args.trim().split(/\s+/).filter(Boolean);
  const action = parts.shift() || 'status';
  const rest = parts;
  const requester = msg.key.participant || jid;
  if (action === 'request') {
    const requests = store.get('premium', 'requests', []);
    const next = requests.filter(item => item.jid !== requester);
    next.push({ jid: requester, requestedAt: Date.now() });
    store.set('premium', 'requests', next);
    await sock.sendMessage(jid, { text: '💎 Premium request එක Ownerට යැව්වා ✅ Owner review කළාම update එකක් ලැබෙයි.' });
    return true;
  }
  if (action === 'status') {
    const record = premiumRecord(requester);
    const active = isPremium(requester);
    const expiry = active ? new Date(record.expiresAt).toLocaleString('en-GB', { timeZone: 'Asia/Colombo' }) : '';
    await sock.sendMessage(jid, {
      text: active ? '💎 ' + fancy('Premium') + ' *ACTIVE* ✅\n📅 Expire: ' + expiry : '🆓 Premium status: *FREE*\n💎 Premium ඉල්ලන්න: ' + prefix + 'premium request'
    });
    return true;
  }

  if (!isOwner) {
    await sock.sendMessage(jid, { text: '⛔ Premium members manage කරන්න Bot Ownerට පමණයි.' });
    return true;
  }

  if (action === 'requests') {
    const requests = store.get('premium', 'requests', []);
    await sock.sendMessage(jid, {
      text: requests.length
        ? '📨 ' + fancy('Premium Requests') + ' (' + requests.length + ')\n' + requests.map((item, i) =>
            (i + 1) + '. ' + item.jid.split('@')[0] + ' — ' +
            new Date(item.requestedAt).toLocaleDateString('en-GB')
          ).join('\n')
        : 'Pending Premium requests නැහැ.'
    });
    return true;
  }

  if (action === 'list') {
    const members = store.get('premium', 'members', []);
    const active = members.filter(item => Number(item.expiresAt) > Date.now());
    await sock.sendMessage(jid, {
      text: active.length
        ? '💎 ' + fancy('Premium Members') + ' (' + active.length + ')\n' + active.map((item, i) =>
            (i + 1) + '. ' + item.jid.split('@')[0] + ' — ' +
            new Date(item.expiresAt).toLocaleDateString('en-GB')
          ).join('\n')
        : 'දැනට active Premium members නැහැ.'
    });
    return true;
  }

  if (!['add', 'remove'].includes(action)) {
    await sock.sendMessage(jid, { text: '💡 *භාවිතය:*\n' + prefix + 'premium request\n' + prefix + 'premium status\n' + prefix + 'premium add @user [days]\n' + prefix + 'premium remove @user\n' + prefix + 'premium list\n' + prefix + 'premium requests' });
    return true;
  }

  const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const phone = rest.find(value => /^\d{9,15}$/.test(value));
  const target = mentions[0] || (phone ? phone.replace(/\D/g, '') + '@s.whatsapp.net' : '');
  if (!target || !target.includes('@s.whatsapp.net')) {
    await sock.sendMessage(jid, { text: '👤 User කෙනෙක් mention කරන්න හෝ country code සමඟ number එක දෙන්න.' });
    return true;
  }

  const members = store.get('premium', 'members', []);
  if (action === 'remove') {
    store.set('premium', target, { expiresAt: 0, updatedAt: Date.now() });
    store.set('premium', 'members', members.filter(item => item.jid !== target));
    store.set('premium', 'requests', store.get('premium', 'requests', []).filter(item => item.jid !== target));
    await sock.sendMessage(jid, { text: '➖ ' + target.split('@')[0] + ' ගේ Premium ඉවත් කළා.' });
    return true;
  }

  const daysToken = rest.find(value => /^\d+$/.test(value) && value !== phone);
  const days = Math.min(3650, Math.max(1, Number(daysToken || 30)));
  const expiresAt = Date.now() + days * 24 * 60 * 60 * 1000;
  store.set('premium', target, { expiresAt, updatedAt: Date.now() });
  const nextMembers = members.filter(item => item.jid !== target);
  nextMembers.push({ jid: target, expiresAt });
  store.set('premium', 'members', nextMembers);
  store.set('premium', 'requests', store.get('premium', 'requests', []).filter(item => item.jid !== target));
  await sock.sendMessage(jid, { text: '💎 ' + target.split('@')[0] + ' ට දින ' + days + 'ක Premium ලබාදුන්නා ✅' });
  return true;
}

module.exports = { handleAdminCommand, isPremium, premiumRecord };
