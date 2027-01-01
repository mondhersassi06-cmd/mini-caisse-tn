import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { supabase } from './supabase';
import { translations } from './translations';

export default function SuperAdminDashboard() {
  const [merchants, setMerchants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState('fr');
  const t = translations[lang];

  useEffect(() => {
    loadMerchants();
  }, []);

  const loadMerchants = async () => {
    try {
      const { data, error } = await supabase
        .from('merchants')
        .select(`
          id,
          business_name,
          email,
          subscriptions (
            id,
            status,
            end_date,
            subscription_plans (name)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setMerchants(data || []);
    } catch (error) {
      console.error('Erreur chargement marchands:', error);
      Alert.alert('Erreur', 'Impossible de charger la liste des marchands');
    } finally {
      setLoading(false);
    }
  };

  const handleSuspendMerchant = async (merchantId) => {
    Alert.alert(
      'Confirmer',
      'Voulez-vous suspendre cet abonnement ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Suspendre',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('subscriptions')
                .update({ status: 'suspended' })
                .eq('merchant_id', merchantId)
                .eq('status', 'active');

              if (error) throw error;
              
              Alert.alert('Succès', 'Abonnement suspendu');
              loadMerchants();
            } catch (error) {
              Alert.alert('Erreur', 'Impossible de suspendre');
            }
          }
        }
      ]
    );
  };

  const handleReactivateMerchant = async (merchantId) => {
    try {
      const { error } = await supabase
        .from('subscriptions')
        .update({ status: 'active' })
        .eq('merchant_id', merchantId)
        .eq('status', 'suspended');

      if (error) throw error;
      
      Alert.alert('Succès', 'Abonnement réactivé');
      loadMerchants();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de réactiver');
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return '#10b981';
      case 'suspended': return '#ef4444';
      case 'expired': return '#f59e0b';
      default: return '#6b7280';
    }
  };

  const getStatusText = (status) => {
    const statusMap = {
      fr: { active: 'Actif', suspended: 'Suspendu', expired: 'Expiré', cancelled: 'Annulé' },
      ar: { active: 'نشط', suspended: 'معلق', expired: 'منتهي', cancelled: 'ملغي' }
    };
    return statusMap[lang]?.[status] || status;
  };

  const renderMerchant = ({ item }) => {
    const subscription = item.subscriptions?.[0];
    const status = subscription?.status || 'inactive';
    const planName = subscription?.subscription_plans?.name || 'Aucun';
    const endDate = subscription?.end_date ? new Date(subscription.end_date).toLocaleDateString() : '-';

    return (
      <View style={styles.merchantCard}>
        <View style={styles.merchantInfo}>
          <Text style={styles.merchantName}>{item.business_name || 'Épicerie'}</Text>
          <Text style={styles.merchantEmail}>{item.email}</Text>
          <View style={styles.subscriptionInfo}>
            <Text style={styles.planName}>Forfait: {planName}</Text>
            <Text style={styles.endDate}>Expire: {endDate}</Text>
          </View>
        </View>
        
        <View style={styles.statusContainer}>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(status) }]}>
            <Text style={styles.statusText}>{getStatusText(status)}</Text>
          </View>
          
          {status === 'active' && (
            <TouchableOpacity
              style={styles.suspendButton}
              onPress={() => handleSuspendMerchant(item.id)}
            >
              <Text style={styles.buttonText}>Suspendre</Text>
            </TouchableOpacity>
          )}
          
          {status === 'suspended' && (
            <TouchableOpacity
              style={styles.reactivateButton}
              onPress={() => handleReactivateMerchant(item.id)}
            >
              <Text style={styles.buttonText}>Réactiver</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#2E7D32" />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Dashboard Admin</Text>
        <Text style={styles.headerSubtitle}>{merchants.length} marchands</Text>
      </View>

      <FlatList
        data={merchants}
        keyExtractor={(item) => item.id}
        renderItem={renderMerchant}
        contentContainerStyle={styles.listContent}
        refreshing={loading}
        onRefresh={loadMerchants}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  header: { backgroundColor: '#ffffff', padding: 20, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  headerTitle: { fontSize: 24, fontWeight: 'bold', color: '#1f2937' },
  headerSubtitle: { fontSize: 14, color: '#6b7280', marginTop: 4 },
  listContent: { padding: 16 },
  merchantCard: { backgroundColor: '#ffffff', borderRadius: 12, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  merchantInfo: { marginBottom: 12 },
  merchantName: { fontSize: 18, fontWeight: '600', color: '#1f2937' },
  merchantEmail: { fontSize: 14, color: '#6b7280', marginTop: 4 },
  subscriptionInfo: { marginTop: 8 },
  planName: { fontSize: 13, color: '#4b5563' },
  endDate: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  statusContainer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  statusText: { color: '#ffffff', fontSize: 12, fontWeight: '600' },
  suspendButton: { backgroundColor: '#ef4444', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  reactivateButton: { backgroundColor: '#10b981', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  buttonText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  loadingText: { fontSize: 16, color: '#6b7280', textAlign: 'center', marginTop: 16 },
});
