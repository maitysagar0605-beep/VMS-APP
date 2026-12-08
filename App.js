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
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';

// Uses EXPO_PUBLIC_API_URL in production .env, falls back to local IPv4 for Expo Go testing
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://192.168.1.100:5000/api';

export default function App() {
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

  // ==========================================
  // API CALLS
  // ==========================================
  const handleLogin = async () => {
    if (!loginUsername.trim() || !loginPassword.trim()) {
      Alert.alert('Validation Error', 'Enter username and password.');
      return;
    }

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
      } else {
        Alert.alert('Login Failed', data.error || 'Invalid credentials.');
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot reach Flask Server. Check server URL or IPv4 address.');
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
        <SafeAreaView style={styles.loginContainer}>
          <View style={styles.loginCard}>
            <Text style={styles.headerEyebrow}>VISITOR MANAGEMENT SYSTEM</Text>
            <Text style={styles.headerTitle}>Welcome</Text>
            <Text style={styles.headerSubtitle}>
              Visitors may use Self-Service Kiosk; Staff sign in below
            </Text>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: '#0f766e', marginTop: 14 }]}
              onPress={enterVisitorKiosk}
            >
              <Text style={styles.btnText}>🪪 Visitor Self-Registration / Check-Out</Text>
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR STAFF LOGIN</Text>
              <View style={styles.dividerLine} />
            </View>

            <Text style={styles.label}>Username</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. admin, security, host1"
              value={loginUsername}
              onChangeText={setLoginUsername}
              autoCapitalize="none"
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter password"
              value={loginPassword}
              onChangeText={setLoginPassword}
              secureTextEntry
            />

            <TouchableOpacity style={styles.primaryBtn} onPress={handleLogin}>
              <Text style={styles.btnText}>Staff Sign In</Text>
            </TouchableOpacity>

            {__DEV__ && (
              <View style={styles.quickFillRow}>
                <TouchableOpacity
                  style={styles.quickFillPill}
                  onPress={() => {
                    setLoginUsername('admin');
                    setLoginPassword('admin123');
                  }}
                >
                  <Text style={styles.quickFillText}>Admin</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.quickFillPill}
                  onPress={() => {
                    setLoginUsername('security');
                    setLoginPassword('sec123');
                  }}
                >
                  <Text style={styles.quickFillText}>Security</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.quickFillPill}
                  onPress={() => {
                    setLoginUsername('host1');
                    setLoginPassword('host123');
                  }}
                >
                  <Text style={styles.quickFillText}>Host</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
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
      <SafeAreaView style={styles.container}>
        {/* Header with Role Badge & Logout */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerEyebrow}>
              ROLE: {currentUser.role} {currentUser.host_name ? `(${currentUser.host_name})` : ''}
            </Text>
            <Text style={styles.headerTitle}>Visitor Management</Text>
            <Text style={styles.headerSubtitle}>{currentUser.username}</Text>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutBtnText}>
              {currentUser.role === 'VISITOR' ? 'Exit Kiosk' : 'Logout'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Role-Filtered Navigation Tabs */}
        {availableTabs.length > 1 && (
          <View style={styles.tabContainer}>
            {availableTabs.map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[styles.tabButton, activeTab === tab && styles.activeTabButton]}
                onPress={() => handleTabSwitch(tab)}
              >
                <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
                  {tab === 'security' ? 'DESK / SCAN' : tab.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* ==========================================
            TAB 1: VISITOR KIOSK & SECURITY DESK
           ========================================== */}
        {activeTab === 'security' && (
          <ScrollView style={styles.scrollContent}>
            {/* Visitor Check-In Card */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {currentUser.role === 'VISITOR'
                  ? 'Self-Service Visitor Registration'
                  : 'Visitor Check-In Registration'}
              </Text>

              <Text style={styles.label}>ID Card / Barcode Data</Text>
              <View style={styles.inputWithButton}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Barcode ID (or scan)"
                  value={barcode}
                  onChangeText={setBarcode}
                />
                <TouchableOpacity style={styles.scanBtn} onPress={() => openScanner('checkin')}>
                  <Text style={styles.scanBtnText}>📷 Scan</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Visitor Full Name</Text>
              <TextInput
                style={styles.input}
                placeholder="Full Name"
                value={visitorName}
                onChangeText={setVisitorName}
              />

              <Text style={styles.label}>Visitor Phone Number</Text>
              <TextInput
                style={styles.input}
                placeholder="+91 9876543210"
                value={visitorPhone}
                onChangeText={setVisitorPhone}
                keyboardType="phone-pad"
              />

              <Text style={styles.label}>Visitor Email Address</Text>
              <TextInput
                style={styles.input}
                placeholder="visitor@example.com"
                value={visitorEmail}
                onChangeText={setVisitorEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.label}>Select Host</Text>
              <View style={styles.hostSelector}>
                {hostsList.map((h) => (
                  <TouchableOpacity
                    key={h.host_id}
                    style={[
                      styles.hostOption,
                      selectedHostId === h.host_id && styles.hostOptionSelected,
                    ]}
                    onPress={() => setSelectedHostId(h.host_id)}
                  >
                    <Text
                      style={[
                        styles.hostOptionText,
                        selectedHostId === h.host_id && styles.hostOptionTextSelected,
                      ]}
                    >
                      {h.full_name} ({h.department})
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Purpose of Visit</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Interview, Official Meeting"
                value={visitPurpose}
                onChangeText={setVisitPurpose}
              />

              <TouchableOpacity style={styles.primaryBtn} onPress={handleCheckIn}>
                <Text style={styles.btnText}>Submit Check-In Request</Text>
              </TouchableOpacity>

              {checkInMsg !== '' && (
                <View style={[styles.alert, styles.alertSuccess]}>
                  <Text style={styles.alertSuccessText}>{checkInMsg}</Text>
                </View>
              )}
            </View>

            {/* Visitor Kiosk: Check Approval Status & Receive Pass */}
            {currentUser.role === 'VISITOR' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Check Visit Approval & Pass</Text>
                <Text style={styles.label}>Enter or Scan Your Barcode ID</Text>
                <View style={styles.inputWithButton}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="e.g. VIS-1015"
                    value={statusBarcode}
                    onChangeText={setStatusBarcode}
                  />
                  <TouchableOpacity style={styles.scanBtn} onPress={() => openScanner('status')}>
                    <Text style={styles.scanBtnText}>📷 Scan</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: '#0f766e' }]}
                  onPress={() => handleCheckVisitorStatus()}
                >
                  <Text style={styles.btnText}>Check Approval Status</Text>
                </TouchableOpacity>

                {visitorStatusData && (
                  <View
                    style={[
                      styles.alert,
                      visitorStatusData.visit_status === 'CHECKED_IN'
                        ? styles.alertSuccess
                        : visitorStatusData.visit_status === 'REJECTED'
                        ? styles.alertDanger
                        : null,
                    ]}
                  >
                    <Text style={styles.logName}>
                      {visitorStatusData.visitor_name} — Status: {visitorStatusData.visit_status}
                    </Text>
                    <Text style={styles.logDetail}>
                      Host: {visitorStatusData.host_name} ({visitorStatusData.department})
                    </Text>
                    {visitorStatusData.visit_status === 'CHECKED_IN' && (
                      <TouchableOpacity
                        style={[styles.passBtn, { marginTop: 8, alignSelf: 'flex-start' }]}
                        onPress={() => handleGeneratePass(visitorStatusData.log_id)}
                      >
                        <Text style={styles.passBtnText}>🎫 View Official Visitor Pass</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            )}

            {/* Security Desk Pending Entry Queue */}
            {currentUser.role === 'SECURITY' && (
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>
                    Pending Entry Approvals ({pendingRequestsForSecurity.length})
                  </Text>
                  <TouchableOpacity onPress={() => fetchHostDashboard(null)}>
                    <Text style={styles.refreshLink}>Refresh</Text>
                  </TouchableOpacity>
                </View>

                {pendingRequestsForSecurity.length === 0 ? (
                  <Text style={styles.emptyText}>No pending check-in requests.</Text>
                ) : (
                  pendingRequestsForSecurity.map((item) => (
                    <View key={item.log_id} style={styles.logCard}>
                      <View style={styles.logHeader}>
                        <Text style={styles.logName}>{item.visitor_name}</Text>
                        <Text style={[styles.statusBadge, styles.statusPending]}>PENDING</Text>
                      </View>
                      <Text style={styles.logDetail}>
                        Barcode: {item.barcode_id} | Host: {item.host_name}
                      </Text>
                      <Text style={styles.logDetail}>Purpose: {item.purpose}</Text>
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
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Verify Visitor Pass</Text>
                <Text style={styles.label}>Pass Code</Text>
                <View style={styles.inputWithButton}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="e.g. PASS-1-VIS-1010"
                    value={verifyPassCode}
                    onChangeText={setVerifyPassCode}
                    autoCapitalize="characters"
                  />
                  <TouchableOpacity style={styles.scanBtn} onPress={() => openScanner('verify')}>
                    <Text style={styles.scanBtnText}>🎫 Scan</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: '#0f766e' }]}
                  onPress={() => handleVerifyPass()}
                >
                  <Text style={styles.btnText}>Verify Pass Status</Text>
                </TouchableOpacity>

                {passVerifyResult && (
                  <View
                    style={[
                      styles.alert,
                      passVerifyResult.valid ? styles.alertSuccess : styles.alertDanger,
                    ]}
                  >
                    {passVerifyResult.valid ? (
                      <Text style={styles.alertSuccessText}>
                        ✅ VALID PASS ({passVerifyResult.details.pass_code}){'\n'}
                        Visitor: {passVerifyResult.details.visitor_name} | Host:{' '}
                        {passVerifyResult.details.host_name}
                      </Text>
                    ) : (
                      <Text style={styles.alertDangerText}>
                        ❌ INVALID / EXPIRED PASS{'\n'}
                        {passVerifyResult.error ||
                          `Status: ${passVerifyResult.details?.pass_status} (${passVerifyResult.details?.visit_status})`}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            )}

            {/* Visitor Check-Out Card */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Visitor Check-Out</Text>
              <Text style={styles.label}>Scan ID Card Barcode or Visitor Pass Code</Text>
              <View style={styles.inputWithButton}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Barcode ID or PASS-..."
                  value={checkoutBarcode}
                  onChangeText={setCheckoutBarcode}
                />
                <TouchableOpacity style={styles.scanBtn} onPress={() => openScanner('checkout')}>
                  <Text style={styles.scanBtnText}>📷 Scan</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, styles.secondaryBtn]}
                onPress={handleCheckOut}
              >
                <Text style={styles.btnText}>Submit Check-Out</Text>
              </TouchableOpacity>

              {checkOutMsg !== '' && (
                <View style={styles.alert}>
                  <Text style={styles.alertText}>{checkOutMsg}</Text>
                </View>
              )}
            </View>
          </ScrollView>
        )}

        {/* ==========================================
            TAB 2: HOST PORTAL (APPROVALS & ALERTS)
           ========================================== */}
        {activeTab === 'host' && (
          <ScrollView style={styles.scrollContent}>
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Visitor Requests ({hostRequests.length})</Text>
                <TouchableOpacity
                  onPress={() =>
                    fetchHostDashboard(currentUser.role === 'HOST' ? currentUser.host_id : null)
                  }
                >
                  <Text style={styles.refreshLink}>Refresh</Text>
                </TouchableOpacity>
              </View>

              {hostRequests.length === 0 ? (
                <Text style={styles.emptyText}>No visitor requests found.</Text>
              ) : (
                hostRequests.map((item) => {
                  const isPending = item.status === 'PENDING';
                  const isApproved = item.status === 'CHECKED_IN';
                  return (
                    <View key={item.log_id} style={styles.logCard}>
                      <View style={styles.logHeader}>
                        <Text style={styles.logName}>{item.visitor_name}</Text>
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
                      <Text style={styles.logDetail}>
                        Barcode: {item.barcode_id} | Phone: {item.visitor_phone || 'N/A'}
                      </Text>
                      <Text style={styles.logDetail}>Purpose: {item.purpose}</Text>
                      <Text style={styles.logDetail}>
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
                            style={styles.passBtn}
                            onPress={() => handleGeneratePass(item.log_id)}
                          >
                            <Text style={styles.passBtnText}>🎫 View Pass</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Alert Notifications</Text>
              {hostNotifications.map((item) => (
                <View key={item.notification_id} style={styles.notificationCard}>
                  <Text style={styles.notifMsg}>{item.message}</Text>
                  <Text style={styles.notifTime}>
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
                  style={[styles.subTabBtn, adminSubTab === st.key && styles.subTabBtnActive]}
                  onPress={() => handleAdminSubTab(st.key)}
                >
                  <Text
                    style={[styles.subTabText, adminSubTab === st.key && styles.subTabTextActive]}
                  >
                    {st.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* SUB-TAB A: LOGS, EMERGENCY & CSV REPORT EXPORT */}
            {adminSubTab === 'logs' && (
              <View style={{ flex: 1 }}>
                <View style={styles.card}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, styles.emergencyBtn, { marginTop: 0 }]}
                    onPress={fetchEmergencyList}
                  >
                    <Text style={styles.btnText}>🚨 Emergency Occupant List</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.primaryBtn, { backgroundColor: '#0f766e', marginTop: 10 }]}
                    onPress={handleExportReport}
                  >
                    <Text style={styles.btnText}>📄 Export Visit Logs Report (CSV)</Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.card, { flex: 1 }]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>All Visit Logs ({visitorLogs.length})</Text>
                    <TouchableOpacity onPress={fetchLogs}>
                      <Text style={styles.refreshLink}>Refresh</Text>
                    </TouchableOpacity>
                  </View>

                  <FlatList
                    data={visitorLogs}
                    keyExtractor={(item) => item.log_id.toString()}
                    renderItem={({ item }) => {
                      const isInactive =
                        item.status === 'CHECKED_OUT' || item.status === 'REJECTED';
                      return (
                        <View style={styles.logCard}>
                          <View style={styles.logHeader}>
                            <Text style={styles.logName}>{item.visitor_name}</Text>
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
                          <Text style={styles.logDetail}>
                            Barcode: {item.barcode_id} | Host: {item.host_name}
                          </Text>
                          <Text style={styles.logDetail}>Purpose: {item.purpose}</Text>
                          <Text style={styles.logDetail}>
                            In: {item.check_in_time} | Out: {item.check_out_time}
                          </Text>

                          <View style={styles.actionRow}>
                            <TouchableOpacity
                              disabled={isInactive || item.status === 'PENDING'}
                              style={[
                                styles.passBtn,
                                (isInactive || item.status === 'PENDING') && styles.disabledBtn,
                              ]}
                              onPress={() => handleGeneratePass(item.log_id)}
                            >
                              <Text
                                style={[
                                  styles.passBtnText,
                                  (isInactive || item.status === 'PENDING') &&
                                    styles.disabledBtnText,
                                ]}
                              >
                                🎫 Issue Pass
                              </Text>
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
              <ScrollView>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Add New Host / Employee</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    value={newHostName}
                    onChangeText={setNewHostName}
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="Department (e.g. Computer Science)"
                    value={newHostDept}
                    onChangeText={setNewHostDept}
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="Email Address"
                    value={newHostEmail}
                    onChangeText={setNewHostEmail}
                    autoCapitalize="none"
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="Phone (Optional)"
                    value={newHostPhone}
                    onChangeText={setNewHostPhone}
                  />
                  <TouchableOpacity style={styles.primaryBtn} onPress={handleAddHost}>
                    <Text style={styles.btnText}>+ Add Host</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Registered Hosts ({hostsList.length})</Text>
                  {hostsList.map((h) => (
                    <View key={h.host_id} style={styles.logCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.logName}>
                          #{h.host_id} {h.full_name}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 12 }}>
                          <TouchableOpacity onPress={() => openEditHostModal(h)}>
                            <Text style={styles.refreshLink}>Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleDeleteHost(h.host_id)}>
                            <Text style={styles.deleteLink}>Delete</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={styles.logDetail}>
                        {h.department} | {h.email}
                      </Text>
                      {h.phone ? <Text style={styles.logDetail}>Phone: {h.phone}</Text> : null}
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}

            {/* SUB-TAB C: MANAGE SYSTEM USERS */}
            {adminSubTab === 'users' && (
              <ScrollView>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Create System User Account</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Username"
                    value={newUsername}
                    onChangeText={setNewUsername}
                    autoCapitalize="none"
                  />
                  <TextInput
                    style={[styles.input, { marginTop: 8 }]}
                    placeholder="Password"
                    value={newUserPassword}
                    onChangeText={setNewUserPassword}
                    secureTextEntry
                  />

                  <Text style={styles.label}>Select Role</Text>
                  <View style={styles.subTabRow}>
                    {['ADMIN', 'SECURITY', 'HOST'].map((r) => (
                      <TouchableOpacity
                        key={r}
                        style={[styles.subTabBtn, newUserRole === r && styles.subTabBtnActive]}
                        onPress={() => setNewUserRole(r)}
                      >
                        <Text
                          style={[
                            styles.subTabText,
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
                      <Text style={styles.label}>Link to Host Profile</Text>
                      <View style={styles.hostSelector}>
                        {hostsList.map((h) => (
                          <TouchableOpacity
                            key={h.host_id}
                            style={[
                              styles.hostOption,
                              newUserHostId === h.host_id && styles.hostOptionSelected,
                            ]}
                            onPress={() => setNewUserHostId(h.host_id)}
                          >
                            <Text style={styles.hostOptionText}>
                              {h.full_name} ({h.department})
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  )}

                  <TouchableOpacity style={styles.primaryBtn} onPress={handleCreateUser}>
                    <Text style={styles.btnText}>+ Create User</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>System Users ({usersList.length})</Text>
                  {usersList.map((u) => (
                    <View key={u.user_id} style={styles.logCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.logName}>
                          {u.username} ({u.role})
                        </Text>
                        {u.username !== 'admin' && (
                          <TouchableOpacity onPress={() => handleDeleteUser(u.user_id)}>
                            <Text style={styles.deleteLink}>Delete</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      <Text style={styles.logDetail}>
                        Linked Host: {u.host_name || 'N/A'} | Created: {u.created_at}
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}

            {/* SUB-TAB D: MANAGE VISITORS */}
            {adminSubTab === 'visitors' && (
              <View style={[styles.card, { flex: 1 }]}>
                <Text style={styles.cardTitle}>Registered Visitors ({visitorsList.length})</Text>
                <FlatList
                  data={visitorsList}
                  keyExtractor={(item) => item.visitor_id.toString()}
                  renderItem={({ item }) => (
                    <View style={styles.logCard}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.logName}>{item.full_name}</Text>
                        <View style={{ flexDirection: 'row', gap: 12 }}>
                          <TouchableOpacity onPress={() => openEditVisitorModal(item)}>
                            <Text style={styles.refreshLink}>Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleDeleteVisitor(item.visitor_id)}>
                            <Text style={styles.deleteLink}>Delete</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={styles.logDetail}>
                        Barcode ID: {item.barcode_id} | Phone: {item.phone || 'N/A'}
                      </Text>
                      <Text style={styles.logDetail}>Email: {item.email || 'N/A'}</Text>
                      <Text style={styles.logDetail}>Registered: {item.created_at}</Text>
                    </View>
                  )}
                />
              </View>
            )}
          </View>
        )}

        {/* ==========================================
            EDIT HOST MODAL (ADMIN)
           ========================================== */}
        <Modal visible={editHostModal} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.passModalCard}>
              <Text style={styles.cardTitle}>Edit Host Profile</Text>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                style={styles.input}
                value={editHostName}
                onChangeText={setEditHostName}
              />
              <Text style={styles.label}>Department</Text>
              <TextInput
                style={styles.input}
                value={editHostDept}
                onChangeText={setEditHostDept}
              />
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={editHostEmail}
                onChangeText={setEditHostEmail}
                autoCapitalize="none"
              />
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={editHostPhone}
                onChangeText={setEditHostPhone}
                keyboardType="phone-pad"
              />
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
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
          </View>
        </Modal>

        {/* ==========================================
            EDIT VISITOR MODAL (ADMIN)
           ========================================== */}
        <Modal visible={editVisitorModal} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.passModalCard}>
              <Text style={styles.cardTitle}>Edit Visitor Profile</Text>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                style={styles.input}
                value={editVisitorName}
                onChangeText={setEditVisitorName}
              />
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={editVisitorPhone}
                onChangeText={setEditVisitorPhone}
                keyboardType="phone-pad"
              />
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={editVisitorEmail}
                onChangeText={setEditVisitorEmail}
                autoCapitalize="none"
              />
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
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
          </View>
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
            <View style={styles.passModalCard}>
              <Text style={styles.passHeaderTitle}>🎫 OFFICIAL VISITOR PASS</Text>
              {currentPass && (
                <View style={styles.passDetails}>
                  <View style={styles.qrWrapper}>
                    <QRCode value={currentPass.pass_code} size={140} />
                  </View>
                  <Text style={styles.passCode}>{currentPass.pass_code}</Text>
                  <Text style={styles.passLabel}>
                    Visitor: <Text style={styles.passVal}>{currentPass.visitor_name}</Text>
                  </Text>
                  <Text style={styles.passLabel}>
                    Email: <Text style={styles.passVal}>{currentPass.visitor_email || 'N/A'}</Text>
                  </Text>
                  <Text style={styles.passLabel}>
                    Host:{' '}
                    <Text style={styles.passVal}>
                      {currentPass.host_name} ({currentPass.department})
                    </Text>
                  </Text>
                  <Text style={styles.passLabel}>
                    Purpose: <Text style={styles.passVal}>{currentPass.purpose}</Text>
                  </Text>
                  <Text style={styles.passLabel}>
                    Check-in: <Text style={styles.passVal}>{currentPass.check_in_time}</Text>
                  </Text>
                </View>
              )}
              <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowPassModal(false)}>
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
            <View style={styles.emergencyModalCard}>
              <Text style={styles.emergencyTitle}>
                🚨 Active Emergency Occupants ({emergencyList.length})
              </Text>
              <FlatList
                data={emergencyList}
                keyExtractor={(item, index) => index.toString()}
                renderItem={({ item }) => (
                  <View style={styles.emergencyItem}>
                    <Text style={styles.logName}>{item.visitor_name}</Text>
                    <Text style={styles.logDetail}>
                      Barcode: {item.barcode_id} | Phone: {item.visitor_phone || 'N/A'}
                    </Text>
                    <Text style={styles.logDetail}>
                      Host: {item.host_name} | In: {item.check_in_time}
                    </Text>
                  </View>
                )}
              />
              <TouchableOpacity
                style={styles.primaryBtn}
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
  container: { flex: 1, backgroundColor: '#f4f7fb' },
  loginContainer: {
    flex: 1,
    backgroundColor: '#f4f7fb',
    justifyContent: 'center',
    padding: 20,
  },
  loginCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 4,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#e2e8f0' },
  dividerText: {
    marginHorizontal: 10,
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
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
    backgroundColor: '#eff6ff',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  quickFillText: { color: '#1d4ed8', fontSize: 11, fontWeight: '700' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerEyebrow: {
    color: '#2563eb',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#101828', letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 12, color: '#667085', marginTop: 2 },
  logoutBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  logoutBtnText: { color: '#dc2626', fontWeight: '800', fontSize: 12 },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#e9eef6',
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 16,
    marginBottom: 4,
  },
  tabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  activeTabButton: {
    backgroundColor: '#ffffff',
    shadowColor: '#101828',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  tabText: { fontSize: 12, fontWeight: '700', color: '#667085' },
  activeTabText: { color: '#1d4ed8' },
  subTabRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  subTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
  },
  subTabBtnActive: { backgroundColor: '#1d4ed8' },
  subTabText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  subTabTextActive: { color: '#ffffff' },
  scrollContent: { padding: 16, paddingBottom: 28 },
  tabContentFlex: { flex: 1, padding: 16 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e8edf4',
    elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', marginBottom: 12, color: '#101828' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refreshLink: { color: '#2563eb', fontWeight: '700', fontSize: 12 },
  deleteLink: { color: '#dc2626', fontWeight: '700', fontSize: 12 },
  emptyText: { color: '#64748b', fontSize: 13, fontStyle: 'italic' },
  label: { fontSize: 12, fontWeight: '700', color: '#344054', marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#d9e1ec',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    color: '#101828',
    backgroundColor: '#fbfcfe',
    minHeight: 46,
  },
  inputWithButton: { flexDirection: 'row', gap: 8 },
  scanBtn: {
    backgroundColor: '#163b78',
    borderRadius: 12,
    paddingHorizontal: 15,
    justifyContent: 'center',
  },
  scanBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  primaryBtn: {
    backgroundColor: '#2563eb',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  secondaryBtn: { backgroundColor: '#163b78' },
  emergencyBtn: { backgroundColor: '#dc2626' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  hostSelector: { gap: 8, marginVertical: 5 },
  hostOption: {
    padding: 11,
    borderWidth: 1,
    borderColor: '#d9e1ec',
    borderRadius: 11,
    backgroundColor: '#fbfcfe',
  },
  hostOptionSelected: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  hostOptionText: { fontSize: 13, color: '#344054' },
  hostOptionTextSelected: { color: '#1d4ed8', fontWeight: '700' },
  alert: { padding: 12, borderRadius: 12, backgroundColor: '#e0f2fe', marginTop: 12 },
  alertSuccess: { backgroundColor: '#dcfce7' },
  alertDanger: { backgroundColor: '#fee2e2' },
  alertText: { color: '#0369a1', fontSize: 12 },
  alertSuccessText: { color: '#15803d', fontSize: 12, fontWeight: '600' },
  alertDangerText: { color: '#b91c1c', fontSize: 12, fontWeight: '600' },
  logCard: {
    padding: 14,
    borderWidth: 1,
    borderColor: '#e9eef5',
    borderRadius: 14,
    marginBottom: 10,
    backgroundColor: '#f8fafd',
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  logName: { fontWeight: '800', fontSize: 14, color: '#101828', flexShrink: 1 },
  logDetail: { fontSize: 12, color: '#526174', lineHeight: 18 },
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
  passBtn: { backgroundColor: '#2563eb', paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8 },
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
  disabledBtn: { backgroundColor: '#cbd5e1' },
  disabledBtnText: { color: '#94a3b8' },
  notificationCard: {
    padding: 13,
    backgroundColor: '#f5f8fd',
    borderLeftWidth: 4,
    borderLeftColor: '#2563eb',
    marginBottom: 10,
    borderRadius: 12,
  },
  notifMsg: { fontSize: 13, fontWeight: '600', color: '#101828' },
  notifTime: { fontSize: 11, color: '#667085', marginTop: 6 },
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
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  emergencyModalCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 20,
    maxHeight: '80%',
  },
  emergencyTitle: { fontSize: 16, fontWeight: 'bold', color: '#dc2626', marginBottom: 10 },
  emergencyItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  passModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    borderWidth: 2,
    borderColor: '#2563eb',
  },
  passHeaderTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1d4ed8',
    textAlign: 'center',
    marginBottom: 12,
  },
  qrWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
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
  passLabel: { fontSize: 13, color: '#475569', fontWeight: '600' },
  passVal: { color: '#0f172a', fontWeight: '700' },
});