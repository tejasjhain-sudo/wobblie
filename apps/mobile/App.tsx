import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { io } from 'socket.io-client';
import {
  ArrowLeft,
  Bell,
  Compass,
  Heart,
  Home,
  Image as ImageIcon,
  LogOut,
  MessageCircle,
  Plus,
  Send,
  User,
  Users,
} from 'lucide-react-native';
import { API_BASE, apiFetch, getToken, setToken, uploadMedia } from './src/lib/api';

type TabKey = 'home' | 'discover' | 'rooms' | 'messages' | 'profile';

export default function App() {
  return (
    <SafeAreaProvider>
      <EchoApp />
    </SafeAreaProvider>
  );
}

function EchoApp() {
  const [booting, setBooting] = useState(true);
  const [me, setMe] = useState<any>(null);
  const [tab, setTab] = useState<TabKey>('home');

  // Auth form
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Feed
  const [posts, setPosts] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [postText, setPostText] = useState('');
  const [postImageUri, setPostImageUri] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  // Discover
  const [searchQ, setSearchQ] = useState('');
  const [discoverPosts, setDiscoverPosts] = useState<any[]>([]);

  // Rooms
  const [rooms, setRooms] = useState<any[]>([]);
  const [activeRoom, setActiveRoom] = useState<any>(null);
  const [roomMessages, setRoomMessages] = useState<any[]>([]);
  const [roomInput, setRoomInput] = useState('');

  // Messages
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeConv, setActiveConv] = useState<any>(null);
  const [dmMessages, setDmMessages] = useState<any[]>([]);
  const [dmInput, setDmInput] = useState('');

  // Notifications
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);

  const loadSession = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) {
        setMe(null);
        return;
      }
      const user = await apiFetch<any>('/api/auth/me');
      setMe(user);
    } catch {
      await setToken(null);
      setMe(null);
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Android hardware back button
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (composeOpen) {
        setComposeOpen(false);
        return true;
      }
      if (notifOpen) {
        setNotifOpen(false);
        return true;
      }
      if (activeRoom) {
        setActiveRoom(null);
        return true;
      }
      if (activeConv) {
        setActiveConv(null);
        return true;
      }
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [composeOpen, notifOpen, activeRoom, activeConv, tab]);

  const loadHome = useCallback(async () => {
    try {
      const res = await apiFetch<{ posts: any[] }>('/api/posts?filter=for_you');
      setPosts(res.posts || []);
    } catch {
      // ignore
    }
  }, []);

  const loadRooms = useCallback(async () => {
    try {
      const res = await apiFetch<{ rooms: any[] }>('/api/rooms?filter=my_rooms');
      setRooms(res.rooms || []);
    } catch {
      // ignore
    }
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiFetch<{ conversations: any[] }>('/api/messages/conversations');
      setConversations(res.conversations || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    loadHome();
    loadRooms();
    loadConversations();
  }, [me, loadHome, loadRooms, loadConversations]);

  // Socket.IO for active Room
  useEffect(() => {
    if (!me || !activeRoom) return;
    const socket = io(API_BASE, { transports: ['websocket'] });
    socket.on('connect', () => {
      socket.emit('room:join', activeRoom.id);
    });
    socket.on('room:message', (msg: any) => {
      setRoomMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    return () => {
      socket.emit('room:leave', activeRoom.id);
      socket.disconnect();
    };
  }, [me, activeRoom]);

  async function handleAuth() {
    if (!email.trim() || !password) return;
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        const res = await apiFetch<{ token?: string; user: any }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        if (res.token) await setToken(res.token);
        setMe(res.user);
      } else {
        await apiFetch('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password, username: username.trim() }),
        });
        const res = await apiFetch<{ token?: string; user: any }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        if (res.token) await setToken(res.token);
        setMe(res.user);
      }
    } catch (err: any) {
      Alert.alert('Authentication Error', err.message || 'Unable to sign in');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    await setToken(null);
    setMe(null);
    setTab('home');
  }

  async function pickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Allow photo library access to attach images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      setPostImageUri(result.assets[0].uri);
    }
  }

  async function submitPost() {
    if (!postText.trim() && !postImageUri) return;
    setPosting(true);
    try {
      let mediaKeys: string[] = [];
      if (postImageUri) {
        const key = await uploadMedia(postImageUri, 'image/jpeg', 'post');
        mediaKeys = [key];
      }
      await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: 'TEXT',
          content: postText.trim(),
          mediaKeys,
        }),
      });
      setPostText('');
      setPostImageUri(null);
      setComposeOpen(false);
      await loadHome();
    } catch (err: any) {
      Alert.alert('Post Failed', err.message || 'Could not publish post');
    } finally {
      setPosting(false);
    }
  }

  async function openRoom(room: any) {
    setActiveRoom(room);
    try {
      const res = await apiFetch<{ messages: any[] }>(`/api/rooms/${room.id}/messages`);
      setRoomMessages(res.messages || []);
    } catch {
      setRoomMessages([]);
    }
  }

  async function sendRoomMessage() {
    if (!activeRoom || !roomInput.trim()) return;
    const text = roomInput.trim();
    setRoomInput('');
    try {
      const res = await apiFetch<{ message: any }>(`/api/rooms/${activeRoom.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      if (res.message) {
        setRoomMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send message');
    }
  }

  async function openConversation(conv: any) {
    setActiveConv(conv);
    try {
      const res = await apiFetch<{ messages: any[] }>(`/api/messages/conversations/${conv.id}`);
      setDmMessages(res.messages || []);
    } catch {
      setDmMessages([]);
    }
  }

  async function sendDm() {
    if (!activeConv || !dmInput.trim()) return;
    const text = dmInput.trim();
    setDmInput('');
    try {
      const res = await apiFetch<{ message: any }>(
        `/api/messages/conversations/${activeConv.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ content: text }),
        }
      );
      if (res.message) {
        setDmMessages((prev) => [...prev, res.message]);
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send message');
    }
  }

  async function openNotifications() {
    setNotifOpen(true);
    try {
      const res = await apiFetch<{ notifications: any[] }>('/api/notifications');
      setNotifications(res.notifications || []);
    } catch {
      setNotifications([]);
    }
  }

  if (booting) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#3457D5" />
      </SafeAreaView>
    );
  }

  if (!me) {
    return (
      <SafeAreaView style={styles.authContainer}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.authCard}
        >
          <Text style={styles.brandTitle}>ECHO</Text>
          <Text style={styles.brandSubtitle}>Be heard. Find your people.</Text>

          {authMode === 'signup' && (
            <TextInput
              style={styles.input}
              placeholder="Username"
              autoCapitalize="none"
              value={username}
              onChangeText={setUsername}
            />
          )}
          <TextInput
            style={styles.input}
            placeholder="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleAuth}
            disabled={authLoading}
          >
            <Text style={styles.primaryBtnText}>
              {authLoading ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
            style={styles.switchAuthBtn}
          >
            <Text style={styles.switchAuthText}>
              {authMode === 'login' ? "Don't have an account? Sign Up" : 'Already have an account? Sign In'}
            </Text>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // Full-screen Room Chat
  if (activeRoom) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setActiveRoom(null)} style={styles.iconBtn}>
            <ArrowLeft size={20} color="#191A18" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {activeRoom.name}
            </Text>
            <Text style={styles.headerSub}>{activeRoom.membersCount} members</Text>
          </View>
        </View>
        <FlatList
          data={roomMessages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item }) => (
            <View style={styles.msgCard}>
              <Text style={styles.msgAuthor}>@{item.author?.username || 'member'}</Text>
              <Text style={styles.msgBody}>{item.content}</Text>
            </View>
          )}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatInput}
              placeholder={`Message #${activeRoom.name}...`}
              value={roomInput}
              onChangeText={setRoomInput}
            />
            <TouchableOpacity onPress={sendRoomMessage} style={styles.sendBtn}>
              <Send size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // Full-screen DM Chat
  if (activeConv) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setActiveConv(null)} style={styles.iconBtn}>
            <ArrowLeft size={20} color="#191A18" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            @{activeConv.otherUser?.username || 'Conversation'}
          </Text>
        </View>
        <FlatList
          data={dmMessages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item }) => (
            <View style={styles.msgCard}>
              <Text style={styles.msgAuthor}>@{item.sender?.username || 'member'}</Text>
              <Text style={styles.msgBody}>{item.content}</Text>
            </View>
          )}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatInput}
              placeholder="Write a message..."
              value={dmInput}
              onChangeText={setDmInput}
            />
            <TouchableOpacity onPress={sendDm} style={styles.sendBtn}>
              <Send size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.topBrand}>ECHO</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity onPress={() => setComposeOpen(true)} style={styles.iconBtn}>
            <Plus size={20} color="#3457D5" />
          </TouchableOpacity>
          <TouchableOpacity onPress={openNotifications} style={styles.iconBtn}>
            <Bell size={20} color="#191A18" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content */}
      <View style={{ flex: 1 }}>
        {tab === 'home' && (
          <FlatList
            data={posts}
            keyExtractor={(item) => item.id}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={async () => {
                  setRefreshing(true);
                  await loadHome();
                  setRefreshing(false);
                }}
              />
            }
            contentContainerStyle={{ padding: 14, gap: 12 }}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.postAuthor}>@{item.author?.username || 'member'}</Text>
                {!!item.content && <Text style={styles.postBody}>{item.content}</Text>}
                {item.mediaUrls?.[0] && (
                  <Image source={{ uri: item.mediaUrls[0] }} style={styles.postImage} />
                )}
                <View style={styles.postMeta}>
                  <View style={styles.metaItem}>
                    <Heart size={15} color="#777A76" />
                    <Text style={styles.metaText}>{item.likesCount ?? 0}</Text>
                  </View>
                  <View style={styles.metaItem}>
                    <MessageCircle size={15} color="#777A76" />
                    <Text style={styles.metaText}>{item.commentsCount ?? 0}</Text>
                  </View>
                </View>
              </View>
            )}
          />
        )}

        {tab === 'discover' && (
          <View style={{ flex: 1, padding: 14 }}>
            <TextInput
              style={styles.input}
              placeholder="Search ECHO..."
              value={searchQ}
              onChangeText={async (val) => {
                setSearchQ(val);
                if (val.trim()) {
                  const res = await apiFetch<{ posts: any[] }>(
                    `/api/discover?q=${encodeURIComponent(val.trim())}`
                  ).catch(() => ({ posts: [] }));
                  setDiscoverPosts(res.posts || []);
                }
              }}
            />
            <FlatList
              data={discoverPosts}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ gap: 10, paddingTop: 8 }}
              renderItem={({ item }) => (
                <View style={styles.card}>
                  <Text style={styles.postAuthor}>@{item.author?.username || 'member'}</Text>
                  <Text style={styles.postBody}>{item.content}</Text>
                </View>
              )}
            />
          </View>
        )}

        {tab === 'rooms' && (
          <FlatList
            data={rooms}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 14, gap: 10 }}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.card} onPress={() => openRoom(item)}>
                <Text style={styles.postAuthor}>{item.name}</Text>
                <Text style={styles.headerSub}>
                  {item.membersCount} members · {item.category}
                </Text>
              </TouchableOpacity>
            )}
          />
        )}

        {tab === 'messages' && (
          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 14, gap: 10 }}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.card} onPress={() => openConversation(item)}>
                <Text style={styles.postAuthor}>@{item.otherUser?.username || 'Member'}</Text>
                <Text style={styles.headerSub} numberOfLines={1}>
                  {item.lastMessage?.content || 'Tap to open conversation'}
                </Text>
              </TouchableOpacity>
            )}
          />
        )}

        {tab === 'profile' && (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
            <View style={styles.card}>
              <Text style={styles.brandTitle}>@{me.username || 'member'}</Text>
              <Text style={styles.headerSub}>{me.email}</Text>
              {!!me.bio && <Text style={[styles.postBody, { marginTop: 8 }]}>{me.bio}</Text>}
            </View>
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
              <LogOut size={16} color="#DC2626" />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        {(
          [
            { key: 'home', label: 'Home', Icon: Home },
            { key: 'discover', label: 'Discover', Icon: Compass },
            { key: 'rooms', label: 'Rooms', Icon: Users },
            { key: 'messages', label: 'Messages', Icon: MessageCircle },
            { key: 'profile', label: 'Profile', Icon: User },
          ] as const
        ).map(({ key, label, Icon }) => {
          const active = tab === key;
          return (
            <TouchableOpacity key={key} onPress={() => setTab(key)} style={styles.tabItem}>
              <Icon size={20} color={active ? '#3457D5' : '#777A76'} />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Create Post Modal */}
      <Modal visible={composeOpen} animationType="slide">
        <SafeAreaView style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setComposeOpen(false)} style={styles.iconBtn}>
              <ArrowLeft size={20} color="#191A18" />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { flex: 1 }]}>Create Post</Text>
            <TouchableOpacity onPress={submitPost} disabled={posting} style={styles.publishBtn}>
              <Text style={styles.publishText}>{posting ? 'Posting...' : 'Post'}</Text>
            </TouchableOpacity>
          </View>
          <View style={{ padding: 16, gap: 12 }}>
            <TextInput
              style={[styles.input, { height: 120, textAlignVertical: 'top' }]}
              placeholder="What's on your mind?"
              multiline
              value={postText}
              onChangeText={setPostText}
            />
            {postImageUri && <Image source={{ uri: postImageUri }} style={styles.postImage} />}
            <TouchableOpacity onPress={pickImage} style={styles.attachBtn}>
              <ImageIcon size={18} color="#3457D5" />
              <Text style={{ color: '#3457D5', fontWeight: '600' }}>Attach Photo</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Notifications Modal */}
      <Modal visible={notifOpen} animationType="slide">
        <SafeAreaView style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setNotifOpen(false)} style={styles.iconBtn}>
              <ArrowLeft size={20} color="#191A18" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Notifications</Text>
          </View>
          <FlatList
            data={notifications}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 14, gap: 10 }}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.postBody}>
                  {item.actor?.username ? `@${item.actor.username} ` : ''}
                  {item.type}
                </Text>
              </View>
            )}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F7F4' },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F7F4' },
  authContainer: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#F7F7F4' },
  authCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, borderWidth: 1, borderColor: '#E5E5E1', gap: 12 },
  brandTitle: { fontSize: 24, fontWeight: '700', color: '#191A18' },
  brandSubtitle: { fontSize: 13, color: '#777A76', marginBottom: 8 },
  input: { backgroundColor: '#F7F7F4', borderWidth: 1, borderColor: '#E5E5E1', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#191A18' },
  primaryBtn: { backgroundColor: '#3457D5', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  switchAuthBtn: { alignItems: 'center', paddingVertical: 6 },
  switchAuthText: { color: '#3457D5', fontSize: 13, fontWeight: '500' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E5E5E1' },
  topBrand: { fontSize: 20, fontWeight: '800', color: '#191A18', letterSpacing: -0.5 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E5E5E1' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#191A18' },
  headerSub: { fontSize: 12, color: '#777A76' },
  iconBtn: { padding: 6, borderRadius: 10, backgroundColor: '#F7F7F4' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E5E5E1', gap: 6 },
  postAuthor: { fontSize: 14, fontWeight: '700', color: '#191A18' },
  postBody: { fontSize: 14, color: '#191A18', lineHeight: 20 },
  postImage: { width: '100%', height: 220, borderRadius: 12, marginTop: 6 },
  postMeta: { flexDirection: 'row', gap: 16, marginTop: 6 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, color: '#777A76' },
  msgCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#E5E5E1' },
  msgAuthor: { fontSize: 12, fontWeight: '700', color: '#3457D5', marginBottom: 2 },
  msgBody: { fontSize: 14, color: '#191A18' },
  chatInputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E5E5E1' },
  chatInput: { flex: 1, backgroundColor: '#F7F7F4', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, fontSize: 14 },
  sendBtn: { backgroundColor: '#3457D5', padding: 10, borderRadius: 20 },
  tabBar: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E5E5E1', paddingVertical: 8 },
  tabItem: { flex: 1, alignItems: 'center', gap: 2 },
  tabLabel: { fontSize: 11, color: '#777A76' },
  tabLabelActive: { color: '#3457D5', fontWeight: '600' },
  publishBtn: { backgroundColor: '#3457D5', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  publishText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  attachBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E5E5E1', backgroundColor: '#FFFFFF' },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FECACA' },
  logoutText: { color: '#DC2626', fontWeight: '600', fontSize: 14 },
});
