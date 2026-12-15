import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  FlatList,
  Modal,
  Animated,
  Linking,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';

// Uses EXPO_PUBLIC_API_URL in production .env, falls back to local IPv4 for Expo Go testing
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://vms-app-backend.onrender.com/api';

const THEMES = {
  light: {
    mode: 'light',
    bg: '#f4f7fb',
    card: '#ffffff',
    cardSubtle: '#f8fafd',
    border: '#e2e8f0',
    inputBg: '#fbfcfe',
    inputBorder: '#cbd5e1',
    inputFocus: '#2563eb',
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    textMuted: '#64748b',
    placeholder: '#94a3b8',
    primary: '#2563eb',
    primarySoft: '#eff6ff',
    primaryBorder: '#bfdbfe',
    teal: '#0f766e',
    navy: '#163b78',
    tabTrack: '#e2e8f0',
    tabActiveBg: '#ffffff',
    danger: '#dc2626',
    dangerSoft: '#fee2e2',
    successSoft: '#dcfce7',
    successText: '#15803d',
    infoSoft: '#e0f2fe',
    infoText: '#0369a1',
    pillBg: '#e2e8f0',
  },
  dark: {
    mode: 'dark',
    bg: '#0b1120',
    card: '#131c31',
    cardSubtle: '#19243d',
    border: '#24324d',
    inputBg: '#0f172a',
    inputBorder: '#334155',
    inputFocus: '#3b82f6',
    textPrimary: '#f1f5f9',
    textSecondary: '#cbd5e1',
    textMuted: '#94a3b8',
    placeholder: '#64748b',
    primary: '#3b82f6',
    primarySoft: '#1e293b',
    primaryBorder: '#3b82f6',
    teal: '#0d9488',
    navy: '#1d4ed8',
    tabTrack: '#19243d',
    tabActiveBg: '#2563eb',
    danger: '#ef4444',
    dangerSoft: '#3b1519',
    successSoft: '#123524',
    successText: '#4ade80',
    infoSoft: '#132d46',
    infoText: '#38bdf8',
    pillBg: '#1e293b',
  },
};

