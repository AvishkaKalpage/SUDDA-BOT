require('dotenv').config();
module.exports = { botName: process.env.BOT_NAME || 'SUDDA BOT', ownerNumber: (process.env.OWNER_NUMBER || '').replace(/\\D/g, ''), prefix: process.env.PREFIX || '.' };
