const express = require('express');
const app = express();

app.get('/', (req, res) => {
  res.send('Bot is running');
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Server started');
});
const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs');

const token = '8819877050:AAGY4RL-sanPvfyzLLIGyTcVSODAXkizCrU';
const adminChatId = 8314964619;
const supportUsername = '@CarhubRO';

const bot = new TelegramBot(token, { polling: true });

const dbFile = './database.json';

let db = {
    users: {},
    orders: []
};

if (fs.existsSync(dbFile)) {
    db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
}

function saveDb() {
    fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));
}

function getUser(msg) {
    const id = String(msg.chat.id);

    if (!db.users[id]) {
        db.users[id] = {
            id: id,
            username: msg.from.username ? '@' + msg.from.username : 'no_username',
            firstName: msg.from.first_name || '',
            credits: 0
        };
        saveDb();
    }

    return db.users[id];
}

function statusIcon(status) {
    if (status === 'Noua') return '🔴 NOUA';
    if (status === 'Finalizata') return '🟢 FINALIZATA';
    if (status === 'Anulata') return '⚫ ANULATA';
    return status;
}

const userSteps = {};
const adminSteps = {};

const mainMenu = {
    reply_markup: {
        keyboard: [
            ['🔍 Cerere noua'],
            ['💰 Soldul meu', '💳 Cumpara credite'],
            ['📋 Tarife', '📦 Cererile mele'],
            ['📞 Suport']
        ],
        resize_keyboard: true
    }
};

bot.onText(/\/start/, function (msg) {
    getUser(msg);

    bot.sendMessage(
        msg.chat.id,
        'Bine ai venit la VIN OEM Expert 🚗\n\nAlege o optiune din meniu:',
        mainMenu
    );
});

bot.onText(/\/add (.+)/, function (msg, match) {
    if (msg.chat.id !== adminChatId) {
        bot.sendMessage(msg.chat.id, 'Nu aveti acces la aceasta comanda.');
        return;
    }

    const parts = match[1].split(' ');
    const userId = String(parts[0]);
    const credits = Number(parts[1]);

    if (!userId || isNaN(credits) || credits <= 0) {
        bot.sendMessage(adminChatId, 'Format corect: /add USER_ID CREDITE');
        return;
    }

    if (!db.users[userId]) {
        bot.sendMessage(adminChatId, 'Clientul nu exista in baza. Clientul trebuie sa apese /start mai intai.');
        return;
    }

    db.users[userId].credits += credits;
    saveDb();

    bot.sendMessage(adminChatId, '✅ Credite adaugate.\n\nClient ID: ' + userId + '\nCredite: ' + credits + '\nSold nou: ' + db.users[userId].credits);

    bot.sendMessage(userId, '✅ Plata confirmata.\n\nAu fost adaugate ' + credits + ' credite.\nSold actual: ' + db.users[userId].credits, mainMenu);
});

bot.on('callback_query', function (query) {
    const chatId = query.message.chat.id;
    const data = query.data;

    if (chatId !== adminChatId) {
        bot.answerCallbackQuery(query.id, { text: 'Nu aveti acces.' });
        return;
    }

    if (data.startsWith('answer_')) {
        const orderId = Number(data.replace('answer_', ''));
        const order = db.orders.find(function (o) {
            return o.id === orderId;
        });

        if (!order) {
            bot.answerCallbackQuery(query.id, { text: 'Cererea nu exista.' });
            return;
        }

        adminSteps[chatId] = {
            step: 'waiting_answer',
            orderId: orderId
        };

        bot.sendMessage(
            chatId,
            'Trimite raspunsul pentru cererea #' + orderId + '.\n\nExemplu:\nOEM: 123456789\nAnalogi:\n1. Bosch - ...\n2. Mahle - ...'
        );

        bot.answerCallbackQuery(query.id);
        return;
    }

    if (data.startsWith('cancel_')) {
        const orderId = Number(data.replace('cancel_', ''));
        const order = db.orders.find(function (o) {
            return o.id === orderId;
        });

        if (!order) {
            bot.answerCallbackQuery(query.id, { text: 'Cererea nu exista.' });
            return;
        }

        order.status = 'Anulata';
        saveDb();

        bot.sendMessage(order.userId, '⚫ Cererea #' + orderId + ' a fost anulata. Pentru detalii contactati suportul: ' + supportUsername);
        bot.sendMessage(chatId, '⚫ Cererea #' + orderId + ' a fost anulata.');
        bot.answerCallbackQuery(query.id);
        return;
    }
});

