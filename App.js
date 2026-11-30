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
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';

// CHANGE THIS TO YOUR PC'S LOCAL IPv4 ADDRESS
const API_BASE_URL = 'http://192.168.29.228:5000/api';

export default function App() {
  const [activeTab, setActiveTab] = useState('visitor');

  // Data loaded directly from MySQL Database
  const [hostsList, setHostsList] = useState([]);
  const [selectedHostId, setSelectedHostId] = useState(null);
  const [visitorLogs, setVisitorLogs] = useState([]);
  const [hostNotifications, setHostNotifications] = useState([]);

  // Check-In Inputs
  const [barcode, setBarcode] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [visitPurpose, setVisitPurpose] = useState('');

  // Check-Out Inputs
  const [checkoutBarcode, setCheckoutBarcode] = useState('');

  // Confirmation Banners
  const [checkInMsg, setCheckInMsg] = useState('');
  const [checkOutMsg, setCheckOutMsg] = useState('');

  // Modal Controls
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [emergencyList, setEmergencyList] = useState([]);

  // Pass Modal Controls
  const [showPassModal, setShowPassModal] = useState(false);
  const [currentPass, setCurrentPass] = useState(null);

  // Camera Scanner Controls
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scanTarget, setScanTarget] = useState('checkin');
  const [scanned, setScanned] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);

  // Scanner Laser Animation
  const scanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (scannerVisible && isCameraReady) {
      scanAnim.setValue(0);
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnim, {
            toValue: 200,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(scanAnim, {
            toValue: 0,
            duration: 2000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      scanAnim.stopAnimation();
    }
  }, [scannerVisible, isCameraReady]);

  // --- Load Hosts from MySQL on Startup ---
  useEffect(() => {
    fetchHosts();
  }, []);

  const fetchHosts = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/hosts`);
      const data = await response.json();
      setHostsList(data);
      if (data.length > 0) {
        setSelectedHostId(data[0].host_id);
      }
    } catch (error) {
      console.error('Error fetching hosts from DB:', error);
    }
  };

  // --- Fetch Logs from MySQL (Admin View) ---
  const fetchLogs = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/logs`);
      const data = await response.json();
      setVisitorLogs(data);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch logs from database.');
    }
  };

  // --- Fetch Emergency List from MySQL ---
  const fetchEmergencyList = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/emergency-list`);
      const data = await response.json();
      setEmergencyList(data);
      setShowEmergencyModal(true);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch emergency list.');
    }
  };

  // --- Fetch Notifications from MySQL (Host View) ---
  const fetchNotifications = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/notifications`);
      const data = await response.json();
      setHostNotifications(data);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch notifications.');
    }
  };

  // --- Generate / View Visitor Pass ---
  const handleGeneratePass = async (logId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/pass/generate/${logId}`);
      const data = await response.json();
      if (response.ok) {
        setCurrentPass(data);
        setShowPassModal(true);
      } else {
        Alert.alert('Error', data.error || 'Failed to issue pass.');
      }
    } catch (err) {
      Alert.alert('Error', 'Cannot connect to server.');
    }
  };

  // --- Respond to Visit Request (Host Approval/Rejection) ---
  const handleRespondRequest = async (logId, action) => {
    try {
      const response = await fetch(`${API_BASE_URL}/visit-request/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logId, action }),
      });
      const data = await response.json();
      if (response.ok) {
        Alert.alert('Success', data.message);
        fetchLogs();
      } else {
        Alert.alert('Error', data.error || 'Action failed.');
      }
    } catch (err) {
      Alert.alert('Error', 'Cannot connect to server.');
    }
  };

  // --- Camera QR Scanner Handler ---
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

    if (scanTarget === 'checkin') {
      setBarcode(data);
    } else {
      setCheckoutBarcode(data);
    }

    closeScanner();
    Alert.alert('Scanned Successfully', `Value: ${data}`);
  };

  // --- Real-time MySQL Check-In Handler ---
  const handleCheckIn = async () => {
    if (!barcode.trim() || !visitorName.trim() || !visitPurpose.trim() || !selectedHostId) {
      Alert.alert('Validation Error', 'Please fill in all required fields or scan an ID card.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barcode: barcode.trim(),
          name: visitorName.trim(),
          email: visitorEmail.trim(),
          hostId: selectedHostId,
          purpose: visitPurpose.trim(),
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setCheckInMsg(
          `Check-In Recorded in Database!\nChecked in at ${data.checkInTime}.\nConfirmation email sent to ${data.email || 'N/A'}.`
        );
        setBarcode('');
        setVisitorName('');
        setVisitorEmail('');
        setVisitPurpose('');
        if (data.logId) handleGeneratePass(data.logId);
      } else {
        Alert.alert('Check-In Error', data.error || 'Server rejected check-in.');
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot connect to Flask Server. Verify IP address and Wi-Fi.');
    }
  };

  // --- Real-time MySQL Check-Out Handler ---
  const handleCheckOut = async () => {
    if (!checkoutBarcode.trim()) {
      Alert.alert('Validation Error', 'Please enter or scan a Barcode ID.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: checkoutBarcode.trim() }),
      });

      const data = await response.json();

      if (response.ok) {
        setCheckOutMsg(`Check-Out Updated in Database!\nDeparted at ${data.checkOutTime}.`);
        setCheckoutBarcode('');
      } else {
        Alert.alert('Check-Out Error', data.error || 'No active check-in record found.');
      }
    } catch (error) {
      Alert.alert('Connection Failed', 'Cannot connect to Flask Server.');
    }
  };

  // Switch tabs and load live database records
  const handleTabSwitch = (tab) => {
    setActiveTab(tab);
    if (tab === 'admin') fetchLogs();
    if (tab === 'host') fetchNotifications();
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerEyebrow}>FRONT DESK</Text>
          <Text style={styles.headerTitle}>Visitor Management</Text>
          <Text style={styles.headerSubtitle}>Manage arrivals and visitor access</Text>
        </View>

        {/* Tabs */}
        <View style={styles.tabContainer}>
          {['visitor', 'admin', 'host'].map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tabButton, activeTab === tab && styles.activeTabButton]}
              onPress={() => handleTabSwitch(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
                {tab.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* --- VISITOR INTERFACE --- */}
        {activeTab === 'visitor' && (
          <ScrollView style={styles.scrollContent}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Visitor Check-In</Text>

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
                    style={[styles.hostOption, selectedHostId === h.host_id && styles.hostOptionSelected]}
                    onPress={() => setSelectedHostId(h.host_id)}
                  >
                    <Text style={[styles.hostOptionText, selectedHostId === h.host_id && styles.hostOptionTextSelected]}>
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
                <Text style={styles.btnText}>Submit Check-In</Text>
              </TouchableOpacity>

              {checkInMsg !== '' && (
                <View style={[styles.alert, styles.alertSuccess]}>
                  <Text style={styles.alertSuccessText}>{checkInMsg}</Text>
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Visitor Check-Out</Text>
              <Text style={styles.label}>Departure Barcode / QR Scan</Text>
              <View style={styles.inputWithButton}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Scan or enter Barcode ID"
                  value={checkoutBarcode}
                  onChangeText={setCheckoutBarcode}
                />
                <TouchableOpacity style={styles.scanBtn} onPress={() => openScanner('checkout')}>
                  <Text style={styles.scanBtnText}>📷 Scan</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={[styles.primaryBtn, styles.secondaryBtn]} onPress={handleCheckOut}>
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

        {/* --- ADMIN INTERFACE --- */}
        {activeTab === 'admin' && (
          <View style={styles.tabContentFlex}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Admin Actions</Text>
              <TouchableOpacity style={[styles.primaryBtn, styles.emergencyBtn]} onPress={fetchEmergencyList}>
                <Text style={styles.btnText}>🚨 Query Emergency Occupant List</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.card, { flex: 1 }]}>
              <Text style={styles.cardTitle}>Live Database Visitor Logs ({visitorLogs.length})</Text>
              <FlatList
                data={visitorLogs}
                keyExtractor={(item) => item.log_id.toString()}
                renderItem={({ item }) => {
                  // Disable actions if visitor has checked out or been rejected
                  const isInactive = item.status === 'CHECKED_OUT' || item.status === 'REJECTED';

                  return (
                    <View style={styles.logCard}>
                      <View style={styles.logHeader}>
                        <Text style={styles.logName}>{item.visitor_name}</Text>
                        <Text style={[styles.statusBadge, item.status === 'CHECKED_IN' ? styles.statusIn : styles.statusOut]}>
                          {item.status}
                        </Text>
                      </View>
                      <Text style={styles.logDetail}>Barcode ID: {item.barcode_id}</Text>
                      <Text style={styles.logDetail}>Email: {item.visitor_email || 'N/A'}</Text>
                      <Text style={styles.logDetail}>Host: {item.host_name} ({item.department})</Text>
                      <Text style={styles.logDetail}>Purpose: {item.purpose}</Text>
                      <Text style={styles.logDetail}>In: {item.check_in_time} | Out: {item.check_out_time}</Text>

                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          disabled={isInactive}
                          style={[styles.passBtn, isInactive && styles.disabledBtn]}
                          onPress={() => handleGeneratePass(item.log_id)}
                        >
                          <Text style={[styles.passBtnText, isInactive && styles.disabledBtnText]}>🎫 Issue Pass</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          disabled={isInactive}
                          style={[styles.approveBtn, isInactive && styles.disabledBtn]}
                          onPress={() => handleRespondRequest(item.log_id, 'APPROVED')}
                        >
                          <Text style={[styles.actionBtnText, isInactive && styles.disabledBtnText]}>Approve</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          disabled={isInactive}
                          style={[styles.rejectBtn, isInactive && styles.disabledBtn]}
                          onPress={() => handleRespondRequest(item.log_id, 'REJECTED')}
                        >
                          <Text style={[styles.actionBtnText, isInactive && styles.disabledBtnText]}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                }}
              />
            </View>
          </View>
        )}

        {/* --- HOST INTERFACE --- */}
        {activeTab === 'host' && (
          <View style={styles.tabContentFlex}>
            <View style={[styles.card, { flex: 1 }]}>
              <Text style={styles.cardTitle}>Host Notifications Log</Text>
              <FlatList
                data={hostNotifications}
                keyExtractor={(item) => item.notification_id.toString()}
                renderItem={({ item }) => (
                  <View style={styles.notificationCard}>
                    <Text style={styles.notifMsg}>{item.message}</Text>
                    <Text style={styles.notifTime}>Host: {item.host_name} | {item.created_at}</Text>
                  </View>
                )}
              />
            </View>
          </View>
        )}

        {/* --- CAMERA SCANNER MODAL --- */}
        <Modal
          visible={scannerVisible}
          animationType="slide"
          hardwareAccelerated
        >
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

                {/* --- REAL-LIFE SCANNING OVERLAY --- */}
                <View style={styles.overlay} pointerEvents="box-none">
                  <Text style={styles.scannerInstruction}>Position QR / Barcode inside the frame</Text>

                  <View style={styles.scanTargetBox}>
                    {/* Corner Reticles */}
                    <View style={[styles.corner, styles.topLeft]} />
                    <View style={[styles.corner, styles.topRight]} />
                    <View style={[styles.corner, styles.bottomLeft]} />
                    <View style={[styles.corner, styles.bottomRight]} />

                    {/* Laser Line */}
                    <Animated.View
                      style={[
                        styles.scanLine,
                        {
                          transform: [{ translateY: scanAnim }],
                        },
                      ]}
                    />
                  </View>

                  <TouchableOpacity style={styles.closeCameraBtn} onPress={closeScanner}>
                    <Text style={styles.closeCameraText}>Cancel Scan</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.permissionContainer}>
                <Text style={{ color: '#fff', marginBottom: 20 }}>Camera Permission Not Granted</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
                  <Text style={styles.btnText}>Grant Permission</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </Modal>

        {/* --- VISITOR PASS MODAL --- */}
        <Modal visible={showPassModal} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.passModalCard}>
              <Text style={styles.passHeaderTitle}>🎫 OFFICIAL VISITOR PASS</Text>
              {currentPass && (
                <View style={styles.passDetails}>
                  <Text style={styles.passCode}>{currentPass.pass_code}</Text>
                  <Text style={styles.passLabel}>Visitor: <Text style={styles.passVal}>{currentPass.visitor_name}</Text></Text>
                  <Text style={styles.passLabel}>Email: <Text style={styles.passVal}>{currentPass.visitor_email || 'N/A'}</Text></Text>
                  <Text style={styles.passLabel}>Host: <Text style={styles.passVal}>{currentPass.host_name} ({currentPass.department})</Text></Text>
                  <Text style={styles.passLabel}>Purpose: <Text style={styles.passVal}>{currentPass.purpose}</Text></Text>
                  <Text style={styles.passLabel}>Check-in: <Text style={styles.passVal}>{currentPass.check_in_time}</Text></Text>
                </View>
              )}
              <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowPassModal(false)}>
                <Text style={styles.btnText}>Close Pass</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* --- EMERGENCY OCCUPANT LIST MODAL --- */}
        <Modal visible={showEmergencyModal} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.emergencyModalCard}>
              <Text style={styles.emergencyTitle}>🚨 Emergency Occupant List</Text>
              <FlatList
                data={emergencyList}
                keyExtractor={(item, index) => index.toString()}
                renderItem={({ item }) => (
                  <View style={styles.emergencyItem}>
                    <Text style={styles.logName}>{item.visitor_name}</Text>
                    <Text style={styles.logDetail}>Barcode ID: {item.barcode_id} | Email: {item.visitor_email || 'N/A'}</Text>
                    <Text style={styles.logDetail}>Host: {item.host_name} | Check-In: {item.check_in_time}</Text>
                  </View>
                )}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowEmergencyModal(false)}>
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
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  headerEyebrow: { color: '#2563eb', fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 5 },
  headerTitle: { fontSize: 25, fontWeight: '800', color: '#101828', letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 13, color: '#667085', marginTop: 4 },
  tabContainer: { flexDirection: 'row', backgroundColor: '#e9eef6', borderRadius: 14, padding: 4, marginHorizontal: 16, marginBottom: 4 },
  tabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  activeTabButton: { backgroundColor: '#ffffff', shadowColor: '#101828', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2 },
  tabText: { fontSize: 12, fontWeight: '700', color: '#667085', letterSpacing: 0.3 },
  activeTabText: { color: '#1d4ed8' },
  scrollContent: { padding: 16, paddingBottom: 28 },
  tabContentFlex: { flex: 1, padding: 16 },
  card: { backgroundColor: '#ffffff', borderRadius: 18, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: '#e8edf4', shadowColor: '#243b53', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2 },
  cardTitle: { fontSize: 17, fontWeight: '800', marginBottom: 14, color: '#101828', letterSpacing: -0.2 },
  label: { fontSize: 12, fontWeight: '700', color: '#344054', marginBottom: 6, marginTop: 10 },
  input: { borderWidth: 1, borderColor: '#d9e1ec', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 12, fontSize: 14, color: '#101828', backgroundColor: '#fbfcfe', minHeight: 48 },
  inputWithButton: { flexDirection: 'row', gap: 8 },
  scanBtn: { backgroundColor: '#163b78', borderRadius: 12, paddingHorizontal: 15, justifyContent: 'center' },
  scanBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  primaryBtn: { backgroundColor: '#2563eb', padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 16 },
  secondaryBtn: { backgroundColor: '#163b78' },
  emergencyBtn: { backgroundColor: '#dc2626' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  hostSelector: { gap: 8, marginVertical: 5 },
  hostOption: { padding: 11, borderWidth: 1, borderColor: '#d9e1ec', borderRadius: 11, backgroundColor: '#fbfcfe' },
  hostOptionSelected: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  hostOptionText: { fontSize: 13, color: '#344054' },
  hostOptionTextSelected: { color: '#1d4ed8', fontWeight: '700' },
  alert: { padding: 12, borderRadius: 12, backgroundColor: '#e0f2fe', marginTop: 12 },
  alertSuccess: { backgroundColor: '#dcfce7' },
  alertText: { color: '#0369a1', fontSize: 12 },
  alertSuccessText: { color: '#15803d', fontSize: 12, fontWeight: '600' },
  logCard: { padding: 14, borderWidth: 1, borderColor: '#e9eef5', borderRadius: 14, marginBottom: 10, backgroundColor: '#f8fafd' },
  logHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7, gap: 8 },
  logName: { fontWeight: '800', fontSize: 14, color: '#101828', flexShrink: 1 },
  logDetail: { fontSize: 12, color: '#526174', lineHeight: 19 },
  statusBadge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, overflow: 'hidden' },
  statusIn: { backgroundColor: '#bbf7d0', color: '#15803d' },
  statusOut: { backgroundColor: '#e2e8f0', color: '#475569' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  passBtn: { backgroundColor: '#2563eb', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 },
  passBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  approveBtn: { backgroundColor: '#16a34a', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 },
  rejectBtn: { backgroundColor: '#dc2626', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 },
  actionBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  disabledBtn: { backgroundColor: '#cbd5e1', borderColor: '#cbd5e1' },
  disabledBtnText: { color: '#94a3b8' },
  notificationCard: { padding: 14, backgroundColor: '#f5f8fd', borderLeftWidth: 4, borderLeftColor: '#2563eb', marginBottom: 10, borderRadius: 12 },
  notifMsg: { fontSize: 13, fontWeight: '600', color: '#101828', lineHeight: 19 },
  notifTime: { fontSize: 11, color: '#667085', marginTop: 7 },
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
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
    overflow: 'hidden',
  },
  scanTargetBox: {
    width: '78%',
    maxWidth: 340,
    aspectRatio: 1,
    position: 'relative',
    justifyContent: 'flex-start',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#2563eb',
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
  },
  scanLine: {
    width: '100%',
    height: 3,
    backgroundColor: '#3b82f6',
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 6,
  },
  closeCameraBtn: {
    backgroundColor: '#dc2626',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 16,
  },
  closeCameraText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  emergencyModalCard: { backgroundColor: '#fff', borderRadius: 12, padding: 20, maxHeight: '80%' },
  emergencyTitle: { fontSize: 16, fontWeight: 'bold', color: '#dc2626', marginBottom: 10 },
  emergencyItem: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  passModalCard: { backgroundColor: '#ffffff', borderRadius: 18, padding: 20, borderWidth: 2, borderColor: '#2563eb' },
  passHeaderTitle: { fontSize: 18, fontWeight: '800', color: '#1d4ed8', textAlign: 'center', marginBottom: 12 },
  passDetails: { marginVertical: 8, gap: 6 },
  passCode: { fontSize: 15, fontWeight: '800', color: '#dc2626', textAlign: 'center', marginBottom: 10, backgroundColor: '#fef2f2', padding: 8, borderRadius: 8 },
  passLabel: { fontSize: 13, color: '#475569', fontWeight: '600' },
  passVal: { color: '#0f172a', fontWeight: '700' },
});
