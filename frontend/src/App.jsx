import React, { useState, useEffect, useRef } from 'react';
import { 
  BookOpen, Layers, Upload, User, Shield, GraduationCap, X, Check, Clock, 
  ExternalLink, LogIn, LogOut, QrCode, FileText, Trash2, Home, Lock, Mail, Loader,
  Key, UserCheck, UserPlus, Send, AlertTriangle
} from 'lucide-react';

// --- CONFIGURATION ---
const BASE_URL = 'http://localhost:5000/api'; // Backend URL

// --- CONSTANTS (Used for UI display logic, actual status comes from server) ---
const ROLES = {
    STUDENT: 'Student',
    LECTURER: 'LectURER',
    ADMIN: 'Admin',
};

const VERIFICATION_STATUS = {
    UNVERIFIED: 'Unverified',
    PENDING: 'Pending',
    VERIFIED: 'Verified',
};

// --- GENERIC UI COMPONENTS ---

const Modal = ({ title, children, onClose }) => (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg relative transform transition-all scale-100 opacity-100">
            <div className="flex justify-between items-center p-4 border-b border-gray-100">
                <h2 className="text-xl font-bold text-gray-800">{title}</h2>
                <button onClick={onClose} className="p-2 rounded-full hover:bg-red-50 transition text-gray-500 hover:text-red-600">
                    <X className="w-5 h-5" />
                </button>
            </div>
            {children}
        </div>
    </div>
);

const Notification = ({ message, type, onClose }) => {
    const isError = type === 'error';
    const bgColor = isError ? 'bg-red-100 border-red-400 text-red-700' : 'bg-green-100 border-green-400 text-green-700';
    const Icon = isError ? AlertTriangle : Check;

    useEffect(() => {
        const timer = setTimeout(onClose, 5000);
        return () => clearTimeout(timer);
    }, [onClose]);

    return (
        <div className={`fixed top-4 right-4 z-50 p-4 rounded-xl border-l-4 shadow-lg ${bgColor} flex items-center transition-all duration-300 transform translate-x-0`}>
            <Icon className="w-5 h-5 mr-3 flex-shrink-0" />
            <p className="font-medium text-sm">{message}</p>
            <button onClick={onClose} className="ml-4 text-gray-600 hover:text-gray-900">
                <X className="w-4 h-4" />
            </button>
        </div>
    );
};


// --- API FETCH UTILITIES ---

const apiFetch = async (endpoint, options = {}) => {
    const maxRetries = 3;
    let delay = 1000;
    
    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await fetch(`${BASE_URL}${endpoint}`, options);
            
            if (!response.ok) {
                let errorData = {};
                try {
                    const contentType = response.headers.get("content-type");
                    if (contentType && contentType.indexOf("application/json") !== -1) {
                        errorData = await response.json();
                    } else {
                        const text = await response.text();
                        errorData.message = text || `API request failed with status ${response.status}.`;
                    }
                } catch (e) {
                    errorData.message = `An unknown API error occurred. Status: ${response.status}.`;
                }
                
                if (response.status >= 400 && response.status < 500) {
                     throw new Error(errorData.message || `Client Error: ${response.status}.`);
                }
                
                throw new Error(errorData.message || `Server Error: ${response.status}. Retrying...`);
            }
            
            return response.json();
            
        } catch (error) {
            if (i === maxRetries - 1) {
                throw error;
            }
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2; 
        }
    }
};


// --- APP SPECIFIC COMPONENTS ---