export default function App() {
  // --- UI / UX State (Theme, Focus & Password Toggles) ---
  const [isDarkMode, setIsDarkMode] = useState(false);
  const theme = isDarkMode ? THEMES.dark : THEMES.light;
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // --- Authentication State ---
  const [currentUser, setCurrentUser] = useState(null);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // --- Navigation State ---
  const [activeTab, setActiveTab] = useState('security');
  const [adminSubTab, setAdminSubTab] = useState('logs'); // 'logs' | 'hosts' | 'users' | 'visitors'

  // --- Database Lists ---
  const [hostsList, setHostsList] = useState([]);
  const [selectedHostId, setSelectedHostId] = useState(null);
  const [visitorLogs, setVisitorLogs] = useState([]);
  const [hostRequests, setHostRequests] = useState([]);
  const [hostNotifications, setHostNotifications] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [visitorsList, setVisitorsList] = useState([]);

  // --- Check-In Inputs ---
  const [barcode, setBarcode] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [visitPurpose, setVisitPurpose] = useState('');

  // --- Visitor Kiosk Status Check ---
  const [statusBarcode, setStatusBarcode] = useState('');
  const [visitorStatusData, setVisitorStatusData] = useState(null);

  // --- Check-Out & Pass Verification Inputs ---
  const [checkoutBarcode, setCheckoutBarcode] = useState('');
  const [verifyPassCode, setVerifyPassCode] = useState('');
  const [passVerifyResult, setPassVerifyResult] = useState(null);

  // --- Admin Form Inputs (Add Host & Create User) ---
  const [newHostName, setNewHostName] = useState('');
  const [newHostDept, setNewHostDept] = useState('');
  const [newHostEmail, setNewHostEmail] = useState('');
  const [newHostPhone, setNewHostPhone] = useState('');

  // --- Edit Host Modal (Admin CRUD) ---
  const [editHostModal, setEditHostModal] = useState(false);
  const [editingHost, setEditingHost] = useState(null);
  const [editHostName, setEditHostName] = useState('');
  const [editHostDept, setEditHostDept] = useState('');
  const [editHostEmail, setEditHostEmail] = useState('');
  const [editHostPhone, setEditHostPhone] = useState('');

  const [newUsername, setNewUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('SECURITY');
  const [newUserHostId, setNewUserHostId] = useState(null);

  // --- Edit Visitor Modal (Admin CRUD) ---
  const [editVisitorModal, setEditVisitorModal] = useState(false);
  const [editingVisitor, setEditingVisitor] = useState(null);
  const [editVisitorName, setEditVisitorName] = useState('');
  const [editVisitorPhone, setEditVisitorPhone] = useState('');
  const [editVisitorEmail, setEditVisitorEmail] = useState('');

  // --- Confirmation Banners ---
  const [checkInMsg, setCheckInMsg] = useState('');
  const [checkOutMsg, setCheckOutMsg] = useState('');

  // --- Modals ---
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [emergencyList, setEmergencyList] = useState([]);
  const [showPassModal, setShowPassModal] = useState(false);
  const [currentPass, setCurrentPass] = useState(null);

  // --- Camera Scanner Controls ---
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scanTarget, setScanTarget] = useState('checkin'); // 'checkin' | 'checkout' | 'verify' | 'status'
  const [scanned, setScanned] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const scanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (scannerVisible && isCameraReady) {
      scanAnim.setValue(0);
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnim, { toValue: 200, duration: 2000, useNativeDriver: true }),
          Animated.timing(scanAnim, { toValue: 0, duration: 2000, useNativeDriver: true }),
        ])
      ).start();
    } else {
      scanAnim.stopAnimation();
    }
  }, [scannerVisible, isCameraReady]);

  // --- Load Initial Data After Login ---
  useEffect(() => {
    if (!currentUser) return;
    fetchHosts();

    if (currentUser.role === 'ADMIN') {
      setActiveTab('admin');
      fetchLogs();
    } else if (currentUser.role === 'HOST') {
      setActiveTab('host');
      fetchHostDashboard(currentUser.host_id);
    } else if (currentUser.role === 'SECURITY') {
      setActiveTab('security');
      fetchHostDashboard(null); // Load pending requests for Security desk approval
    } else {
      setActiveTab('security');
    }
  }, [currentUser]);

  // Helper for dynamic themed TextInput styling
  const getInputStyle = (fieldName, extraStyle = null) => [
    styles.input,
    {
      backgroundColor: theme.inputBg,
      borderColor: focusedField === fieldName ? theme.inputFocus : theme.inputBorder,
      borderWidth: focusedField === fieldName ? 1.5 : 1,
      color: theme.textPrimary,
    },
    extraStyle,
  ];

  // ==========================================
  // API CALLS (ALL ORIGINAL LOGIC INTACT)
  // ==========================================
  const handleLogin = async () => {
    if (!loginUsername.trim() || !loginPassword.trim()) {
      Alert.alert('Validation Error', 'Enter username and password.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword.trim(),
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setCurrentUser(data.user);
        setLoginUsername('');
        setLoginPassword('');
        setShowLoginPassword(false);
      } else {
        Alert.alert('Login Failed', data.error || 'Invalid credentials.');
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot reach Flask Server. Check server URL or IPv4 address.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const enterVisitorKiosk = () => {
    setBarcode('');
    setVisitorName('');
    setVisitorPhone('');
    setVisitorEmail('');
    setVisitPurpose('');
    setStatusBarcode('');
    setVisitorStatusData(null);
    setCheckInMsg('');
    setCheckOutMsg('');
    setCurrentUser({ role: 'VISITOR', username: 'Self-Service Kiosk' });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setBarcode('');
    setVisitorName('');
    setVisitorPhone('');
    setVisitorEmail('');
    setVisitPurpose('');
    setStatusBarcode('');
    setCheckoutBarcode('');
    setVerifyPassCode('');
    setCheckInMsg('');
    setCheckOutMsg('');
    setPassVerifyResult(null);
    setVisitorStatusData(null);
    setShowLoginPassword(false);
    setShowNewUserPassword(false);
  };

  const fetchHosts = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/hosts`);
      const data = await response.json();
      if (Array.isArray(data)) {
        setHostsList(data);
        if (data.length > 0 && !selectedHostId) {
          setSelectedHostId(data[0].host_id);
          setNewUserHostId(data[0].host_id);
        }
      }
    } catch (error) {
      console.error('Error fetching hosts:', error);
    }
  };

  const fetchLogs = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/logs`);
      const data = await response.json();
      setVisitorLogs(Array.isArray(data) ? data : []);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch logs.');
    }
  };

  const fetchHostDashboard = async (hostId) => {
    try {
      const url = hostId
        ? `${API_BASE_URL}/host/dashboard?hostId=${hostId}`
        : `${API_BASE_URL}/host/dashboard`;
      const response = await fetch(url);
      const data = await response.json();
      if (response.ok) {
        setHostRequests(data.requests || []);
        setHostNotifications(data.notifications || []);
      }
    } catch (error) {
      Alert.alert('Error', 'Unable to load requests.');
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/users`);
      const data = await response.json();
      setUsersList(Array.isArray(data) ? data : []);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch users.');
    }
  };

  const fetchVisitors = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/visitors`);
      const data = await response.json();
      setVisitorsList(Array.isArray(data) ? data : []);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch visitors.');
    }
  };

  const fetchEmergencyList = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/emergency-list`);
      const data = await response.json();
      setEmergencyList(Array.isArray(data) ? data : []);
      setShowEmergencyModal(true);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch emergency list.');
    }
  };

  const lookupReturningVisitor = async (scannedBarcode) => {
    try {
      const response = await fetch(`${API_BASE_URL}/visitors/${encodeURIComponent(scannedBarcode)}`);
      if (response.ok) {
        const visitor = await response.json();
        setVisitorName(visitor.full_name || '');
        setVisitorPhone(visitor.phone || '');
        setVisitorEmail(visitor.email || '');
        Alert.alert('Returning Visitor Found', `Auto-filled details for ${visitor.full_name}.`);
      }
    } catch (e) {
      // Ignore if new visitor
    }
  };

  const handleCheckIn = async () => {
    if (!barcode.trim() || !visitorName.trim() || !visitPurpose.trim() || !selectedHostId) {
      Alert.alert('Validation Error', 'Please fill in all required fields or scan an ID card.');
      return;
    }

    const submittedBarcode = barcode.trim();
    try {
      const response = await fetch(`${API_BASE_URL}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barcode: submittedBarcode,
          name: visitorName.trim(),
          phone: visitorPhone.trim(),
          email: visitorEmail.trim(),
          hostId: selectedHostId,
          purpose: visitPurpose.trim(),
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setStatusBarcode(submittedBarcode);
        setCheckInMsg(
          `Check-In Request Logged (#${data.logId}) at ${data.checkInTime}.\nStatus: PENDING Host/Security Approval.`
        );
        setBarcode('');
        setVisitorName('');
        setVisitorPhone('');
        setVisitorEmail('');
        setVisitPurpose('');
        if (currentUser.role === 'SECURITY') {
          fetchHostDashboard(null);
        }
      } else {
        Alert.alert('Check-In Error', data.error || 'Server rejected check-in.');
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot connect to Flask Server.');
    }
  };

  const handleCheckVisitorStatus = async (barcodeOverride) => {
    const queryCode = (barcodeOverride || statusBarcode).trim();
    if (!queryCode) {
      Alert.alert('Validation Error', 'Enter or scan your Barcode ID.');
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/visitor/status/${encodeURIComponent(queryCode)}`
      );
      const data = await response.json();
      if (response.ok) {
        setVisitorStatusData(data);
      } else {
        Alert.alert('Not Found', data.error || 'No visit record found.');
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot connect to server.');
    }
  };

  const handleCheckOut = async () => {
    if (!checkoutBarcode.trim()) {
      Alert.alert('Validation Error', 'Please enter or scan a Barcode ID or Pass Code.');
      return;
    }

    let cleanBarcode = checkoutBarcode.trim();
    if (cleanBarcode.startsWith('PASS-')) {
      const parts = cleanBarcode.split('-');
      if (parts.length >= 3) {
        cleanBarcode = parts.slice(2).join('-');
      }
    }

    try {
      const response = await fetch(`${API_BASE_URL}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: cleanBarcode }),
      });
      const data = await response.json();
      if (response.ok) {
        setCheckOutMsg(`Check-Out Completed at ${data.checkOutTime}.\nVisitor pass expired.`);
        setCheckoutBarcode('');
        if (currentUser.role === 'SECURITY') {
          fetchHostDashboard(null);
        }
      } else {
        Alert.alert('Check-Out Error', data.error || 'No active check-in found.');
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot connect to Flask Server.');
    }
  };

  const handleVerifyPass = async (codeOverride) => {
    const codeToVerify = (codeOverride || verifyPassCode).trim();
    if (!codeToVerify) {
      Alert.alert('Validation Error', 'Enter or scan a Visitor Pass Code (e.g., PASS-1-VIS-1010).');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/pass/verify/${encodeURIComponent(codeToVerify)}`);
      const data = await response.json();
      if (response.ok) {
        setPassVerifyResult(data);
      } else {
        setPassVerifyResult({ valid: false, error: data.error || 'Pass not found' });
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot connect to server.');
    }
  };

  const handleGeneratePass = async (logId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/pass/generate/${logId}`);
      const data = await response.json();
      if (response.ok) {
        setCurrentPass(data);
        setShowPassModal(true);
      } else {
        Alert.alert('Unavailable', data.error || 'Pass not available yet.');
      }
    } catch (err) {
      Alert.alert('Error', 'Cannot connect to server.');
    }
  };

  const handleRespondRequest = async (logId, action) => {
    try {
      const response = await fetch(`${API_BASE_URL}/visit-request/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logId, action }),
      });
      const data = await response.json();
      if (response.ok) {
        Alert.alert(
          'Success',
          data.passCode
            ? `${data.message}\nGenerated Pass: ${data.passCode}`
            : data.message
        );
        if (currentUser.role === 'HOST') {
          fetchHostDashboard(currentUser.host_id);
        } else {
          fetchHostDashboard(null);
          fetchLogs();
        }
      } else {
        Alert.alert('Error', data.error || 'Action failed.');
      }
    } catch (err) {
      Alert.alert('Error', 'Cannot connect to server.');
    }
  };

  // --- Admin CRUD Handlers ---
  const handleAddHost = async () => {
    if (!newHostName.trim() || !newHostDept.trim() || !newHostEmail.trim()) {
      Alert.alert('Validation Error', 'Name, Department, and Email are required.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/hosts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: newHostName.trim(),
          department: newHostDept.trim(),
          email: newHostEmail.trim(),
          phone: newHostPhone.trim(),
        }),
      });
      const data = await response.json();
      if (response.ok) {
        Alert.alert('Success', data.message);
        setNewHostName('');
        setNewHostDept('');
        setNewHostEmail('');
        setNewHostPhone('');
        fetchHosts();
      } else {
        Alert.alert('Error', data.error || 'Could not add host.');
      }
    } catch (e) {
      Alert.alert('Error', 'Server connection error.');
    }
  };

  const openEditHostModal = (host) => {
    setEditingHost(host);
    setEditHostName(host.full_name);
    setEditHostDept(host.department);
    setEditHostEmail(host.email);
    setEditHostPhone(host.phone || '');
    setEditHostModal(true);
  };

  const handleUpdateHost = async () => {
    if (!editingHost || !editHostName.trim() || !editHostDept.trim() || !editHostEmail.trim()) {
      Alert.alert('Validation Error', 'Name, Department, and Email are required.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/hosts/${editingHost.host_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editHostName.trim(),
          department: editHostDept.trim(),
          email: editHostEmail.trim(),
          phone: editHostPhone.trim(),
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setEditHostModal(false);
        fetchHosts();
        Alert.alert('Updated', data.message);
      } else {
        Alert.alert('Error', data.error || 'Could not update host.');
      }
    } catch (e) {
      Alert.alert('Error', 'Server connection error.');
    }
  };

  const handleDeleteHost = async (hostId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/hosts/${hostId}`, { method: 'DELETE' });
      const data = await response.json();
      if (response.ok) {
        fetchHosts();
      } else {
        Alert.alert('Error', data.error || 'Cannot delete host (may have linked logs).');
      }
    } catch (e) {
      Alert.alert('Error', 'Server connection error.');
    }
  };

  const handleCreateUser = async () => {
    if (!newUsername.trim() || !newUserPassword.trim()) {
      Alert.alert('Validation Error', 'Username and password are required.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername.trim(),
          password: newUserPassword.trim(),
          role: newUserRole,
          hostId: newUserRole === 'HOST' ? newUserHostId : null,
        }),
      });
      const data = await response.json();
      if (response.ok) {
        Alert.alert('Success', data.message);
        setNewUsername('');
        setNewUserPassword('');
        setShowNewUserPassword(false);
        fetchUsers();
      } else {
        Alert.alert('Error', data.error || 'Could not create user.');
      }
    } catch (e) {
      Alert.alert('Error', 'Server connection error.');
    }
  };

  const handleDeleteUser = async (userId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/users/${userId}`, { method: 'DELETE' });
      if (response.ok) fetchUsers();
    } catch (e) {
      Alert.alert('Error', 'Server connection error.');
    }
  };

  const openEditVisitorModal = (visitor) => {
    setEditingVisitor(visitor);
    setEditVisitorName(visitor.full_name);
    setEditVisitorPhone(visitor.phone || '');
    setEditVisitorEmail(visitor.email || '');
    setEditVisitorModal(true);
  };

  const handleUpdateVisitor = async () => {
    if (!editingVisitor || !editVisitorName.trim()) {
      Alert.alert('Validation Error', 'Visitor name is required.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/visitors/${editingVisitor.visitor_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editVisitorName.trim(),
          phone: editVisitorPhone.trim(),
          email: editVisitorEmail.trim(),
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setEditVisitorModal(false);
        fetchVisitors();
        Alert.alert('Updated', data.message);
      } else {
        Alert.alert('Error', data.error || 'Could not update visitor.');
      }
    } catch (e) {
      Alert.alert('Error', 'Server connection error.');
    }
  };

  const handleDeleteVisitor = async (visitorId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/visitors/${visitorId}`, { method: 'DELETE' });
      const data = await response.json();
      if (response.ok) {
        fetchVisitors();
      } else {
        Alert.alert('Error', data.error || 'Cannot delete visitor.');
      }
    } catch (e) {
      Alert.alert('Error', 'Server connection error.');
    }
  };

  const handleExportReport = () => {
    Linking.openURL(`${API_BASE_URL}/reports/export`).catch(() => {
      Alert.alert('Export Error', 'Unable to open report download URL.');
    });
  };

  // --- Camera Scanner Handlers ---
  const openScanner = async (target) => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert('Permission Denied', 'Camera access is required.');
        return;
      }
    }
    setScanTarget(target);
    setScanned(false);
    setIsCameraReady(false);
    setScannerVisible(true);
  };

  const closeScanner = () => {
    setIsCameraReady(false);
    setScannerVisible(false);
  };

  const handleBarcodeScanned = ({ data }) => {
    if (scanned) return;
    setScanned(true);
    closeScanner();

    if (scanTarget === 'checkin') {
      setBarcode(data);
      lookupReturningVisitor(data);
    } else if (scanTarget === 'checkout') {
      setCheckoutBarcode(data);
    } else if (scanTarget === 'verify') {
      setVerifyPassCode(data);
      handleVerifyPass(data);
    } else if (scanTarget === 'status') {
      setStatusBarcode(data);
      handleCheckVisitorStatus(data);
    }
  };

  // --- Tab & Sub-Tab Switching ---
  const handleTabSwitch = (tab) => {
    setActiveTab(tab);
    if (tab === 'admin') {
      fetchLogs();
      fetchHosts();
    } else if (tab === 'host') {
      fetchHostDashboard(currentUser?.role === 'HOST' ? currentUser.host_id : null);
    } else if (tab === 'security') {
      fetchHosts();
      if (currentUser?.role === 'SECURITY') {
        fetchHostDashboard(null);
      }
    }
  };

  const handleAdminSubTab = (sub) => {
    setAdminSubTab(sub);
    if (sub === 'logs') fetchLogs();
    if (sub === 'hosts') fetchHosts();
    if (sub === 'users') {
      fetchUsers();
      fetchHosts();
    }
    if (sub === 'visitors') fetchVisitors();
  };

  // ==========================================
  // ENTRY / LOGIN SCREEN (ALL 4 ACTORS)
  // ==========================================
  if (!currentUser) {
    return (
      <SafeAreaProvider>
        <StatusBar
          barStyle={isDarkMode ? 'light-content' : 'dark-content'}
          backgroundColor={theme.bg}
        />
        <SafeAreaView style={[styles.loginContainer, { backgroundColor: theme.bg }]}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 12}
          >
            <ScrollView
              contentContainerStyle={styles.loginScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View
                style={[
                  styles.loginCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.headerEyebrow, { color: theme.primary, marginBottom: 0 }]}>
                    VISITOR MANAGEMENT SYSTEM
                  </Text>
                  <TouchableOpacity
                    style={[
                      styles.themeToggleBtn,
                      { backgroundColor: theme.pillBg, borderColor: theme.border },
                    ]}
                    onPress={() => setIsDarkMode((prev) => !prev)}
                  >
                    <Ionicons
                      name={isDarkMode ? 'sunny-outline' : 'moon-outline'}
                      size={14}
                      color={theme.textPrimary}
                    />
                    <Text style={[styles.themeToggleText, { color: theme.textPrimary }]}>
                      {isDarkMode ? 'Light' : 'Dark'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.headerTitle, { color: theme.textPrimary, marginTop: 6 }]}>
                  Welcome
                </Text>
                <Text style={[styles.headerSubtitle, { color: theme.textMuted }]}>
                  Visitors may use Self-Service Kiosk; Staff sign in below
                </Text>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: theme.teal, marginTop: 16 }]}
                  onPress={enterVisitorKiosk}
                >
                  <View style={styles.btnContentRow}>
                    <Ionicons name="id-card-outline" size={17} color="#ffffff" />
                    <Text style={styles.btnText}>Visitor Self-Registration / Check-Out</Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                  <Text style={[styles.dividerText, { color: theme.textMuted }]}>
                    OR STAFF LOGIN
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>Username</Text>
                <TextInput
                  style={getInputStyle('loginUsername')}
                  placeholder="e.g. admin, security, host1"
                  placeholderTextColor={theme.placeholder}
                  value={loginUsername}
                  onChangeText={setLoginUsername}
                  onFocus={() => setFocusedField('loginUsername')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="none"
                  returnKeyType="next"
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>Password</Text>
                <View
                  style={[
                    styles.passwordWrapper,
                    {
                      backgroundColor: theme.inputBg,
                      borderColor:
                        focusedField === 'loginPassword' ? theme.inputFocus : theme.inputBorder,
                      borderWidth: focusedField === 'loginPassword' ? 1.5 : 1,
                    },
                  ]}
                >
                  <TextInput
                    style={[styles.passwordInput, { color: theme.textPrimary }]}
                    placeholder="Enter password"
                    placeholderTextColor={theme.placeholder}
                    value={loginPassword}
                    onChangeText={setLoginPassword}
                    onFocus={() => setFocusedField('loginPassword')}
                    onBlur={() => setFocusedField(null)}
                    secureTextEntry={!showLoginPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                  />
                  <TouchableOpacity
                    style={styles.eyeToggleBtn}
                    onPress={() => setShowLoginPassword((prev) => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons
                      name={showLoginPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={theme.primary}
                    />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                  onPress={handleLogin}
                  disabled={isLoggingIn}
                >
                  {isLoggingIn ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.btnText}>Staff Sign In</Text>
                  )}
                </TouchableOpacity>

                {__DEV__ && (
                  <View style={styles.quickFillRow}>
                    <TouchableOpacity
                      style={[
                        styles.quickFillPill,
                        { backgroundColor: theme.primarySoft, borderColor: theme.primaryBorder },
                      ]}
                      onPress={() => {
                        setLoginUsername('admin');
                        setLoginPassword('admin123');
                      }}
                    >
                      <Text style={[styles.quickFillText, { color: theme.primary }]}>Admin</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.quickFillPill,
                        { backgroundColor: theme.primarySoft, borderColor: theme.primaryBorder },
                      ]}
                      onPress={() => {
                        setLoginUsername('security');
                        setLoginPassword('sec123');
                      }}
                    >
                      <Text style={[styles.quickFillText, { color: theme.primary }]}>Security</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.quickFillPill,
                        { backgroundColor: theme.primarySoft, borderColor: theme.primaryBorder },
                      ]}
                      onPress={() => {
                        setLoginUsername('host1');
                        setLoginPassword('host123');
                      }}
                    >
                      <Text style={[styles.quickFillText, { color: theme.primary }]}>Host</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const availableTabs =
    currentUser.role === 'ADMIN'
      ? ['security', 'host', 'admin']
      : currentUser.role === 'HOST'
      ? ['host']
      : ['security'];

  const pendingRequestsForSecurity = hostRequests.filter((r) => r.status === 'PENDING');

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={theme.bg}
      />
      <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
        {/* Header with Role Badge, Theme Toggle & Logout */}
        <View style={styles.header}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={[styles.headerEyebrow, { color: theme.primary }]}>
              ROLE: {currentUser.role} {currentUser.host_name ? `(${currentUser.host_name})` : ''}
            </Text>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
              Visitor Management
            </Text>
            <Text style={[styles.headerSubtitle, { color: theme.textMuted }]}>
              {currentUser.username}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              style={[
                styles.themeToggleBtn,
                { backgroundColor: theme.pillBg, borderColor: theme.border },
              ]}
              onPress={() => setIsDarkMode((prev) => !prev)}
            >
              <Ionicons
                name={isDarkMode ? 'sunny-outline' : 'moon-outline'}
                size={15}
                color={theme.textPrimary}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.logoutBtn, { backgroundColor: theme.dangerSoft }]}
              onPress={handleLogout}
            >
              <Text style={[styles.logoutBtnText, { color: theme.danger }]}>
                {currentUser.role === 'VISITOR' ? 'Exit Kiosk' : 'Logout'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Role-Filtered Navigation Tabs */}
        {availableTabs.length > 1 && (
          <View style={[styles.tabContainer, { backgroundColor: theme.tabTrack }]}>
            {availableTabs.map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[
                  styles.tabButton,
                  activeTab === tab && [
                    styles.activeTabButton,
                    { backgroundColor: theme.tabActiveBg },
                  ],
                ]}
                onPress={() => handleTabSwitch(tab)}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: theme.textMuted },
                    activeTab === tab && [
                      styles.activeTabText,
                      { color: isDarkMode ? '#ffffff' : theme.primary },
                    ],
                  ]}
                >
                  {tab === 'security' ? 'DESK / SCAN' : tab.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Keyboard-Aware Main Content Wrapper */}
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 12}
        >
          {/* ==========================================
              TAB 1: VISITOR KIOSK & SECURITY DESK
             ========================================== */}
          {activeTab === 'security' && (
            <ScrollView
              style={styles.scrollContent}
              contentContainerStyle={{ paddingBottom: 140 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Visitor Check-In Card */}
              <View
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  {currentUser.role === 'VISITOR'
                    ? 'Self-Service Visitor Registration'
                    : 'Visitor Check-In Registration'}
                </Text>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  ID Card / Barcode Data
                </Text>
                <View style={styles.inputWithButton}>
                  <View style={{ flex: 1, justifyContent: 'center' }}>
                    <TextInput
                      style={getInputStyle('barcode', barcode ? { paddingRight: 34 } : null)}
                      placeholder="Barcode ID (or scan)"
                      placeholderTextColor={theme.placeholder}
                      value={barcode}
                      onChangeText={setBarcode}
                      onFocus={() => setFocusedField('barcode')}
                      onBlur={() => setFocusedField(null)}
                    />
                    {barcode !== '' && (
                      <TouchableOpacity
                        style={styles.clearInputBtn}
                        onPress={() => setBarcode('')}
                      >
                        <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                  <TouchableOpacity
                    style={[styles.scanBtn, { backgroundColor: theme.navy }]}
                    onPress={() => openScanner('checkin')}
                  >
                    <Ionicons name="camera-outline" size={15} color="#ffffff" />
                    <Text style={styles.scanBtnText}>Scan</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Visitor Full Name
                </Text>
                <TextInput
                  style={getInputStyle('visitorName')}
                  placeholder="Full Name"
                  placeholderTextColor={theme.placeholder}
                  value={visitorName}
                  onChangeText={setVisitorName}
                  onFocus={() => setFocusedField('visitorName')}
                  onBlur={() => setFocusedField(null)}
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Visitor Phone Number
                </Text>
                <TextInput
                  style={getInputStyle('visitorPhone')}
                  placeholder="+91 9876543210"
                  placeholderTextColor={theme.placeholder}
                  value={visitorPhone}
                  onChangeText={setVisitorPhone}
                  onFocus={() => setFocusedField('visitorPhone')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="phone-pad"
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Visitor Email Address
                </Text>
                <TextInput
                  style={getInputStyle('visitorEmail')}
                  placeholder="visitor@example.com"
                  placeholderTextColor={theme.placeholder}
                  value={visitorEmail}
                  onChangeText={setVisitorEmail}
                  onFocus={() => setFocusedField('visitorEmail')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />

                <Text style={[styles.label, { color: theme.textSecondary }]}>Select Host</Text>
                <View style={styles.hostSelector}>
                  {hostsList.map((h) => {
                    const isSelected = selectedHostId === h.host_id;
                    return (
                      <TouchableOpacity
                        key={h.host_id}
                        style={[
                          styles.hostOption,
                          {
                            backgroundColor: isSelected ? theme.primarySoft : theme.inputBg,
                            borderColor: isSelected ? theme.primary : theme.inputBorder,
                          },
                        ]}
                        onPress={() => setSelectedHostId(h.host_id)}
                      >
                        <View style={styles.hostOptionRow}>
                          <Ionicons
                            name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                            size={16}
                            color={isSelected ? theme.primary : theme.textMuted}
                          />
                          <Text
                            style={[
                              styles.hostOptionText,
                              { color: isSelected ? theme.primary : theme.textSecondary },
                              isSelected && { fontWeight: '700' },
                            ]}
                          >
                            {h.full_name} ({h.department})
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Purpose of Visit
                </Text>
                <TextInput
                  style={getInputStyle('visitPurpose')}
                  placeholder="e.g. Interview, Official Meeting"
                  placeholderTextColor={theme.placeholder}
                  value={visitPurpose}
                  onChangeText={setVisitPurpose}
                  onFocus={() => setFocusedField('visitPurpose')}
                  onBlur={() => setFocusedField(null)}
                />

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                  onPress={handleCheckIn}
                >
                  <Text style={styles.btnText}>Submit Check-In Request</Text>
                </TouchableOpacity>

                {checkInMsg !== '' && (
                  <View style={[styles.alert, { backgroundColor: theme.successSoft }]}>
                    <Text style={[styles.alertSuccessText, { color: theme.successText }]}>
                      {checkInMsg}
                    </Text>
                  </View>
                )}
              </View>

              {/* Visitor Kiosk: Check Approval Status & Receive Pass */}
              {currentUser.role === 'VISITOR' && (
                <View
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Check Visit Approval & Pass
                  </Text>
                  <Text style={[styles.label, { color: theme.textSecondary }]}>
                    Enter or Scan Your Barcode ID
                  </Text>
                  <View style={styles.inputWithButton}>
                    <View style={{ flex: 1, justifyContent: 'center' }}>
                      <TextInput
                        style={getInputStyle(
                          'statusBarcode',
                          statusBarcode ? { paddingRight: 34 } : null
                        )}
                        placeholder="e.g. VIS-1015"
                        placeholderTextColor={theme.placeholder}
                        value={statusBarcode}
                        onChangeText={setStatusBarcode}
                        onFocus={() => setFocusedField('statusBarcode')}
                        onBlur={() => setFocusedField(null)}
                      />
                      {statusBarcode !== '' && (
                        <TouchableOpacity
                          style={styles.clearInputBtn}
                          onPress={() => setStatusBarcode('')}
                        >
                          <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <TouchableOpacity
                      style={[styles.scanBtn, { backgroundColor: theme.navy }]}
                      onPress={() => openScanner('status')}
                    >
                      <Ionicons name="camera-outline" size={15} color="#ffffff" />
                      <Text style={styles.scanBtnText}>Scan</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.primaryBtn, { backgroundColor: theme.teal }]}
                    onPress={() => handleCheckVisitorStatus()}
                  >
                    <Text style={styles.btnText}>Check Approval Status</Text>
                  </TouchableOpacity>

                  {visitorStatusData && (
                    <View
                      style={[
                        styles.alert,
                        {
                          backgroundColor:
                            visitorStatusData.visit_status === 'CHECKED_IN'
                              ? theme.successSoft
                              : visitorStatusData.visit_status === 'REJECTED'
                              ? theme.dangerSoft
                              : theme.infoSoft,
                        },
                      ]}
                    >
                      <Text style={[styles.logName, { color: theme.textPrimary }]}>
                        {visitorStatusData.visitor_name} — Status: {visitorStatusData.visit_status}
                      </Text>
                      <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                        Host: {visitorStatusData.host_name} ({visitorStatusData.department})
                      </Text>
                      {visitorStatusData.visit_status === 'CHECKED_IN' && (
                        <TouchableOpacity
                          style={[
                            styles.passBtn,
                            {
                              marginTop: 8,
                              alignSelf: 'flex-start',
                              backgroundColor: theme.primary,
                            },
                          ]}
                          onPress={() => handleGeneratePass(visitorStatusData.log_id)}
                        >
                          <View style={styles.smallBtnRow}>
                            <Ionicons name="qr-code-outline" size={13} color="#ffffff" />
                            <Text style={styles.passBtnText}>View Official Visitor Pass</Text>
                          </View>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              )}

              {/* Security Desk Pending Entry Queue */}
              {currentUser.role === 'SECURITY' && (
                <View
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                      Pending Entry Approvals ({pendingRequestsForSecurity.length})
                    </Text>
                    <TouchableOpacity onPress={() => fetchHostDashboard(null)}>
                      <Text style={[styles.refreshLink, { color: theme.primary }]}>Refresh</Text>
                    </TouchableOpacity>
                  </View>

                  {pendingRequestsForSecurity.length === 0 ? (
                    <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                      No pending check-in requests.
                    </Text>
                  ) : (
                    pendingRequestsForSecurity.map((item) => (
                      <View
                        key={item.log_id}
                        style={[
                          styles.logCard,
                          { backgroundColor: theme.cardSubtle, borderColor: theme.border },
                        ]}
                      >
                        <View style={styles.logHeader}>
                          <Text style={[styles.logName, { color: theme.textPrimary }]}>
                            {item.visitor_name}
                          </Text>
                          <Text style={[styles.statusBadge, styles.statusPending]}>PENDING</Text>
                        </View>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Barcode: {item.barcode_id} | Host: {item.host_name}
                        </Text>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Purpose: {item.purpose}
                        </Text>
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.approveBtn}
                            onPress={() => handleRespondRequest(item.log_id, 'APPROVED')}
                          >
                            <Text style={styles.actionBtnText}>Approve & Issue Pass</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.rejectBtn}
                            onPress={() => handleRespondRequest(item.log_id, 'REJECTED')}
                          >
                            <Text style={styles.actionBtnText}>Reject Entry</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* Visitor Pass Verification Card (Security / Admin Only) */}
              {currentUser.role !== 'VISITOR' && (
                <View
                  style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
                >
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Verify Visitor Pass
                  </Text>
                  <Text style={[styles.label, { color: theme.textSecondary }]}>Pass Code</Text>
                  <View style={styles.inputWithButton}>
                    <View style={{ flex: 1, justifyContent: 'center' }}>
                      <TextInput
                        style={getInputStyle(
                          'verifyPassCode',
                          verifyPassCode ? { paddingRight: 34 } : null
                        )}
                        placeholder="e.g. PASS-1-VIS-1010"
                        placeholderTextColor={theme.placeholder}
                        value={verifyPassCode}
                        onChangeText={setVerifyPassCode}
                        onFocus={() => setFocusedField('verifyPassCode')}
                        onBlur={() => setFocusedField(null)}
                        autoCapitalize="characters"
                      />
                      {verifyPassCode !== '' && (
                        <TouchableOpacity
                          style={styles.clearInputBtn}
                          onPress={() => {
                            setVerifyPassCode('');
                            setPassVerifyResult(null);
                          }}
                        >
                          <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <TouchableOpacity
                      style={[styles.scanBtn, { backgroundColor: theme.navy }]}
                      onPress={() => openScanner('verify')}
                    >
                      <Ionicons name="qr-code-outline" size={15} color="#ffffff" />
                      <Text style={styles.scanBtnText}>Scan</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.primaryBtn, { backgroundColor: theme.teal }]}
                    onPress={() => handleVerifyPass()}
                  >
                    <Text style={styles.btnText}>Verify Pass Status</Text>
                  </TouchableOpacity>

                  {passVerifyResult && (
                    <View
                      style={[
                        styles.alert,
                        {
                          backgroundColor: passVerifyResult.valid
                            ? theme.successSoft
                            : theme.dangerSoft,
                        },
                      ]}
                    >
                      {passVerifyResult.valid ? (
                        <View style={styles.alertIconRow}>
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color={theme.successText}
                            style={{ marginTop: 1 }}
                          />
                          <Text
                            style={[
                              styles.alertSuccessText,
                              { color: theme.successText, flex: 1 },
                            ]}
                          >
                            VALID PASS ({passVerifyResult.details.pass_code}){'\n'}
                            Visitor: {passVerifyResult.details.visitor_name} | Host:{' '}
                            {passVerifyResult.details.host_name}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.alertIconRow}>
                          <Ionicons
                            name="close-circle"
                            size={18}
                            color={theme.danger}
                            style={{ marginTop: 1 }}
                          />
                          <Text
                            style={[styles.alertDangerText, { color: theme.danger, flex: 1 }]}
                          >
                            INVALID / EXPIRED PASS{'\n'}
                            {passVerifyResult.error ||
                              `Status: ${passVerifyResult.details?.pass_status} (${passVerifyResult.details?.visit_status})`}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}

              {/* Visitor Check-Out Card */}
              <View
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Visitor Check-Out
                </Text>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Scan ID Card Barcode or Visitor Pass Code
                </Text>
                <View style={styles.inputWithButton}>
                  <View style={{ flex: 1, justifyContent: 'center' }}>
                    <TextInput
                      style={getInputStyle(
                        'checkoutBarcode',
                        checkoutBarcode ? { paddingRight: 34 } : null
                      )}
                      placeholder="Barcode ID or PASS-..."
                      placeholderTextColor={theme.placeholder}
                      value={checkoutBarcode}
                      onChangeText={setCheckoutBarcode}
                      onFocus={() => setFocusedField('checkoutBarcode')}
                      onBlur={() => setFocusedField(null)}
                    />
                    {checkoutBarcode !== '' && (
                      <TouchableOpacity
                        style={styles.clearInputBtn}
                        onPress={() => setCheckoutBarcode('')}
                      >
                        <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                  <TouchableOpacity
                    style={[styles.scanBtn, { backgroundColor: theme.navy }]}
                    onPress={() => openScanner('checkout')}
                  >
                    <Ionicons name="camera-outline" size={15} color="#ffffff" />
                    <Text style={styles.scanBtnText}>Scan</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: theme.navy }]}
                  onPress={handleCheckOut}
                >
                  <Text style={styles.btnText}>Submit Check-Out</Text>
                </TouchableOpacity>

                {checkOutMsg !== '' && (
                  <View style={[styles.alert, { backgroundColor: theme.infoSoft }]}>
                    <Text style={[styles.alertText, { color: theme.infoText }]}>
                      {checkOutMsg}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>
          )}

          {/* ==========================================
              TAB 2: HOST PORTAL (APPROVALS & ALERTS)
             ========================================== */}
          {activeTab === 'host' && (
            <ScrollView
              style={styles.scrollContent}
              contentContainerStyle={{ paddingBottom: 100 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Visitor Requests ({hostRequests.length})
                  </Text>
                  <TouchableOpacity
                    onPress={() =>
                      fetchHostDashboard(currentUser.role === 'HOST' ? currentUser.host_id : null)
                    }
                  >
                    <Text style={[styles.refreshLink, { color: theme.primary }]}>Refresh</Text>
                  </TouchableOpacity>
                </View>

                {hostRequests.length === 0 ? (
                  <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                    No visitor requests found.
                  </Text>
                ) : (
                  hostRequests.map((item) => {
                    const isPending = item.status === 'PENDING';
                    const isApproved = item.status === 'CHECKED_IN';
                    return (
                      <View
                        key={item.log_id}
                        style={[
                          styles.logCard,
                          { backgroundColor: theme.cardSubtle, borderColor: theme.border },
                        ]}
                      >
                        <View style={styles.logHeader}>
                          <Text style={[styles.logName, { color: theme.textPrimary }]}>
                            {item.visitor_name}
                          </Text>
                          <Text
                            style={[
                              styles.statusBadge,
                              item.status === 'CHECKED_IN'
                                ? styles.statusIn
                                : item.status === 'PENDING'
                                ? styles.statusPending
                                : styles.statusOut,
                            ]}
                          >
                            {item.status}
                          </Text>
                        </View>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Barcode: {item.barcode_id} | Phone: {item.visitor_phone || 'N/A'}
                        </Text>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Purpose: {item.purpose}
                        </Text>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Host: {item.host_name} | Time: {item.check_in_time}
                        </Text>

                        <View style={styles.actionRow}>
                          {isPending && (
                            <>
                              <TouchableOpacity
                                style={styles.approveBtn}
                                onPress={() => handleRespondRequest(item.log_id, 'APPROVED')}
                              >
                                <Text style={styles.actionBtnText}>Approve & Issue Pass</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.rejectBtn}
                                onPress={() => handleRespondRequest(item.log_id, 'REJECTED')}
                              >
                                <Text style={styles.actionBtnText}>Reject</Text>
                              </TouchableOpacity>
                            </>
                          )}
                          {isApproved && (
                            <TouchableOpacity
                              style={[styles.passBtn, { backgroundColor: theme.primary }]}
                              onPress={() => handleGeneratePass(item.log_id)}
                            >
                              <View style={styles.smallBtnRow}>
                                <Ionicons name="qr-code-outline" size={13} color="#ffffff" />
                                <Text style={styles.passBtnText}>View Pass</Text>
                              </View>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })
                )}
              </View>

              <View
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Alert Notifications
                </Text>
                {hostNotifications.map((item) => (
                  <View
                    key={item.notification_id}
                    style={[
                      styles.notificationCard,
                      {
                        backgroundColor: theme.cardSubtle,
                        borderLeftColor: theme.primary,
                      },
                    ]}
                  >
                    <Text style={[styles.notifMsg, { color: theme.textPrimary }]}>
                      {item.message}
                    </Text>
                    <Text style={[styles.notifTime, { color: theme.textMuted }]}>
                      Host: {item.host_name} | {item.created_at}
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          )}

          {/* ==========================================
              TAB 3: ADMIN MANAGEMENT CONSOLE
             ========================================== */}
          {activeTab === 'admin' && (
            <View style={styles.tabContentFlex}>
              <View style={styles.subTabRow}>
                {[
                  { key: 'logs', label: 'Logs' },
                  { key: 'hosts', label: 'Hosts' },
                  { key: 'users', label: 'Users' },
                  { key: 'visitors', label: 'Visitors' },
                ].map((st) => (
                  <TouchableOpacity
                    key={st.key}
                    style={[
                      styles.subTabBtn,
                      { backgroundColor: theme.pillBg },
                      adminSubTab === st.key && { backgroundColor: theme.primary },
                    ]}
                    onPress={() => handleAdminSubTab(st.key)}
                  >
                    <Text
                      style={[
                        styles.subTabText,
                        { color: theme.textSecondary },
                        adminSubTab === st.key && styles.subTabTextActive,
                      ]}
                    >
                      {st.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* SUB-TAB A: LOGS, EMERGENCY & CSV REPORT EXPORT */}
              {adminSubTab === 'logs' && (
                <View style={{ flex: 1 }}>
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <TouchableOpacity
                      style={[styles.primaryBtn, styles.emergencyBtn, { marginTop: 0 }]}
                      onPress={fetchEmergencyList}
                    >
                      <View style={styles.btnContentRow}>
                        <Ionicons name="warning-outline" size={16} color="#ffffff" />
                        <Text style={styles.btnText}>Emergency Occupant List</Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.primaryBtn, { backgroundColor: theme.teal, marginTop: 10 }]}
                      onPress={handleExportReport}
                    >
                      <View style={styles.btnContentRow}>
                        <Ionicons name="download-outline" size={16} color="#ffffff" />
                        <Text style={styles.btnText}>Export Visit Logs Report (CSV)</Text>
                      </View>
                    </TouchableOpacity>
                  </View>

                  <View
                    style={[
                      styles.card,
                      { flex: 1, backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                        All Visit Logs ({visitorLogs.length})
                      </Text>
                      <TouchableOpacity onPress={fetchLogs}>
                        <Text style={[styles.refreshLink, { color: theme.primary }]}>Refresh</Text>
                      </TouchableOpacity>
                    </View>

                    <FlatList
                      data={visitorLogs}
                      keyExtractor={(item) => item.log_id.toString()}
                      renderItem={({ item }) => {
                        const isInactive =
                          item.status === 'CHECKED_OUT' || item.status === 'REJECTED';
                        return (
                          <View
                            style={[
                              styles.logCard,
                              { backgroundColor: theme.cardSubtle, borderColor: theme.border },
                            ]}
                          >
                            <View style={styles.logHeader}>
                              <Text style={[styles.logName, { color: theme.textPrimary }]}>
                                {item.visitor_name}
                              </Text>
                              <Text
                                style={[
                                  styles.statusBadge,
                                  item.status === 'CHECKED_IN'
                                    ? styles.statusIn
                                    : item.status === 'PENDING'
                                    ? styles.statusPending
                                    : styles.statusOut,
                                ]}
                              >
                                {item.status}
                              </Text>
                            </View>
                            <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                              Barcode: {item.barcode_id} | Host: {item.host_name}
                            </Text>
                            <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                              Purpose: {item.purpose}
                            </Text>
                            <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                              In: {item.check_in_time} | Out: {item.check_out_time}
                            </Text>

                            <View style={styles.actionRow}>
                              <TouchableOpacity
                                disabled={isInactive || item.status === 'PENDING'}
                                style={[
                                  styles.passBtn,
                                  { backgroundColor: theme.primary },
                                  (isInactive || item.status === 'PENDING') && styles.disabledBtn,
                                ]}
                                onPress={() => handleGeneratePass(item.log_id)}
                              >
                                <View style={styles.smallBtnRow}>
                                  <Ionicons
                                    name="qr-code-outline"
                                    size={12}
                                    color={
                                      isInactive || item.status === 'PENDING'
                                        ? '#e2e8f0'
                                        : '#ffffff'
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.passBtnText,
                                      (isInactive || item.status === 'PENDING') &&
                                        styles.disabledBtnText,
                                    ]}
                                  >
                                    Issue Pass
                                  </Text>
                                </View>
                              </TouchableOpacity>

                              <TouchableOpacity
                                disabled={isInactive}
                                style={[styles.approveBtn, isInactive && styles.disabledBtn]}
                                onPress={() => handleRespondRequest(item.log_id, 'APPROVED')}
                              >
                                <Text
                                  style={[
                                    styles.actionBtnText,
                                    isInactive && styles.disabledBtnText,
                                  ]}
                                >
                                  Approve
                                </Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                disabled={isInactive}
                                style={[styles.rejectBtn, isInactive && styles.disabledBtn]}
                                onPress={() => handleRespondRequest(item.log_id, 'REJECTED')}
                              >
                                <Text
                                  style={[
                                    styles.actionBtnText,
                                    isInactive && styles.disabledBtnText,
                                  ]}
                                >
                                  Revoke / Reject
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      }}
                    />
                  </View>
                </View>
              )}

              {/* SUB-TAB B: MANAGE HOSTS */}
              {adminSubTab === 'hosts' && (
                <ScrollView
                  contentContainerStyle={{ paddingBottom: 140 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                      Add New Host / Employee
                    </Text>
                    <TextInput
                      style={getInputStyle('newHostName')}
                      placeholder="Full Name"
                      placeholderTextColor={theme.placeholder}
                      value={newHostName}
                      onChangeText={setNewHostName}
                      onFocus={() => setFocusedField('newHostName')}
                      onBlur={() => setFocusedField(null)}
                    />
                    <TextInput
                      style={getInputStyle('newHostDept', { marginTop: 8 })}
                      placeholder="Department (e.g. Computer Science)"
                      placeholderTextColor={theme.placeholder}
                      value={newHostDept}
                      onChangeText={setNewHostDept}
                      onFocus={() => setFocusedField('newHostDept')}
                      onBlur={() => setFocusedField(null)}
                    />
                    <TextInput
                      style={getInputStyle('newHostEmail', { marginTop: 8 })}
                      placeholder="Email Address"
                      placeholderTextColor={theme.placeholder}
                      value={newHostEmail}
                      onChangeText={setNewHostEmail}
                      onFocus={() => setFocusedField('newHostEmail')}
                      onBlur={() => setFocusedField(null)}
                      autoCapitalize="none"
                      keyboardType="email-address"
                    />
                    <TextInput
                      style={getInputStyle('newHostPhone', { marginTop: 8 })}
                      placeholder="Phone (Optional)"
                      placeholderTextColor={theme.placeholder}
                      value={newHostPhone}
                      onChangeText={setNewHostPhone}
                      onFocus={() => setFocusedField('newHostPhone')}
                      onBlur={() => setFocusedField(null)}
                      keyboardType="phone-pad"
                    />
                    <TouchableOpacity
                      style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                      onPress={handleAddHost}
                    >
                      <Text style={styles.btnText}>+ Add Host</Text>
                    </TouchableOpacity>
                  </View>

                  <View
                    style={[
                      styles.card,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                      Registered Hosts ({hostsList.length})
                    </Text>
                    {hostsList.map((h) => (
                      <View
                        key={h.host_id}
                        style={[
                          styles.logCard,
                          { backgroundColor: theme.cardSubtle, borderColor: theme.border },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={[styles.logName, { color: theme.textPrimary }]}>
                            #{h.host_id} {h.full_name}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 12 }}>
                            <TouchableOpacity onPress={() => openEditHostModal(h)}>
                              <Text style={[styles.refreshLink, { color: theme.primary }]}>
                                Edit
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleDeleteHost(h.host_id)}>
                              <Text style={[styles.deleteLink, { color: theme.danger }]}>
                                Delete
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          {h.department} | {h.email}
                        </Text>
                        {h.phone ? (
                          <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                            Phone: {h.phone}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}

              {/* SUB-TAB C: MANAGE SYSTEM USERS */}
              {adminSubTab === 'users' && (
                <ScrollView
                  contentContainerStyle={{ paddingBottom: 140 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                      Create System User Account
                    </Text>
                    <TextInput
                      style={getInputStyle('newUsername')}
                      placeholder="Username"
                      placeholderTextColor={theme.placeholder}
                      value={newUsername}
                      onChangeText={setNewUsername}
                      onFocus={() => setFocusedField('newUsername')}
                      onBlur={() => setFocusedField(null)}
                      autoCapitalize="none"
                    />
                    <View
                      style={[
                        styles.passwordWrapper,
                        {
                          marginTop: 8,
                          backgroundColor: theme.inputBg,
                          borderColor:
                            focusedField === 'newUserPassword'
                              ? theme.inputFocus
                              : theme.inputBorder,
                          borderWidth: focusedField === 'newUserPassword' ? 1.5 : 1,
                        },
                      ]}
                    >
                      <TextInput
                        style={[styles.passwordInput, { color: theme.textPrimary }]}
                        placeholder="Password"
                        placeholderTextColor={theme.placeholder}
                        value={newUserPassword}
                        onChangeText={setNewUserPassword}
                        onFocus={() => setFocusedField('newUserPassword')}
                        onBlur={() => setFocusedField(null)}
                        secureTextEntry={!showNewUserPassword}
                      />
                      <TouchableOpacity
                        style={styles.eyeToggleBtn}
                        onPress={() => setShowNewUserPassword((prev) => !prev)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons
                          name={showNewUserPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={18}
                          color={theme.primary}
                        />
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.label, { color: theme.textSecondary }]}>Select Role</Text>
                    <View style={styles.subTabRow}>
                      {['ADMIN', 'SECURITY', 'HOST'].map((r) => (
                        <TouchableOpacity
                          key={r}
                          style={[
                            styles.subTabBtn,
                            { backgroundColor: theme.pillBg },
                            newUserRole === r && { backgroundColor: theme.primary },
                          ]}
                          onPress={() => setNewUserRole(r)}
                        >
                          <Text
                            style={[
                              styles.subTabText,
                              { color: theme.textSecondary },
                              newUserRole === r && styles.subTabTextActive,
                            ]}
                          >
                            {r}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {newUserRole === 'HOST' && (
                      <>
                        <Text style={[styles.label, { color: theme.textSecondary }]}>
                          Link to Host Profile
                        </Text>
                        <View style={styles.hostSelector}>
                          {hostsList.map((h) => {
                            const isSelected = newUserHostId === h.host_id;
                            return (
                              <TouchableOpacity
                                key={h.host_id}
                                style={[
                                  styles.hostOption,
                                  {
                                    backgroundColor: isSelected
                                      ? theme.primarySoft
                                      : theme.inputBg,
                                    borderColor: isSelected ? theme.primary : theme.inputBorder,
                                  },
                                ]}
                                onPress={() => setNewUserHostId(h.host_id)}
                              >
                                <View style={styles.hostOptionRow}>
                                  <Ionicons
                                    name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                                    size={16}
                                    color={isSelected ? theme.primary : theme.textMuted}
                                  />
                                  <Text
                                    style={[
                                      styles.hostOptionText,
                                      { color: isSelected ? theme.primary : theme.textSecondary },
                                      isSelected && { fontWeight: '700' },
                                    ]}
                                  >
                                    {h.full_name} ({h.department})
                                  </Text>
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </>
                    )}

                    <TouchableOpacity
                      style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                      onPress={handleCreateUser}
                    >
                      <Text style={styles.btnText}>+ Create User</Text>
                    </TouchableOpacity>
                  </View>

                  <View
                    style={[
                      styles.card,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                      System Users ({usersList.length})
                    </Text>
                    {usersList.map((u) => (
                      <View
                        key={u.user_id}
                        style={[
                          styles.logCard,
                          { backgroundColor: theme.cardSubtle, borderColor: theme.border },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={[styles.logName, { color: theme.textPrimary }]}>
                            {u.username} ({u.role})
                          </Text>
                          {u.username !== 'admin' && (
                            <TouchableOpacity onPress={() => handleDeleteUser(u.user_id)}>
                              <Text style={[styles.deleteLink, { color: theme.danger }]}>
                                Delete
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Linked Host: {u.host_name || 'N/A'} | Created: {u.created_at}
                        </Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}

              {/* SUB-TAB D: MANAGE VISITORS */}
              {adminSubTab === 'visitors' && (
                <View
                  style={[
                    styles.card,
                    { flex: 1, backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Registered Visitors ({visitorsList.length})
                  </Text>
                  <FlatList
                    data={visitorsList}
                    keyExtractor={(item) => item.visitor_id.toString()}
                    renderItem={({ item }) => (
                      <View
                        style={[
                          styles.logCard,
                          { backgroundColor: theme.cardSubtle, borderColor: theme.border },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={[styles.logName, { color: theme.textPrimary }]}>
                            {item.full_name}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 12 }}>
                            <TouchableOpacity onPress={() => openEditVisitorModal(item)}>
                              <Text style={[styles.refreshLink, { color: theme.primary }]}>
                                Edit
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleDeleteVisitor(item.visitor_id)}>
                              <Text style={[styles.deleteLink, { color: theme.danger }]}>
                                Delete
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Barcode ID: {item.barcode_id} | Phone: {item.phone || 'N/A'}
                        </Text>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Email: {item.email || 'N/A'}
                        </Text>
                        <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                          Registered: {item.created_at}
                        </Text>
                      </View>
                    )}
                  />
                </View>
              )}
            </View>
          )}
        </KeyboardAvoidingView>

        {/* ==========================================
            EDIT HOST MODAL (ADMIN - KEYBOARD SAFE)
           ========================================== */}
        <Modal visible={editHostModal} animationType="fade" transparent>
          <KeyboardAvoidingView
            style={styles.modalOverlay}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={[
                  styles.passModalCard,
                  { backgroundColor: theme.card, borderColor: theme.primary },
                ]}
              >
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Edit Host Profile
                </Text>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Full Name</Text>
                <TextInput
                  style={getInputStyle('editHostName')}
                  placeholderTextColor={theme.placeholder}
                  value={editHostName}
                  onChangeText={setEditHostName}
                  onFocus={() => setFocusedField('editHostName')}
                  onBlur={() => setFocusedField(null)}
                />
                <Text style={[styles.label, { color: theme.textSecondary }]}>Department</Text>
                <TextInput
                  style={getInputStyle('editHostDept')}
                  placeholderTextColor={theme.placeholder}
                  value={editHostDept}
                  onChangeText={setEditHostDept}
                  onFocus={() => setFocusedField('editHostDept')}
                  onBlur={() => setFocusedField(null)}
                />
                <Text style={[styles.label, { color: theme.textSecondary }]}>Email</Text>
                <TextInput
                  style={getInputStyle('editHostEmail')}
                  placeholderTextColor={theme.placeholder}
                  value={editHostEmail}
                  onChangeText={setEditHostEmail}
                  onFocus={() => setFocusedField('editHostEmail')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="none"
                />
                <Text style={[styles.label, { color: theme.textSecondary }]}>Phone</Text>
                <TextInput
                  style={getInputStyle('editHostPhone')}
                  placeholderTextColor={theme.placeholder}
                  value={editHostPhone}
                  onChangeText={setEditHostPhone}
                  onFocus={() => setFocusedField('editHostPhone')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="phone-pad"
                />
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.primary }]}
                    onPress={handleUpdateHost}
                  >
                    <Text style={styles.btnText}>Save Changes</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 1, backgroundColor: '#64748b' }]}
                    onPress={() => setEditHostModal(false)}
                  >
                    <Text style={styles.btnText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>

        {/* ==========================================
            EDIT VISITOR MODAL (ADMIN - KEYBOARD SAFE)
           ========================================== */}
        <Modal visible={editVisitorModal} animationType="fade" transparent>
          <KeyboardAvoidingView
            style={styles.modalOverlay}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={[
                  styles.passModalCard,
                  { backgroundColor: theme.card, borderColor: theme.primary },
                ]}
              >
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Edit Visitor Profile
                </Text>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Full Name</Text>
                <TextInput
                  style={getInputStyle('editVisitorName')}
                  placeholderTextColor={theme.placeholder}
                  value={editVisitorName}
                  onChangeText={setEditVisitorName}
                  onFocus={() => setFocusedField('editVisitorName')}
                  onBlur={() => setFocusedField(null)}
                />
                <Text style={[styles.label, { color: theme.textSecondary }]}>Phone</Text>
                <TextInput
                  style={getInputStyle('editVisitorPhone')}
                  placeholderTextColor={theme.placeholder}
                  value={editVisitorPhone}
                  onChangeText={setEditVisitorPhone}
                  onFocus={() => setFocusedField('editVisitorPhone')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="phone-pad"
                />
                <Text style={[styles.label, { color: theme.textSecondary }]}>Email</Text>
                <TextInput
                  style={getInputStyle('editVisitorEmail')}
                  placeholderTextColor={theme.placeholder}
                  value={editVisitorEmail}
                  onChangeText={setEditVisitorEmail}
                  onFocus={() => setFocusedField('editVisitorEmail')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="none"
                />
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.primary }]}
                    onPress={handleUpdateVisitor}
                  >
                    <Text style={styles.btnText}>Save Changes</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 1, backgroundColor: '#64748b' }]}
                    onPress={() => setEditVisitorModal(false)}
                  >
                    <Text style={styles.btnText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>

        {/* ==========================================
            CAMERA SCANNER MODAL
           ========================================== */}
        <Modal visible={scannerVisible} animationType="slide" hardwareAccelerated>
          <View style={styles.cameraContainer}>
            {permission?.granted ? (
              <>
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'pdf417'] }}
                  onCameraReady={() => setIsCameraReady(true)}
                  onMountError={({ message }) => {
                    closeScanner();
                    Alert.alert('Camera Error', message);
                  }}
                  onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
                />

                <View style={styles.overlay} pointerEvents="box-none">
                  <Text style={styles.scannerInstruction}>
                    Position QR / Barcode inside the frame
                  </Text>

                  <View style={styles.scanTargetBox}>
                    <View style={[styles.corner, styles.topLeft]} />
                    <View style={[styles.corner, styles.topRight]} />
                    <View style={[styles.corner, styles.bottomLeft]} />
                    <View style={[styles.corner, styles.bottomRight]} />
                    <Animated.View
                      style={[styles.scanLine, { transform: [{ translateY: scanAnim }] }]}
                    />
                  </View>

                  <TouchableOpacity style={styles.closeCameraBtn} onPress={closeScanner}>
                    <Text style={styles.closeCameraText}>Cancel Scan</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.permissionContainer}>
                <Text style={{ color: '#fff', marginBottom: 20 }}>
                  Camera Permission Not Granted
                </Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
                  <Text style={styles.btnText}>Grant Permission</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </Modal>

        {/* ==========================================
            VISITOR PASS MODAL (WITH SCANNABLE QR)
           ========================================== */}
        <Modal visible={showPassModal} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.passModalCard,
                { backgroundColor: theme.card, borderColor: theme.primary },
              ]}
            >
              <View style={styles.modalTitleRow}>
                <Ionicons name="shield-checkmark-outline" size={20} color={theme.primary} />
                <Text style={[styles.passHeaderTitle, { color: theme.primary }]}>
                  OFFICIAL VISITOR PASS
                </Text>
              </View>
              {currentPass && (
                <View style={styles.passDetails}>
                  <View style={styles.qrWrapper}>
                    <QRCode value={currentPass.pass_code} size={140} />
                  </View>
                  <Text style={styles.passCode}>{currentPass.pass_code}</Text>
                  <Text style={[styles.passLabel, { color: theme.textSecondary }]}>
                    Visitor:{' '}
                    <Text style={[styles.passVal, { color: theme.textPrimary }]}>
                      {currentPass.visitor_name}
                    </Text>
                  </Text>
                  <Text style={[styles.passLabel, { color: theme.textSecondary }]}>
                    Email:{' '}
                    <Text style={[styles.passVal, { color: theme.textPrimary }]}>
                      {currentPass.visitor_email || 'N/A'}
                    </Text>
                  </Text>
                  <Text style={[styles.passLabel, { color: theme.textSecondary }]}>
                    Host:{' '}
                    <Text style={[styles.passVal, { color: theme.textPrimary }]}>
                      {currentPass.host_name} ({currentPass.department})
                    </Text>
                  </Text>
                  <Text style={[styles.passLabel, { color: theme.textSecondary }]}>
                    Purpose:{' '}
                    <Text style={[styles.passVal, { color: theme.textPrimary }]}>
                      {currentPass.purpose}
                    </Text>
                  </Text>
                  <Text style={[styles.passLabel, { color: theme.textSecondary }]}>
                    Check-in:{' '}
                    <Text style={[styles.passVal, { color: theme.textPrimary }]}>
                      {currentPass.check_in_time}
                    </Text>
                  </Text>
                </View>
              )}
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                onPress={() => setShowPassModal(false)}
              >
                <Text style={styles.btnText}>Close Pass</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* ==========================================
            EMERGENCY OCCUPANT LIST MODAL
           ========================================== */}
        <Modal visible={showEmergencyModal} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={[styles.emergencyModalCard, { backgroundColor: theme.card }]}>
              <View style={[styles.modalTitleRow, { justifyContent: 'flex-start' }]}>
                <Ionicons name="warning" size={18} color="#dc2626" />
                <Text style={styles.emergencyTitle}>
                  Active Emergency Occupants ({emergencyList.length})
                </Text>
              </View>
              <FlatList
                data={emergencyList}
                keyExtractor={(item, index) => index.toString()}
                renderItem={({ item }) => (
                  <View style={[styles.emergencyItem, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.logName, { color: theme.textPrimary }]}>
                      {item.visitor_name}
                    </Text>
                    <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                      Barcode: {item.barcode_id} | Phone: {item.visitor_phone || 'N/A'}
                    </Text>
                    <Text style={[styles.logDetail, { color: theme.textSecondary }]}>
                      Host: {item.host_name} | In: {item.check_in_time}
                    </Text>
                  </View>
                )}
              />
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                onPress={() => setShowEmergencyModal(false)}
              >
                <Text style={styles.btnText}>Close Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loginContainer: {
    flex: 1,
  },
  loginScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    paddingBottom: 40,
  },
  loginCard: {
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  themeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  themeToggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  btnContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  smallBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  alertIconRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 4,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: {
    marginHorizontal: 10,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  quickFillRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
    gap: 6,
  },
  quickFillPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
  },
  quickFillText: { fontSize: 11, fontWeight: '700' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  headerTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 12, marginTop: 2 },
  logoutBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  logoutBtnText: { fontWeight: '800', fontSize: 12 },
  tabContainer: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 16,
    marginBottom: 4,
  },
  tabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  activeTabButton: {
    shadowColor: '#101828',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  tabText: { fontSize: 12, fontWeight: '700' },
  activeTabText: { fontWeight: '800' },
  subTabRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  subTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  subTabText: { fontSize: 12, fontWeight: '700' },
  subTabTextActive: { color: '#ffffff' },
  scrollContent: { padding: 16 },
  tabContentFlex: { flex: 1, padding: 16 },
  card: {
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refreshLink: { fontWeight: '700', fontSize: 12 },
  deleteLink: { fontWeight: '700', fontSize: 12 },
  emptyText: { fontSize: 13, fontStyle: 'italic' },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 10 },
  input: {
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    minHeight: 46,
  },
  passwordWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    minHeight: 46,
    paddingLeft: 13,
    paddingRight: 10,
  },
  passwordInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 11,
  },
  eyeToggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  clearInputBtn: {
    position: 'absolute',
    right: 10,
    padding: 4,
  },
  inputWithButton: { flexDirection: 'row', gap: 8 },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  scanBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  primaryBtn: {
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  emergencyBtn: { backgroundColor: '#dc2626' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  hostSelector: { gap: 8, marginVertical: 5 },
  hostOption: {
    padding: 11,
    borderWidth: 1,
    borderRadius: 11,
  },
  hostOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hostOptionText: { fontSize: 13 },
  alert: { padding: 12, borderRadius: 12, marginTop: 12 },
  alertText: { fontSize: 12 },
  alertSuccessText: { fontSize: 12, fontWeight: '600' },
  alertDangerText: { fontSize: 12, fontWeight: '600' },
  logCard: {
    padding: 14,
    borderWidth: 1,
    borderRadius: 14,
    marginBottom: 10,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  logName: { fontWeight: '800', fontSize: 14, flexShrink: 1 },
  logDetail: { fontSize: 12, lineHeight: 18 },
  statusBadge: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  statusIn: { backgroundColor: '#bbf7d0', color: '#15803d' },
  statusPending: { backgroundColor: '#fef08a', color: '#854d0e' },
  statusOut: { backgroundColor: '#e2e8f0', color: '#475569' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  passBtn: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8 },
  passBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  approveBtn: {
    backgroundColor: '#16a34a',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  rejectBtn: {
    backgroundColor: '#dc2626',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  actionBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  disabledBtn: { backgroundColor: '#94a3b8', opacity: 0.55 },
  disabledBtnText: { color: '#e2e8f0' },
  notificationCard: {
    padding: 13,
    borderLeftWidth: 4,
    marginBottom: 10,
    borderRadius: 12,
  },
  notifMsg: { fontSize: 13, fontWeight: '600' },
  notifTime: { fontSize: 11, marginTop: 6 },
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 54,
    paddingBottom: 42,
  },
  scannerInstruction: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    backgroundColor: 'rgba(16, 24, 40, 0.78)',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 16,
  },
  scanTargetBox: { width: '78%', maxWidth: 340, aspectRatio: 1, position: 'relative' },
  corner: { position: 'absolute', width: 24, height: 24, borderColor: '#2563eb' },
  topLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 },
  topRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 },
  scanLine: { width: '100%', height: 3, backgroundColor: '#3b82f6' },
  closeCameraBtn: {
    backgroundColor: '#dc2626',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 16,
  },
  closeCameraText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  emergencyModalCard: {
    borderRadius: 14,
    padding: 20,
    maxHeight: '80%',
  },
  emergencyTitle: { fontSize: 16, fontWeight: 'bold', color: '#dc2626' },
  emergencyItem: { paddingVertical: 8, borderBottomWidth: 1 },
  passModalCard: {
    borderRadius: 18,
    padding: 20,
    borderWidth: 2,
  },
  passHeaderTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  qrWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    alignSelf: 'center',
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  passDetails: { marginVertical: 8, gap: 6 },
  passCode: {
    fontSize: 15,
    fontWeight: '800',
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 10,
    backgroundColor: '#fef2f2',
    padding: 8,
    borderRadius: 8,
  },
  passLabel: { fontSize: 13, fontWeight: '600' },
  passVal: { fontWeight: '700' },
});