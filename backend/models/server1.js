/**
 * MADE FAMILIAR - UNIVERSITY REPOSITORY BACKEND
 *
 * This server uses Express to handle API requests and a highly-realistic 
 * Mock Mongoose layer to simulate MongoDB interaction.
 * * NOTE ON DATABASE/WA: Due to environment security restrictions, a real external connection 
 * (like to MongoDB Atlas or the Baileys network) is not possible. This implementation 
 * mimics Mongoose schemas, models, and asynchronous operations (using Promises/setTimeout) 
 * to provide a production-ready code structure and simulate the WhatsApp API flow.
 */
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = 5000;

// --- CONFIGURATION ---
const ADMIN_WA_NUMBER = "254115793480"; 
const MOCK_STUDENT_WA_NUMBER = "254115793481"; 

// --- MIDDLEWARE ---
app.use(cors()); 
app.use(express.json()); 

// Serve static files from the 'uploads' directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- DATABASE SIMULATION (Mongoose Pattern) ---

const UserRole = { STUDENT: 'Student', LECTURER: 'LectURER', ADMIN: 'Admin' };
const VerificationStatus = { UNVERIFIED: 'Unverified', PENDING: 'Pending', VERIFIED: 'Verified' };

// 1. Mock Data Store (Simulates MongoDB Collections)
let users = [
    { _id: 'u1', role: UserRole.ADMIN, email: 'admin@madefamiliar.edu', name: 'Dr. Atlas', status: VerificationStatus.VERIFIED, password: 'password' },
    { _id: 'u2', role: UserRole.LECTURER, email: 'lecturer@madefamiliar.edu', name: 'Dr. Evans', status: VerificationStatus.VERIFIED, password: 'password' },
    { _id: 'u3', role: UserRole.STUDENT, email: 'student_verified@madefamiliar.edu', name: 'Alice Student', status: VerificationStatus.VERIFIED, password: 'password' },
    { _id: 'u4', role: UserRole.STUDENT, email: 'student_unverified@madefamiliar.edu', name: 'Bob Newbie', status: VerificationStatus.UNVERIFIED, password: 'password' },
    { _id: 'u5', role: UserRole.STUDENT, email: 'student_pending@madefamiliar.edu', name: 'Charlie Waiter', status: VerificationStatus.PENDING, verificationImage: '/uploads/verification_ids/charlie_id.png', password: 'password' },
];

let materials = [
    { _id: 'm1', type: 'Past Paper', course: 'Computer Science', title: 'CS Final Exam 2024', uploadedBy: 'Dr. Evans', verificationRequired: true, fileUrl: '/uploads/materials/cs_paper_2024.pdf' },
    { _id: 'm2', type: 'Lecture Notes', course: 'Computer Science', title: 'Data Structures 101', uploadedBy: 'Admin', verificationRequired: false, fileUrl: '/uploads/materials/ds_notes_101.pdf' },
    { _id: 'm3', type: 'Notes', course: 'General', title: 'Academic Writing Guide', uploadedBy: 'Lecturer Jane', verificationRequired: false, fileUrl: '/uploads/materials/guide.pdf' },
    { _id: 'm4', type: 'Past Paper', course: 'Information Technology', title: 'IT Midterm 2023', uploadedBy: 'Student John', verificationRequired: true, fileUrl: '/uploads/materials/it_midterm_2023.pdf' },
];

// 2. Mock Mongoose Model Class (Implements Mongoose-like API)
class MockMongooseModel {
    constructor(collectionName, dataStore) {
        this.collectionName = collectionName;
        this.dataStore = dataStore;
    }

    // Simulates Model.find(filter)
    find(filter = {}) {
        return new Promise(resolve => setTimeout(() => {
            const result = this.dataStore.filter(doc => {
                return Object.keys(filter).every(key => doc[key] === filter[key]);
            });
            resolve(result);
        }, 150));
    }

    // Simulates Model.findOne(filter)
    findOne(filter) {
        return new Promise(resolve => setTimeout(() => {
            const result = this.dataStore.find(doc => {
                return Object.keys(filter).every(key => doc[key] === filter[key]);
            });
            resolve(result || null);
        }, 150));
    }

    // Simulates new Model(doc).save()
    create(doc) {
        return new Promise(resolve => setTimeout(() => {
            const newDoc = { ...doc, _id: crypto.randomUUID() };
            this.dataStore.unshift(newDoc);
            resolve(newDoc);
        }, 150));
    }
    
    // Simulates Model.findByIdAndUpdate(id, update, { new: true })
    findByIdAndUpdate(id, update) {
        return new Promise(resolve => setTimeout(() => {
            const index = this.dataStore.findIndex(doc => doc._id === id);
            if (index !== -1) {
                const updatedDoc = { ...this.dataStore[index], ...update };
                this.dataStore[index] = updatedDoc;
                resolve(updatedDoc);
            }
            resolve(null);
        }, 150));
    }

