/**
 * MADE FAMILIAR - UNIVERSITY REPOSITORY BACKEND
 *
 * This server uses Express to handle API requests and connects to a real 
 * MongoDB database using Mongoose.
 * * NOTE ON WA: Due to environment security restrictions, the WhatsApp client 
 * implementation remains a mock to simulate the workflow.
 */
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const mongoose = require('mongoose'); // Import Mongoose

const app = express();
const PORT = 5000;

// --- CONFIGURATION ---
// MongoDB connection URI using the one provided by the user
const MONGODB_URI = 'mongodb+srv://gakenge7_db_user:YIZhDrYhFEGm9Xgu@cluster0.nmooubb.mongodb.net/made_familiar?appName=Cluster0';
const ADMIN_WA_NUMBER = "254115793480"; 
const MOCK_STUDENT_WA_NUMBER = "254769098471"; 

// --- DATABASE CONNECTION ---
async function connectDB() {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log("MongoDB connected successfully.");
        await seedDatabase();
    } catch (err) {
        console.error("MongoDB connection failed:", err.message);
        // Exit process on connection failure
        process.exit(1); 
    }
}

// --- MONGODB SCHEMA AND MODELS ---

const UserRole = { STUDENT: 'Student', LECTURER: 'Lecturer', ADMIN: 'Admin' };
const VerificationStatus = { UNVERIFIED: 'Unverified', PENDING: 'Pending', VERIFIED: 'Verified' };

const userSchema = new mongoose.Schema({
    role: { 
        type: String, 
        enum: Object.values(UserRole), 
        required: true,
        default: UserRole.STUDENT 
    },
    email: { type: String, required: true, unique: true, lowercase: true },
    name: { type: String, required: true },
    password: { type: String, required: true }, // NOTE: In a real app, this MUST be hashed (e.g., using bcrypt)!
    status: { 
        type: String, 
        enum: Object.values(VerificationStatus), 
        required: true, 
        default: VerificationStatus.UNVERIFIED 
    },
    verificationImage: { type: String, default: null } // Path to ID image for verification
}, { timestamps: true });

const materialSchema = new mongoose.Schema({
    type: { type: String, required: true },
    course: { type: String, required: true },
    title: { type: String, required: true },
    uploadedBy: { type: String, required: true }, // Name of the uploader (for display)
    verificationRequired: { type: Boolean, default: false },
    fileUrl: { type: String, required: true }, // Local file path (e.g., /uploads/materials/...)
    uploaderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' } // Link to the actual user document
}, { timestamps: true });

const User = mongoose.model('User', userSchema);
const Material = mongoose.model('Material', materialSchema);

// --- SEEDING FUNCTION ---
// Insert mock data if the database collections are empty
async function seedDatabase() {
    const userCount = await User.countDocuments();
    const materialCount = await Material.countDocuments();

    if (userCount === 0) {
        const mockUsers = [
            { role: UserRole.ADMIN, email: 'admin@madefamiliar.edu', name: 'Dr. Atlas (Admin)', status: VerificationStatus.VERIFIED, password: 'password' },
            { role: UserRole.LECTURER, email: 'lecturer@madefamiliar.edu', name: 'Dr. Evans (Lecturer)', status: VerificationStatus.VERIFIED, password: 'password' },
            { role: UserRole.STUDENT, email: 'student_verified@madefamiliar.edu', name: 'Alice Student', status: VerificationStatus.VERIFIED, password: 'password' },
            { role: UserRole.STUDENT, email: 'student_unverified@madefamiliar.edu', name: 'Bob Newbie', status: VerificationStatus.UNVERIFIED, password: 'password' },
            { 
                role: UserRole.STUDENT, 
                email: 'student_pending@madefamiliar.edu', 
                name: 'Charlie Waiter', 
                status: VerificationStatus.PENDING, 
                verificationImage: '/uploads/verification_ids/charlie_id.png', 
                password: 'password' 
            },
        ];
        await User.insertMany(mockUsers);
        console.log('[DB] Mock users inserted for initial setup.');
    }

    if (materialCount === 0) {
        // Fetch the newly created users to get their real MongoDB ObjectIds
        const adminUser = await User.findOne({ email: 'admin@madefamiliar.edu' });
        const lecturerUser = await User.findOne({ email: 'lecturer@madefamiliar.edu' });
        
        if (adminUser && lecturerUser) {
            const mockMaterials = [
                // Ensure uploaderId uses the actual MongoDB ObjectId from the user documents
                { type: 'Past Paper', course: 'Computer Science', title: 'CS Final Exam 2024', uploadedBy: 'Dr. Evans (Lecturer)', verificationRequired: true, fileUrl: '/uploads/materials/cs_paper_2024.pdf', uploaderId: lecturerUser._id },
                { type: 'Lecture Notes', course: 'Computer Science', title: 'Data Structures 101', uploadedBy: 'Dr. Atlas (Admin)', verificationRequired: false, fileUrl: '/uploads/materials/ds_notes_101.pdf', uploaderId: adminUser._id },
                { type: 'Notes', course: 'General', title: 'Academic Writing Guide', uploadedBy: 'Dr. Atlas (Admin)', verificationRequired: false, fileUrl: '/uploads/materials/guide.pdf', uploaderId: adminUser._id },
                { type: 'Past Paper', course: 'Information Technology', title: 'IT Midterm 2023', uploadedBy: 'Student John (Mock)', verificationRequired: true, fileUrl: '/uploads/materials/it_midterm_2023.pdf', uploaderId: adminUser._id },
            ];
            await Material.insertMany(mockMaterials);
            console.log('[DB] Mock materials inserted for initial setup.');

            // Create placeholder files to simulate their existence for static serving
            const files = ['cs_paper_2024.pdf', 'ds_notes_101.pdf', 'guide.pdf', 'it_midterm_2023.pdf'];
            const materialDir = path.join(__dirname, 'uploads', 'materials');
            files.forEach(filename => {
                const filePath = path.join(materialDir, filename);
                if (!fs.existsSync(filePath)) {
                    fs.writeFileSync(filePath, `Placeholder content for material: ${filename}`);
                }
            });
            const verificationDir = path.join(__dirname, 'uploads', 'verification_ids');
            const charlieFile = path.join(verificationDir, 'charlie_id.png');
            if (!fs.existsSync(charlieFile)) {
                 fs.writeFileSync(charlieFile, `Placeholder content for ID proof: charlie_id.png`);
            }
        }
    }
}


