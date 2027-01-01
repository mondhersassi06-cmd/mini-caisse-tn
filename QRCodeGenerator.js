import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Modal, Alert, Share } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { translations } from './translations';

export default function QRCodeGenerator({ products, lang }) {
  const [showQRModal, setShowQRModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const t = translations[lang];
  const isAR = lang === 'ar';
  const textAlign = isAR ? 'right' : 'left';
  const rowDir = isAR ? 'row-reverse' : 'row';

  const handleGenerateQR = (product) => {
    setSelectedProduct(product);
    setShowQRModal(true);
  };

  const handleShareQR = async () => {
    if (!selectedProduct) return;
    try {
      await Share.share({
        message: `QR Code pour ${selectedProduct.name}\nCode: ${selectedProduct.id}\nPrix: ${selectedProduct.price.toFixed(3)} DT`,
        title: selectedProduct.name
      });
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de partager');
    }
  };

  const renderProduct = ({ item }) => (
    <View style={[styles.productRow, { flexDirection: rowDir }]}>
      <View style={styles.productInfo}>
        <Text style={[styles.productName, { textAlign }]}>{item.name}</Text>
        <Text style={[styles.productId, { textAlign }]}>{t.code} : {item.id}</Text>
        <Text style={[styles.productPrice, { textAlign }]}>{item.price.toFixed(3)} DT</Text>
      </View>
      <TouchableOpacity 
        style={styles.qrButton}
        onPress={() => handleGenerateQR(item)}
      >
        <Text style={styles.qrButtonText}>QR</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{lang === 'ar' ? 'مولد رمز QR' : 'Générateur QR Code'}</Text>
        <Text style={styles.headerSubtitle}>{lang === 'ar' ? 'اختر منتجاً لإنشاء رمز QR' : 'Sélectionnez un produit pour générer un QR code'}</Text>
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => item.id}
        renderItem={renderProduct}
        contentContainerStyle={styles.listContent}
      />

      {/* Modal d'affichage du QR Code */}
      <Modal visible={showQRModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{selectedProduct?.name}</Text>
            
            <View style={styles.qrContainer}>
              <QRCode
                value={selectedProduct?.id || ''}
                size={200}
                color="#000000"
                backgroundColor="#FFFFFF"
              />
            </View>

            <Text style={styles.qrCode}>{lang === 'ar' ? 'الرمز' : 'Code'} : {selectedProduct?.id}</Text>
            <Text style={styles.qrPrice}>{selectedProduct?.price.toFixed(3)} DT</Text>

            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={styles.shareButton}
                onPress={handleShareQR}
              >
                <Text style={styles.buttonText}>{lang === 'ar' ? 'مشاركة' : 'Partager'}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setShowQRModal(false)}
              >
                <Text style={styles.buttonText}>{t.close}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.instruction}>
              {lang === 'ar' 
                ? 'اطبع هذا الرمز والصقه على المنتج' 
                : 'Imprimez ce code et collez-le sur le produit'}
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  header: { backgroundColor: '#2E7D32', padding: 20, paddingTop: 50, alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#FFF' },
  headerSubtitle: { fontSize: 13, color: '#E8F5E9', marginTop: 4, textAlign: 'center' },
  listContent: { padding: 16 },
  productRow: { 
    backgroundColor: '#FFF', 
    padding: 16, 
    marginBottom: 12, 
    borderRadius: 12, 
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2
  },
  productInfo: { flex: 1 },
  productName: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  productId: { fontSize: 12, color: '#666', marginTop: 4 },
  productPrice: { fontSize: 14, fontWeight: 'bold', color: '#2E7D32', marginTop: 4 },
  qrButton: { 
    backgroundColor: '#1976D2', 
    paddingHorizontal: 20, 
    paddingVertical: 10, 
    borderRadius: 8 
  },
  qrButtonText: { color: '#FFF', fontSize: 14, fontWeight: 'bold' },
  modalOverlay: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center', 
    backgroundColor: 'rgba(0,0,0,0.7)' 
  },
  modalContent: { 
    width: '85%', 
    backgroundColor: '#FFF', 
    borderRadius: 16, 
    padding: 24,
    alignItems: 'center'
  },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#2E7D32', marginBottom: 20 },
  qrContainer: { 
    padding: 20, 
    backgroundColor: '#FFF', 
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E0E0E0',
    marginBottom: 16
  },
  qrCode: { fontSize: 14, color: '#666', marginBottom: 4 },
  qrPrice: { fontSize: 18, fontWeight: 'bold', color: '#2E7D32', marginBottom: 20 },
  modalButtons: { flexDirection: 'row', gap: 12, width: '100%' },
  shareButton: { 
    flex: 1, 
    backgroundColor: '#1976D2', 
    padding: 14, 
    borderRadius: 8, 
    alignItems: 'center' 
  },
  closeButton: { 
    flex: 1, 
    backgroundColor: '#999', 
    padding: 14, 
    borderRadius: 8, 
    alignItems: 'center' 
  },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: 'bold' },
  instruction: { 
    fontSize: 12, 
    color: '#888', 
    marginTop: 16, 
    textAlign: 'center',
    fontStyle: 'italic'
  },
});