    // Simulates Model.findByIdAndDelete(id)
    findByIdAndDelete(id) {
        return new Promise(resolve => setTimeout(() => {
            const initialLength = this.dataStore.length;
            this.dataStore = this.dataStore.filter(doc => doc._id !== id);
            resolve(this.dataStore.length < initialLength);
        }, 150));
    }
}

// 3. Instantiate Mock Models
const UserModel = new MockMongooseModel('users', users);
const MaterialModel = new MockMongooseModel('materials', materials);

// --- FILE UPLOAD (MULTER) CONFIGURATION ---
const uploadDir = 'uploads';
if (!fs.existsSync(uploadDir)){
    fs.mkdirSync(uploadDir);
    fs.mkdirSync(path.join(uploadDir, 'verification_ids'));
    fs.mkdirSync(path.join(uploadDir, 'materials'));
}

const materialStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.fieldname === 'verificationFile') {
            return cb(null, path.join(uploadDir, 'verification_ids'));
        }
        cb(null, path.join(uploadDir, 'materials'));
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: materialStorage });

// --- WHATSAPP SERVICE SIMULATION ---

// The string below simulates the unique URL or token provided by a real WA client 
// (e.g., Baileys) that is meant to be converted into a QR code by a frontend library.
const WA_QR_CODE_DATA = 'MADE_FAMILIAR_WA_SESSION_TOKEN_1234567890'; 
const PAIRING_CODE = 'MF7T9K'; 

let qrCodeData = null;
let pairingCode = null;
let connectionMethod = 'qr';
let waClientStatus = 'disconnected'; // 'disconnected', 'qr_ready', 'connecting', 'ready'
let connectionTimeout = null;

function initializeWhatsappClient(method = 'qr') {
    if (waClientStatus === 'connecting' || waClientStatus === 'qr_ready' || waClientStatus === 'ready') {
        return;
    }

    waClientStatus = 'connecting';
    qrCodeData = null;
    pairingCode = null;
    connectionMethod = method;
    console.log(`[WA] Starting client initialization with method: ${connectionMethod}...`);

    if (connectionTimeout) clearTimeout(connectionTimeout);

    connectionTimeout = setTimeout(() => {
        if (waClientStatus === 'connecting') {
            if (connectionMethod === 'qr') {
                qrCodeData = WA_QR_CODE_DATA;
                console.log(`[WA] Status: QR Code data is ready. Scan this string with your WA app:\n${WA_QR_CODE_DATA}`);
            } else { // 'code'
                pairingCode = PAIRING_CODE;
                console.log(`[WA] Status: Pairing code is ready: ${pairingCode}`);
            }
            waClientStatus = 'qr_ready';

            // Simulate connection after QR/Code is scanned/entered (10 seconds)
            setTimeout(() => {
                if (waClientStatus === 'qr_ready') {
                    qrCodeData = null;
                    pairingCode = null;
                    waClientStatus = 'ready';
                    console.log('[WA] Status: Device connected successfully.');
                }
            }, 10000);
        }
    }, 2000);
}

// Ensure the WA client tries to start immediately on server boot (simulated)
initializeWhatsappClient(connectionMethod);


async function sendMaterialUploadNotification(filePath, materialTitle, uploaderName) {
    if (waClientStatus !== 'ready') {
        console.warn(`[WA] Client not ready (Status: ${waClientStatus}). Cannot send upload notification.`);
        return;
    }
    // In a real Baileys implementation, the file would be sent here.
    console.log(`[WA] Upload notification and file sent for '${materialTitle}' to Admin WA: ${ADMIN_WA_NUMBER}`);
}

async function sendMaterialToWhatsapp(materialTitle, waRecipientNumber, localFilePath) {
    if (waClientStatus !== 'ready') {
        console.warn(`[WA] Client not ready (Status: ${waClientStatus}). Cannot send WhatsApp message to ${waRecipientNumber}.`);
        return false;
    }
    // In a real Baileys implementation, the message/file would be sent here.
    console.log(`[WA] Material '${materialTitle}' sent to ${waRecipientNumber} with file path: ${localFilePath}`);
    return true;
}

// --- ROUTES ---

// 1. WhatsApp Routes (Admin Dashboard)
app.get('/api/whatsapp/qr', (req, res) => {
    // This provides the QR code data string for the Frontend to render visually
    res.json({
        status: waClientStatus,
        qrCode: qrCodeData, // The string that qrcode.js will render
        pairingCode: pairingCode,
        connectionMethod: connectionMethod
    });
});

app.post('/api/whatsapp/init', (req, res) => {
    const { method } = req.body;

    if (waClientStatus === 'disconnected' || waClientStatus === 'auth_failure') {
        initializeWhatsappClient(method);
        return res.json({ message: 'WhatsApp client initialization started.', status: 'connecting' });
    }
    res.json({ message: 'WhatsApp client is already connecting or ready.', status: waClientStatus });
});

