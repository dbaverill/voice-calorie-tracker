import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, Button, ActivityIndicator, ScrollView, TouchableOpacity, Image, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker'; 

interface FoodItem {
  name: string;
  calories: number;
}

interface LogEntry {
  id: number;
  originalText: string;
  items: FoodItem[];
  total_calories: number;
}

export default function App() {
  const [text, setText] = useState('');
  const [activeBurn, setActiveBurn] = useState('0'); 
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [dailyLog, setDailyLog] = useState<LogEntry[]>([]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [base64Image, setBase64Image] = useState<string>("");

  // ⚠️ IMPORTANT: PASTE YOUR PUBLIC URL HERE AGAIN (No trailing slash)
  const BASE_URL = "https://curly-broccoli-wrpwqp59w79gc7gq-8000.app.github.dev"; 

  // 1. Initial Load & Silent Sync
  useEffect(() => {
    fetchLogs();
    syncGarmin(true); 
  }, []);

  // 2. The 15-Minute Timer (15 * 60 * 1000 ms)
  useEffect(() => {
    const interval = setInterval(() => {
      console.log("⏰ Auto-syncing Garmin...");
      syncGarmin(true); 
    }, 15 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const fetchLogs = async () => {
    try {
      const response = await fetch(`${BASE_URL}/logs`);
      const data = await response.json();
      if (Array.isArray(data)) setDailyLog(data);
    } catch (e) {
      console.log("Could not load history");
    }
  };

  const syncGarmin = async (silent = false) => {
    if (!silent) setSyncing(true); 
    
    try {
      const response = await fetch(`${BASE_URL}/garmin/sync`);
      const data = await response.json();
      
      if (data.error) {
        if (!silent) alert("Garmin Sync Failed");
      } else {
        setActiveBurn(data.active_calories.toString());
        if (!silent) alert(`Synced! Total Burn: ${data.active_calories}`);
      }
    } catch (error) {
      if (!silent) alert("Could not connect to Garmin.");
    } finally {
      if (!silent) setSyncing(false);
    }
  };

  const startListening = () => {
    if (Platform.OS === 'web') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) return;
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.start();
      setIsListening(true);
      recognition.onresult = (event: any) => {
        setText(event.results[0][0].transcript);
        setIsListening(false);
      };
      recognition.onend = () => setIsListening(false);
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });
    if (!result.canceled && result.assets) {
      setSelectedImage(result.assets[0].uri);
      setBase64Image(result.assets[0].base64 || "");
    }
  };

  const logFood = async () => {
    if (!text && !base64Image) return;
    setLoading(true);
    try {
      const response = await fetch(`${BASE_URL}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text, image_data: base64Image }),
      });
      const newEntry = await response.json();
      setDailyLog(curr => [newEntry, ...curr]);
      setText('');
      setSelectedImage(null);
      setBase64Image("");
    } catch (error) {
      alert("Error saving log.");
    } finally {
      setLoading(false);
    }
  };

  const deleteEntry = async (id: number) => {
    setDailyLog(l => l.filter(e => e.id !== id));
    await fetch(`${BASE_URL}/logs/${id}`, { method: 'DELETE' });
  };

  const safeLog = Array.isArray(dailyLog) ? dailyLog : [];
  const totalIntake = safeLog.reduce((sum, e) => sum + e.total_calories, 0);
  const net = totalIntake - (parseInt(activeBurn) || 0);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* 🏷️ UPDATED TITLE HERE */}
      <Text style={styles.title}>Doug's Calorie Tracker</Text>
      
      <View style={styles.dashboard}>
        {/* FOOD */}
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Food</Text>
          <Text style={styles.statValue}>{totalIntake}</Text>
        </View>
        <Text style={styles.mathSymbol}>-</Text>
        
        {/* BURN with SYNC BUTTON */}
        <View style={styles.statBox}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 5}}>
             <Text style={styles.statLabel}>Burn </Text>
             <TouchableOpacity onPress={() => syncGarmin(false)} style={styles.syncButton}>
               <Text style={styles.syncText}>{syncing ? "..." : "SYNC"}</Text>
             </TouchableOpacity>
          </View>
          <TextInput style={styles.burnInput} value={activeBurn} onChangeText={setActiveBurn} keyboardType="numeric"/>
        </View>

        <Text style={styles.mathSymbol}>=</Text>
        
        {/* NET */}
        <View style={[styles.statBox, { borderColor: net > 0 ? 'red' : 'green' }]}>
          <Text style={styles.statLabel}>Net</Text>
          <Text style={[styles.statValue, { color: net > 0 ? 'red' : 'green' }]}>{net}</Text>
        </View>
      </View>

      {/* INPUTS */}
      <View style={styles.inputContainer}>
        <TextInput style={styles.input} placeholder="Describe or upload..." value={text} onChangeText={setText} />
        <TouchableOpacity onPress={startListening} style={[styles.iconButton, isListening && styles.micActive]}>
          <Ionicons name="mic" size={24} color="white" />
        </TouchableOpacity>
        <TouchableOpacity onPress={pickImage} style={[styles.iconButton, {backgroundColor: '#2ecc71'}]}>
          <Ionicons name="camera" size={24} color="white" />
        </TouchableOpacity>
      </View>

      {selectedImage && (
        <View style={styles.imagePreview}>
          <Image source={{ uri: selectedImage }} style={{ width: 100, height: 100, borderRadius: 10 }} />
          <TouchableOpacity onPress={() => {setSelectedImage(null); setBase64Image("")}}>
             <Text style={styles.clearImage}>Remove Image</Text>
          </TouchableOpacity>
        </View>
      )}

      <Button title={loading ? "Analyzing..." : "Analyze Log"} onPress={logFood} disabled={loading} />

      <Text style={styles.historyTitle}>History ({dailyLog.length})</Text>
      {safeLog.map((entry) => (
        <View key={entry.id} style={styles.logCard}>
          <View style={{flex: 1}}>
            <Text style={styles.logHeader}>{entry.originalText}</Text>
            {entry.items.map((item, idx) => (
              <Text key={idx} style={styles.logDetails}>• {item.name} ({item.calories} cal)</Text>
            ))}
          </View>
          <View style={styles.rightSide}>
            <Text style={styles.entryTotal}>{entry.total_calories}</Text>
            <TouchableOpacity onPress={() => deleteEntry(entry.id)} style={styles.deleteBtn}><Text style={styles.deleteText}>X</Text></TouchableOpacity>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, backgroundColor: '#f5f5f5', paddingTop: 50 },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 20, textAlign: 'center', color: '#333' },
  dashboard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', padding: 15, borderRadius: 12, marginBottom: 25, shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 5 },
  statBox: { alignItems: 'center', flex: 1, borderBottomWidth: 3, borderColor: '#ddd', paddingBottom: 5 },
  statLabel: { fontSize: 12, color: '#888', textTransform: 'uppercase' },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  burnInput: { fontSize: 20, fontWeight: 'bold', color: '#333', borderBottomWidth: 1, borderColor: '#ccc', minWidth: 40, textAlign: 'center' },
  mathSymbol: { fontSize: 20, color: '#ccc', paddingHorizontal: 5 },
  
  syncButton: { backgroundColor: '#007AFF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, marginLeft: 5 },
  syncText: { color: 'white', fontSize: 10, fontWeight: 'bold' },

  inputContainer: { flexDirection: 'row', marginBottom: 20, gap: 10 },
  input: { flex: 1, backgroundColor: 'white', padding: 15, borderRadius: 10, borderWidth: 1, borderColor: '#eee', fontSize: 16 },
  iconButton: { backgroundColor: '#4a90e2', width: 50, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  micActive: { backgroundColor: 'red' },
  imagePreview: { alignItems: 'center', marginBottom: 20 },
  clearImage: { color: 'red', marginTop: 5, fontSize: 12 },
  historyTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, marginTop: 20, color: '#333' },
  logCard: { flexDirection: 'row', backgroundColor: 'white', padding: 15, borderRadius: 10, marginBottom: 10, alignItems: 'center' },
  logHeader: { fontSize: 16, fontWeight: 'bold', marginBottom: 5, textTransform: 'capitalize' },
  logDetails: { fontSize: 14, color: '#666' },
  rightSide: { alignItems: 'flex-end', paddingLeft: 10 },
  entryTotal: { fontSize: 16, fontWeight: 'bold', color: '#2c3e50', marginBottom: 5 },
  deleteBtn: { backgroundColor: '#ffebeb', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 5 },
  deleteText: { color: 'red', fontWeight: 'bold', fontSize: 12 },
});