const SendWAModal = ({ material, onClose, onSendSuccess }) => {
    const [loading, setLoading] = useState(false);
    
    const handleSend = async () => {
        setLoading(true);
        try {
            const data = await apiFetch(`/materials/${material.id}/send-whatsapp`, {
                method: 'POST',
            });
            onSendSuccess(data.message, 'success');
        } catch (error) {
            onSendSuccess(error.message || "Failed to send material.", 'error');
        } finally {
            setLoading(false);
            onClose();
        }
    };

    return (
        <Modal title={`Send via WhatsApp: ${material.title}`} onClose={onClose}>
            <div className="p-6 space-y-4">
                <div className="flex items-center p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-800">
                    <AlertTriangle className="w-5 h-5 mr-3 flex-shrink-0" />
                    <p className="text-sm">
                        This is a mock service. The material will be sent to a predefined mock student number ({BASE_URL.replace('/api', '')}/api/materials/:id/send-whatsapp).
                    </p>
                </div>
                
                <p className="text-gray-700">
                    Confirm you want to send the file **{material.title}** to the mock student account now.
                </p>

                <button
                    onClick={handleSend}
                    disabled={loading}
                    className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold py-3 rounded-lg transition-colors shadow-md flex items-center justify-center"
                >
                    {loading ? (
                        <>
                            <Loader className="w-5 h-5 mr-2 animate-spin" /> Sending...
                        </>
                    ) : (
                        <>
                            <Send className="w-5 h-5 mr-2" /> Send Material to WhatsApp
                        </>
                    )}
                </button>
            </div>
        </Modal>
    );
};


