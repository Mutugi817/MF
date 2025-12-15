// server.js

const express = require('express');
const { 
    default: makeWASocket, 
    useMultiFileAuthState, 
    DisconnectReason, 
    fetchLatestBaileysVersion,
    isJidGroup,
    WAMessageStubType,
} = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');
const QRCode = require('qrcode');
const fs = require('fs');

const app = express();
const PORT = 3000;
const AUTH_FOLDER = 'auth_info_baileys'; 
const logger = pino({ level: 'silent' });

app.use(express.json());

// --- Global State ---
let sock = null;
let qrBase64 = null;
let connectionStatus = 'Connecting...';

// --- Connection Logic ---

async function connectToWhatsApp() {
    console.log('Starting Baileys connection...');
    
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_FOLDER);
    const { version } = await fetchLatestBaileysVersion();
    
    sock = makeWASocket({
        version,
        logger,
        printQRInTerminal: false,
        auth: state,
    });
    
    // --- Event Listeners ---
    
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr, isNewLogin } = update;
        
        if (qr) {
            // New QR code received - convert to Base64 for the frontend
            console.log('QR Code received. Sending to frontend...');
            qrBase64 = await QRCode.toDataURL(qr);
            connectionStatus = 'Scan QR Code to connect.';
        }
        
        if (connection === 'open') {
            console.log('✅ Connection opened successfully!');
            connectionStatus = 'Connected!';
            qrBase64 = null; // Clear QR once connected
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error instanceof Boom)
                ? lastDisconnect.error.output.statusCode !== DisconnectReason.loggedOut
                : true;
            
            console.log('Connection closed. Reason:', lastDisconnect.error?.output?.statusCode);
            connectionStatus = `Disconnected: ${lastDisconnect.error?.output?.statusCode}`;

            if (shouldReconnect) {
                console.log('Attempting to reconnect...');
                connectToWhatsApp();
            } else {
                console.log('🚫 Logged out. Manual intervention required.');
                connectionStatus = 'Logged Out. Delete auth_info_baileys and restart.';
            }
        }
    });

    sock.ev.on('creds.update', saveCreds);

    // --- Incoming Messages/Uploads ---
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type === 'notify') {
            for (const msg of messages) {
                if (!msg.key.fromMe && !isJidGroup(msg.key.remoteJid)) {
                    const sender = msg.key.remoteJid;
                    const messageType = Object.keys(msg.message || {})[0];
                    
                    console.log(`\n--- Incoming Message from ${sender} (Type: ${messageType}) ---`);
                    
                    // Logic to check for uploaded media (documents, images, etc.)
                    if (messageType.endsWith('Message')) {
                        console.log(`User uploaded a file (Type: ${messageType}). NOTIFYING ADMIN!`);
                        
                        // Example: Send a simple confirmation back to the user
                        await sock.sendMessage(sender, { text: 'Thank you for your upload! The admin has been notified.' });
                        
                        // *** YOUR NOTIFICATION LOGIC GOES HERE (e.g., Send email, log to DB) ***
                    }
                }
            }
        }
    });
}

// --- API Endpoints for Frontend ---

// 1. Get Connection Status and QR Code
app.get('/api/whatsapp/status', (req, res) => {
    res.json({
        status: connectionStatus,
        qrCode: qrBase64 // Will be null if connected
    });
});

// 2. Send PDF Document API
// Example usage from frontend: 
// fetch('/api/whatsapp/send/pdf', { 
//    method: 'POST', 
//    headers: { 'Content-Type': 'application/json' },
//    body: JSON.stringify({ 
//        to: '254700000000@s.whatsapp.net', 
//        filePath: './documents/sample.pdf', 
//        filename: 'My_Document.pdf',
//        caption: 'Here is the file you requested.'
//    })
// })
app.post('/api/whatsapp/send/pdf', async (req, res) => {
    if (connectionStatus !== 'Connected!') {
        return res.status(503).json({ success: false, message: 'WhatsApp client is not connected.' });
    }

    const { to, filePath, filename, caption } = req.body;

    if (!to || !filePath || !fs.existsSync(filePath)) {
        return res.status(400).json({ success: false, message: 'Missing recipient, file path, or file does not exist.' });
    }

    try {
        const fileBuffer = fs.readFileSync(filePath);

        await sock.sendMessage(to, {
            document: fileBuffer,
            mimetype: 'application/pdf',
            fileName: filename,
            caption: caption || ''
        });
        
        res.json({ success: true, message: `PDF sent to ${to}` });

    } catch (error) {
        console.error('Error sending PDF:', error);
        res.status(500).json({ success: false, message: 'Failed to send PDF.', error: error.message });
    }
});


// --- Start Server and Connect ---
connectToWhatsApp();

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('Frontend should hit /api/whatsapp/status to get QR code.');
});