bot.on('message', function (msg) {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (!text) return;
    if (text === '/start') return;
    if (text.startsWith('/add')) return;

    if (adminSteps[chatId] && adminSteps[chatId].step === 'waiting_answer') {
        const orderId = adminSteps[chatId].orderId;
        const order = db.orders.find(function (o) {
            return o.id === orderId;
        });

        if (!order) {
            bot.sendMessage(chatId, 'Cererea nu exista.');
            delete adminSteps[chatId];
            return;
        }

        order.status = 'Finalizata';
        order.answer = text;
        saveDb();

        bot.sendMessage(
            order.userId,
            '✅ Raspuns pentru cererea #' + order.id + '\n\nVIN: ' + order.vin + '\nPiesa: ' + order.part + '\n\n' + text,
            mainMenu
        );

        bot.sendMessage(chatId, '🟢 CERERE FINALIZATA #' + order.id + '\n\nRaspunsul a fost trimis clientului.');
        delete adminSteps[chatId];
        return;
    }

    const user = getUser(msg);

    if (text === '💰 Soldul meu') {
        bot.sendMessage(chatId, '💰 Soldul dvs.: ' + user.credits + ' credite');
        return;
    }

    if (text === '💳 Cumpara credite') {
        bot.sendMessage(
            chatId,
            '💳 Pentru reincarcarea soldului, scrieti in privat la ' + supportUsername + ':\n\n' +
            '1. ID-ul dvs:\n' + user.id + '\n\n' +
            '2. Cate credite doriti:\n5 / 10 / 20\n\n' +
            '3. Atasati screenshot-ul platii.\n\n' +
            'Dupa verificare, creditele vor fi adaugate manual.'
        );

        bot.sendMessage(
            adminChatId,
            '💳 CERERE REINCARCARE CREDITE\n\nID: ' + user.id + '\nUsername: ' + user.username + '\nNume: ' + user.firstName + '\nSold actual: ' + user.credits
        );
        return;
    }

    if (text === '📋 Tarife') {
        bot.sendMessage(
            chatId,
            '📋 Tarife:\n\n1 credit - Cod OEM\n3 credite - Cod OEM + 5 analogi\n5 credite - Cod OEM + 5 analogi + recomandare scurta'
        );
        return;
    }

    if (text === '📦 Cererile mele') {
        const myOrders = db.orders.filter(function (order) {
            return order.userId === String(chatId);
        });

        if (myOrders.length === 0) {
            bot.sendMessage(chatId, 'Momentan nu aveti cereri.');
            return;
        }

        let message = '📦 Cererile dvs.:\n\n';

        myOrders.slice(-10).forEach(function (order) {
            message += statusIcon(order.status) + '\n';
            message += 'Cerere #' + order.id + '\n';
            message += 'VIN: ' + order.vin + '\n';
            message += 'Piesa: ' + order.part + '\n';
            message += 'Serviciu: ' + order.tariffName + '\n\n';
        });

        bot.sendMessage(chatId, message);
        return;
    }

    if (text === '📞 Suport') {
        bot.sendMessage(chatId, '📞 Pentru suport scrieti aici: ' + supportUsername);
        return;
    }

    if (text === '🔍 Cerere noua') {
        userSteps[chatId] = { step: 'waiting_vin' };
        bot.sendMessage(chatId, 'Introduceti seria VIN a automobilului:');
        return;
    }

    if (userSteps[chatId] && userSteps[chatId].step === 'waiting_vin') {
        userSteps[chatId].vin = text.trim().toUpperCase();
        userSteps[chatId].step = 'waiting_part';
        bot.sendMessage(chatId, 'Ce piesa cautati?\n\nExemplu: filtru ulei, disc frana, brat suspensie.');
        return;
    }

    if (userSteps[chatId] && userSteps[chatId].step === 'waiting_part') {
        userSteps[chatId].part = text.trim();
        userSteps[chatId].step = 'waiting_tariff';
        bot.sendMessage(chatId, 'Alegeti serviciul:\n\n1 - Cod OEM: 1 credit\n2 - Cod OEM + 5 analogi: 3 credite\n3 - Expert: 5 credite\n\nScrieti 1, 2 sau 3.');
        return;
    }

    if (userSteps[chatId] && userSteps[chatId].step === 'waiting_tariff') {
        let cost = 0;
        let tariffName = '';

        if (text === '1') {
            cost = 1;
            tariffName = 'Cod OEM';
        }

        if (text === '2') {
            cost = 3;
            tariffName = 'Cod OEM + 5 analogi';
        }

        if (text === '3') {
            cost = 5;
            tariffName = 'Expert';
        }

        if (cost === 0) {
            bot.sendMessage(chatId, 'Alegeti 1, 2 sau 3.');
            return;
        }

        if (user.credits < cost) {
            bot.sendMessage(chatId, 'Nu aveti suficiente credite.\n\nSold actual: ' + user.credits + '\nNecesare: ' + cost + '\n\nApasati "💳 Cumpara credite".', mainMenu);
            return;
        }

        user.credits -= cost;

        const orderData = userSteps[chatId];
        const orderId = db.orders.length + 1;

        const order = {
            id: orderId,
            userId: String(chatId),
            username: user.username,
            firstName: user.firstName,
            vin: orderData.vin,
            part: orderData.part,
            tariffName: tariffName,
            cost: cost,
            status: 'Noua',
            date: new Date().toISOString(),
            answer: ''
        };

        db.orders.push(order);
        saveDb();

        bot.sendMessage(
            chatId,
            '✅ Cererea dvs. a fost inregistrata.\n\nCerere #' + orderId + '\nVIN: ' + order.vin + '\nPiesa: ' + order.part + '\nServiciu: ' + tariffName + '\nCredite folosite: ' + cost + '\nSold ramas: ' + user.credits + '\n\nTimp de procesare: pana la 24 ore.',
            mainMenu
        );

        bot.sendMessage(
            adminChatId,
            '🔴 CERERE NOUA #' + orderId + '\n\nClient: ' + user.firstName + '\nUsername: ' + user.username + '\nID client: ' + chatId + '\n\nVIN: ' + order.vin + '\nPiesa: ' + order.part + '\nServiciu: ' + tariffName + '\nCost: ' + cost + ' credite\nSold client: ' + user.credits,
            {
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: '✍️ Raspunde', callback_data: 'answer_' + orderId },
                            { text: '❌ Anuleaza', callback_data: 'cancel_' + orderId }
                        ]
                    ]
                }
            }
        );

        delete userSteps[chatId];
        return;
    }

    bot.sendMessage(chatId, 'Alegeti o optiune din meniu.', mainMenu);
});

console.log('Botul a pornit...');