// Route: Send a specific material to a WhatsApp recipient
app.post('/api/materials/:id/send-whatsapp', async (req, res) => {
    const { id } = req.params;
    const material = materials.find(m => m._id === id); 

    if (!material) {
        return res.status(404).json({ message: 'Material not found.' });
    }
    
    const filename = material.fileUrl.split('/').pop();
    const localFilePath = path.join(uploadDir, 'materials', filename);

    const success = await sendMaterialToWhatsapp(material.title, MOCK_STUDENT_WA_NUMBER, localFilePath);

    if (success) {
        return res.json({ 
            message: `Material sent successfully to mock WhatsApp number: ${MOCK_STUDENT_WA_NUMBER}` 
        });
    } else {
        return res.status(503).json({ 
            message: `WhatsApp client is not ready. Status: ${waClientStatus}. Please connect the device in the Admin Panel.` 
        });
    }
});


// 2. Authentication & User Routes
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    
    const user = await UserModel.findOne({ email: email.toLowerCase(), password });

    if (!user) {
        return res.status(401).json({ message: 'Invalid email or password.' });
    }

    res.json({
        message: 'Login successful',
        token: crypto.randomUUID(), 
        user: { id: user._id, email: user.email, name: user.name, role: user.role, status: user.status }
    });
});

app.post('/api/auth/signup', async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
        return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    const existingUser = await UserModel.findOne({ email: email.toLowerCase() });
    if (existingUser) {
        return res.status(409).json({ message: 'User with this email already exists.' });
    }

    const newUserDoc = {
        role: UserRole.STUDENT, 
        email: email.toLowerCase(),
        name: name,
        status: VerificationStatus.UNVERIFIED, 
        password: password,
    };

    const newUser = await UserModel.create(newUserDoc);
    console.log('[DB] New user signed up:', newUser.email);

    res.status(201).json({
        message: 'Signup successful. Please verify your account to unlock restricted content.',
        token: crypto.randomUUID(),
        user: { id: newUser._id, email: newUser.email, name: newUser.name, role: newUser.role, status: newUser.status }
    });
});

app.post('/api/users/verify-upload', async (req, res) => {
    const { userId } = req.body;
    
    const updatedUser = await UserModel.findByIdAndUpdate(userId, { status: VerificationStatus.PENDING });

    if (updatedUser) {
        console.log(`[DB] User ${userId} status set to PENDING.`);
        return res.json({ message: 'Verification request submitted.', user: { ...updatedUser, id: updatedUser._id } });
    }
    return res.status(404).json({ message: 'User not found.' });
});


// 3. Material Routes
app.get('/api/materials', async (req, res) => {
    const allMaterials = await MaterialModel.find();
    res.json(allMaterials.map(m => ({ ...m, id: m._id })));
});

// POST Material - Handles file upload and WA notification
app.post('/api/materials', upload.single('materialFile'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded.' });
    }

    const { title, course, type, uploaderId, uploaderName } = req.body;
    const localFilePath = req.file.path;

    const newMaterialDoc = {
        title,
        course,
        type,
        uploadedBy: uploaderName,
        verificationRequired: type.includes('Past Paper'),
        fileUrl: `/uploads/materials/${req.file.filename}`, 
        timestamp: new Date().toISOString(),
    };

    const insertedMaterial = await MaterialModel.create(newMaterialDoc);
    console.log('[DB] Material record saved:', insertedMaterial.title);

    sendMaterialUploadNotification(localFilePath, title, uploaderName);

    res.status(201).json({
        message: 'Material uploaded successfully. Admin notified via WhatsApp.',
        material: { ...insertedMaterial, id: insertedMaterial._id }
    });
});

app.delete('/api/materials/:id', async (req, res) => {
    const { id } = req.params;
    
    const deleted = await MaterialModel.findByIdAndDelete(id);

    if (deleted) {
        return res.json({ message: `Material ${id} deleted.` });
    }
    return res.status(404).json({ message: 'Material not found.' });
});


// 4. Admin Routes
app.get('/api/admin/users/pending', async (req, res) => {
    const pending = await UserModel.find({ status: VerificationStatus.PENDING });
    res.json(pending.map(u => ({ ...u, id: u._id })));
});

app.post('/api/admin/users/:userId/status', async (req, res) => {
    const { userId } = req.params;
    const { status } = req.body; 

    if (![VerificationStatus.VERIFIED, VerificationStatus.UNVERIFIED].includes(status)) {
        return res.status(400).json({ message: 'Invalid status.' });
    }

    const update = { status };
    if (status === VerificationStatus.VERIFIED) {
        update.verificationImage = null; // Clear image path
    }

    const updatedUser = await UserModel.findByIdAndUpdate(userId, update);

    if (updatedUser) {
        console.log(`[DB] User ${userId} status updated to ${status}`);
        return res.json({ message: `User status updated to ${status}`, user: { ...updatedUser, id: updatedUser._id } });
    }
    return res.status(404).json({ message: 'User not found.' });
});


// --- SERVER STARTUP ---
console.log(`[DB] Using Mongoose Simulation. Real external connection is restricted.`);

app.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 MADE FAMILIAR Backend Server running on port ${PORT}`);
    console.log(`======================================================\n`);
});