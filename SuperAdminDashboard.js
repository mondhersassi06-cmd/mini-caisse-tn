import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, Linking } from 'react-native';
import { supabase } from './supabase';

export default function SuperAdminDashboard({ onLogout }) {
  const [merchants, setMerchants] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadMerchants();
  }, []);

  const loadMerchants = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('merchants')
        .select('id, shop_name, owner_name, email, created_at')
        .order('created_at', { ascending: false });

      if (error) throw new Error(error.message);
      
      setMerchants(data || []);
    } catch (error) {
      console.error('Erreur chargement:', error);
      Alert.alert('Erreur', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Déconnexion',
      'Voulez-vous vraiment quitter l\'espace admin ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Se déconnecter',
          style: 'destructive',
          onPress: async () => {
            try {
              await supabase.auth.signOut();
              if (onLogout) {
                onLogout();
              }
            } catch (error) {
              Alert.alert('Erreur', 'Impossible de se déconnecter');
            }
          }
        }
      ]
    );
  };

  const handleContact = (email) => {
    if (email) {
      Linking.openURL(`mailto:${email}`);
    }
  };

  const renderMerchant = ({ item }) => {
    const dateInscription = item.created_at 
      ? new Date(item.created_at).toLocaleDateString('fr-FR') 
      : 'Date inconnue';

    return (
      <View style={styles.merchantCard}>
        <View style={styles.merchantInfo}>
          <Text style={styles.shopName}>{item.shop_name || 'Épicerie sans nom'}</Text>
          <Text style={styles.ownerName}>👤 {item.owner_name || 'Propriétaire inconnu'}</Text>
          <Text style={styles.email}>✉️ {item.email || 'Pas d\'email'}</Text>
          <Text style={styles.date}>📅 Inscrit le : {dateInscription}</Text>
        </View>
        
        <View style={styles.actionsContainer}>
          <TouchableOpacity 
            style={styles.contactButton}
            onPress={() => handleContact(item.email)}
          >
            <Text style={styles.buttonText}>Contacter</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#2E7D32" />
        <Text style={styles.loadingText}>Chargement des marchands...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={styles.headerTextContainer}>
            <Text style={styles.headerTitle}>Dashboard Super-Admin</Text>
            <Text style={styles.headerSubtitle}>{merchants.length} marchand(s) enregistré(s)</Text>
          </View>
          
          {/* === BOUTON DE DÉCONNEXION === */}
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Text style={styles.logoutButtonText}>🚪 Quitter</Text>
          </TouchableOpacity>
        </View>
        
        <TouchableOpacity style={styles.refreshBtn} onPress={loadMerchants}>
          <Text style={styles.refreshText}>🔄 Actualiser la liste</Text>
        </TouchableOpacity>
      </View>

      {merchants.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🏪</Text>
          <Text style={styles.emptyText}>Aucun marchand pour le moment.</Text>
          <Text style={styles.emptySubtext}>Les inscriptions apparaîtront automatiquement ici.</Text>
        </View>
      ) : (
        <FlatList
          data={merchants}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderMerchant}
          contentContainerStyle={styles.listContent}
          refreshing={loading}
          onRefresh={loadMerchants}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  header: { backgroundColor: '#ffffff', padding: 20, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerTextContainer: { flex: 1 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#1f2937' },
  headerSubtitle: { fontSize: 14, color: '#6b7280', marginTop: 4 },
  logoutButton: { backgroundColor: '#ef4444', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, marginLeft: 10 },
  logoutButtonText: { color: '#ffffff', fontSize: 14, fontWeight: 'bold' },
  refreshBtn: { marginTop: 12, backgroundColor: '#2E7D32', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, alignSelf: 'flex-start' },
  refreshText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  listContent: { padding: 16 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyText: { fontSize: 18, color: '#374151', textAlign: 'center', fontWeight: '600' },
  emptySubtext: { fontSize: 14, color: '#6b7280', textAlign: 'center', marginTop: 8 },
  merchantCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  merchantInfo: { marginBottom: 12 },
  shopName: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  ownerName: { fontSize: 15, color: '#374151', marginTop: 4 },
  email: { fontSize: 14, color: '#2563eb', marginTop: 2 },
  date: { fontSize: 12, color: '#6b7280', marginTop: 6 },
  actionsContainer: { flexDirection: 'row', justifyContent: 'flex-end', borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 12 },
  contactButton: { backgroundColor: '#10b981', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  buttonText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  loadingText: { fontSize: 16, color: '#6b7280', textAlign: 'center', marginTop: 16 },
});