// --- MIDDLEWARE ---
app.use(cors()); 
app.use(express.json()); 

// Serve static files from the 'uploads' directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- FILE UPLOAD (MULTER) CONFIGURATION ---
const uploadDir = 'uploads';
const materialDir = path.join(uploadDir, 'materials');
const verificationDir = path.join(uploadDir, 'verification_ids');

// Ensure all necessary directories exist before configuration
[uploadDir, materialDir, verificationDir].forEach(dir => {
    if (!fs.existsSync(dir)){
        // Use recursive: true to safely create intermediate directories if needed
        fs.mkdirSync(dir, { recursive: true });
        console.log(`[FS] Created missing directory: ${dir}`);
    }
});


const materialStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.fieldname === 'verificationFile') {
            return cb(null, verificationDir); // Use the pre-calculated path
        }
        cb(null, materialDir); // Use the pre-calculated path
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: materialStorage });

// --- WHATSAPP SERVICE SIMULATION (Updated Timing) ---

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

    // Initial delay before QR code is generated (simulating network lag)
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

            // Extend the time the QR code is available to 30 seconds.
            setTimeout(() => {
                if (waClientStatus === 'qr_ready') {
                    qrCodeData = null;
                    pairingCode = null;
                    waClientStatus = 'ready';
                    console.log('[WA] Status: Device connected successfully.');
                }
            }, 30000); // QR code available for 30 seconds
        }
    }, 3000); // Initial delay of 3 seconds
}

// Client must be started manually via /api/whatsapp/init to ensure QR code is captured.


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

/**
 * Utility function to check if a string is a valid MongoDB ObjectId.
 * This prevents the CastError when trying to instantiate a Mongoose Model.
 */
function isValidObjectId(id) {
    return mongoose.Types.ObjectId.isValid(id);
}

// --- ROUTES (Updated to use Mongoose Models) ---

