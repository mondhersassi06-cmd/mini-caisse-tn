import { supabase } from './supabase';
import React, { useState, useMemo, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, SafeAreaView,
  Modal, FlatList, TextInput, Alert
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PRODUCTS as INITIAL_PRODUCTS } from './assets/products';
import { translations } from './translations';

const LOW_STOCK_THRESHOLD = 5;
const STORAGE_KEY = '@mini_caisse_tn_v4';
const LANG_KEY = '@mini_caisse_tn_lang';
const FOLLOWED_KEY = '@mini_caisse_tn_followed';

export default function App() {
  const [lang, setLang] = useState('ar');
  const t = translations[lang];
  const isAR = lang === 'ar';

  const [products, setProducts] = useState(
    INITIAL_PRODUCTS.map((p) => ({ ...p, cost: 0.750 }))
  );
  const [cart, setCart] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [sales, setSales] = useState([]);
  const [showReport, setShowReport] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [showSorties, setShowSorties] = useState(false);
  const [search, setSearch] = useState('');
  const [recentIds, setRecentIds] = useState([]);
  const [followedIds, setFollowedIds] = useState([]);
  const [sortieQty, setSortieQty] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editPrice, setEditPrice] = useState('');
  const [editCost, setEditCost] = useState('');
  const [editStock, setEditStock] = useState('');
  const [scannedProduct, setScannedProduct] = useState(null);
  const [showScanMenu, setShowScanMenu] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const savedLang = await AsyncStorage.getItem(LANG_KEY);
        if (savedLang === 'fr' || savedLang === 'ar') setLang(savedLang);

        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved.productsState) {
            setProducts((prev) =>
              prev.map((p) =>
                saved.productsState[p.id]
                  ? {
                      ...p,
                      price: saved.productsState[p.id].price ?? p.price,
                      cost: saved.productsState[p.id].cost ?? p.cost,
                      stock: saved.productsState[p.id].stock ?? p.stock,
                    }
                  : p
              )
            );
          }
          if (saved.sales) setSales(saved.sales);
          if (saved.recentIds) setRecentIds(saved.recentIds);
        }
        const rawFollowed = await AsyncStorage.getItem(FOLLOWED_KEY);
        if (rawFollowed) setFollowedIds(JSON.parse(rawFollowed));
      } catch (e) {
        console.log('Erreur chargement:', e);
      }
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    (async () => {
      try {
        const productsState = {};
        products.forEach((p) => {
          productsState[p.id] = { price: p.price, cost: p.cost, stock: p.stock };
        });
        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ productsState, sales, recentIds })
        );
        await AsyncStorage.setItem(FOLLOWED_KEY, JSON.stringify(followedIds));
      } catch (e) {
        console.log('Erreur sauvegarde:', e);
      }
    })();
  }, [products, sales, recentIds, followedIds, loaded]);

  const toggleLang = async () => {
    const next = lang === 'ar' ? 'fr' : 'ar';
    setLang(next);
    await AsyncStorage.setItem(LANG_KEY, next);
  };

  const toggleFollowed = (productId) => {
    setFollowedIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const addToCart = (product, qty = 1) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      const newQty = existing ? existing.qty + qty : qty;
      const finalQty = Math.min(newQty, product.stock);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id ? { ...item, qty: finalQty } : item
        );
      }
      return [...prev, { ...product, qty: finalQty }];
    });
  };

  const removeFromCart = (productId) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === productId ? { ...item, qty: item.qty - 1 } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const deleteFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.id !== productId));
  };

  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalCost = cart.reduce((sum, item) => sum + (item.cost || 0) * item.qty, 0);

  const finalizeSale = async (paymentType) => {
    if (cart.length === 0) return;

    setProducts((prev) =>
      prev.map((p) => {
        const cartItem = cart.find((c) => c.id === p.id);
        return cartItem ? { ...p, stock: p.stock - cartItem.qty } : p;
      })
    );

    const sale = {
      total,
      cost: totalCost,
      type: paymentType === 'cash' ? 'cash' : 'credit',
      time: new Date().toLocaleTimeString(),
    };
    setSales((prev) => [...prev, sale]);

    try {
      const { data: saleData, error: saleError } = await supabase
        .from('sales')
        .insert({
          shop_id: '00000000-0000-0000-0000-000000000000',
          total,
          cost: totalCost,
          payment_type: paymentType === 'cash' ? 'cash' : 'credit',
        })
        .select()
        .single();

      if (saleError) throw saleError;

      const itemsToInsert = cart.map((item) => ({
        sale_id: saleData.id,
        product_id: null,
        barcode: item.id,
        name: item.name,
        quantity: item.qty,
        unit_price: item.price,
        unit_cost: item.cost || 0,
      }));

      const { error: itemsError } = await supabase
        .from('sale_items')
        .insert(itemsToInsert);

      if (itemsError) throw itemsError;

      if (paymentType === 'credit') {
        await supabase.from('credits').insert({
          shop_id: '00000000-0000-0000-0000-000000000000',
          client_name: 'Client inconnu',
          amount: total,
          paid: false,
          sale_id: saleData.id,
        });
      }
    } catch (e) {
      console.log('Erreur sync Supabase:', e);
    }

    setCart([]);
    setShowCart(false);
    alert(`${t.saleSaved} (${paymentType === 'cash' ? t.cash : t.credit}) : ${total.toFixed(3)} DT`);
  };

  const changeSortie = (productId, delta) => {
    setSortieQty((prev) => {
      const cur = prev[productId] || 0;
      const next = Math.max(0, cur + delta);
      return { ...prev, [productId]: next };
    });
  };

  const setSortieDirect = (productId, val) => {
    const num = parseInt(val, 10);
    setSortieQty((prev) => ({
      ...prev,
      [productId]: isNaN(num) || num < 0 ? 0 : num,
    }));
  };

  const validateSorties = () => {
    let totalSale = 0;
    let totalCostSale = 0;
    let hasSortie = false;

    const updatedProducts = products.map((p) => {
      const q = sortieQty[p.id] || 0;
      if (q > 0) {
        hasSortie = true;
        const actualQty = Math.min(q, p.stock);
        totalSale += p.price * actualQty;
        totalCostSale += (p.cost || 0) * actualQty;
        return { ...p, stock: p.stock - actualQty };
      }
      return p;
    });

    if (!hasSortie) {
      alert(lang === 'ar' ? 'لا توجد كميات' : 'Aucune quantité saisie');
      return;
    }

    setProducts(updatedProducts);
    setSales((prev) => [
      ...prev,
      {
        total: totalSale,
        cost: totalCostSale,
        type: 'cash',
        time: new Date().toLocaleTimeString(),
        note: 'sorties',
      },
    ]);
    setSortieQty({});
    setShowSorties(false);
    alert(
      (lang === 'ar' ? 'تم تسجيل المخرجات' : 'Sorties enregistrées') +
        ' : ' +
        totalSale.toFixed(3) +
        ' DT'
    );
  };

  const resetAll = () => {
    setProducts(INITIAL_PRODUCTS.map((p) => ({ ...p, cost: 0.750 })));
    setSales([]);
    setRecentIds([]);
    setCart([]);
    setSortieQty({});
    alert(lang === 'ar' ? 'تمت إعادة التعيين' : 'Réinitialisé');
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        alert(lang === 'ar' ? 'تم رفض إذن الكاميرا' : 'Permission caméra refusée');
        return;
      }
    }
    setScanning(true);
  };

  const handleBarCodeScanned = ({ data }) => {
    setScanning(false);
    const found = products.find((p) => p.id === data);
    if (found) {
      setScannedProduct(found);
      setShowScanMenu(true);
      setRecentIds((prev) => [found.id, ...prev.filter((id) => id !== found.id)].slice(0, 8));
    } else {
      alert(`${t.unknownBarcode} : ${data}`);
    }
  };

  const handleScanAction = (action) => {
    if (!scannedProduct) return;
    
    if (action === 'add') {
      addToCart(scannedProduct);
      alert(`${t.productAdded} : ${scannedProduct.name}`);
    } else if (action === 'edit') {
      openEdit(scannedProduct);
    } else if (action === 'follow') {
      toggleFollowed(scannedProduct.id);
      const isFollowed = followedIds.includes(scannedProduct.id);
      alert(lang === 'ar' 
        ? (isFollowed ? 'تمت إضافة المتابعة' : 'تمت إزالة المتابعة') 
        : (isFollowed ? 'Suivi ajouté' : 'Suivi retiré'));
    }
    setShowScanMenu(false);
    setScannedProduct(null);
  };

  const openEdit = (product) => {
    setEditing(product);
    setEditPrice(product.price.toString());
    setEditCost((product.cost ?? 0.750).toString());
    setEditStock(product.stock.toString());
  };

  const saveEdit = () => {
    const newPrice = parseFloat(editPrice.replace(',', '.'));
    const newCost = parseFloat(editCost.replace(',', '.'));
    const newStock = parseInt(editStock, 10);

    if (isNaN(newPrice) || newPrice < 0) {
      alert(lang === 'ar' ? 'سعر البيع غير صالح' : 'Prix de vente invalide');
      return;
    }
    if (isNaN(newStock) || newStock < 0) {
      alert(lang === 'ar' ? 'المخزون غير صالح' : 'Stock invalide');
      return;
    }

    setProducts((prev) =>
      prev.map((p) =>
        p.id === editing.id
          ? {
              ...p,
              price: newPrice,
              cost: isNaN(newCost) ? p.cost : newCost,
              stock: newStock,
            }
          : p
      )
    );
    setEditing(null);
  };

  const report = useMemo(() => {
    let cash = 0, credit = 0, cost = 0;
    sales.forEach((s) => {
      if (s.type === 'cash') cash += s.total;
      else credit += s.total;
      cost += s.cost || 0;
    });
    const totalSales = cash + credit;
    return {
      count: sales.length,
      cash,
      credit,
      total: totalSales,
      margin: totalSales - cost,
    };
  }, [sales]);

  const stockStats = useMemo(() => {
    const totalUnits = products.reduce((s, p) => s + p.stock, 0);
    const lowCount = products.filter((p) => p.stock <= LOW_STOCK_THRESHOLD && p.stock > 0).length;
    const outCount = products.filter((p) => p.stock <= 0).length;
    return { totalUnits, lowCount, outCount, refs: products.length };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.id.includes(q)
    );
  }, [products, search]);

  const recentProducts = recentIds
    .map((id) => products.find((p) => p.id === id))
    .filter(Boolean);

  const followedProducts = useMemo(
    () => products.filter((p) => followedIds.includes(p.id)),
    [products, followedIds]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= LOW_STOCK_THRESHOLD),
    [products]
  );

  const rowDir = isAR ? 'row-reverse' : 'row';
  const textAlign = isAR ? 'right' : 'left';

  const renderProduct = ({ item }) => {
    const low = item.stock <= LOW_STOCK_THRESHOLD;
    const out = item.stock <= 0;
    const cartItem = cart.find((c) => c.id === item.id);
    const isFollowed = followedIds.includes(item.id);

    return (
      <View style={[styles.productRow, { flexDirection: rowDir }, out && styles.outOfStock, low && !out && styles.lowStock]}>
        <TouchableOpacity style={styles.starBtn} onPress={() => toggleFollowed(item.id)}>
          <Text style={[styles.starText, isFollowed && { color: '#FFC107' }]}>{isFollowed ? '★' : '☆'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.productInfo} onPress={() => addToCart(item)} disabled={out}>
          <Text style={[styles.productName, { textAlign }]}>{item.name}</Text>
          <Text style={[styles.productMeta, { textAlign }]}>
            {item.id} {low && !out ? `• ${t.lowStock}` : ''}
            {cartItem ? `• ${t.inCartShort} : ${cartItem.qty}` : ''}
          </Text>
        </TouchableOpacity>
        <View style={styles.rightCol}>
          <Text style={styles.productPrice}>{item.price.toFixed(3)} DT</Text>
          <Text style={[styles.productStock, low && styles.stockAlert]}>
            {t.stock} : {item.stock}
          </Text>
        </View>
        <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(item)}>
          <Text style={styles.editBtnText}>{t.edit}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.plusBtn, out && styles.disabledBtn]}
          onPress={() => addToCart(item)}
          disabled={out}
        >
          <Text style={styles.plusBtnText}>{t.plus}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderSortieItem = ({ item }) => {
    const q = sortieQty[item.id] || 0;
    return (
      <View style={[styles.cartRow, { flexDirection: rowDir }]}>
        <View style={styles.cartItemInfo}>
          <Text style={[styles.cartItemName, { textAlign }]}>{item.name}</Text>
          <Text style={[styles.cartItemPrice, { textAlign }]}>
            {t.stock} : {item.stock} • {item.price.toFixed(3)} DT
          </Text>
        </View>
        <View style={[styles.cartActions, { flexDirection: rowDir }]}>
          <TouchableOpacity style={styles.minusBtn} onPress={() => changeSortie(item.id, -1)}>
            <Text style={styles.minusBtnText}>−</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.sortieInput}
            value={q.toString()}
            onChangeText={(v) => setSortieDirect(item.id, v)}
            keyboardType="number-pad"
          />
          <TouchableOpacity style={styles.plusBtnSmall} onPress={() => changeSortie(item.id, 1)}>
            <Text style={styles.plusBtnText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderCartItem = ({ item }) => (
    <View style={[styles.cartRow, { flexDirection: rowDir }]}>
      <View style={styles.cartItemInfo}>
        <Text style={[styles.cartItemName, { textAlign }]}>{item.name}</Text>
        <Text style={[styles.cartItemPrice, { textAlign }]}>{item.price.toFixed(3)} DT × {item.qty}</Text>
      </View>
      <View style={[styles.cartActions, { flexDirection: rowDir }]}>
        <TouchableOpacity style={styles.minusBtn} onPress={() => removeFromCart(item.id)}>
          <Text style={styles.minusBtnText}>{t.decrease}</Text>
        </TouchableOpacity>
        <Text style={styles.cartQty}>{item.qty}</Text>
        <TouchableOpacity
          style={[styles.plusBtnSmall, item.qty >= item.stock && styles.disabledBtn]}
          onPress={() => addToCart(item)}
          disabled={item.qty >= item.stock}
        >
          <Text style={styles.plusBtnText}>{t.plus}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteFromCart(item.id)}>
          <Text style={styles.deleteBtnText}>{t.delete}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.header, { flexDirection: rowDir }]}>
        <Text style={styles.title}>{t.appTitle}</Text>
        <View style={[styles.headerButtons, { flexDirection: rowDir }]}>
          <TouchableOpacity onPress={() => setShowReport(true)} style={styles.headerBtn}>
            <Text style={styles.headerBtnText}>{t.report}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowSorties(true)} style={styles.headerBtn}>
            <Text style={styles.headerBtnText}>{lang === 'ar' ? 'المخرجات' : 'Sorties'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={openScanner} style={styles.headerBtn}>
            <Text style={styles.headerBtnText}>{t.scan}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={toggleLang} style={styles.langBtn}>
            <Text style={styles.headerBtnText}>{t.language}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.totalBar}>
        <Text style={styles.totalText}>{t.cartTotal} : {total.toFixed(3)} DT</Text>
        <Text style={styles.stockTotalText}>
          {stockStats.refs} {t.refsShort} • {stockStats.totalUnits} {t.unitsShort} • {stockStats.lowCount} {t.lowStockCount}
        </Text>
      </View>

      <TextInput
        style={[styles.searchInput, { textAlign }]}
        placeholder={t.searchPlaceholder}
        value={search}
        onChangeText={setSearch}
      />

      {recentProducts.length > 0 && search === '' && (
        <View style={styles.recentBox}>
          <Text style={[styles.recentTitle, { textAlign }]}>{t.recent}</Text>
          <View style={[styles.recentRow, { flexDirection: rowDir }]}>
            {recentProducts.map((p) => (
              <TouchableOpacity key={p.id} style={styles.recentChip} onPress={() => addToCart(p)}>
                <Text style={styles.recentChipText} numberOfLines={1}>{p.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        renderItem={renderProduct}
        style={styles.productList}
      />

      <View style={styles.footer}>
        <View style={[styles.cartBar, { flexDirection: rowDir }]}>
          <TouchableOpacity onPress={() => setShowCart(true)} disabled={cart.length === 0}>
            <Text style={[styles.cartCount, cart.length === 0 && { color: '#CCC' }]}>
              {t.viewCart} ({cart.reduce((s, i) => s + i.qty, 0)})
            </Text>
          </TouchableOpacity>
          {cart.length > 0 && (
            <TouchableOpacity onPress={() => setCart([])}>
              <Text style={styles.clearCartText}>{t.clearCart}</Text>
            </TouchableOpacity>
          )}
        </View>
        <View style={[styles.buttonsRow, { flexDirection: rowDir }]}>
          <TouchableOpacity style={styles.cashBtn} onPress={() => finalizeSale('cash')}>
            <Text style={styles.btnText}>{t.cash}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.creditBtn} onPress={() => finalizeSale('credit')}>
            <Text style={styles.btnText}>{t.credit}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={scanning} animationType="slide">
        <View style={styles.scannerContainer}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            facing="back"
            onBarcodeScanned={scanning ? handleBarCodeScanned : undefined}
          />
          <TouchableOpacity style={styles.closeScanBtn} onPress={() => setScanning(false)}>
            <Text style={styles.btnText}>{t.close}</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      <Modal visible={showScanMenu} animationType="slide" transparent>
        <View style={styles.reportOverlay}>
          <View style={styles.reportBox}>
            <Text style={styles.reportTitle}>
              {lang === 'ar' ? 'إجراء للمنتج' : 'Action pour le produit'}
            </Text>
            {scannedProduct && (
              <>
                <Text style={styles.editName}>{scannedProduct.name}</Text>
                <Text style={[styles.reportLine, { textAlign }]}>
                  {t.sellingPrice} : {scannedProduct.price.toFixed(3)} DT
                </Text>
                <Text style={[styles.reportLine, { textAlign }]}>
                  {t.currentStock} : {scannedProduct.stock}
                </Text>
              </>
            )}
            
            <View style={styles.scanActionsContainer}>
              <TouchableOpacity 
                style={[styles.scanActionBtn, { backgroundColor: '#2E7D32' }]} 
                onPress={() => handleScanAction('add')}
              >
                <Text style={styles.btnText}>➕ {lang === 'ar' ? 'إضافة إلى السلة' : 'Ajouter au panier'}</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.scanActionBtn, { backgroundColor: '#1976D2' }]} 
                onPress={() => handleScanAction('edit')}
              >
                <Text style={styles.btnText}>✏️ {t.edit}</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.scanActionBtn, { backgroundColor: '#FFC107' }]} 
                onPress={() => handleScanAction('follow')}
              >
                <Text style={[styles.btnText, { color: '#000' }]}>
                  ⭐ {lang === 'ar' 
                    ? (followedIds.includes(scannedProduct?.id) ? 'إلغاء المتابعة' : 'متابعة') 
                    : (followedIds.includes(scannedProduct?.id) ? 'Retirer le suivi' : 'Suivre')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.scanActionBtn, { backgroundColor: '#999' }]} 
                onPress={() => { setShowScanMenu(false); setScannedProduct(null); }}
              >
                <Text style={styles.btnText}>❌ {t.cancel}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showCart} animationType="slide" transparent>
        <View style={styles.reportOverlay}>
          <View style={styles.reportBox}>
            <Text style={styles.reportTitle}>{t.cartTotal}</Text>
            {cart.length === 0 ? (
              <Text style={styles.emptyCart}>{t.emptyCart}</Text>
            ) : (
              <FlatList
                data={cart}
                keyExtractor={(item) => item.id}
                renderItem={renderCartItem}
                style={{ maxHeight: 300 }}
              />
            )}
            <Text style={[styles.reportTotal, { textAlign }]}>{t.total} : {total.toFixed(3)} DT</Text>
            <View style={[styles.editButtonsRow, { flexDirection: rowDir }]}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowCart(false)}>
                <Text style={styles.btnText}>{t.close}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, cart.length === 0 && styles.disabledBtn]}
                onPress={() => finalizeSale('cash')}
                disabled={cart.length === 0}
              >
                <Text style={styles.btnText}>{t.cash}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showSorties} animationType="slide" transparent>
        <View style={styles.reportOverlay}>
          <View style={styles.reportBox}>
            <Text style={styles.reportTitle}>{lang === 'ar' ? 'المخرجات اليومية' : 'Sorties du jour'}</Text>
            <Text style={[styles.editLabel, { textAlign }]}>
              {lang === 'ar' ? 'المنتجات المتابعة ★' : 'Produits suivis ★'}
            </Text>
            {followedProducts.length === 0 ? (
              <Text style={styles.emptyCart}>
                {lang === 'ar' ? 'أضف منتجات إلى المتابعة بالنجمة ★' : 'Ajoutez des produits avec l'étoile ★'}
              </Text>
            ) : (
              <FlatList
                data={followedProducts}
                keyExtractor={(item) => item.id}
                renderItem={renderSortieItem}
                style={{ maxHeight: 280 }}
              />
            )}
            <Text style={[styles.editLabel, { textAlign, marginTop: 10 }]}>
              {lang === 'ar' ? 'قائمة إعادة التزويد (مخزون منخفض)' : 'Liste de réappro (stock bas)'}
            </Text>
            {lowStockProducts.length === 0 ? (
              <Text style={styles.emptyCart}>{lang === 'ar' ? 'لا يوجد' : 'Aucun'}</Text>
            ) : (
              <Text style={[styles.reportLine, { textAlign }]}>
                {lowStockProducts.slice(0, 10).map((p) => `${p.name} (${p.stock})`).join(' • ')}
              </Text>
            )}
            <View style={[styles.editButtonsRow, { flexDirection: rowDir }]}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowSorties(false)}>
                <Text style={styles.btnText}>{t.close}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, followedProducts.length === 0 && styles.disabledBtn]}
                onPress={validateSorties}
                disabled={followedProducts.length === 0}
              >
                <Text style={styles.btnText}>{lang === 'ar' ? 'تأكيد المخرجات' : 'Valider sorties'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={editing !== null} animationType="slide" transparent>
        <View style={styles.reportOverlay}>
          <View style={styles.reportBox}>
            <Text style={styles.reportTitle}>{t.editProduct}</Text>
            <Text style={styles.editName}>{editing?.name}</Text>
            <Text style={[styles.editLabel, { textAlign }]}>{t.sellingPrice}</Text>
            <TextInput
              style={[styles.editInput, { textAlign }]}
              value={editPrice}
              onChangeText={setEditPrice}
              keyboardType="decimal-pad"
            />
            <Text style={[styles.editLabel, { textAlign }]}>{t.buyingPrice}</Text>
            <TextInput
              style={[styles.editInput, { textAlign }]}
              value={editCost}
              onChangeText={setEditCost}
              keyboardType="decimal-pad"
            />
            <Text style={[styles.editLabel, { textAlign }]}>{t.currentStock}</Text>
            <TextInput
              style={[styles.editInput, { textAlign }]}
              value={editStock}
              onChangeText={setEditStock}
              keyboardType="number-pad"
            />
            <View style={[styles.editButtonsRow, { flexDirection: rowDir }]}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditing(null)}>
                <Text style={styles.btnText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={saveEdit}>
                <Text style={styles.btnText}>{t.save}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showReport} animationType="slide" transparent>
        <View style={styles.reportOverlay}>
          <View style={styles.reportBox}>
            <Text style={styles.reportTitle}>{t.dayReport}</Text>
            <Text style={[styles.reportLine, { textAlign }]}>{t.salesCount} : {report.count}</Text>
            <Text style={[styles.reportLine, { textAlign }]}>{t.cashTotal} : {report.cash.toFixed(3)} DT</Text>
            <Text style={[styles.reportLine, { textAlign }]}>{t.creditTotal} : {report.credit.toFixed(3)} DT</Text>
            <Text style={[styles.reportTotal, { textAlign }]}>{t.total} : {report.total.toFixed(3)} DT</Text>
            <Text style={[styles.reportMargin, { textAlign }]}>{t.grossMargin} : {report.margin.toFixed(3)} DT</Text>
            <Text style={styles.reportSubtitle}>{t.shopStock}</Text>
            <Text style={[styles.reportLine, { textAlign }]}>{t.references} : {stockStats.refs}</Text>
            <Text style={[styles.reportLine, { textAlign }]}>{t.unitsInStock} : {stockStats.totalUnits}</Text>
            <Text style={[styles.reportLine, { textAlign }]}>{t.lowStockCount} : {stockStats.lowCount}</Text>
            <Text style={[styles.reportLine, { textAlign }]}>{t.outOfStock} : {stockStats.outCount}</Text>
            <TouchableOpacity style={styles.resetBtn} onPress={resetAll}>
              <Text style={styles.btnText}>{t.resetAll}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeReportBtn} onPress={() => setShowReport(false)}>
              <Text style={styles.btnText}>{t.close}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F5F5' },
  header: { padding: 16, backgroundColor: '#2E7D32', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#FFF', fontSize: 20, fontWeight: 'bold' },
  headerButtons: { alignItems: 'center' },
  headerBtn: { backgroundColor: '#FFF', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, marginHorizontal: 3 },
  langBtn: { backgroundColor: '#FFC107', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, marginHorizontal: 3 },
  headerBtnText: { color: '#2E7D32', fontWeight: 'bold', fontSize: 12 },
  totalBar: { backgroundColor: '#388E3C', padding: 10, alignItems: 'center' },
  totalText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  stockTotalText: { color: '#E8F5E9', fontSize: 11, marginTop: 2 },
  searchInput: { backgroundColor: '#FFF', margin: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#DDD' },
  recentBox: { paddingHorizontal: 8, paddingBottom: 4 },
  recentTitle: { fontSize: 12, color: '#666', marginBottom: 4 },
  recentRow: { flexWrap: 'wrap' },
  recentChip: { backgroundColor: '#E8F5E9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, marginHorizontal: 3, marginBottom: 6, maxWidth: 160 },
  recentChipText: { color: '#2E7D32', fontSize: 12 },
  productList: { flex: 1, paddingHorizontal: 8 },
  productRow: { alignItems: 'center', backgroundColor: '#FFF', padding: 10, marginVertical: 4, borderRadius: 8, elevation: 1 },
  lowStock: { borderLeftWidth: 5, borderLeftColor: '#FFA000' },
  outOfStock: { opacity: 0.4 },
  starBtn: { width: 28, alignItems: 'center', justifyContent: 'center' },
  starText: { fontSize: 20, color: '#BBB' },
  productInfo: { flex: 1 },
  productName: { fontSize: 15, fontWeight: 'bold', color: '#333' },
  productMeta: { fontSize: 11, color: '#888', marginTop: 2 },
  rightCol: { alignItems: 'flex-end', marginHorizontal: 6 },
  productPrice: { fontSize: 15, fontWeight: 'bold', color: '#2E7D32' },
  productStock: { fontSize: 11, color: '#666' },
  stockAlert: { color: '#D32F2F', fontWeight: 'bold' },
  editBtn: { backgroundColor: '#1976D2', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginHorizontal: 3 },
  editBtnText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  plusBtn: { backgroundColor: '#2E7D32', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  plusBtnSmall: { backgroundColor: '#2E7D32', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  plusBtnText: { color: '#FFF', fontSize: 18, fontWeight: 'bold', lineHeight: 20 },
  disabledBtn: { backgroundColor: '#CCC' },
  footer: { padding: 12, backgroundColor: '#FFF', borderTopWidth: 1, borderColor: '#DDD' },
  cartBar: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cartCount: { fontSize: 14, color: '#2E7D32', fontWeight: 'bold' },
  clearCartText: { color: '#D32F2F', fontSize: 13, fontWeight: 'bold' },
  buttonsRow: { gap: 10 },
  cashBtn: { flex: 1, backgroundColor: '#2E7D32', padding: 14, borderRadius: 8, alignItems: 'center' },
  creditBtn: { flex: 1, backgroundColor: '#EF6C00', padding: 14, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#FFF', fontSize: 15, fontWeight: 'bold' },
  scannerContainer: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  closeScanBtn: { backgroundColor: '#D32F2F', padding: 16, borderRadius: 8, marginBottom: 40, width: '60%', alignItems: 'center' },
  reportOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  reportBox: { width: '90%', backgroundColor: '#FFF', borderRadius: 12, padding: 20 },
  reportTitle: { fontSize: 20, fontWeight: 'bold', color: '#2E7D32', marginBottom: 12, textAlign: 'center' },
  reportSubtitle: { fontSize: 16, fontWeight: 'bold', color: '#2E7D32', marginTop: 14, marginBottom: 4, textAlign: 'center' },
  reportLine: { fontSize: 15, marginVertical: 3, color: '#333' },
  reportTotal: { fontSize: 18, fontWeight: 'bold', marginTop: 8, color: '#2E7D32' },
  reportMargin: { fontSize: 15, fontWeight: 'bold', color: '#1976D2', marginTop: 4 },
  resetBtn: { backgroundColor: '#EF6C00', padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 16 },
  closeReportBtn: { backgroundColor: '#2E7D32', padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  editName: { fontSize: 16, fontWeight: 'bold', color: '#333', marginBottom: 12, textAlign: 'center' },
  editLabel: { fontSize: 13, color: '#666', marginTop: 8 },
  editInput: { backgroundColor: '#F5F5F5', borderWidth: 1, borderColor: '#DDD', borderRadius: 8, padding: 10, fontSize: 16, marginTop: 4 },
  editButtonsRow: { gap: 10, marginTop: 20 },
  cancelBtn: { flex: 1, backgroundColor: '#999', padding: 12, borderRadius: 8, alignItems: 'center' },
  saveBtn: { flex: 1, backgroundColor: '#2E7D32', padding: 12, borderRadius: 8, alignItems: 'center' },
  emptyCart: { textAlign: 'center', color: '#888', marginVertical: 20 },
  cartRow: { alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#EEE' },
  cartItemInfo: { flex: 1 },
  cartItemName: { fontSize: 15, fontWeight: 'bold', color: '#333' },
  cartItemPrice: { fontSize: 12, color: '#666', marginTop: 2 },
  cartActions: { alignItems: 'center' },
  minusBtn: { backgroundColor: '#EF6C00', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  minusBtnText: { color: '#FFF', fontSize: 20, fontWeight: 'bold', lineHeight: 20 },
  cartQty: { fontSize: 16, fontWeight: 'bold', marginHorizontal: 8, minWidth: 24, textAlign: 'center' },
  deleteBtn: { backgroundColor: '#D32F2F', width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginHorizontal: 3 },
  deleteBtnText: { color: '#FFF', fontSize: 14, fontWeight: 'bold' },
  sortieInput: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DDD', borderRadius: 6, paddingVertical: 2, paddingHorizontal: 6, fontSize: 15, marginHorizontal: 6, minWidth: 44, textAlign: 'center' },
  scanActionsContainer: { marginTop: 20, gap: 10 },
  scanActionBtn: { padding: 14, borderRadius: 8, alignItems: 'center' },
});