const AuthModal = ({ onLogin, onClose }) => {
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [isLogin, setIsLogin] = useState(true); // true for Login, false for Sign Up

    const title = isLogin ? "University Login" : "Student Sign Up";
    const actionText = isLogin ? "Log In" : "Sign Up";
    const endpoint = isLogin ? '/auth/login' : '/auth/signup';

    const handleAuth = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        const payload = isLogin 
            ? { email: email.toLowerCase(), password } 
            : { name, email: email.toLowerCase(), password };
        
        try {
            const data = await apiFetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            onLogin(data.user);
        } catch (err) {
            setError(err.message || `${actionText} failed.`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal title={title} onClose={onClose}>
            <div className="p-6">
                
                {/* Toggle Bar */}
                <div className="flex bg-gray-100 rounded-xl p-1 mb-6">
                    <button
                        onClick={() => setIsLogin(true)}
                        className={`flex-1 py-3 px-4 font-semibold rounded-lg transition-all flex items-center justify-center ${
                            isLogin ? 'bg-white shadow-md text-blue-600' : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        <LogIn className="w-5 h-5 mr-2" /> Log In
                    </button>
                    <button
                        onClick={() => setIsLogin(false)}
                        className={`flex-1 py-3 px-4 font-semibold rounded-lg transition-all flex items-center justify-center ${
                            !isLogin ? 'bg-white shadow-md text-green-600' : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        <UserPlus className="w-5 h-5 mr-2" /> Sign Up
                    </button>
                </div>

                <form onSubmit={handleAuth} className="space-y-4">
                    {!isLogin && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                            <div className="flex items-center border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-green-500">
                                <UserCheck className="w-5 h-5 text-gray-400 ml-3" />
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full p-3 outline-none rounded-r-lg"
                                    placeholder="Your full name"
                                    required={!isLogin}
                                    autoFocus
                                />
                            </div>
                        </div>
                    )}
                    
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">University Email</label>
                        <div className="flex items-center border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-blue-500">
                            <Mail className="w-5 h-5 text-gray-400 ml-3" />
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full p-3 outline-none rounded-r-lg"
                                placeholder="Your university email"
                                required
                                autoFocus={isLogin}
                            />
                        </div>
                    </div>
                    
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                        <div className="flex items-center border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-blue-500">
                            <Key className="w-5 h-5 text-gray-400 ml-3" />
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full p-3 outline-none rounded-r-lg"
                                placeholder="Enter your password"
                                required
                            />
                        </div>
                    </div>

                    {error && <p className={`text-sm p-3 rounded-lg ${isLogin ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>{error}</p>}
                    
                    {isLogin && (
                        <div className="bg-blue-50 p-3 rounded-lg text-sm text-blue-800 border border-blue-200">
                            <p className="font-semibold">Test Accounts (Password: `password`):</p>
                            <p className="text-xs">Admin: `admin@madefamiliar.edu` | Lecturer: `lecturer@madefamiliar.edu`</p>
                            <p className="text-xs">Verified Student: `student_verified@madefamiliar.edu`</p>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className={`w-full ${isLogin ? 'bg-blue-600 hover:bg-blue-700' : 'bg-green-600 hover:bg-green-700'} disabled:bg-gray-400 text-white font-semibold py-3 rounded-lg transition-colors shadow-md`}
                    >
                        {loading ? `${actionText}ing...` : actionText}
                    </button>
                </form>
            </div>
        </Modal>
    );
};

const UploadModal = ({ currentUser, onUploadSuccess, onClose }) => {
    const [title, setTitle] = useState('');
    const [course, setCourse] = useState('Computer Science');
    const [type, setType] = useState('Past Paper');
    const [file, setFile] = useState(null);
    const [loading, setLoading] = useState(false);

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            setFile(selectedFile);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!file || !title || !currentUser) return;

        setLoading(true);
        
        try {
            const formData = new FormData();
            formData.append('materialFile', file);
            formData.append('title', title);
            formData.append('course', course);
            formData.append('type', type);
            formData.append('uploaderId', currentUser.id);
            formData.append('uploaderName', currentUser.name);

            const data = await apiFetch('/materials', {
                method: 'POST',
                body: formData,
            });
            
            onUploadSuccess(data.material, data.message, 'success');
        } catch (error) {
            console.error("Upload failed:", error.message);
            onUploadSuccess(null, error.message, 'error');
        } finally {
            setLoading(false);
            onClose();
        }
    };

    return (
        <Modal title="Upload New Learning Material" onClose={onClose}>
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Material Title</label>
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        placeholder="e.g., Database Systems Midterm (2025)"
                        required
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Course/Faculty</label>
                        <select
                            value={course}
                            onChange={(e) => setCourse(e.target.value)}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        >
                            <option>Computer Science</option>
                            <option>Information Technology</option>
                            <option>Engineering</option>
                            <option>Business</option>
                            <option>General</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Material Type</label>
                        <select
                            value={type}
                            onChange={(e) => setType(e.target.value)}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        >
                            <option>Past Paper</option>
                            <option>Lecture Notes</option>
                            <option>Notes</option>
                            <option>Other</option>
                        </select>
                    </div>
                </div>

                <div className="border border-dashed border-gray-300 p-4 rounded-lg text-center bg-gray-50">
                    <input
                        type="file"
                        id="file-upload"
                        onChange={handleFileChange}
                        className="hidden"
                        required
                    />
                    <label htmlFor="file-upload" className="cursor-pointer">
                        {file ? (
                            <div className="flex items-center justify-center text-green-600 font-medium">
                                <Check className="w-5 h-5 mr-2" />
                                {file.name} (Ready to upload)
                            </div>
                        ) : (
                            <div className="text-gray-600 hover:text-blue-600 transition">
                                <Upload className="w-6 h-6 mx-auto mb-2" />
                                <p className="text-sm font-medium">Click to select file (PDF, DOCX, JPG)</p>
                                <p className="text-xs text-gray-400 mt-1">Maximum size 10MB (Simulated)</p>
                            </div>
                        )}
                    </label>
                </div>

                <button
                    type="submit"
                    disabled={loading || !file || !title}
                    className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-semibold py-3 rounded-lg transition-colors shadow-md"
                >
                    {loading ? 'Uploading & Notifying Admin...' : 'Upload Material'}
                </button>
            </form>
        </Modal>
    );
};

const AdminDashboard = ({ currentUser, waConnected, setWaConnected }) => {
    const [pendingUsers, setPendingUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [waStatus, setWaStatus] = useState(waConnected ? 'ready' : 'disconnected');
    const [qrData, setQrData] = useState(null);
    const [pairingCode, setPairingCode] = useState(null);
    const [connectionMethod, setConnectionMethod] = useState('qr');
    const intervalRef = useRef(null);

    const fetchPendingUsers = async () => {
        setLoading(true);
        try {
            const data = await apiFetch('/admin/users/pending');
            setPendingUsers(data);
        } catch (error) {
            console.error("Failed to fetch pending users:", error.message);
        } finally {
            setLoading(false);
        }
    };

    const fetchWaData = async () => {
        try {
            const data = await apiFetch('/whatsapp/qr');
            
            setWaStatus(data.status);
            setConnectionMethod(data.connectionMethod); 

            if (data.status === 'qr_ready') {
                if (data.connectionMethod === 'qr' && data.qrCode) {
                    setQrData(data.qrCode);
                    setPairingCode(null);
                } else if (data.connectionMethod === 'code' && data.pairingCode) {
                    setPairingCode(data.pairingCode);
                    setQrData(null);
                }
                // Ensure polling continues until connected
                if (intervalRef.current === null) startPolling();
            } else if (data.status === 'ready') {
                setWaConnected(true);
                setQrData(null);
                setPairingCode(null);
                if (intervalRef.current) clearInterval(intervalRef.current); 
            } else if (data.status === 'disconnected') {
                setWaConnected(false);
                setQrData(null);
                setPairingCode(null);
                if (intervalRef.current) clearInterval(intervalRef.current); 
            } else if (data.status === 'connecting' && intervalRef.current === null) {
                setQrData(null);
                setPairingCode(null);
                startPolling();
            }
        } catch (error) {
            console.error("Error fetching WA status/data:", error);
            setWaStatus('disconnected');
            setWaConnected(false);
            if (intervalRef.current) clearInterval(intervalRef.current); 
        }
    };

    const startPolling = () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
        intervalRef.current = setInterval(fetchWaData, 3000); 
    };

    const handleConnect = async () => {
        setWaStatus('connecting');
        setQrData(null);
        setPairingCode(null);
        setWaConnected(false);
        
        try {
            await apiFetch('/whatsapp/init', { 
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ method: connectionMethod })
            });
            startPolling();
        } catch (error) {
            console.error("Failed to initialize WA client:", error.message);
            setWaStatus('disconnected');
        }
    };
    
    const handleDisconnect = () => {
        // In a real app, this would call a server endpoint to log out the WA session
        setWaStatus('disconnected');
        setWaConnected(false);
        setQrData(null);
        setPairingCode(null);
        if (intervalRef.current) clearInterval(intervalRef.current);
    };

    useEffect(() => {
        fetchPendingUsers();
        fetchWaData(); // Initial status check
        
        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, []);
    

    const handleVerification = async (userId, approve) => {
        const newStatus = approve ? VERIFICATION_STATUS.VERIFIED : VERIFICATION_STATUS.UNVERIFIED;
        
        try {
            await apiFetch(`/admin/users/${userId}/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus })
            });
            fetchPendingUsers();
        } catch (error) {
            console.error("Verification failed:", error.message);
        }
    };
    
    // Updated logic for status text to reflect current state
    const waStatusText = {
        'disconnected': 'Device Disconnected',
        'connecting': 'Initializing Connection...',
        'qr_ready': `Scan/Enter Code (${connectionMethod === 'qr' ? 'QR Code Ready' : 'Pairing Code Ready'})`,
        'ready': 'Device Connected',
    }[waStatus] || 'Unknown Status';


    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* WhatsApp Connection Card */}
            <div className="lg:col-span-1 bg-white p-6 rounded-xl shadow-lg border border-gray-100 h-fit">
                
                <h3 className="text-xl font-bold text-gray-800 flex items-center mb-4">
                    <QrCode className="w-6 h-6 mr-2 text-blue-600" />
                    WhatsApp Integration
                </h3>

                {/* Connection Method Selector */}
                <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Connection Method</label>
                    <div className="flex bg-gray-100 rounded-lg p-1">
                        <button
                            onClick={() => setConnectionMethod('qr')}
                            disabled={waStatus !== 'disconnected'}
                            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${
                                connectionMethod === 'qr' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:bg-gray-200'
                            }`}
                        >
                            QR Code
                        </button>
                        <button
                            onClick={() => setConnectionMethod('code')}
                            disabled={waStatus !== 'disconnected'}
                            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${
                                connectionMethod === 'code' ? 'bg-white shadow text-blue-600' : 'text-gray-500 hover:bg-gray-200'
                            }`}
                        >
                            Pairing Code
                        </button>
                    </div>
                </div>
                
                <div className={`p-4 rounded-xl text-white ${waStatus === 'ready' ? 'bg-emerald-600' : waStatus === 'qr_ready' ? 'bg-indigo-500' : 'bg-red-500'}`}>
                    <p className="text-lg font-bold mb-1">{waStatusText}</p>
                    
                    {waStatus === 'ready' ? (
                        <button 
                            onClick={handleDisconnect}
                            className={`w-full py-2 rounded-lg font-semibold text-sm transition-colors bg-red-700 hover:bg-red-800`}
                        >
                            Disconnect Device
                        </button>
                    ) : (
                        <button 
                            onClick={handleConnect}
                            disabled={waStatus === 'connecting' || waStatus === 'qr_ready'}
                            className={`w-full py-2 rounded-lg font-semibold text-sm transition-colors ${waStatus === 'connecting' || waStatus === 'qr_ready' ? 'bg-gray-400' : 'bg-blue-700 hover:bg-blue-800'}`}
                        >
                            {waStatus === 'connecting' ? 'Initializing...' : `Connect Device`}
                        </button>
                    )}
                </div>

                <div className="mt-6 border-t pt-4">
                    <h4 className="text-lg font-semibold text-gray-700 mb-3">Connection Data (Copy 2/2)</h4>
                    
                    <div className="w-full min-h-48 bg-gray-100 flex items-center justify-center rounded-lg border-2 border-dashed">
                        
                        {qrData && connectionMethod === 'qr' ? (
                            <img 
                                src={`data:image/png;base64,${qrData}`} 
                                alt="WhatsApp QR Code" 
                                className="w-full h-full object-contain p-2 max-h-60"
                            />
                        ) : 
                        pairingCode && connectionMethod === 'code' ? (
                            <div className="text-center p-4">
                                <p className="text-sm text-gray-600 mb-2">Enter this code on your phone:</p>
                                <div className="bg-white p-4 border-4 border-blue-500 rounded-lg inline-block shadow-xl">
                                    <p className="text-4xl font-mono font-extrabold tracking-widest text-blue-700">{pairingCode}</p>
                                </div>
                            </div>
                        ) :
                        waStatus === 'connecting' || waStatus === 'qr_ready' ? (
                            <div className="flex flex-col items-center text-blue-500">
                                <Loader className="w-6 h-6 animate-spin" />
                                <span className="mt-2 text-sm">Waiting for {connectionMethod === 'qr' ? 'QR Code' : 'Pairing Code'}...</span>
                            </div>
                        ) : waStatus === 'ready' ? (
                            <div className="text-center p-4 text-green-600">
                                <Check className="w-8 h-8 mx-auto" />
                                <span className="mt-2 text-lg font-bold">Connected to WhatsApp</span>
                            </div>
                        ) : (
                            <span className="text-sm font-mono text-gray-600 text-center p-4">
                                Select a connection method and press 'Connect'.
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* Verification Queue Card (Rest of Admin Dashboard) */}
            <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-lg border border-gray-100">
                <h3 className="text-xl font-bold text-gray-800 flex items-center mb-4">
                    <Clock className="w-5 h-5 mr-2 text-yellow-500" />
                    Student Verification Queue
                </h3>
                {loading ? (
                    <p className="text-center text-gray-500">Loading queue...</p>
                ) : pendingUsers.length === 0 ? (
                    <div className="p-8 text-center bg-green-50 rounded-lg">
                        <Check className="w-8 h-8 mx-auto text-green-600 mb-2" />
                        <p className="text-green-800 font-semibold">No pending verifications!</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {pendingUsers.map(user => (
                            <div key={user.id} className="flex items-center justify-between p-3 border rounded-lg bg-yellow-50">
                                <div className="min-w-0 flex-1 mr-4">
                                    <p className="font-semibold text-gray-800 truncate">{user.name}</p>
                                    <p className="text-sm text-gray-500 truncate">{user.email}</p>
                                </div>
                                <div className="flex space-x-2">
                                    <a href={user.verificationImage} target="_blank" rel="noopener noreferrer" className="text-blue-500 text-sm hover:underline flex items-center">
                                        View ID <ExternalLink className="w-3 h-3 ml-1" />
                                    </a>
                                    <button
                                        onClick={() => handleVerification(user.id, true)}
                                        className="bg-green-500 hover:bg-green-600 text-white p-2 rounded-full"
                                        title="Approve"
                                    >
                                        <Check className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => handleVerification(user.id, false)}
                                        className="bg-red-500 hover:bg-red-600 text-white p-2 rounded-full"
                                        title="Reject"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

const VerificationBanner = ({ currentUser, onUserUpdate }) => {
    const isPending = currentUser.status === VERIFICATION_STATUS.PENDING;
    const isUnverified = currentUser.status === VERIFICATION_STATUS.UNVERIFIED;
    const [loading, setLoading] = useState(false);

    const handleUploadSim = async () => {
        setLoading(true);
        try {
            const data = await apiFetch('/users/verify-upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: currentUser.id })
            });
            onUserUpdate(data.user);
        } catch (error) {
            console.error("Verification upload failed:", error.message);
        } finally {
            setLoading(false);
        }
    };

    if (isPending) {
        return (
            <div className="p-4 mb-6 rounded-xl bg-yellow-100 border border-yellow-300 flex items-center">
                <Clock className="w-6 h-6 text-yellow-600 mr-3 flex-shrink-0" />
                <p className="text-yellow-800 font-medium flex-1">
                    Verification is **PENDING** review by an Admin. Access to restricted content is temporarily restricted.
                </p>
            </div>
        );
    }
    
    if (isUnverified) {
        return (
            <div className="p-4 mb-6 rounded-xl bg-red-100 border border-red-300 flex items-center flex-wrap">
                <Lock className="w-6 h-6 text-red-600 mr-3 flex-shrink-0" />
                <p className="text-red-800 font-medium flex-1 mr-4">
                    **Action Required:** Upload a picture of your University ID or Student Portal screenshot to verify your status and unlock restricted content (Past Papers).
                </p>
                <button
                    onClick={handleUploadSim}
                    disabled={loading}
                    className="mt-3 sm:mt-0 bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors text-sm flex-shrink-0 disabled:bg-gray-400"
                >
                    {loading ? 'Submitting...' : 'Upload ID/Screenshot'}
                </button>
            </div>
        );
    }

    return null;
};


// 5. Material Card and List
const MaterialCard = ({ material, isVerified, isAdmin, onDelete, onSendToWA }) => {
    const isRestricted = material.type === 'Past Paper' && !isVerified;
    const canDelete = isAdmin;

    const handleDelete = () => {
        if (window.confirm("Are you sure you want to delete this material? (Admin Action)")) {
            try {
                apiFetch(`/materials/${material.id}`, { method: 'DELETE' })
                    .then(() => onDelete(material.id))
                    .catch(error => console.error("Deletion failed:", error.message));
            } catch (error) {
                console.error("Deletion failed:", error.message);
            }
        }
    };

    return (
        <div className={`bg-white p-5 rounded-xl shadow-lg border-2 ${isRestricted ? 'border-red-400 opacity-60' : 'border-blue-100 hover:shadow-xl'} transition duration-300 flex flex-col justify-between`}>
            <div className='flex-1'>
                <div className="flex justify-between items-start mb-2">
                    <span className={`text-xs font-semibold px-3 py-1 rounded-full ${material.type === 'Past Paper' ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-700'}`}>
                        {material.type}
                    </span>
                    {isRestricted && (
                        <Lock className="w-5 h-5 text-red-500" title="Verification Required" />
                    )}
                </div>
                
                <h3 className="text-xl font-bold text-gray-800 mb-1 line-clamp-2">{material.title}</h3>
                <p className="text-sm text-gray-600 mb-3">{material.course}</p>
            </div>

            <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                <p className="text-xs text-gray-500">Uploaded by: {material.uploadedBy}</p>
                
                <div className="flex space-x-2">
                    {/* View/Download Link (Now points to static file) */}
                    {!isRestricted && (
                        <a 
                            href={`http://localhost:5000${material.fileUrl}`} // FULL URL for download/view
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 font-medium text-sm flex items-center transition"
                            download={material.title.replace(/\s/g, '_')} // Triggers download
                        >
                            <FileText className="w-4 h-4 mr-1" /> View/DL
                        </a>
                    )}

                    {/* Send to WhatsApp Button */}
                    {!isRestricted && (
                         <button 
                            onClick={() => onSendToWA(material)}
                            className="text-green-600 hover:text-green-800 font-medium text-sm flex items-center transition"
                            title="Send to my registered WhatsApp number (Mock)"
                        >
                            <Send className="w-4 h-4 mr-1" /> WA
                        </button>
                    )}

                    {canDelete && (
                        <button 
                            onClick={handleDelete}
                            className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-50"
                            title="Delete Material (Admin Only)"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};


// --- MAIN APPLICATION COMPONENT ---

const App = () => {
    const storedUser = localStorage.getItem('madeFamiliarUser');
    const initialUser = storedUser ? JSON.parse(storedUser) : null;
    
    const [currentUser, setCurrentUser] = useState(initialUser);
    const [materials, setMaterials] = useState([]);
    const [view, setView] = useState(initialUser?.role === ROLES.ADMIN ? 'admin' : 'repository');
    const [modals, setModals] = useState({ 
        auth: initialUser === null, 
        upload: false,
        sendWA: false,
    });
    const [waConnected, setWaConnected] = useState(false);
    const [selectedMaterial, setSelectedMaterial] = useState(null);
    const [notification, setNotification] = useState(null);

    // Initial data load on component mount
    useEffect(() => {
        const fetchMaterials = async () => {
            try {
                const data = await apiFetch('/materials');
                setMaterials(data);
            } catch (error) {
                console.error("Failed to load materials:", error.message);
                setMaterials([]);
                setNotification({ message: `Failed to load materials: ${error.message}`, type: 'error' });
            }
        };
        fetchMaterials();
    }, []); 

    const handleLogin = (user) => {
        setCurrentUser(user);
        localStorage.setItem('madeFamiliarUser', JSON.stringify(user)); 
        setModals(prev => ({ ...prev, auth: false }));
        if (user.role === ROLES.ADMIN) {
            setView('admin');
        } else {
            setView('repository');
        }
    };

    const handleLogout = () => {
        setCurrentUser(null);
        localStorage.removeItem('madeFamiliarUser'); 
        setModals(prev => ({ ...prev, auth: true }));
        setView('repository');
    };

    const handleUploadSuccess = (newMaterial, message, type) => {
        if (newMaterial) {
            setMaterials(prev => [newMaterial, ...prev]);
        }
        setNotification({ message: message || 'Upload successful!', type });
    };

    const handleDeleteMaterial = (id) => {
        setMaterials(prev => prev.filter(m => m.id !== id));
        setNotification({ message: 'Material deleted successfully.', type: 'success' });
    };
    
    const handleSendToWA = (material) => {
        setSelectedMaterial(material);
        setModals(prev => ({ ...prev, sendWA: true }));
    };
    
    const handleWASuccess = (message, type) => {
        setNotification({ message, type });
    };


    const isVerified = currentUser?.status === VERIFICATION_STATUS.VERIFIED;
    const isAdmin = currentUser?.role === ROLES.ADMIN;

    // --- RENDER HELPERS ---

    const renderUserPill = () => {
        if (!currentUser) return null;
        let icon, color;
        switch (currentUser.role) {
            case ROLES.ADMIN:
                icon = <Shield className="w-4 h-4 mr-1" />;
                color = 'bg-red-600';
                break;
            case ROLES.LECTURER:
                icon = <GraduationCap className="w-4 h-4 mr-1" />;
                color = 'bg-yellow-600';
                break;
            case ROLES.STUDENT:
                icon = <User className="w-4 h-4 mr-1" />;
                color = 'bg-blue-600';
                break;
            default:
                icon = <User className="w-4 h-4 mr-1" />;
                color = 'bg-gray-600';
        }
        return (
            <div className={`flex items-center text-white text-sm font-semibold px-4 py-2 rounded-full ${color} shadow-lg`}>
                {currentUser.name} ({currentUser.role})
            </div>
        );
    };
    
    const renderContent = () => {
        if (!currentUser) {
            return (
                <div className="text-center p-20 bg-white rounded-xl shadow-lg">
                    <Lock className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <h2 className="text-2xl font-bold text-gray-700 mb-2">Access Restricted</h2>
                    <p className="text-gray-500">Please log in or sign up with your university credentials to access the MADE FAMILIAR repository.</p>
                </div>
            );
        }

        if (view === 'admin' && isAdmin) {
            return (
                <AdminDashboard 
                    currentUser={currentUser} 
                    waConnected={waConnected} 
                    setWaConnected={setWaConnected}
                />
            );
        }

        const filteredMaterials = materials.filter(m => {
            const requiresVerification = m.type === 'Past Paper';
            return !requiresVerification || isVerified || isAdmin;
        });

        return (
            <div className="space-y-6">
                <VerificationBanner currentUser={currentUser} onUserUpdate={setCurrentUser} />

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredMaterials.map(material => (
                        <MaterialCard 
                            key={material.id} 
                            material={material} 
                            isVerified={isVerified}
                            isAdmin={isAdmin}
                            onDelete={handleDeleteMaterial}
                            onSendToWA={handleSendToWA}
                        />
                    ))}
                    {filteredMaterials.length === 0 && (
                        <div className="lg:col-span-3 text-center p-16 bg-white rounded-xl shadow-lg border-4 border-dashed border-gray-200">
                            <BookOpen className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                            <h2 className="text-xl font-semibold text-gray-500">No Materials Found</h2>
                        </div>
                    )}
                </div>
            </div>
        );
    };


    return (
        <div className="min-h-screen bg-gray-50 p-4 sm:p-8 font-sans">
            <header className="max-w-7xl mx-auto mb-8">
                {/* Top Bar */}
                <div className="flex justify-between items-center pb-4 border-b border-gray-200">
                    <h1 className="text-3xl font-extrabold text-gray-900 flex items-center">
                        <Layers className="w-7 h-7 text-blue-600 mr-2" />
                        MADE FAMILIAR <span className="text-base text-gray-500 ml-2 font-normal hidden sm:inline">| University Repository</span>
                    </h1>
                    
                    <div className="flex space-x-3 items-center">
                        {renderUserPill()}
                        {currentUser ? (
                            <button 
                                onClick={handleLogout}
                                className="text-gray-500 hover:text-red-600 transition p-2 rounded-full hover:bg-red-50"
                                title="Logout"
                            >
                                <LogOut className="w-5 h-5" />
                            </button>
                        ) : (
                            <button 
                                onClick={() => setModals(prev => ({ ...prev, auth: true }))}
                                className="text-blue-600 hover:text-blue-800 transition p-2 rounded-full hover:bg-blue-50"
                                title="Login"
                            >
                                <LogIn className="w-5 h-5" />
                            </button>
                        )}
                    </div>
                </div>
                
                {/* Navigation/Action Bar */}
                {currentUser && (
                    <div className="flex justify-between items-center pt-4">
                        {/* Tabs */}
                        <div className="flex space-x-2">
                            <button
                                onClick={() => setView('repository')}
                                className={`px-4 py-2 rounded-lg font-semibold flex items-center transition-colors ${view === 'repository' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}
                            >
                                <Home className="w-4 h-4 mr-2" /> Repository
                            </button>
                            {isAdmin && (
                                <button
                                    onClick={() => setView('admin')}
                                    className={`px-4 py-2 rounded-lg font-semibold flex items-center transition-colors ${view === 'admin' ? 'bg-red-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}
                                >
                                    <Shield className="w-4 h-4 mr-2" /> Admin Panel
                                </button>
                            )}
                        </div>
                        
                        {/* Upload Button */}
                        <button
                            onClick={() => setModals(prev => ({ ...prev, upload: true }))}
                            className="flex items-center bg-green-600 hover:bg-green-700 text-white font-semibold py-2 px-4 rounded-full shadow-lg transition-colors"
                            title="Upload Material"
                        >
                            <Upload className="w-5 h-5 mr-2" />
                            Upload Material
                        </button>
                    </div>
                )}
            </header>

            <main className="max-w-7xl mx-auto">
                {renderContent()}
            </main>

            {/* Modals and Notifications */}
            {modals.auth && <AuthModal onLogin={handleLogin} onClose={() => {if (currentUser) setModals(prev => ({ ...prev, auth: false }));}} />}
            {modals.upload && <UploadModal currentUser={currentUser} onUploadSuccess={handleUploadSuccess} onClose={() => setModals(prev => ({ ...prev, upload: false }))} />}
            {modals.sendWA && selectedMaterial && <SendWAModal material={selectedMaterial} onSendSuccess={handleWASuccess} onClose={() => setModals(prev => ({ ...prev, sendWA: false }))} />}
            {notification && <Notification message={notification.message} type={notification.type} onClose={() => setNotification(null)} />}

        </div>
    );
};

export default App;