// 1. WhatsApp Routes (Admin Dashboard)
app.get('/api/whatsapp/qr', (req, res) => {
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

app.post('/api/materials/:id/send-whatsapp', async (req, res) => {
    const { id } = req.params;
    
    try {
        const material = await Material.findById(id);

        if (!material) {
            return res.status(404).json({ message: 'Material not found.' });
        }
        
        const filename = material.fileUrl.split('/').pop();
        const localFilePath = path.join(materialDir, filename);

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
    } catch (error) {
        console.error("Error sending material via WA:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});


// 2. Authentication & User Routes
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    
    try {
        const user = await User.findOne({ email: email.toLowerCase(), password }); 

        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password.' });
        }

        res.json({
            message: 'Login successful',
            token: crypto.randomUUID(), 
            // IMPORTANT: Return the MongoDB _id here so the client can use it for subsequent requests (like uploads)
            user: { id: user._id, email: user.email, name: user.name, role: user.role, status: user.status } 
        });
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});

app.post('/api/auth/signup', async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
        return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    try {
        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(409).json({ message: 'User with this email already exists.' });
        }

        const newUser = new User({
            role: UserRole.STUDENT, 
            email: email.toLowerCase(),
            name: name,
            status: VerificationStatus.UNVERIFIED, 
            password: password, 
        });

        await newUser.save(); 
        console.log('[DB] New user signed up:', newUser.email);

        res.status(201).json({
            message: 'Signup successful. Please verify your account to unlock restricted content.',
            token: crypto.randomUUID(),
            user: { id: newUser._id, email: newUser.email, name: newUser.name, role: newUser.role, status: newUser.status }
        });
    } catch (error) {
        console.error("Signup error:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});

app.post('/api/users/verify-upload', async (req, res) => {
    const { userId } = req.body;
    
    try {
        const updatedUser = await User.findByIdAndUpdate(
            userId, 
            { status: VerificationStatus.PENDING }, 
            { new: true, runValidators: true }
        );

        if (updatedUser) {
            console.log(`[DB] User ${userId} status set to PENDING.`);
            return res.json({ message: 'Verification request submitted.', user: { ...updatedUser.toObject(), id: updatedUser._id } });
        }
        return res.status(404).json({ message: 'User not found.' });
    } catch (error) {
        console.error("Verification upload error:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});


// 3. Material Routes
app.get('/api/materials', async (req, res) => {
    try {
        const allMaterials = await Material.find().sort({ createdAt: -1 }); 
        res.json(allMaterials.map(m => ({ ...m.toObject(), id: m._id })));
    } catch (error) {
        console.error("Fetch materials error:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});

// POST Material - Handles file upload and WA notification
app.post('/api/materials', upload.single('materialFile'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded.' });
    }

    const { title, course, type, uploaderId, uploaderName } = req.body;
    const localFilePath = req.file.path;
    
    // Removed: ObjectId Validation check as requested. 
    // The server now relies on Mongoose to handle the cast when saving the document.
    
    try {
        const newMaterial = new Material({
            title,
            course,
            type,
            uploadedBy: uploaderName,
            verificationRequired: type.includes('Past Paper'),
            fileUrl: `/uploads/materials/${req.file.filename}`, 
            uploaderId: uploaderId 
        });

        const insertedMaterial = await newMaterial.save(); 
        console.log('[DB] Material record saved:', insertedMaterial.title);

        sendMaterialUploadNotification(localFilePath, title, uploaderName);

        res.status(201).json({
            message: 'Material uploaded successfully. Admin notified via WhatsApp.',
            material: { ...insertedMaterial.toObject(), id: insertedMaterial._id }
        });
    } catch (error) {
        // Log the full error for server debugging but return a clean message
        console.error("Material upload error:", error);
        res.status(500).json({ message: "Internal server error during material creation." });
    }
});

app.delete('/api/materials/:id', async (req, res) => {
    const { id } = req.params;
    
    try {
        const deletedMaterial = await Material.findByIdAndDelete(id); 

        if (deletedMaterial) {
            console.log(`[DB] Material ${id} deleted.`);
            // NOTE: In a real app, the corresponding file on disk should also be deleted here.
            return res.json({ message: `Material ${id} deleted.` });
        }
        return res.status(404).json({ message: 'Material not found.' });
    } catch (error) {
        console.error("Delete material error:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});


// 4. Admin Routes
app.get('/api/admin/users/pending', async (req, res) => {
    try {
        const pending = await User.find({ status: VerificationStatus.PENDING }); 
        res.json(pending.map(u => ({ ...u.toObject(), id: u._id })));
    } catch (error) {
        console.error("Fetch pending users error:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});

app.post('/api/admin/users/:userId/status', async (req, res) => {
    const { userId } = req.params;
    const { status } = req.body; 

    if (![VerificationStatus.VERIFIED, VerificationStatus.UNVERIFIED].includes(status)) {
        return res.status(400).json({ message: 'Invalid status.' });
    }

    const update = { status };
    if (status === VerificationStatus.VERIFIED) {
        update.verificationImage = null; // Clear image path upon verification
    }

    try {
        const updatedUser = await User.findByIdAndUpdate(
            userId, 
            update,
            { new: true, runValidators: true }
        );

        if (updatedUser) {
            console.log(`[DB] User ${userId} status updated to ${status}`);
            return res.json({ message: `User status updated to ${status}`, user: { ...updatedUser.toObject(), id: updatedUser._id } });
        }
        return res.status(404).json({ message: 'User not found.' });
    } catch (error) {
        console.error("Update user status error:", error);
        res.status(500).json({ message: "Internal server error." });
    }
});


// --- SERVER STARTUP ---

// First, connect to the database, then start the server
connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`\n======================================================`);
        console.log(`🚀 MADE FAMILIAR Backend Server running on port ${PORT}`);
        console.log(`Connected to MongoDB Atlas.`);
        console.log(`======================================================\n`);
    });
});