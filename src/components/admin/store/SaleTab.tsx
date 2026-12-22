"use client";
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  Search, Plus, Filter, Download, FileText, MoreVertical, CheckCircle, 
  Trash2, Share2, X, Scan, Edit, Camera, Calendar, Clock, User, 
  Building, ChevronDown, ChevronUp, AlertTriangle, ArrowUpDown, Layers, ArrowRight, SlidersHorizontal,
  Printer, AlertCircle
} from 'lucide-react';
import BanglaDatePicker, { toBanglaDigits } from './BanglaDatePicker';
import { generateQRCodeDataUrl, generateBarcodeSVG } from '@/lib/qrHelper';
import { calculateDeliveryCost } from '@/lib/deliveryCost';
import { isQuestionOrder } from './OrderTab';
import { isQuestionProduct } from './StockTab';
import { sanitizeBdMobileInput, isValidBdMobile } from '@/lib/phoneValidation';

function formatPromiseDate(dateStr?: string | null) {
  if (!dateStr) return null;
  const pDate = new Date(dateStr);
  const now = new Date();
  const pDateOnly = new Date(pDate.getFullYear(), pDate.getMonth(), pDate.getDate());
  const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((pDateOnly.getTime() - todayOnly.getTime()) / (1000 * 60 * 60 * 24));
  
  let label = '';
  let badgeClass = '';
  if (diffDays < 0) {
    label = `${Math.abs(diffDays)} দিন অতিক্রান্ত`;
    badgeClass = 'bg-red-100 text-red-800 border-red-200';
  } else if (diffDays === 0) {
    label = 'আজকে প্রদেয়!';
    badgeClass = 'bg-amber-100 text-amber-900 border-amber-300 font-extrabold animate-pulse';
  } else if (diffDays === 1) {
    label = 'আগামীকাল';
    badgeClass = 'bg-purple-100 text-purple-800 border-purple-200 font-bold';
  } else {
    label = `${diffDays} দিন বাকি`;
    badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
  }

  return {
    formatted: pDate.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' }),
    diffDays,
    label,
    badgeClass,
  };
}

type SaleItem = { id: string; quantity: number; unitPrice: number; product: { name: string, className?: string | null } };
type Sale = {
  id: string; invoiceId: string; customerName: string; customerPhone?: string | null; instituteId?: string | null; totalAmount: number;
  paidAmount: number; status: string; createdAt: string; updatedAt?: string; items: SaleItem[];
  previousDue?: number; previousDueList?: any[]; discount?: number;
  currentDueList?: any[]; currentTotalDue?: number;
  payments?: { payer: string, method: string, amount: number, createdAt: string }[];
  deliveryCharge?: number; courierName?: string; totalWeight?: number;
  promiseDate?: string | null;
  notes?: string;
  geoAddress?: { division?: string; district?: string; upazila?: string; union?: string; village?: string; fullAddress?: string } | null;
};

type Product = { id: string; name: string; price: number; stock: number; unit: string; barcode?: string | null; weight?: number | null };

const toEnglishDigits = (str: string) => {
  const bnToEn: Record<string, string> = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
  return str.replace(/[০-৯]/g, match => bnToEn[match]);
};

// Single product search bar for adding to cart
function ProductSearchBar({
  products,
  onAdd,
}: {
  products: Product[];
  onAdd: (product: Product) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [scanMode, setScanMode] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Barcode scan auto-add
  useEffect(() => {
    if (!query) return;
    const byBarcode = products.find(p => p.barcode && p.barcode === query.trim());
    if (byBarcode) { onAdd(byBarcode); setQuery(''); setOpen(false); setScanMode(false); }
  }, [query, products, onAdd]);

  const filtered = query
    ? products.filter(p =>
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        (p.barcode && p.barcode.includes(query))
      )
    : products.slice(0, 8);

  return (
    <div className="relative" ref={wrapRef}>
      <div className="flex gap-1">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            placeholder={scanMode ? '📷 বারকোড স্ক্যান করুন...' : 'পণ্য খুঁজুন বা স্ক্যান করুন...'}
            className={`w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
              scanMode ? 'border-amber-400 focus:ring-amber-300 bg-amber-50' : 'border-slate-200 focus:ring-primary/50 bg-white'
            }`}
          />
        </div>
        <button type="button" onClick={() => { setScanMode(s => !s); setQuery(''); setTimeout(() => inputRef.current?.focus(), 50); }}
          className={`px-3 py-2 rounded-xl border flex items-center transition-colors ${
            scanMode ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50 hover:border-amber-300'
          }`}>
          <Scan className="w-4 h-4" />
        </button>
      </div>
      {open && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-400 text-center">কোনো পণ্য পাওয়া যায়নি</p>
          ) : filtered.map(p => (
            <button key={p.id} type="button"
              onMouseDown={() => { onAdd(p); setQuery(''); setOpen(false); setScanMode(false); }}
              className="w-full text-left px-4 py-2.5 hover:bg-green-50 flex items-center justify-between gap-2 transition-colors">
              <div>
                <p className="text-sm font-medium text-slate-800">{p.name}</p>
                {p.barcode && <p className="text-xs text-slate-400">{p.barcode}</p>}
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-bold text-blue-600">{p.price} ৳</p>
                <p className="text-xs text-slate-400">মজুদ: {p.stock}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Cart item card
function CartItemCard({
  product,
  quantity,
  onQtyChange,
  onRemove,
}: {
  product: Product;
  quantity: number;
  onQtyChange: (q: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-3 bg-slate-50 border border-slate-100 rounded-xl px-4 py-3">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-800 truncate">{product.name}</p>
        <p className="text-xs text-slate-500">{product.price} ৳ x {quantity} = <span className="font-bold text-blue-600">{(product.price * quantity).toFixed(2)} ৳</span></p>
      </div>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => onQtyChange(Math.max(1, quantity - 1))}
          className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 font-bold text-sm">−</button>
        <input type="text" inputMode="numeric" value={quantity || ''}
          onChange={e => {
            const val = Math.max(1, parseInt(toEnglishDigits(e.target.value)) || 1);
            onQtyChange(val);
          }}
          onFocus={e => (e.target as HTMLInputElement).select()}
          className="w-10 text-center font-bold text-slate-800 bg-transparent focus:outline-none focus:ring-1 focus:ring-blue-500 rounded" />
        <button type="button" onClick={() => onQtyChange(quantity + 1)}
          className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 font-bold text-sm">+</button>
      </div>
      <button type="button" onClick={onRemove} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function NewSaleModal({ onClose, onSaved, storeCategory = 'all' }: { onClose: () => void; onSaved: () => void; storeCategory?: 'all' | 'stationary' | 'question' }) {
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [modalCatFilter, setModalCatFilter] = useState<'all' | 'stationary' | 'question'>(storeCategory);
  const [pastSales, setPastSales] = useState<Sale[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [instituteId, setInstituteId] = useState('');
  const [pastBuyers, setPastBuyers] = useState<string[]>([]);
  const [buyerOpen, setBuyerOpen] = useState(false);
  const buyerRef = useRef<HTMLDivElement>(null);
  // Invoice search
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<{ productId: string; quantity: number }[]>([]);
  const [discountType, setDiscountType] = useState<'amount' | 'percentage'>('amount');
  const [discountValue, setDiscountValue] = useState<string>('');
  const [matchedAgent, setMatchedAgent] = useState<any>(null);

  const lookupAgentByPhone = async (phone: string) => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length < 5) {
      setMatchedAgent(null);
      return;
    }
    try {
      const res = await fetch(`/api/store/commissions?lookup=${encodeURIComponent(clean)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.found && data.agent) {
          setMatchedAgent(data.agent);
          const percent = Number(data.bookCommissionPercent) || 0;
          if (percent > 0) {
            setDiscountType('percentage');
            setDiscountValue(String(percent));
          }
          return;
        }
      }
      setMatchedAgent(null);
    } catch {
      setMatchedAgent(null);
    }
  };
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [promiseDate, setPromiseDate] = useState<string>('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = 'unset'; };
  }, []);

  useEffect(() => {
    setModalCatFilter(storeCategory);
  }, [storeCategory]);

  useEffect(() => { 
    fetch('/api/store/products')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setAllProducts(data);
        }
      })
      .catch(() => {});
  }, []);

  const products = useMemo(() => {
    if (modalCatFilter === 'question') {
      return allProducts.filter(p => isQuestionProduct(p));
    }
    if (modalCatFilter === 'stationary') {
      return allProducts.filter(p => !isQuestionProduct(p));
    }
    return allProducts;
  }, [allProducts, modalCatFilter]);

  useEffect(() => {
    fetch('/api/store/sales').then(r => r.json()).then((data: Sale[]) => {
      if (Array.isArray(data)) {
        const names = Array.from(new Set(data.map(s => s.customerName).filter(Boolean)));
        setPastBuyers(names);
        setPastSales(data);
      }
    });
  }, []);
  
  // Close buyer dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (buyerRef.current && !buyerRef.current.contains(e.target as Node)) setBuyerOpen(false);
      if (invoiceRef.current && !invoiceRef.current.contains(e.target as Node)) setInvoiceOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const addProductToCart = useCallback((product: Product) => {
    setItems(prev => {
      const existing = prev.findIndex(i => i.productId === product.id);
      if (existing >= 0) {
        return prev.map((item, idx) => idx === existing ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { productId: product.id, quantity: 1 }];
    });
  }, []);
  const removeItem = (i: number) => setItems(prev => prev.filter((_, idx) => idx !== i));
  const updateQty = useCallback((i: number, q: number) =>
    setItems(prev => prev.map((item, idx) => idx === i ? { ...item, quantity: q } : item)), []);

  const cartItemsForDelivery = useMemo(() => {
    return items.map(item => {
      const p = products.find(prod => prod.id === item.productId);
      return {
        product: { price: p?.price || 0, weight: p?.weight ?? 0.25 },
        quantity: item.quantity
      };
    });
  }, [items, products]);

  const autoDelivery = useMemo(() => calculateDeliveryCost(cartItemsForDelivery), [cartItemsForDelivery]);
  const [deliveryCharge, setDeliveryCharge] = useState<string>('0');
  const [courierName, setCourierName] = useState<string>('পাঠাও কুরিয়ার');
  const [isCustomDelivery, setIsCustomDelivery] = useState<boolean>(false);
  const [isDeliveryEnabled, setIsDeliveryEnabled] = useState<boolean>(false);

  useEffect(() => {
    if (!isCustomDelivery) {
      if (isDeliveryEnabled) {
        setDeliveryCharge(autoDelivery.deliveryCharge.toString());
      } else {
        setDeliveryCharge('0');
      }
    }
  }, [autoDelivery.deliveryCharge, isCustomDelivery, isDeliveryEnabled]);

  const subtotal = items.reduce((sum, item) => {
    const product = products.find(p => p.id === item.productId);
    return sum + (product ? product.price * item.quantity : 0);
  }, 0);
  const parsedDelivery = parseFloat(toEnglishDigits(deliveryCharge)) || 0;
  const parsedDiscount = parseFloat(toEnglishDigits(discountValue)) || 0;
  const parsedPaid = parseFloat(toEnglishDigits(paidAmount)) || 0;
  const discountAmount = discountType === 'percentage' ? (subtotal * parsedDiscount) / 100 : parsedDiscount;
  const total = Math.max(0, subtotal - discountAmount) + parsedDelivery;
  const due = Math.max(0, total - parsedPaid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!customerName || items.length === 0) {
      setError('ক্রেতার নাম ও কমপক্ষে ১টি পণ্য যোগ করুন।'); return;
    }
    setLoading(true);
    const hasQuestionItems = storeCategory === 'question' || items.some(i => {
      const prod = allProducts.find(p => p.id === i.productId);
      return prod ? isQuestionProduct(prod) : false;
    });
    const orderTypeTag = hasQuestionItems ? '[প্রশ্নের অর্ডার]' : '[বইয়ের অর্ডার]';
    const agentNote = matchedAgent 
      ? `[${matchedAgent.category === 'agent' ? 'বই এজেন্ট' : 'কেন্দ্র জিম্মাদার'}: ${matchedAgent.name} (ফোন: ${matchedAgent.phone})${matchedAgent.code ? ` (${matchedAgent.code})` : ''} | কমিশন: ৳${discountAmount.toFixed(2)} (${discountValue}%)]` 
      : '';
    const finalNotes = agentNote ? `${orderTypeTag} | ${agentNote}` : orderTypeTag;

    const res = await fetch('/api/store/sales', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName,
        customerPhone: customerPhone || null,
        instituteId: instituteId || null,
        items,
        discount: discountAmount,
        paidAmount: parsedPaid,
        promiseDate: promiseDate || null,
        paymentMethod,
        deliveryCharge: parsedDelivery,
        courierName: courierName || "পাঠাও কুরিয়ার",
        totalWeight: autoDelivery.totalWeightKg,
        notes: finalNotes,
      }),
    });
    setLoading(false);
    if (res.ok) { onSaved(); onClose(); }
    else { const d = await res.json(); setError(d.error || 'সেভ করতে সমস্যা হয়েছে'); }
  };

  const [sidebarSearch, setSidebarSearch] = useState('');
  const [scanMode, setScanMode] = useState(false);
  const sidebarInputRef = useRef<HTMLInputElement>(null);

  // Barcode scan auto-add
  useEffect(() => {
    if (!sidebarSearch || !scanMode) return;
    const byBarcode = products.find(p => p.barcode && p.barcode === sidebarSearch.trim());
    if (byBarcode) { addProductToCart(byBarcode); setSidebarSearch(''); setScanMode(false); }
  }, [sidebarSearch, products, addProductToCart, scanMode]);

  const sidebarFiltered = sidebarSearch
    ? products.filter(p =>
        p.name.toLowerCase().includes(sidebarSearch.toLowerCase()) ||
        (p.barcode && p.barcode.includes(sidebarSearch))
      )
    : products;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 flex-shrink-0">
          <h2 className="text-xl font-bold text-slate-800">নতুন বিক্রয় তৈরি করুন</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><X className="w-5 h-5" /></button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 overflow-hidden">
          {/* ═══ LEFT SIDEBAR: Product Browser ═══ */}
          <div className="w-72 flex-shrink-0 border-r border-slate-100 flex flex-col bg-slate-50">
            <div className="p-3 border-b border-slate-100 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">পণ্য তালিকা</p>
                <div className="inline-flex gap-1 p-0.5 bg-slate-200/80 rounded-lg text-[10px]">
                  <button
                    type="button"
                    onClick={() => setModalCatFilter('all')}
                    className={`px-2 py-0.5 rounded-md font-bold transition-all ${
                      modalCatFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    সকল
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalCatFilter('stationary')}
                    className={`px-2 py-0.5 rounded-md font-bold transition-all ${
                      modalCatFilter === 'stationary' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    বই/স্টেশনারি
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalCatFilter('question')}
                    className={`px-2 py-0.5 rounded-md font-bold transition-all ${
                      modalCatFilter === 'question' ? 'bg-purple-700 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    প্রশ্নপত্র
                  </button>
                </div>
              </div>
              <div className="flex gap-1">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    ref={sidebarInputRef}
                    value={sidebarSearch}
                    onChange={e => setSidebarSearch(e.target.value)}
                    placeholder={scanMode ? '📷 স্ক্যান করুন...' : 'পণ্য খুঁজুন...'}
                    className={`w-full pl-9 pr-3 py-2 text-sm border rounded-xl focus:outline-none focus:ring-2 transition-all ${
                      scanMode ? 'border-amber-400 focus:ring-amber-300 bg-amber-50' : 'border-slate-200 focus:ring-primary/50 bg-white'
                    }`}
                  />
                </div>
                <button type="button" onClick={() => { setScanMode(s => !s); setSidebarSearch(''); setTimeout(() => sidebarInputRef.current?.focus(), 50); }}
                  className={`px-3 py-2 rounded-xl border flex items-center transition-colors ${
                    scanMode ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50 hover:border-amber-300'
                  }`}>
                  <Scan className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {sidebarFiltered.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-6">কোনো পণ্য পাওয়া যায়নি</p>
              )}
              {sidebarFiltered.map(p => {
                const inCart = items.find(i => i.productId === p.id);
                return (
                  <button key={p.id} type="button"
                    onClick={() => addProductToCart(p)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl mb-1 flex items-center justify-between gap-2 transition-colors border ${
                      inCart ? 'bg-green-50 border-green-200' : 'bg-white border-transparent hover:bg-white hover:border-slate-200'
                    }`}>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                      <p className="text-xs text-slate-400">{p.price} ৳ · মজুদ: {p.stock}</p>
                    </div>
                    {inCart ? (
                      <span className="w-6 h-6 rounded-full bg-green-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0">{inCart.quantity}</span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center flex-shrink-0">
                        <Plus className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ═══ RIGHT MAIN AREA: Order / Cart ═══ */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Scrollable content area */}
            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">

              {/* Customer & Invoice row */}
              <div className="grid grid-cols-2 gap-3">
                <div ref={invoiceRef} className="relative">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1 flex items-center gap-1"><FileText className="w-3 h-3" /> পুরনো ইনভয়েস</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                    <input value={invoiceQuery} onChange={e => { setInvoiceQuery(e.target.value); setInvoiceOpen(true); }} onFocus={() => setInvoiceOpen(true)}
                      placeholder="ইনভয়েস / নাম..."
                      className="w-full pl-8 pr-3 py-2 border border-dashed border-slate-300 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 text-sm" />
                  </div>
                  {invoiceOpen && invoiceQuery && (() => {
                    const filtered = pastSales.filter(s =>
                      s.invoiceId.toLowerCase().includes(invoiceQuery.toLowerCase()) ||
                      s.customerName.toLowerCase().includes(invoiceQuery.toLowerCase()) ||
                      (s.instituteId && s.instituteId.toLowerCase().includes(invoiceQuery.toLowerCase()))
                    ).slice(0, 6);
                    if (filtered.length === 0) return <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl p-3 text-sm text-slate-400 text-center">পাওয়া যায়নি</div>;
                    return (
                      <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                        {filtered.map(sale => (
                          <button key={sale.id} type="button"
                            onMouseDown={() => { setCustomerName(sale.customerName); setInstituteId(sale.instituteId || ''); setInvoiceQuery(sale.invoiceId); setInvoiceOpen(false); }}
                            className="w-full text-left px-3 py-2 hover:bg-blue-50 flex items-center justify-between transition-colors">
                            <div>
                              <p className="text-sm font-bold text-blue-700">{sale.invoiceId}</p>
                              <p className="text-xs text-slate-500">{sale.customerName}</p>
                            </div>
                            <span className="text-xs text-slate-400">{new Date(sale.createdAt).toLocaleDateString('bn-BD')}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">ইলহাক / প্রতিষ্ঠান আইডি</label>
                  <input value={instituteId} onChange={e => setInstituteId(e.target.value)}
                    placeholder="ইলহাক নম্বর..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
                </div>
              </div>

              {/* Buyer name and Phone */}
              <div className="grid grid-cols-2 gap-3">
                <div ref={buyerRef} className="relative">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">ক্রেতার নাম *</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input value={customerName} onChange={e => { setCustomerName(e.target.value); setBuyerOpen(true); }} onFocus={() => setBuyerOpen(true)}
                      placeholder="ক্রেতার নাম লিখুন..." lang="en"
                      className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
                  </div>
                  {buyerOpen && (() => {
                    const filtered = pastBuyers.filter(b => !customerName || b.toLowerCase().includes(customerName.toLowerCase()));
                    if (filtered.length === 0) return null;
                    return (
                      <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-40 overflow-y-auto">
                        {filtered.map(buyer => (
                          <button key={buyer} type="button" onMouseDown={() => { setCustomerName(buyer); setBuyerOpen(false); }}
                            className="w-full text-left px-4 py-2.5 hover:bg-blue-50 text-sm text-slate-800 flex items-center gap-2 transition-colors">
                            <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0">{buyer.charAt(0).toUpperCase()}</span>
                            {buyer}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide">মোবাইল নাম্বার</label>
                    {matchedAgent && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        {matchedAgent.category === 'agent' ? 'বই এজেন্ট' : 'কেন্দ্রীয় জিম্মাদার'} ({matchedAgent.bookCommissionPercent}% কমিশন)
                      </span>
                    )}
                  </div>
                  <input 
                    value={customerPhone} 
                    onChange={e => {
                      const val = sanitizeBdMobileInput(e.target.value);
                      setCustomerPhone(val);
                      if (isValidBdMobile(val)) {
                        lookupAgentByPhone(val);
                      } else {
                        setMatchedAgent(null);
                      }
                    }} 
                    onBlur={() => {
                      if (isValidBdMobile(customerPhone)) {
                        lookupAgentByPhone(customerPhone);
                      }
                    }}
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    pattern="01[0-9]{9}"
                    placeholder="01XXXXXXXXX" 
                    lang="en"
                    dir="ltr"
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-mono" 
                  />
                </div>
              </div>



              {/* Cart items */}
              <div className="flex-1">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    অর্ডার তালিকা {items.length > 0 && <span className="ml-1 bg-primary text-white text-xs px-1.5 py-0.5 rounded-full">{items.length}</span>}
                  </label>
                  {items.length > 0 && (
                    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200 rounded-lg text-xs font-bold text-blue-800 shadow-2xs" title="নির্বাচিত বইগুলোর মোট ওজন">
                      <span>⚖️ মোট ওজন:</span>
                      <span className="font-mono text-sm text-blue-950 font-black">{autoDelivery.totalWeightKg}</span>
                      <span>কেজি</span>
                    </div>
                  )}
                </div>
                {items.length === 0 ? (
                  <div className="border-2 border-dashed border-slate-100 rounded-xl py-10 text-center text-slate-400 text-sm">
                    <Plus className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    বাম পাশ থেকে পণ্য বেছে নিন
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {items.map((item, i) => {
                      const product = products.find(p => p.id === item.productId);
                      if (!product) return null;
                      return <CartItemCard key={item.productId} product={product} quantity={item.quantity} onQtyChange={q => updateQty(i, q)} onRemove={() => removeItem(i)} />;
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Fixed bottom: Ultra Compact 2-Row Footer */}
            <div className="border-t border-slate-100 p-3 bg-slate-50 flex-shrink-0 flex flex-col gap-3">
              
              {/* Row 0: Courier Delivery Charge & Info */}
              <div className="flex items-center gap-2 bg-white rounded-lg p-2 border border-slate-200 text-xs flex-wrap sm:flex-nowrap">
                <label className="flex items-center gap-1.5 shrink-0 text-slate-700 font-bold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isDeliveryEnabled && parsedDelivery > 0}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsDeliveryEnabled(checked);
                      if (!checked) {
                        setIsCustomDelivery(true);
                        setDeliveryCharge('0');
                      } else {
                        setIsCustomDelivery(false);
                        setDeliveryCharge(autoDelivery.deliveryCharge.toString());
                      }
                    }}
                    className="w-4 h-4 text-emerald-700 rounded focus:ring-emerald-600 cursor-pointer"
                  />
                  <span className="text-sm">🚚</span>
                  <span>কুরিয়ার চার্জ ({courierName}):</span>
                </label>

                {/* Live Parcel Weight Badge for courier booking */}
                <div className="flex items-center gap-1 px-2 py-0.5 bg-amber-50 border border-amber-200 rounded-md text-amber-900 font-bold text-xs shrink-0" title="কুরিয়ার বুকিং ওজন">
                  <span>⚖️ ওজন:</span>
                  <span className="font-mono font-black">{autoDelivery.totalWeightKg} কেজি</span>
                  {autoDelivery.isOverweight && (
                    <span className="text-[10px] text-red-600 font-normal">(১৫ কেজির বেশি!)</span>
                  )}
                </div>

                <div className="flex items-center gap-1 ml-auto shrink-0">
                  <div className="relative w-24">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={deliveryCharge}
                      onChange={e => {
                        const val = e.target.value;
                        setIsCustomDelivery(true);
                        setDeliveryCharge(val);
                        setIsDeliveryEnabled((parseFloat(toEnglishDigits(val)) || 0) > 0);
                      }}
                      className="w-full text-right font-bold text-xs px-2 py-1 bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary font-mono"
                      placeholder="0.00"
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-500">৳</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDeliveryEnabled(false);
                      setIsCustomDelivery(true);
                      setDeliveryCharge('0');
                    }}
                    title="ফ্রি ডেলিভারি / চার্জ বাদ দিন"
                    className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold hover:bg-emerald-200 transition-colors ml-1"
                  >
                    ফ্রি
                  </button>
                </div>
              </div>

              {/* Row 1: Discount, Due, Total */}
              <div className="flex items-center gap-3">
                {/* Discount */}
                <div className="flex-1 flex items-center bg-white rounded-lg shadow-sm border border-slate-200 p-1">
                  <div className="px-2 text-[10px] font-bold text-slate-500 uppercase whitespace-nowrap">ডিসকাউন্ট:</div>
                  <input type="text" inputMode="numeric" value={discountValue}
                    onChange={e => setDiscountValue(e.target.value)}
                    onFocus={e => (e.target as HTMLInputElement).select()}
                    placeholder="0"
                    className="flex-1 w-0 min-w-0 text-center px-1 bg-transparent text-sm font-bold focus:outline-none" lang="en" />
                  <div className="flex gap-1 ml-1">
                    <button type="button" onClick={() => setDiscountType('amount')} className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${discountType === 'amount' ? 'bg-slate-200 text-slate-700' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-600'}`}>৳</button>
                    <button type="button" onClick={() => setDiscountType('percentage')} className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${discountType === 'percentage' ? 'bg-slate-200 text-slate-700' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-600'}`}>%</button>
                  </div>
                </div>

                {/* Due */}
                <div 
                  onClick={() => {
                    if (due > 0) setDatePickerOpen(true);
                  }}
                  className={`relative flex-1 flex items-center justify-between bg-white rounded-lg shadow-sm border ${due > 0 ? 'border-red-200 cursor-pointer hover:bg-red-50' : 'border-slate-200'} p-1.5 px-3 transition-colors`}>
                  <span className="text-[10px] font-bold text-slate-500 uppercase">বকেয়া:</span>
                  <div className="text-right flex flex-col items-end">
                    <span className="text-red-500 font-black text-sm leading-none">{due > 0 ? `${toBanglaDigits(due.toFixed(2))} ৳` : '০.০০ ৳'}</span>
                    {due > 0 && promiseDate && <span className="text-[9px] font-bold text-red-400 mt-1 leading-none">{new Date(promiseDate).toLocaleDateString('bn-BD')}</span>}
                  </div>
                  {due > 0 && datePickerOpen && (
                    <BanglaDatePicker value={promiseDate} onChange={setPromiseDate} onClose={() => setDatePickerOpen(false)} />
                  )}
                </div>

                {/* Total */}
                <div className="flex-1 flex flex-col justify-center items-end px-2">
                  <div className="text-[10px] text-slate-500 font-medium leading-none mb-1">
                    সাবটোটাল: {subtotal.toFixed(2)} {discountAmount > 0 && <span className="text-red-500">(-{discountAmount.toFixed(2)})</span>} {parsedDelivery > 0 && <span className="text-slate-600">(+{parsedDelivery.toFixed(2)} 🚚)</span>}
                  </div>
                  <div className="flex items-baseline gap-1 leading-none flex-wrap justify-end">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">সর্বমোট:</span>
                    <span className="text-xl font-black text-slate-900">{total.toFixed(2)} ৳</span>
                  </div>
                </div>
              </div>

              {/* Row 2: Received Amount & Save Button */}
              <div className="flex gap-3">
                <div className="flex-1 bg-white rounded-xl shadow-sm border border-blue-200 flex items-center overflow-hidden h-[44px]">
                  <div className="pl-3 pr-2 text-[10px] font-bold text-blue-800 uppercase whitespace-nowrap bg-blue-50/50 h-full flex flex-col justify-center border-r border-blue-100">
                    <div>জমা প্রদান</div>
                    <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} className="bg-transparent font-black focus:outline-none cursor-pointer mt-0.5 text-blue-600">
                      <option value="Cash">Cash</option>
                      <option value="bKash">bKash</option>
                      <option value="Nagad">Nagad</option>
                      <option value="Bank">Bank</option>
                    </select>
                  </div>
                  <div className="relative flex-1 flex items-center h-full px-2">
                    <span className="text-lg font-black text-slate-300 ml-1">৳</span>
                    <input type="text" inputMode="numeric" value={paidAmount}
                      onChange={e => setPaidAmount(e.target.value)}
                      onFocus={e => (e.target as HTMLInputElement).select()}
                      className="w-full h-full px-2 bg-transparent text-xl font-black text-slate-800 focus:outline-none placeholder-slate-200" placeholder="0.00" lang="en" />
                  </div>
                  <button type="button" onClick={() => setPaidAmount(total.toFixed(2))} className="px-3 h-full bg-blue-100 text-blue-700 hover:bg-blue-200 text-[10px] font-bold transition-colors whitespace-nowrap">
                    সম্পূর্ণ বিল
                  </button>
                </div>
                
                <button type="submit" disabled={loading} className="w-1/3 h-[44px] bg-primary text-white rounded-xl hover:bg-primary/90 transition-colors font-bold text-sm shadow-md shadow-primary/20 disabled:opacity-60 flex items-center justify-center gap-2">
                  {loading ? 'সেভ হচ্ছে...' : 'বিক্রয় সম্পন্ন করুন'}
                </button>
              </div>

              {error && <p className="text-red-600 text-sm bg-red-50 p-2 rounded-lg text-center mt-[-4px]">{error}</p>}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
const generateInvoiceHTML = (sale: Sale, coverUrl: string, qrCodeUrl?: string, barcodeSVG?: string) => {
  const payment = sale.payments?.[0];
  const payer = payment?.payer || sale.customerName;
  const method = payment?.method || 'Cash';
  const subtotal = sale.items.reduce((sum, i) => sum + (i.quantity * i.unitPrice), 0);
  const deliveryCharge = Number(sale.deliveryCharge) || 0;
  const courierName = sale.courierName || "পাঠাও কুরিয়ার";
  const discount = Number(sale.discount) || Math.max(0, subtotal + deliveryCharge - sale.totalAmount);
  const calculatedWeight = sale.items.reduce((sum, i: any) => {
    const itemWeight = Number(i.product?.weight || (i as any).weight || 0.25);
    return sum + itemWeight * (Number(i.quantity) || 1);
  }, 0);
  const effectiveWeight = Number(sale.totalWeight) > 0 ? Number(sale.totalWeight) : Math.round(calculatedWeight * 10) / 10;
  const formattedWeight = `${effectiveWeight > 0 ? effectiveWeight : 1.0} কেজি`;

  let rawPromiseDate = sale.promiseDate;
  if (!rawPromiseDate && sale.notes) {
    const pMatch = String(sale.notes).match(/সম্ভাব্য\s*(?:পরিশোধ\s*)?তারিখ:\s*([^\],|]+)/i);
    if (pMatch) {
      rawPromiseDate = pMatch[1].trim();
    }
  }
  let formattedPromiseDate = "";
  if (rawPromiseDate) {
    try {
      const d = new Date(rawPromiseDate);
      if (!isNaN(d.getTime())) {
        formattedPromiseDate = d.toLocaleDateString("bn-BD", { year: "numeric", month: "long", day: "numeric" });
      } else {
        formattedPromiseDate = String(rawPromiseDate);
      }
    } catch {
      formattedPromiseDate = String(rawPromiseDate);
    }
  }
  
  return `
    <html>
      <head>
        <title>Invoice ${sale.invoiceId}</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.maateen.me/solaiman-lipi/font.css" rel="stylesheet">
        <link href="https://cdn.jsdelivr.net/gh/maateen/solaiman-lipi@master/font.css" rel="stylesheet">
        <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&family=Amiri:wght@400;700&display=swap" rel="stylesheet">
        <style>
          @page { size: A4; margin: 0; }
          * { box-sizing: border-box; font-family: 'SolaimanLipi', 'Solaiman Lipi', 'Hind Siliguri', 'Kalpurush', 'Segoe UI', Tahoma, sans-serif; }
          body { font-family: 'SolaimanLipi', 'Solaiman Lipi', 'Hind Siliguri', 'Kalpurush', 'Segoe UI', Tahoma, sans-serif; padding: 20px; max-width: 210mm; margin: 0 auto; color: #1e293b; background: #fff; line-height: 1.5; box-sizing: border-box; display: flex; flex-direction: column; min-height: 98vh; }
          .header { text-align: center; border-bottom: 2px solid #16a34a; padding-bottom: 20px; margin-bottom: 30px; position: relative; }
          .invoice-badge { position: absolute; bottom: -15px; left: 50%; transform: translateX(-50%); background: #16a34a; color: white; padding: 4px 20px; border-radius: 9999px; font-weight: 600; font-size: 14px; }
          .header h1 { font-size: 26px; color: #16a34a; margin: 0 0 8px 0; font-weight: 700; }
          .header p { margin: 0; color: #64748b; font-size: 14px; }
          .info-section { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; background: #f8fafc; padding: 16px; border-radius: 4px; border: 1px solid #e2e8f0; }
          .info-box p { margin: 0 0 4px 0; font-size: 13px; color: #0f172a; }
          .info-box p:last-child { margin-bottom: 0; }
          .info-box p strong { color: #64748b; display: inline-block; width: 90px; font-weight: 500; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 24px; border: 1px solid #16a34a; background: transparent; }
          th { background: #16a34a; color: white; font-weight: 600; font-size: 13px; letter-spacing: 0.5px; padding: 4px 12px; text-align: left; border: 1px solid #16a34a; }
          td { padding: 10px 12px; font-size: 13px; border: 1px solid #16a34a; color: #334155; background: transparent; }
          tr { background: transparent; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .totals-section { width: 380px; margin-top: auto; align-self: flex-end; margin-bottom: 20px; background: transparent; }
          .total-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; color: #475569; background: transparent; }
          .total-row.grand-total { font-size: 16px; font-weight: 700; color: #0f172a; border-top: 2px solid #16a34a; padding-top: 8px; margin-top: 4px; }
          .total-row.paid { color: #16a34a; font-weight: 600; }
          .total-row.due { color: #dc2626; font-weight: 600; }
          .qr-barcode-section { display: flex; justify-content: space-between; align-items: center; border-top: 2px dashed #cbd5e1; padding-top: 14px; margin-top: 15px; width: 100%; background: transparent; }
          /* Watermark */
          .watermark-container {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 320px;
            height: 320px;
            pointer-events: none;
            z-index: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            opacity: 0.25;
          }
          .watermark-logo {
            width: 100%;
            height: 100%;
            object-fit: contain;
            filter: grayscale(100%);
          }
          .invoice-content {
            position: relative;
            z-index: 1;
            display: flex;
            flex-direction: column;
            flex: 1;
          }
          @media print {
            * { color: #000000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            body { padding: 5px; max-width: none; background: #ffffff !important; color: #000000 !important; }
            .watermark-container {
              position: fixed !important;
              top: 50% !important;
              left: 50% !important;
              transform: translate(-50%, -50%) !important;
              width: 320px !important;
              height: 320px !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              opacity: 0.25 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              z-index: 0 !important;
            }
            .watermark-logo {
              width: 100% !important;
              height: 100% !important;
              object-fit: contain !important;
              filter: grayscale(100%) !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .invoice-content {
              position: relative !important;
              z-index: 1 !important;
            }
            .header { margin: -5px -5px 30px -5px; border-bottom: 2px solid #000000 !important; }
            .header h1, .header p, .header div { color: #000000 !important; }
            .info-section { border: 1.5px solid #000000 !important; padding: 12px; background: transparent !important; }
            .info-box p, .info-box p strong, .info-box span { color: #000000 !important; }
            .invoice-badge { background: #000000 !important; color: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; border: 1px solid #000000 !important; }
            table, th, td, tr, tbody { border: 1px solid #000000 !important; color: #000000 !important; background: transparent !important; }
            th { background: #000000 !important; color: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            td { background: transparent !important; color: #000000 !important; }
            .total-row { color: #000000 !important; background: transparent !important; }
            .total-row.grand-total { border-top: 2px solid #000000 !important; color: #000000 !important; }
            .total-row.paid, .total-row.due { color: #000000 !important; font-weight: 700 !important; }
            .qr-barcode-section { border-top: 1px dashed #000000 !important; background: transparent !important; }
            .qr-barcode-section p { color: #000000 !important; }
            div[style*="background: #f0fdf4"] { background: transparent !important; border: 1px solid #000000 !important; color: #000000 !important; }
            img { -webkit-filter: grayscale(100%) contrast(2000%); filter: grayscale(100%) contrast(2000%); }
          }
        </style>
      </head>
      <body>
        <div class="watermark-container">
          <img src="/images/logo.jpeg" alt="Watermark Logo" class="watermark-logo" />
        </div>
        <div class="invoice-content">
          <div class="header">
          <div style="font-family: 'Amiri', 'Traditional Arabic', serif !important; font-size: 14px; color: #000000; margin-bottom: 2px; text-align: center; font-weight: 700;">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
          <h1 style="color: #000000; margin: 2px 0 4px 0; font-size: 24px; font-weight: 900; letter-spacing: -0.3px;">নূরানী তা'লীমুল কুরআন বোর্ড খুলনা বাংলাদেশ</h1>
          <p style="color: #000000; font-size: 10.5px; margin: 1px 0 4px 0; font-weight: 500;">প্রধান কার্যালয়: মুহাম্মাদনগর বড় মাদরাসা, মাদরাসা সড়ক, জলমা - ৯২৬০, লবণচরা, খুলনা। 📳 হেল্পলাইন (বই বিভাগ): 01312-135862</p>
          <div class="invoice-badge" style="background: #000000; color: #ffffff;">ইনভয়েস</div>
        </div>
        
        <div class="info-section">
          <div class="info-box">
            <p><strong>ক্রেতা:</strong> ${sale.customerName}</p>
            <p><strong>প্রদানকারী:</strong> ${payer}</p>
            <p><strong>পেমেন্ট মাধ্যম:</strong> ${method}</p>
          </div>
          <div class="info-box" style="display: flex; align-items: center; gap: 15px;">
            <div>
              <p><strong>ইনভয়েস নং:</strong> <span style="font-family: monospace; font-weight: bold;">${sale.invoiceId}</span></p>
              <p><strong>তারিখ:</strong> ${new Date(sale.createdAt).toLocaleDateString('bn-BD')}</p>
              <p><strong>ডেলিভারি/কুরিয়ার:</strong> ${courierName}</p>
              <p><strong>মোট পার্সেল ওজন:</strong> <span style="font-weight: 800; color: #000;">${formattedWeight}</span></p>
              ${formattedPromiseDate ? `<p style="border-top: 1px dashed #000; margin-top: 2px; padding-top: 2px; color: #b91c1c;"><strong>সম্ভাব্য তারিখ:</strong> <span style="font-weight: 800; color: #b91c1c;">${formattedPromiseDate}</span></p>` : ''}
            </div>
            ${qrCodeUrl ? `<img src="${qrCodeUrl}" alt="QR" style="width: 60px; height: 60px; border: 1px solid #cbd5e1; padding: 2px; border-radius: 4px;" />` : ''}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="text-center" style="width: 45px;">ক্র.নং</th>
              <th>${isQuestionOrder(sale) ? 'প্রশ্ন ও বিষয়সমূহ' : 'পণ্যের নাম'}</th>
              <th class="text-center" style="width: 75px;">পরিমাণ</th>
              <th class="text-right" style="width: 95px;">একক মূল্য</th>
              <th class="text-right" style="width: 105px;">মোট মূল্য</th>
            </tr>
          </thead>
          <tbody>
            ${sale.items.map((i, idx) => `
              <tr>
                <td class="text-center" style="font-weight: bold; color: #475569;">${String(idx + 1).padStart(2, '0')}</td>
                <td style="font-weight: 500; color: #0f172a;">
                  ${i.product.name}
                  ${i.product.className ? `<span style="font-size: 11px; color: #64748b; font-weight: normal; margin-left: 4px;">(${i.product.className})</span>` : ''}
                </td>
                <td class="text-center">${i.quantity}</td>
                <td class="text-right">${i.unitPrice} ৳</td>
                <td class="text-right" style="font-weight: 600; color: #0f172a;">${(i.quantity * i.unitPrice).toFixed(2)} ৳</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="totals-section">
          <div class="total-row">
            <span>পণ্যের মূল্য (সাবটোটাল):</span>
            <span>${subtotal.toFixed(2)} ৳</span>
          </div>
          <div class="total-row" style="font-weight: 700;">
            <span>মোট পার্সেল ওজন:</span>
            <span style="font-weight: 800;">${formattedWeight}</span>
          </div>
          <div class="total-row">
            <span>কুরিয়ার চার্জ (${courierName}):</span>
            <span>${deliveryCharge > 0 ? `${deliveryCharge.toFixed(2)} ৳` : '০.০০ ৳ (ফ্রি ডেলিভারি)'}</span>
          </div>
          ${discount > 0 ? (() => {
            const pctMatch = String(sale.notes || '').match(/কমিশন:[^)]*\(([0-9.]+)%\)/i);
            const rawPct = pctMatch && !isNaN(Number(pctMatch[1]))
              ? Number(pctMatch[1])
              : (subtotal > 0 ? Math.round((discount / subtotal) * 10000) / 100 : 0);
            const pctLabel = rawPct > 0 ? (Number.isInteger(rawPct) ? `${rawPct}%` : `${rawPct.toFixed(2)}%`) : '';
            return `
          <div class="total-row" style="font-weight: 700; color: #047857;">
            <span>কমিশন${pctLabel ? ` (${pctLabel})` : ''}:</span>
            <span>(-) ${discount.toFixed(2)} ৳</span>
          </div>
          `;
          })() : ''}
          <div class="total-row" style="font-weight: bold; border-top: 1px solid #cbd5e1; padding-top: 4px;">
            <span>বর্তমান বিল:</span>
            <span>${sale.totalAmount.toFixed(2)} ৳</span>
          </div>
          ${sale.currentDueList && sale.currentDueList.length > 0 
            ? sale.currentDueList.map((dueObj: any) => `
            <div class="total-row" style="font-size: 13px; color: #475569;">
              <span>অন্যান্য বকেয়া (${dueObj.invoiceId} - ${new Date(dueObj.date).toLocaleDateString('bn-BD')}):</span>
              <span>${dueObj.due.toFixed(2)} ৳</span>
            </div>
            `).join('')
            : (sale.currentTotalDue ? `
            <div class="total-row">
              <span>অন্যান্য বকেয়া:</span>
              <span>${sale.currentTotalDue.toFixed(2)} ৳</span>
            </div>
            ` : '')
          }
          <div class="total-row grand-total">
            <span>সর্বমোট প্রদেয় (আজ পর্যন্ত):</span>
            <span>${(sale.totalAmount + (sale.currentTotalDue || 0)).toFixed(2)} ৳</span>
          </div>
          <div class="total-row paid">
            <span>এই বিলের জন্য পরিশোধিত:</span>
            <span>${sale.paidAmount.toFixed(2)} ৳</span>
          </div>
          <div class="total-row due" style="font-weight: bold; color: #dc2626;">
            <span>সর্বমোট বকেয়া:</span>
            <span>${(sale.totalAmount + (sale.currentTotalDue || 0) - sale.paidAmount).toFixed(2)} ৳</span>
          </div>
        </div>

        <div style="margin-top: 12px; padding: 8px 10px; background: #fffbeb; border-radius: 6px; border: 1px solid #fde68a; font-size: 11px; color: #92400e; text-align: left;">
          <strong>📌 শর্তাবলী:</strong> ${isQuestionOrder(sale) ? 'প্রশ্নপত্র রিসিভ করার সময় প্যাকেট ও সিল ঠিক আছে কিনা তা সতর্কতার সাথে যাচাই করুন।' : 'ত্রুটিযুক্ত বই ৩০ দিনের মধ্যে মূল মেমোসহ পরিবর্তনযোগ্য, ফেরতযোগ্য নয়।'}
        </div>

        <div style="margin-top: 6px; padding: 10px; background: #f0fdf4; border-radius: 6px; border: 1px solid #bbf7d0; font-size: 11px; color: #166534; text-align: left;">
          <strong>🚚 কুরিয়ার বিল:</strong> মাদরাসার জন্য আলাদা কোনো কুরিয়ার নীতিমালা প্রযোজ্য নয় (কুরিয়ার নীতিমালা শুধুমাত্র কেন্দ্রের জন্য)। মাদরাসা কর্তৃপক্ষ কুরিয়ার বিল পরিশোধ করে নিবেন অথবা পার্সেল হাতে পেয়ে কুরিয়ার বাহককে পরিশোধ করবেন।
        </div>

        <div style="display: flex; justify-content: space-between; margin-top: 46px; margin-bottom: 8px; padding-top: 4px; page-break-inside: avoid;">
          <div style="text-align: center; width: 30%; border-top: 1px dashed #334155; padding-top: 4px; font-size: 10px; font-weight: bold;">গ্রাহক / মুহতামিমের স্বাক্ষর</div>
          <div style="text-align: center; width: 30%; border-top: 1px dashed #334155; padding-top: 4px; font-size: 10px; font-weight: bold;">আদায়কারী / বুকিংকারীর স্বাক্ষর</div>
          <div style="text-align: center; width: 30%; border-top: 1px dashed #334155; padding-top: 4px; font-size: 10px; font-weight: bold;">হিসাব ও পরীক্ষা শাখা</div>
        </div>

        <div class="qr-barcode-section" style="justify-content: flex-start; gap: 10px;">
          <div style="text-align: left; display: flex; align-items: center; gap: 8px;">
            ${qrCodeUrl ? `<img src="${qrCodeUrl}" alt="QR" style="width: 56px; height: 56px; display: block;" />` : ''}
            <div>
              <p style="margin: 0 0 2px; font-size: 10px; font-weight: bold; color: #475569;">অনলাইনে যাচাই করুন (QR কোড)</p>
              <p style="margin: 0; font-size: 10px; font-family: monospace; font-weight: bold; color: #0f172a;">${sale.invoiceId || ''}</p>
            </div>
          </div>
        </div>
        </div>
      </body>
    </html>
  `;
};

const generateLedgerHTML = (ent: {
  name: string;
  institute: string;
  phone?: string;
  ilhak?: string;
  address?: string;
  firstDate?: string | null;
  lastDate?: string | null;
  sales: Sale[];
  totalAmount: number;
  paidAmount: number;
  totalDue: number;
  logoUrl?: string;
}) => {
  // Sort sales chronologically ascending for ledger balance
  const sortedSales = [...ent.sales].sort((a, b) => 
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const firstDateStr = sortedSales.length > 0 ? sortedSales[0].createdAt : ent.firstDate;
  const lastDateStr = sortedSales.length > 0 ? sortedSales[sortedSales.length - 1].createdAt : ent.lastDate;

  const firstDateFormatted = firstDateStr 
    ? new Date(firstDateStr).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
  const lastDateFormatted = lastDateStr 
    ? new Date(lastDateStr).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
  const dateRangeStr = firstDateFormatted && lastDateFormatted 
    ? (firstDateFormatted === lastDateFormatted ? firstDateFormatted : `${firstDateFormatted} হতে ${lastDateFormatted}`)
    : 'সকল লেনদেন';

  let runningDue = 0;
  const rows = sortedSales.map((s, idx) => {
    const sDue = Math.max(0, s.totalAmount - s.paidAmount);
    runningDue += sDue;
    const itemsCount = s.items.reduce((sum, it) => sum + it.quantity, 0);

    return `
      <tr>
        <td style="text-align: center; font-weight: bold; color: #475569;">${String(idx + 1).padStart(2, '0')}</td>
        <td style="font-family: monospace; font-weight: bold; color: #15803d;">${s.invoiceId}</td>
        <td style="text-align: center; font-weight: 600; color: #0f172a; white-space: nowrap;">
          ${new Date(s.createdAt).toLocaleDateString('bn-BD')}
        </td>
        <td style="text-align: center; font-weight: 600; color: #334155;">
          ${itemsCount} টি
        </td>
        <td style="text-align: right; font-weight: 600; color: #0f172a;">${s.totalAmount.toFixed(2)} ৳</td>
        <td style="text-align: right; color: #16a34a; font-weight: 600;">${s.paidAmount.toFixed(2)} ৳</td>
        <td style="text-align: right; color: ${sDue > 0 ? '#dc2626' : '#16a34a'}; font-weight: bold;">
          ${sDue > 0 ? `${sDue.toFixed(2)} ৳` : '০.০০ ৳'}
        </td>
        <td style="text-align: center; vertical-align: middle;">
          ${s.paidAmount >= s.totalAmount 
            ? '<span class="status-badge paid">পরিশোধিত</span>' 
            : s.paidAmount > 0 
            ? '<span class="status-badge partial">আংশিক</span>' 
            : '<span class="status-badge due">বকেয়া</span>'}
        </td>
      </tr>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html lang="bn">
      <head>
        <meta charset="utf-8" />
        <title>লেজার বিবরণী - ${ent.institute || ent.name}</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.maateen.me/solaiman-lipi/font.css" rel="stylesheet">
        <link href="https://cdn.jsdelivr.net/gh/maateen/solaiman-lipi@master/font.css" rel="stylesheet">
        <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&family=Amiri:wght@400;700&display=swap" rel="stylesheet">
        <style>
          @page { size: A4 portrait; margin: 8mm 10mm; }
          * { box-sizing: border-box; font-family: 'SolaimanLipi', 'Solaiman Lipi', 'Hind Siliguri', 'Kalpurush', 'Segoe UI', Tahoma, sans-serif; }
          body { 
            font-family: 'SolaimanLipi', 'Solaiman Lipi', 'Hind Siliguri', 'Kalpurush', 'Segoe UI', Tahoma, sans-serif; 
            padding: 0; 
            max-width: 210mm; 
            margin: 0 auto; 
            color: #0f172a; 
            background: #fff; 
            line-height: 1.4; 
            font-size: 11.5px; 
            display: flex;
            flex-direction: column;
            min-height: 98vh;
            box-sizing: border-box;
          }
          
          /* Standard Invoice Header (No Image) */
          .header { 
            text-align: center; 
            border-bottom: 2px solid #000000; 
            padding-bottom: 10px; 
            margin-bottom: 14px; 
            position: relative; 
          }
          .bismillah { 
            font-family: 'Amiri', 'Traditional Arabic', serif !important; 
            font-size: 14px; 
            color: #000000; 
            margin-bottom: 2px; 
            letter-spacing: 1px;
            font-weight: 700;
          }
          .board-title { 
            font-size: 24px; 
            color: #000000; 
            margin: 2px 0 4px 0; 
            font-weight: 900; 
            letter-spacing: -0.3px;
            line-height: 1.25;
          }
          .board-address { 
            color: #000000; 
            font-size: 10.5px; 
            margin: 0 0 10px 0; 
            font-weight: 500;
          }
          .ledger-badge { 
            position: absolute; 
            bottom: -11px; 
            left: 50%; 
            transform: translateX(-50%); 
            background: #000000; 
            color: #ffffff; 
            padding: 2.5px 20px; 
            border-radius: 9999px; 
            font-weight: 700; 
            font-size: 11.5px; 
            letter-spacing: 0.3px;
            box-shadow: 0 1px 2px rgba(0,0,0,0.1);
          }
          
          /* Customer & Institute Separate Two Boxes */
          .customer-boxes { 
            display: flex; 
            justify-content: space-between; 
            gap: 14px; 
            margin-top: 14px;
            margin-bottom: 12px; 
          }
          .info-box-card {
            flex: 1;
            background: transparent; 
            padding: 8px 12px; 
            border-radius: 6px; 
            border: 1px solid #cbd5e1; 
            display: flex;
            flex-direction: column;
            gap: 3px;
          }
          .info-box-card .box-title {
            font-size: 11px;
            font-weight: 800;
            color: #000000;
            border-bottom: 1px dashed #cbd5e1;
            padding-bottom: 3px;
            margin-bottom: 3px;
            background: transparent;
          }
          .info-box-card .row-item {
            font-size: 11px;
            color: #000000;
            display: flex;
            align-items: baseline;
            gap: 6px;
            background: transparent;
          }
          .info-box-card .label {
            color: #000000;
            font-size: 10px;
            font-weight: 600;
            white-space: nowrap;
          }
          .info-box-card .value {
            color: #000000;
          }
          .info-box-card .inst-name {
            font-weight: 800;
            font-size: 11.5px;
            color: #000000;
          }

          /* Table Layout */
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin-bottom: 10px; 
            border: 1px solid #16a34a; 
            font-size: 11px; 
            background: transparent;
          }
          th { 
            background: #16a34a; 
            color: white; 
            font-weight: 700; 
            font-size: 11px; 
            padding: 5px 8px; 
            text-align: left; 
            border: 1px solid #16a34a; 
          }
          td { 
            padding: 4.5px 8px; 
            border: 1px solid #e2e8f0; 
            color: #334155; 
            background: transparent;
          }
          tr { background: transparent; }
          tr:nth-child(even) { background-color: transparent; }
          
          .status-badge {
            display: inline-block;
            padding: 1px 6px;
            border-radius: 9999px;
            font-size: 9.5px;
            font-weight: bold;
            background: transparent;
          }
          .status-badge.paid { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
          .status-badge.partial { background: #dbeafe; color: #1e40af; border: 1px solid #bfdbfe; }
          .status-badge.due { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }

          .table-footer-row td {
            font-weight: bold;
            background: transparent;
            border-top: 2px solid #16a34a;
            color: #0f172a;
            font-size: 11px;
          }
          
          /* Footer Signatures */
          .footer-section { 
            display: flex; 
            justify-content: space-between; 
            align-items: flex-end; 
            margin-top: auto; 
            padding-top: 15px; 
            padding-bottom: 2px;
            page-break-inside: avoid;
            background: transparent;
          }
          .sig-box { 
            text-align: center; 
            width: 140px; 
            border-top: 1px dashed #64748b; 
            padding-top: 4px; 
            font-size: 10px; 
            color: #475569; 
            font-weight: 600; 
            background: transparent;
          }
          
          /* Center Watermark Logo */
          .watermark-container {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 320px;
            height: 320px;
            pointer-events: none;
            z-index: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            opacity: 0.25;
          }
          .watermark-logo {
            width: 100%;
            height: 100%;
            object-fit: contain;
            filter: grayscale(100%);
          }
          .content-layer {
            position: relative;
            z-index: 1;
            display: flex;
            flex-direction: column;
            flex: 1;
          }
          
          @media print {
            * { color: #000000 !important; font-family: 'SolaimanLipi', 'Solaiman Lipi', 'Hind Siliguri', 'Kalpurush', 'Segoe UI', Tahoma, sans-serif !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .bismillah { font-family: 'Amiri', 'Traditional Arabic', serif !important; }
            body { 
              padding: 0; 
              max-width: none; 
              background: #ffffff !important; 
              color: #000000 !important; 
              display: flex !important;
              flex-direction: column !important;
              min-height: 275mm !important;
              height: 100% !important;
              box-sizing: border-box !important;
              font-family: 'SolaimanLipi', 'Solaiman Lipi', 'Hind Siliguri', 'Kalpurush', 'Segoe UI', Tahoma, sans-serif !important;
            }
            .watermark-container {
              position: fixed !important;
              top: 50% !important;
              left: 50% !important;
              transform: translate(-50%, -50%) !important;
              width: 320px !important;
              height: 320px !important;
              display: flex !important;
              align-items: center !important;
              justify-content: center !important;
              opacity: 0.25 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              z-index: 0 !important;
            }
            .watermark-logo {
              width: 100% !important;
              height: 100% !important;
              object-fit: contain !important;
              filter: grayscale(100%) !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .content-layer {
              position: relative !important;
              z-index: 1 !important;
            }
            .header { border-bottom: 2px solid #000000 !important; }
            .board-title { font-size: 24px !important; font-weight: 900 !important; color: #000000 !important; }
            .bismillah, .board-address { color: #000000 !important; }
            .ledger-badge { background: #000000 !important; color: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; border: 1px solid #000000 !important; }
            th { background: #000000 !important; color: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; border: 1px solid #000000 !important; }
            table, td, tr, tbody, tfoot { border: 1px solid #000000 !important; color: #000000 !important; background: transparent !important; }
            td { background: transparent !important; color: #000000 !important; }
            tr:nth-child(even) { background-color: transparent !important; }
            .status-badge { border: 1px solid #000000 !important; background: transparent !important; color: #000000 !important; font-weight: bold !important; }
            .table-footer-row td { background: transparent !important; border-top: 2px solid #000000 !important; color: #000000 !important; }
            .customer-boxes { gap: 12px !important; margin-top: 10px !important; margin-bottom: 10px !important; }
            .info-box-card { border: 1.5px solid #000000 !important; background: transparent !important; }
            .info-box-card .box-title { border-bottom: 1px dashed #000000 !important; color: #000000 !important; background: transparent !important; }
            .info-box-card .row-item, .info-box-card .label, .info-box-card .value, .info-box-card .inst-name, .info-box-card span, .info-box-card div { color: #000000 !important; background: transparent !important; }
            .summary-table, .summary-table tbody, .summary-table tr, .summary-table td { border: 1.5px solid #000000 !important; background: transparent !important; }
            .summary-table td { background: transparent !important; color: #000000 !important; border: 1px solid #000000 !important; }
            .footer-section { margin-top: auto !important; page-break-inside: avoid !important; background: transparent !important; }
            .footer-section .sig-box { border-top: 1px dashed #000000 !important; color: #000000 !important; background: transparent !important; }
            .footer-section div { color: #000000 !important; }
          }
        </style>
      </head>
      <body>
        <!-- Center Watermark Logo with 20% opacity -->
        <div class="watermark-container">
          <img src="${ent.logoUrl || '/images/logo.jpeg'}" alt="Watermark Logo" class="watermark-logo" />
        </div>

        <div class="content-layer">
          <div class="header">
            <div class="bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
            <div class="board-title">নূরানী তা'লীমুল কুরআন বোর্ড খুলনা বাংলাদেশ</div>
            <div class="board-address">প্রধান কার্যালয়: মুহাম্মাদনগর বড় মাদরাসা, মাদরাসা সড়ক, জলমা - ৯২৬০, লবণচরা, খুলনা। 📳 ০১৭১৪-৯০ ৮৩ ৮১</div>
            <div class="ledger-badge">গ্রাহক লেজার বিবরণী</div>
          </div>

          <div class="customer-boxes">
            <!-- Left Box: Institute Details -->
            <div class="info-box-card">
              <div class="box-title">প্রতিষ্ঠান / মাদরাসার তথ্য</div>
              <div class="row-item">
                <span class="label">প্রতিষ্ঠান:</span>
                <span class="value inst-name">${ent.institute || 'ব্যক্তিগত / খুচরা গ্রাহক'}</span>
              </div>
              ${ent.ilhak ? `
              <div class="row-item">
                <span class="label">ইলহাক নং:</span>
                <span class="value" style="font-family: monospace; font-weight: bold;">${ent.ilhak}</span>
              </div>` : ''}
              ${ent.address ? `
              <div class="row-item">
                <span class="label">ঠিকানা:</span>
                <span class="value" style="font-weight: 500;">${ent.address}</span>
              </div>` : ''}
              <div class="row-item">
                <span class="label">লেনদেনের সময়কাল:</span>
                <span class="value" style="font-weight: 500;">${dateRangeStr}</span>
              </div>
            </div>

            <!-- Right Box: Customer & Statement Metadata -->
            <div class="info-box-card">
              <div class="box-title">গ্রাহক ও হিসাবের বিবরণ</div>
              <div class="row-item">
                <span class="label">মুহতামিম / স্বত্বাধিকারী:</span>
                <span class="value" style="font-weight: 700;">${ent.name}</span>
              </div>
              ${ent.phone ? `
              <div class="row-item">
                <span class="label">মোবাইল নম্বর:</span>
                <span class="value" style="font-family: monospace; font-weight: 700;">${ent.phone}</span>
              </div>` : ''}
              <div class="row-item">
                <span class="label">মোট ভাউচার / অর্ডার:</span>
                <span class="value" style="font-weight: 700;">${ent.sales.length} টি</span>
              </div>
              <div class="row-item">
                <span class="label">স্টেটমেন্ট তৈরির তারিখ:</span>
                <span class="value" style="font-weight: 500;">${new Date().toLocaleDateString('bn-BD')}</span>
              </div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="text-align: center; width: 35px;">ক্রমিক</th>
                <th style="width: 110px;">ইনভয়েস নং</th>
                <th style="text-align: center; width: 90px;">তারিখ</th>
                <th style="text-align: center; width: 70px;">আইটেম</th>
                <th style="text-align: right; width: 90px;">মোট বিল</th>
                <th style="text-align: right; width: 90px;">পরিশোধ</th>
                <th style="text-align: right; width: 90px;">বকেয়া</th>
                <th style="text-align: center; width: 90px;">অবস্থা</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
            <tfoot>
              <tr class="table-footer-row">
                <td colspan="4" style="text-align: right; padding-right: 10px;">সর্বমোট হিসাব:</td>
                <td style="text-align: right;">${ent.totalAmount.toFixed(2)} ৳</td>
                <td style="text-align: right; color: #16a34a;">${ent.paidAmount.toFixed(2)} ৳</td>
                <td style="text-align: right; color: ${ent.totalDue > 0 ? '#dc2626' : '#16a34a'};">${ent.totalDue.toFixed(2)} ৳</td>
                <td style="text-align: center;">${ent.totalDue === 0 ? 'পরিশোধিত' : 'বকেয়া'}</td>
              </tr>
            </tfoot>
          </table>

          <!-- Below Table: Clean Simple Summary Table -->
          <div style="display: flex; justify-content: flex-end; margin-top: 6px; margin-bottom: 20px;">
            <table class="summary-table" style="width: 320px; border-collapse: collapse; border: 1.5px solid #16a34a; font-size: 11.5px; margin-bottom: 0;">
              <tbody>
                <tr>
                  <td style="padding: 5px 12px; font-weight: 600; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0;">মোট বিল / ক্রয়:</td>
                  <td style="padding: 5px 12px; font-weight: bold; text-align: right; border: 1px solid #e2e8f0; color: #0f172a;">${ent.totalAmount.toFixed(2)} ৳</td>
                </tr>
                <tr>
                  <td style="padding: 5px 12px; font-weight: 600; color: #166534; background: #f0fdf4; border: 1px solid #e2e8f0;">মোট জমা / পরিশোধ:</td>
                  <td style="padding: 5px 12px; font-weight: bold; text-align: right; border: 1px solid #e2e8f0; color: #16a34a;">${ent.paidAmount.toFixed(2)} ৳</td>
                </tr>
                <tr style="background: ${ent.totalDue > 0 ? '#fef2f2' : '#f0fdf4'};">
                  <td style="padding: 6px 12px; font-weight: bold; color: ${ent.totalDue > 0 ? '#b91c1c' : '#166534'}; border-top: 1.5px solid #16a34a;">সর্বমোট বকেয়া:</td>
                  <td style="padding: 6px 12px; font-weight: 900; font-size: 12.5px; text-align: right; color: ${ent.totalDue > 0 ? '#dc2626' : '#16a34a'}; border-top: 1.5px solid #16a34a;">${ent.totalDue.toFixed(2)} ৳</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="footer-section">
            <div class="sig-box">হিসাব রক্ষকের স্বাক্ষর</div>
            <div style="font-size: 9.5px; color: #64748b; text-align: center;">
              কম্পিউটার জেনারেটেড গ্রাহক লেজার বিবরণী | নূরানী তা'লীমুল কুরআন board খুলনা
            </div>
            <div class="sig-box">অনুমোদনকারীর স্বাক্ষর</div>
          </div>
        </div>
      </body>
    </html>
  `;
};

const printEntityLedger = async (ent: any) => {
  let logoUrl = '/images/logo.jpeg';
  try {
    const res = await fetch('/api/settings');
    const settings = await res.json();
    if (settings.logoUrl) logoUrl = settings.logoUrl;
  } catch (e) {}

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(generateLedgerHTML({ ...ent, logoUrl }));
    doc.close();
    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 2000);
      }, 500);
    };
  }
};

function ActionDropdown({ sale, onUpdate }: { sale: Sale; onUpdate: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const markPaid = async () => {
    await fetch(`/api/store/sales/${sale.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Paid', paidAmount: sale.totalAmount }),
    });
    onUpdate(); setOpen(false);
  };

  const deleteSale = async () => {
    if (!confirm('এই বিক্রয়টি মুছে দিতে চান?')) return;
    await fetch(`/api/store/sales/${sale.id}`, { method: 'DELETE' });
    onUpdate(); setOpen(false);
  };

  const printInvoice = async () => {
    let coverUrl = '';
    try {
      const res = await fetch('/api/settings');
      const settings = await res.json();
      coverUrl = settings.coverUrl || '';
    } catch (e) {}

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    // Fetch the real-time order data to get current due list
    let printSale = sale;
    try {
      const orderRes = await fetch(`/api/store/orders/${sale.invoiceId}`);
      if (orderRes.ok) {
        printSale = await orderRes.json();
      }
    } catch(e) {}

    // Generate QR code and barcode
    const trackingUrl = typeof window !== 'undefined' 
      ? `${window.location.origin}/track?code=${printSale.invoiceId}` 
      : printSale.invoiceId;
    const qrCodeUrl = await generateQRCodeDataUrl(trackingUrl);
    const barcodeSVG = generateBarcodeSVG(printSale.invoiceId);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(generateInvoiceHTML(printSale, coverUrl, qrCodeUrl, barcodeSVG));
      doc.close();
      iframe.onload = () => {
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => document.body.removeChild(iframe), 2000);
        }, 500);
      };
    }
    setOpen(false);
  };

  const shareInvoice = () => {
    const text = `ইনভয়েস: ${sale.invoiceId}\nক্রেতা: ${sale.customerName}\nমোট: ${sale.totalAmount} ৳\nস্ট্যাটাস: ${sale.status}`;
    if (navigator.share) { navigator.share({ title: `Invoice ${sale.invoiceId}`, text }); }
    else { navigator.clipboard.writeText(text); alert('ইনভয়েস তথ্য কপি হয়েছে!'); }
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg transition-colors">
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-48 bg-white shadow-xl rounded-xl border border-slate-100 z-50 overflow-hidden">
          <button onClick={printInvoice} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
            <FileText className="w-4 h-4 text-blue-500" /> প্রিন্ট ইনভয়েস
          </button>
          <button onClick={shareInvoice} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
            <Share2 className="w-4 h-4 text-green-500" /> শেয়ার করুন
          </button>
          <button onClick={() => alert('এডিট অপশনটি শীঘ্রই আসছে!')} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
            <Edit className="w-4 h-4 text-amber-500" /> এডিট করুন
          </button>
          {sale.status !== 'Paid' && (
            <button onClick={markPaid} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
              <CheckCircle className="w-4 h-4 text-emerald-500" /> পরিশোধিত
            </button>
          )}
          <div className="border-t border-slate-100" />
          <button onClick={deleteSale} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors">
            <Trash2 className="w-4 h-4" /> মুছে দিন
          </button>
        </div>
      )}
    </div>
  );
}

function SaleDetailsModal({ sale, allSales = [], onClose }: { sale: Sale; allSales?: Sale[]; onClose: () => void }) {
  const payment = sale.payments?.[0];
  const payer = payment?.payer || sale.customerName;
  const method = payment?.method || 'Cash';

  const [otherDueList, setOtherDueList] = useState<any[]>(() => {
    const custName = (sale.customerName || '').trim().toLowerCase();
    const instId = (sale.instituteId || '').trim().toLowerCase();
    const phone = (sale.customerPhone || '').trim();

    return allSales
      .filter(s => {
        if (s.id === sale.id || s.invoiceId === sale.invoiceId) return false;
        if (s.status === 'Rejected' || s.status === 'Cancelled') return false;
        const sCust = (s.customerName || '').trim().toLowerCase();
        const sInst = (s.instituteId || '').trim().toLowerCase();
        const sPhone = (s.customerPhone || '').trim();

        if (phone && sPhone && phone === sPhone) return true;
        if (instId && sInst && instId === sInst) return true;
        if (custName && sCust && custName === sCust) return true;
        return false;
      })
      .map(s => {
        const due = Math.max(0, s.totalAmount - s.paidAmount);
        return {
          invoiceId: s.invoiceId,
          date: s.createdAt,
          due,
          totalAmount: s.totalAmount,
          paidAmount: s.paidAmount,
        };
      })
      .filter(d => d.due > 0);
  });

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = 'unset'; };
  }, []);

  // Real-time sync with database endpoint for other dues
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const res = await fetch(`/api/store/orders/${sale.invoiceId}`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && Array.isArray(data.currentDueList)) {
            setOtherDueList(data.currentDueList);
          }
        }
      } catch (e) {}
    })();
    return () => { isMounted = false; };
  }, [sale.invoiceId]);

  const currentVoucherDue = Math.max(0, sale.totalAmount - sale.paidAmount);
  const otherTotalDue = otherDueList.reduce((sum, item) => sum + (Number(item.due) || 0), 0);
  const grandTotalDue = currentVoucherDue + otherTotalDue;

  const printInvoice = async () => {
    let coverUrl = '';
    try {
      const res = await fetch('/api/settings');
      const settings = await res.json();
      coverUrl = settings.coverUrl || '';
    } catch (e) {}

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const trackingUrl = typeof window !== 'undefined' 
      ? `${window.location.origin}/track?code=${sale.invoiceId}` 
      : sale.invoiceId;
    const qrCodeUrl = await generateQRCodeDataUrl(trackingUrl);
    const barcodeSVG = generateBarcodeSVG(sale.invoiceId);

    const printSaleData = {
      ...sale,
      currentDueList: otherDueList,
      currentTotalDue: otherTotalDue,
    };

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(generateInvoiceHTML(printSaleData, coverUrl, qrCodeUrl, barcodeSVG));
      doc.close();
      iframe.onload = () => {
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => document.body.removeChild(iframe), 2000);
        }, 500);
      };
    }
  };

  const saleEffectiveWeight = Number(sale.totalWeight) > 0
    ? Number(sale.totalWeight)
    : Math.round(sale.items.reduce((s, i: any) => s + (Number(i.product?.weight || 0.25) * i.quantity), 0) * 10) / 10;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <h3 className="font-bold text-slate-800 text-lg">ইনভয়েস বিস্তারিত</h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">
          <div className="flex justify-between items-start mb-6">
            <div>
              <p className="text-sm text-slate-500 mb-1">ইনভয়েস আইডি</p>
              <p className="font-bold text-primary text-lg">{sale.invoiceId}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-slate-500 mb-1">তারিখ</p>
              <p className="font-medium text-slate-800">{new Date(sale.createdAt).toLocaleDateString('bn-BD')}</p>
            </div>
          </div>
          
          <div className="bg-slate-50 rounded-xl p-4 mb-6 border border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <p className="text-sm text-slate-500 mb-1">ক্রেতার নাম</p>
              <p className="font-bold text-slate-800">{sale.customerName}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500 mb-1">প্রদানকারী (Paid By)</p>
              <p className="font-medium text-slate-800">{payer}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500 mb-1">পেমেন্ট মাধ্যম</p>
              <p className="font-medium text-slate-800">{method}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500 mb-1">পার্সেল ওজন</p>
              <p className="font-bold text-blue-700 font-mono text-sm">{saleEffectiveWeight > 0 ? saleEffectiveWeight : 1.0} কেজি</p>
            </div>
          </div>

          <h4 className="font-bold text-slate-800 mb-3">পণ্যসমূহ ({sale.items.length})</h4>
          <div className="border border-slate-200 rounded-xl overflow-hidden mb-6 bg-white">
            {/* Desktop Table */}
            <div className="hidden sm:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-3 font-medium text-center w-12">ক্র.নং</th>
                    <th className="px-4 py-3 font-medium">পণ্য</th>
                    <th className="px-4 py-3 font-medium text-center">পরিমাণ</th>
                    <th className="px-4 py-3 font-medium text-right">দাম</th>
                    <th className="px-4 py-3 font-medium text-right">মোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sale.items.map((item, idx) => (
                    <tr key={item.id} className="bg-white">
                      <td className="px-3 py-3 text-center font-bold text-slate-500 text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{item.product.name}</td>
                      <td className="px-4 py-3 text-center text-slate-600">{item.quantity}</td>
                      <td className="px-4 py-3 text-right text-slate-600">{item.unitPrice} ৳</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-800">{(item.quantity * item.unitPrice).toFixed(2)} ৳</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {/* Mobile Cards */}
            <div className="sm:hidden flex flex-col divide-y divide-slate-100">
              {sale.items.map(item => (
                <div key={item.id} className="p-3 bg-white flex flex-col gap-1.5">
                  <p className="font-medium text-slate-800 leading-tight">{item.product.name}</p>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-500">{item.quantity} <span className="text-xs">x</span> {item.unitPrice} ৳</span>
                    <span className="font-bold text-slate-800">{(item.quantity * item.unitPrice).toFixed(2)} ৳</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Totals Breakdown */}
          {(() => {
            const itemsSubtotal = sale.items.reduce((s, i) => s + (i.quantity * i.unitPrice), 0);
            const deliveryCharge = Number(sale.deliveryCharge) || 0;
            return (
              <div className="space-y-1.5 text-right border-t border-slate-100 pt-4 text-xs sm:text-sm">
                <div className="flex justify-end gap-4 text-slate-600">
                  <span>পণ্যের মূল্য (সাবটোটাল):</span>
                  <span className="font-bold text-slate-800 w-32">{itemsSubtotal.toFixed(2)} ৳</span>
                </div>
                <div className="flex justify-end gap-4 text-slate-600">
                  <span>মোট পার্সেল ওজন:</span>
                  <span className="font-bold text-blue-800 w-32">{saleEffectiveWeight > 0 ? saleEffectiveWeight : 1.0} কেজি</span>
                </div>
                <div className="flex justify-end gap-4 text-slate-600">
                  <span>কুরিয়ার ({sale.courierName || 'পাঠাও কুরিয়ার'}):</span>
                  <span className="font-bold text-slate-800 w-32">
                    {deliveryCharge > 0 ? `${deliveryCharge.toFixed(2)} ৳` : '০.০০ ৳ (ফ্রি)'}
                  </span>
                </div>
                {sale.discount ? (
                  <div className="flex justify-end gap-4 text-emerald-600">
                    <span>ছাড়:</span>
                    <span className="font-bold w-32">-{sale.discount.toFixed(2)} ৳</span>
                  </div>
                ) : null}
                <div className="flex justify-end gap-4 text-slate-800 font-bold border-t border-slate-200 pt-1.5">
                  <span>সর্বমোট বিল:</span>
                  <span className="text-primary font-black text-base w-32">{sale.totalAmount.toFixed(2)} ৳</span>
                </div>
                <div className="flex justify-end gap-4 text-emerald-600 font-bold">
                  <span>পরিশোধিত:</span>
                  <span className="w-32">{sale.paidAmount.toFixed(2)} ৳</span>
                </div>
                <div className="flex justify-end gap-4 text-red-600 font-bold">
                  <span>এই ভাউচারের বাকি:</span>
                  <span className="w-32">{currentVoucherDue.toFixed(2)} ৳</span>
                </div>
              </div>
            );
          })()}

          {/* Other Vouchers Due Section */}
          {otherDueList.length > 0 && (
            <div className="mt-4 pt-3 border-t-2 border-dashed border-amber-200 bg-amber-50/70 p-3.5 rounded-xl text-xs sm:text-sm">
              <div className="flex items-center justify-between font-bold text-amber-900 mb-2">
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>অন্যান্য ভাউচারের বকেয়া ({otherDueList.length} টি):</span>
                </span>
                <span className="text-red-600 font-black">{otherTotalDue.toFixed(2)} ৳</span>
              </div>

              <div className="space-y-1.5 pl-5 text-[11px] sm:text-xs text-slate-700 max-h-36 overflow-y-auto pr-1">
                {otherDueList.map((ov: any) => (
                  <div key={ov.invoiceId} className="flex justify-between items-center py-0.5 border-b border-amber-100/80 last:border-b-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-800">{ov.invoiceId}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-500 font-mono text-[10px]">
                        {new Date(ov.date).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                    <span className="font-bold text-red-600">{Number(ov.due).toFixed(2)} ৳</span>
                  </div>
                ))}
              </div>

              <div className="mt-2.5 pt-2 border-t border-amber-200 flex justify-between items-center text-xs sm:text-sm font-extrabold text-slate-900">
                <span>গ্রাহকের সর্বমোট বকেয়া (এই ভাউচার + অন্যান্য):</span>
                <span className="text-base text-red-600 font-black">{grandTotalDue.toFixed(2)} ৳</span>
              </div>
            </div>
          )}
        </div>
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-slate-600 hover:bg-slate-200 font-medium rounded-lg transition-colors">
            বন্ধ করুন
          </button>
          <button onClick={printInvoice} className="px-4 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2">
            <FileText className="w-4 h-4" /> প্রিন্ট ভাউচার
          </button>
        </div>
      </div>
    </div>
  );
}

const scrollIntoCenter = (e: React.MouseEvent<HTMLElement>) => {
  e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
};

type ColumnKey = 'invoiceId' | 'date' | 'customer' | 'items' | 'total' | 'paid' | 'duePromise' | 'status' | 'action';

interface ColumnDef {
  key: ColumnKey;
  label: string;
  locked?: boolean;
}

const AVAILABLE_COLUMNS: ColumnDef[] = [
  { key: 'invoiceId', label: 'ইনভয়েস আইডি', locked: true },
  { key: 'date', label: 'তারিখ ও সময়' },
  { key: 'customer', label: 'ক্রেতা ও প্রতিষ্ঠান', locked: true },
  { key: 'total', label: 'মোট বিল' },
  { key: 'duePromise', label: 'বকেয়া ও ওয়াদার তারিখ' },
  { key: 'status', label: 'স্ট্যাটাস' },
  { key: 'items', label: 'আইটেম সংখ্যা' },
  { key: 'paid', label: 'পরিশোধের পরিমাণ' },
  { key: 'action', label: 'অ্যাকশন', locked: true },
];

const DEFAULT_VISIBLE_COLUMNS: Record<ColumnKey, boolean> = {
  invoiceId: true,
  date: true,
  customer: true,
  items: false, // clean view by default
  total: true,
  paid: false,  // clean view by default
  duePromise: true,
  status: true,
  action: true,
};

export default function SaleTab({
  storeCategory = 'all',
  onCategoryChange,
}: {
  storeCategory?: 'all' | 'stationary' | 'question';
  onCategoryChange?: (cat: 'all' | 'stationary' | 'question') => void;
}) {
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  // Column visibility state with localStorage persistence
  const [visibleColumns, setVisibleColumns] = useState<Record<ColumnKey, boolean>>(DEFAULT_VISIBLE_COLUMNS);
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const columnMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('store_sales_visible_cols_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        setVisibleColumns(prev => ({ ...prev, ...parsed }));
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (columnMenuRef.current && !columnMenuRef.current.contains(e.target as Node)) {
        setColumnMenuOpen(false);
      }
    };
    if (columnMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [columnMenuOpen]);

  const toggleColumn = (key: ColumnKey) => {
    setVisibleColumns(prev => {
      const updated = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('store_sales_visible_cols_v1', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  const resetColumnsToDefault = () => {
    setVisibleColumns(DEFAULT_VISIBLE_COLUMNS);
    try {
      localStorage.setItem('store_sales_visible_cols_v1', JSON.stringify(DEFAULT_VISIBLE_COLUMNS));
    } catch (e) {}
  };

  const showAllColumns = () => {
    const allCols: Record<ColumnKey, boolean> = {
      invoiceId: true,
      date: true,
      customer: true,
      items: true,
      total: true,
      paid: true,
      duePromise: true,
      status: true,
      action: true,
    };
    setVisibleColumns(allCols);
    try {
      localStorage.setItem('store_sales_visible_cols_v1', JSON.stringify(allCols));
    } catch (e) {}
  };

  const visibleColumnCount = useMemo(() => {
    return AVAILABLE_COLUMNS.filter(col => visibleColumns[col.key]).length;
  }, [visibleColumns]);

  // Sub Tabs & Filters
  const [subTab, setSubTab] = useState<'all' | 'due' | 'paid' | 'partial' | 'promise'>('all');
  const [selectedEntity, setSelectedEntity] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'confirm-desc' | 'promise-near' | 'due-desc' | 'amount-desc'>('confirm-desc');
  const [viewMode, setViewMode] = useState<'invoices' | 'entity'>('invoices');
  const [expandedEntities, setExpandedEntities] = useState<Set<string>>(new Set());

  const fetchSales = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/store/sales');
      const data = await res.json();
      setSales(Array.isArray(data) ? data : []);
    } catch { setSales([]); }
    setLoading(false);
  };

  useEffect(() => { fetchSales(); }, []);

  // Filter sales by storeCategory
  const categorySales = useMemo(() => {
    if (storeCategory === 'question') {
      return sales.filter(s => isQuestionOrder(s));
    }
    if (storeCategory === 'stationary') {
      return sales.filter(s => !isQuestionOrder(s));
    }
    return sales;
  }, [sales, storeCategory]);

  // When switching to promise date sub-tab, automatically switch sorting to 'promise-near'
  const handleSubTabChange = (newTab: 'all' | 'due' | 'paid' | 'partial' | 'promise') => {
    setSubTab(newTab);
    if (newTab === 'promise') {
      setSortBy('promise-near');
    } else if (sortBy === 'promise-near') {
      setSortBy('confirm-desc');
    }
  };

  const toggleEntityExpand = (key: string) => {
    setExpandedEntities(prev => {
      if (prev.has(key)) {
        return new Set();
      }
      return new Set([key]);
    });
  };

  // Helper to extract a normalized smart key for grouping
  const getEntityKey = (s: { customerName?: string | null; instituteId?: string | null; customerPhone?: string | null; notes?: string | null }) => {
    const institute = (s.instituteId || '').trim();
    let phone = (s.customerPhone || '').trim();
    if (!phone && s.notes) {
      const phoneMatch = s.notes.match(/(?:01[3-9]\d{8}|০১[৩-৯][০-৯]{৮})/);
      if (phoneMatch) phone = phoneMatch[0];
    }
    const name = (s.customerName || 'বেনামী').trim();

    if (institute) {
      return `inst:::${institute.toLowerCase()}`;
    }
    if (phone) {
      return `phone:::${phone}`;
    }
    return `name:::${name.toLowerCase()}`;
  };

  // Unique Customer & Madrasa list for dropdown filter
  const entityList = useMemo(() => {
    const map = new Map<string, { key: string; name: string; institute: string }>();
    categorySales.forEach(s => {
      const key = getEntityKey(s);
      const name = (s.customerName || '').trim();
      const institute = (s.instituteId || '').trim();
      if (!map.has(key)) {
        map.set(key, { key, name: name || institute || 'বেনামী গ্রাহক', institute });
      } else {
        const existing = map.get(key)!;
        if (!existing.name && name) existing.name = name;
        if (!existing.institute && institute) existing.institute = institute;
      }
    });
    return Array.from(map.values()).sort((a, b) => (a.institute || a.name).localeCompare(b.institute || b.name));
  }, [categorySales]);

  // Sub-tab counts
  const subTabCounts = useMemo(() => {
    let dueCount = 0;
    let paidCount = 0;
    let partialCount = 0;
    let promiseCount = 0;

    categorySales.forEach(s => {
      if (s.status === 'Rejected') return;
      const due = s.totalAmount - s.paidAmount;
      if (due > 0) dueCount++;
      if (s.paidAmount >= s.totalAmount) paidCount++;
      if (s.paidAmount > 0 && s.paidAmount < s.totalAmount) partialCount++;
      if (s.promiseDate) promiseCount++;
    });

    return {
      all: categorySales.length,
      due: dueCount,
      paid: paidCount,
      partial: partialCount,
      promise: promiseCount,
    };
  }, [categorySales]);

  // Filtered and sorted sales list (for Invoices List View)
  const filtered = useMemo(() => {
    return categorySales
      .filter(s => {
        // Search filter
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchName = (s.customerName || '').toLowerCase().includes(q);
          const matchInvoice = (s.invoiceId || '').toLowerCase().includes(q);
          const matchInstitute = (s.instituteId || '').toLowerCase().includes(q);
          const matchPhone = (s.customerPhone || '').toLowerCase().includes(q);
          if (!matchName && !matchInvoice && !matchInstitute && !matchPhone) return false;
        }

        // Sub tab filter
        if (subTab === 'due') {
          if (s.status === 'Rejected') return false;
          const due = s.totalAmount - s.paidAmount;
          if (due <= 0) return false;
        } else if (subTab === 'paid') {
          if (s.status === 'Rejected') return false;
          if (s.paidAmount < s.totalAmount) return false;
        } else if (subTab === 'partial') {
          if (s.status === 'Rejected') return false;
          if (s.paidAmount <= 0 || s.paidAmount >= s.totalAmount) return false;
        } else if (subTab === 'promise') {
          if (!s.promiseDate) return false;
        }

        // Person / Madrasa dropdown filter
        if (selectedEntity !== 'all') {
          const entityKey = getEntityKey(s);
          if (entityKey !== selectedEntity) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'promise-near') {
          const timeA = a.promiseDate ? new Date(a.promiseDate).getTime() : Infinity;
          const timeB = b.promiseDate ? new Date(b.promiseDate).getTime() : Infinity;
          if (timeA !== timeB) return timeA - timeB; // nearer first
        } else if (sortBy === 'due-desc') {
          const dueA = Math.max(0, a.totalAmount - a.paidAmount);
          const dueB = Math.max(0, b.totalAmount - b.paidAmount);
          if (dueA !== dueB) return dueB - dueA;
        } else if (sortBy === 'amount-desc') {
          if (a.totalAmount !== b.totalAmount) return b.totalAmount - a.totalAmount;
        }

        // Default: confirm / updated date descending
        const dateA = new Date(a.updatedAt || a.createdAt).getTime();
        const dateB = new Date(b.updatedAt || b.createdAt).getTime();
        return dateB - dateA;
      });
  }, [categorySales, searchTerm, subTab, selectedEntity, sortBy]);

  // Person / Madrasa Wise Grouped Data (All order invoices grouped by Madrasa/Customer)
  const entityGroups = useMemo(() => {
    const map = new Map<string, {
      key: string;
      name: string;
      institute: string;
      phone: string;
      ilhak: string;
      address: string;
      firstDate: string | null;
      lastDate: string | null;
      sales: Sale[];
      totalAmount: number;
      paidAmount: number;
      totalDue: number;
      nearestPromiseDate: string | null;
    }>();

    // Group ALL categorySales so that every entity holds all its order invoices
    categorySales.forEach(s => {
      if (s.status === 'Rejected') return;

      const name = (s.customerName || 'বেনামী').trim();
      const institute = (s.instituteId || '').trim();
      const key = getEntityKey(s);

      // Extract ilhak if present in institute or notes or instituteId
      let ilhak = '';
      const ilhakMatch = (institute + ' ' + (s.notes || '')).match(/(?:ইলহাক|ইলহাক নং|কোড|Code|Ilhak)[:\s-]*([0-9০-৯a-zA-Z-]+)/i);
      if (ilhakMatch) {
        ilhak = ilhakMatch[1].trim();
      } else if (/^\d+$/.test(institute)) {
        ilhak = institute;
      }

      // Extract phone
      let phone = (s.customerPhone || '').trim();
      if (!phone && s.notes) {
        const phoneMatch = s.notes.match(/(?:01[3-9]\d{8}|০১[৩-৯][০-৯]{৮})/);
        if (phoneMatch) phone = phoneMatch[0];
      }

      // Extract address
      let address = '';
      if (s.geoAddress) {
        const g = s.geoAddress;
        address = [g.village, g.union, g.upazila, g.district].filter(Boolean).join(', ') || g.fullAddress || '';
      }
      if (!address && s.notes) {
        const addrMatch = s.notes.match(/(?:ঠিকানা|Address)[:\s-]*([^,\n\r\(\)]+)/i);
        if (addrMatch) {
          address = addrMatch[1].trim();
        } else if (s.notes.length < 100 && !s.notes.includes('{') && !s.notes.includes('status')) {
          address = s.notes;
        }
      }

      if (!map.has(key)) {
        map.set(key, {
          key,
          name: name && name !== 'বেনামী' ? name : (institute || 'বেনামী'),
          institute,
          phone,
          ilhak,
          address,
          firstDate: s.createdAt,
          lastDate: s.createdAt,
          sales: [],
          totalAmount: 0,
          paidAmount: 0,
          totalDue: 0,
          nearestPromiseDate: null,
        });
      }

      const entry = map.get(key)!;
      if (!entry.sales.some(existing => existing.id === s.id)) {
        entry.sales.push(s);
        entry.totalAmount += s.totalAmount;
        entry.paidAmount += s.paidAmount;
        const due = Math.max(0, s.totalAmount - s.paidAmount);
        entry.totalDue += due;
      }

      if ((!entry.name || entry.name === 'বেনামী') && name && name !== 'বেনামী') entry.name = name;
      if (!entry.institute && institute) entry.institute = institute;
      if (!entry.phone && phone) entry.phone = phone;
      if (!entry.ilhak && ilhak) entry.ilhak = ilhak;
      if (!entry.address && address) entry.address = address;

      if (new Date(s.createdAt).getTime() < new Date(entry.firstDate || s.createdAt).getTime()) {
        entry.firstDate = s.createdAt;
      }
      if (new Date(s.createdAt).getTime() > new Date(entry.lastDate || s.createdAt).getTime()) {
        entry.lastDate = s.createdAt;
      }

      if (s.promiseDate) {
        if (!entry.nearestPromiseDate) {
          entry.nearestPromiseDate = s.promiseDate;
        } else {
          const existingT = new Date(entry.nearestPromiseDate).getTime();
          const newT = new Date(s.promiseDate).getTime();
          if (newT < existingT) {
            entry.nearestPromiseDate = s.promiseDate;
          }
        }
      }
    });

    // Sort order invoices inside each entity (newest date first)
    map.forEach(ent => {
      ent.sales.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    });

    // Filter entity groups by search term, sub-tab and entity selector
    let list = Array.from(map.values());

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(ent => {
        const matchName = (ent.name || '').toLowerCase().includes(q);
        const matchInst = (ent.institute || '').toLowerCase().includes(q);
        const matchPhone = (ent.phone || '').toLowerCase().includes(q);
        const matchIlhak = (ent.ilhak || '').toLowerCase().includes(q);
        const matchInvoice = ent.sales.some(s => (s.invoiceId || '').toLowerCase().includes(q));
        return matchName || matchInst || matchPhone || matchIlhak || matchInvoice;
      });
    }

    if (subTab === 'due') {
      list = list.filter(ent => ent.totalDue > 0);
    } else if (subTab === 'paid') {
      list = list.filter(ent => ent.totalDue === 0 && ent.paidAmount > 0);
    } else if (subTab === 'partial') {
      list = list.filter(ent => ent.paidAmount > 0 && ent.totalDue > 0);
    } else if (subTab === 'promise') {
      list = list.filter(ent => Boolean(ent.nearestPromiseDate));
    }

    if (selectedEntity !== 'all') {
      list = list.filter(ent => ent.key === selectedEntity);
    }

    return list.sort((a, b) => {
      if (sortBy === 'due-desc') return b.totalDue - a.totalDue;
      if (sortBy === 'amount-desc') return b.totalAmount - a.totalAmount;
      if (sortBy === 'promise-near') {
        const timeA = a.nearestPromiseDate ? new Date(a.nearestPromiseDate).getTime() : Infinity;
        const timeB = b.nearestPromiseDate ? new Date(b.nearestPromiseDate).getTime() : Infinity;
        return timeA - timeB;
      }
      return b.totalDue - a.totalDue; // default: highest due first
    });
  }, [categorySales, searchTerm, subTab, selectedEntity, sortBy]);

  return (
    <div className="flex flex-col gap-4 animate-in fade-in duration-300">
      {showModal && <NewSaleModal onClose={() => setShowModal(false)} onSaved={fetchSales} storeCategory={storeCategory} />}
      {selectedSale && <SaleDetailsModal sale={selectedSale} allSales={sales} onClose={() => setSelectedSale(null)} />}

      {/* Top Search, Actions & Export */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="relative flex-1 w-full sm:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input 
            type="text" 
            placeholder="ইনভয়েস আইডি, ক্রেতা বা মাদ্রাসা দিয়ে খুঁজুন..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            lang="en"
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-white transition-all" 
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <button 
            onClick={() => {
              const csv = [
                'ইনভয়েস,ক্রেতা,মাদ্রাসা,তারিখ ও সময়,মোট বিল,পরিশোধ,বকেয়া,ওয়াদার তারিখ,স্ট্যাটাস',
                ...filtered.map(s => `"${s.invoiceId}","${s.customerName}","${s.instituteId || ''}","${new Date(s.updatedAt || s.createdAt).toLocaleString('bn-BD')}",${s.totalAmount},${s.paidAmount},${Math.max(0, s.totalAmount - s.paidAmount)},"${s.promiseDate ? new Date(s.promiseDate).toLocaleDateString('bn-BD') : ''}","${s.status}"`)
              ].join('\n');
              const a = document.createElement('a');
              a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
              a.download = 'sales_report.csv';
              a.click();
            }} 
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>এক্সপোর্ট</span>
          </button>
          <button 
            onClick={() => setShowModal(true)} 
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold text-white bg-primary rounded-xl hover:bg-primary/90 transition-all shadow-sm active:scale-95 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন বিক্রয়</span>
          </button>
        </div>
      </div>

      {/* Sub Tabs Bar (সব, বকেয়া, পরিশোধিত, আংশিক, ওয়াদা) */}
      <div className="flex items-center gap-1 overflow-x-auto scroll-smooth bg-white p-1 rounded-full border border-slate-200/80 shadow-xs [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {[
          { id: 'all' as const, label: 'সকল', count: subTabCounts.all, icon: null, activeBg: 'bg-slate-900 text-white shadow-xs' },
          { id: 'due' as const, label: 'বকেয়া', count: subTabCounts.due, icon: Clock, activeBg: 'bg-amber-600 text-white shadow-xs' },
          { id: 'paid' as const, label: 'পরিশোধিত', count: subTabCounts.paid, icon: CheckCircle, activeBg: 'bg-emerald-600 text-white shadow-xs' },
          { id: 'partial' as const, label: 'আংশিক', count: subTabCounts.partial, icon: null, activeBg: 'bg-blue-600 text-white shadow-xs' },
          { id: 'promise' as const, label: 'ওয়াদা', count: subTabCounts.promise, icon: Calendar, activeBg: 'bg-purple-600 text-white shadow-xs' },
        ].map((tab) => {
          const isActive = subTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={(e) => { scrollIntoCenter(e); handleSubTabChange(tab.id); }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                isActive
                  ? tab.activeBg
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold leading-none ${
                  isActive ? 'bg-white/30 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Control Bar: View Switcher, Entity Dropdown, & Sorting */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/80 shadow-xs text-xs">
        {/* Left: View Mode Toggle */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70 overflow-x-auto scroll-smooth [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] w-full sm:w-fit">
          <button
            type="button"
            onClick={(e) => { scrollIntoCenter(e); setViewMode('invoices'); }}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap ${
              viewMode === 'invoices'
                ? 'bg-white text-slate-900 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>ইনভয়েস তালিকা ({filtered.length})</span>
          </button>
          <button
            type="button"
            onClick={(e) => { scrollIntoCenter(e); setViewMode('entity'); }}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap ${
              viewMode === 'entity'
                ? 'bg-white text-primary shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>ব্যক্তি / মাদ্রাসাওয়ারি হিসাব ({entityGroups.length})</span>
          </button>
        </div>

        {/* Right: Person/Madrasa Filter, Sorting & Columns */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          {/* Person / Madrasa Dropdown Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 flex-1 sm:flex-initial">
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedEntity}
              onChange={e => setSelectedEntity(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 outline-none w-full sm:w-44 text-xs cursor-pointer"
            >
              <option value="all">সকল ব্যক্তি ও মাদ্রাসা</option>
              {entityList.map(ent => (
                <option key={ent.key} value={ent.key}>
                  {ent.name} {ent.institute ? `(${ent.institute})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 flex-1 sm:flex-initial">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="bg-transparent font-semibold text-slate-700 outline-none w-full sm:w-48 text-xs cursor-pointer"
            >
              <option value="confirm-desc">কনফার্ম তারিখ (নতুন আগে)</option>
              <option value="promise-near">ওয়াদার তারিখ (কাছের আগে)</option>
              <option value="due-desc">বকেয়া পরিমাণ (বেশি আগে)</option>
              <option value="amount-desc">সর্বমোট মূল্য (বেশি আগে)</option>
            </select>
          </div>

          {/* Column Toggle Dropdown Button */}
          {viewMode === 'invoices' && (
            <div className="relative shrink-0" ref={columnMenuRef}>
              <button
                type="button"
                onClick={() => setColumnMenuOpen(!columnMenuOpen)}
                className={`flex items-center justify-between gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  columnMenuOpen 
                    ? 'bg-primary/10 border-primary text-primary shadow-xs' 
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="কলাম নির্বাচন ও লুকান"
              >
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>কলাম</span>
                </div>
                <span className="bg-primary text-white text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold">
                  {visibleColumnCount}/{AVAILABLE_COLUMNS.length}
                </span>
              </button>

              {columnMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="font-extrabold text-slate-800 text-xs">কলাম প্রদর্শন নির্বাচন</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={resetColumnsToDefault}
                        className="text-[11px] text-primary hover:underline font-bold"
                      >
                        ডিফল্ট
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={showAllColumns}
                        className="text-[11px] text-slate-500 hover:text-slate-800 font-medium"
                      >
                        সব দেখান
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {AVAILABLE_COLUMNS.map(col => (
                      <label
                        key={col.key}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer select-none transition-colors ${
                          visibleColumns[col.key] ? 'bg-primary/5 text-slate-800 font-semibold' : 'text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={!!visibleColumns[col.key]}
                            disabled={col.locked}
                            onChange={() => toggleColumn(col.key)}
                            className="rounded border-slate-300 text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer disabled:opacity-50"
                          />
                          <span>{col.label}</span>
                        </span>
                        {col.locked && (
                          <span className="text-[10px] text-slate-400 font-normal">স্থির</span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'invoices' ? (
        /* ================= INVOICES TABLE VIEW ================= */
        <>
          {/* Desktop Table */}
          <div className="hidden md:block border border-slate-200/80 rounded-2xl bg-white shadow-xs overflow-hidden">
            <div className="overflow-auto max-h-[calc(100vh-310px)] min-h-[350px]">
              <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 shadow-2xs">
                <tr className="bg-slate-50/95 backdrop-blur-xs text-slate-600 text-xs uppercase tracking-wider font-bold">
                  {visibleColumns.invoiceId && <th className="px-5 py-3.5 whitespace-nowrap">ইনভয়েস আইডি</th>}
                  {visibleColumns.date && <th className="px-5 py-3.5 whitespace-nowrap">তারিখ ও সময়</th>}
                  {visibleColumns.customer && <th className="px-5 py-3.5 whitespace-nowrap">ক্রেতা ও প্রতিষ্ঠান</th>}
                  {visibleColumns.items && <th className="px-5 py-3.5 text-center whitespace-nowrap">আইটেম</th>}
                  {visibleColumns.total && <th className="px-5 py-3.5 text-right whitespace-nowrap">মোট বিল</th>}
                  {visibleColumns.paid && <th className="px-5 py-3.5 text-right whitespace-nowrap">পরিশোধ</th>}
                  {visibleColumns.duePromise && <th className="px-5 py-3.5 whitespace-nowrap">বকেয়া ও ওয়াদার তারিখ</th>}
                  {visibleColumns.status && <th className="px-5 py-3.5 text-center whitespace-nowrap">স্ট্যাটাস</th>}
                  {visibleColumns.action && <th className="px-5 py-3.5 text-right whitespace-nowrap">অ্যাকশন</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  <tr><td colSpan={visibleColumnCount} className="px-6 py-12 text-center text-slate-400 font-medium">লোড হচ্ছে...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumnCount} className="px-6 py-12 text-center text-slate-400">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="font-bold text-slate-600">কোনো বিক্রয় পাওয়া যায়নি</p>
                      <p className="text-xs text-slate-400 mt-0.5">অন্যান্য সাব-ট্যাব বা ফিল্টার চেক করুন।</p>
                    </td>
                  </tr>
                ) : filtered.map(sale => {
                  const confirmDate = sale.updatedAt || sale.createdAt;
                  const isDifferent = sale.updatedAt && Math.abs(new Date(sale.updatedAt).getTime() - new Date(sale.createdAt).getTime()) > 60000;
                  const due = Math.max(0, sale.totalAmount - sale.paidAmount);
                  const promiseInfo = formatPromiseDate(sale.promiseDate);

                  return (
                    <tr key={sale.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Invoice */}
                      {visibleColumns.invoiceId && (
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="font-mono font-black text-primary text-sm">{sale.invoiceId}</span>
                        </td>
                      )}

                      {/* Confirm Date & Time */}
                      {visibleColumns.date && (
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-800 text-xs">
                            {new Date(confirmDate).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5 flex items-center gap-1">
                            <span>{new Date(confirmDate).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                            {isDifferent && (
                              <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded font-sans font-bold border border-emerald-200">
                                কনফার্মড
                              </span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* Customer & Madrasa */}
                      {visibleColumns.customer && (
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-slate-800 leading-snug">{sale.customerName}</p>
                          {sale.instituteId ? (
                            <p className="text-[11px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded w-fit mt-0.5 font-medium">
                              {sale.instituteId}
                            </p>
                          ) : (
                            <span className="text-xs text-slate-400">ব্যক্তিগত</span>
                          )}
                        </td>
                      )}

                      {/* Items */}
                      {visibleColumns.items && (
                        <td className="px-5 py-3.5 text-center whitespace-nowrap">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-lg text-xs font-bold">
                            {sale.items.reduce((sum, item) => sum + item.quantity, 0)} টি
                          </span>
                        </td>
                      )}

                      {/* Total */}
                      {visibleColumns.total && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap font-black text-slate-800">
                          <div>{sale.totalAmount.toFixed(2)} ৳</div>
                          {!visibleColumns.paid && sale.paidAmount > 0 && sale.paidAmount < sale.totalAmount && (
                            <div className="text-[11px] font-normal text-emerald-700 mt-0.5">
                              জমা: {sale.paidAmount.toFixed(2)} ৳
                            </div>
                          )}
                        </td>
                      )}

                      {/* Paid */}
                      {visibleColumns.paid && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap font-bold text-emerald-700">
                          {sale.paidAmount.toFixed(2)} ৳
                        </td>
                      )}

                      {/* Due & Promise Date */}
                      {visibleColumns.duePromise && (
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {due > 0 ? (
                            <div>
                              <span className="font-bold text-red-600 text-xs">
                                {due.toFixed(2)} ৳ বকেয়া
                              </span>
                              {promiseInfo && (
                                <div className="mt-1 flex items-center gap-1">
                                  <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border font-semibold ${promiseInfo.badgeClass}`}>
                                    <Calendar className="w-3 h-3" />
                                    <span>{promiseInfo.formatted} ({promiseInfo.label})</span>
                                  </span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              বকেয়া নেই
                            </span>
                          )}
                        </td>
                      )}

                      {/* Status */}
                      {visibleColumns.status && (
                        <td className="px-5 py-3.5 text-center whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                            sale.status === 'Paid' || sale.paidAmount >= sale.totalAmount
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                              : sale.status === 'Pending' || sale.paidAmount === 0
                              ? 'bg-amber-50 text-amber-700 border-amber-200' 
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}>
                            {sale.status === 'Paid' || sale.paidAmount >= sale.totalAmount 
                              ? 'পরিশোধিত' 
                              : sale.status === 'Pending' || sale.paidAmount === 0 
                              ? 'বকেয়া' 
                              : 'আংশিক'}
                          </span>
                        </td>
                      )}

                      {/* Actions */}
                      {visibleColumns.action && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <ActionDropdown sale={sale} onUpdate={fetchSales} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Invoices Cards */}
        <div className="md:hidden flex flex-col gap-3">
          {loading ? (
            <div className="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
              <div className="inline-block w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin mb-2" />
              <p className="font-medium text-xs">লোড হচ্ছে...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-600">কোনো বিক্রয় পাওয়া যায়নি</p>
              <p className="text-xs text-slate-400 mt-0.5">অন্যান্য সাব-ট্যাব বা ফিল্টার চেক করুন।</p>
            </div>
          ) : filtered.map(sale => {
            const confirmDate = sale.updatedAt || sale.createdAt;
            const due = Math.max(0, sale.totalAmount - sale.paidAmount);
            const promiseInfo = formatPromiseDate(sale.promiseDate);
            const isPaid = sale.status === 'Paid' || sale.paidAmount >= sale.totalAmount;
            const isPending = sale.status === 'Pending' || sale.paidAmount === 0;
            const totalItems = sale.items.reduce((sum, item) => sum + item.quantity, 0);

            return (
              <div 
                key={sale.id} 
                onClick={() => setSelectedSale(sale)} 
                className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-2xs hover:border-slate-300 transition-all active:bg-slate-50/70 cursor-pointer flex flex-col gap-2"
              >
                {/* Row 1: Invoice ID + Date + Status + Action */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-primary">{sale.invoiceId}</span>
                    <span className="text-slate-300 text-[10px]">•</span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      {new Date(confirmDate).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                      isPaid 
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                        : isPending 
                        ? 'bg-amber-50 text-amber-700 border-amber-200' 
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}>
                      {isPaid ? 'পরিশোধিত' : isPending ? 'বকেয়া' : 'আংশিক'}
                    </span>
                    <div onClick={e => e.stopPropagation()}>
                      <ActionDropdown sale={sale} onUpdate={fetchSales} />
                    </div>
                  </div>
                </div>

                {/* Row 2: Customer Name & Direct Madrasa */}
                <div>
                  <h4 className="font-bold text-slate-800 text-sm leading-snug">
                    {sale.customerName}
                  </h4>
                  {sale.instituteId ? (
                    <p className="text-xs text-emerald-700 font-medium mt-0.5">
                      {sale.instituteId}
                    </p>
                  ) : (
                    <span className="text-[11px] text-slate-400">ব্যক্তিগত</span>
                  )}
                </div>

                {/* Row 3: Financial & Meta Info */}
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-sm">
                      {sale.totalAmount.toFixed(2)} ৳
                    </span>
                    {due > 0 && (
                      <span className="text-red-600 font-bold text-[11px] bg-red-50 px-1.5 py-0.5 rounded border border-red-100">
                        বকেয়া: {due.toFixed(2)} ৳
                      </span>
                    )}
                  </div>

                  {due > 0 && promiseInfo ? (
                    <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border font-semibold ${promiseInfo.badgeClass}`}>
                      <Calendar className="w-2.5 h-2.5" />
                      <span>ওয়াদা: {promiseInfo.formatted}</span>
                    </span>
                  ) : (
                    <span className="text-slate-400 text-[11px]">
                      {totalItems} টি আইটেম
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </>
      ) : (
        /* ================= PERSON / MADRASA WISE GROUPED VIEW ================= */
        <div className="flex flex-col gap-3.5 overflow-y-auto max-h-[calc(100vh-310px)] pr-1">
          {entityGroups.length === 0 ? (
            <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 text-slate-400">
              <Building className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-600">কোনো ব্যক্তি বা মাদ্রাসার হিসাব পাওয়া যায়নি</p>
            </div>
          ) : (
            entityGroups.map(ent => {
              const isExpanded = expandedEntities.has(ent.key);
              const promiseInfo = formatPromiseDate(ent.nearestPromiseDate);

              return (
                <div 
                  key={ent.key} 
                  className={`bg-white rounded-2xl transition-all duration-200 border ${
                    isExpanded 
                      ? 'border-emerald-500 shadow-md ring-2 ring-emerald-500/10' 
                      : 'border-slate-200 shadow-sm hover:border-slate-300 hover:shadow-md'
                  }`}
                >
                  {/* Entity Header Summary Card */}
                  <div className="p-4 flex flex-col gap-3">
                    {/* Top Row: User / Madrasa Info & Action Buttons */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                          ent.totalDue > 0 
                            ? 'bg-amber-100 text-amber-800 border border-amber-200' 
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}>
                          {ent.institute ? <Building className="w-5 h-5" /> : <User className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-extrabold text-base text-slate-900 leading-snug">
                              {ent.name}
                            </h4>
                            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {ent.sales.length} টি অর্ডার
                            </span>
                            {ent.totalDue > 0 ? (
                              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                                বকেয়া: {ent.totalDue.toFixed(2)} ৳
                              </span>
                            ) : (
                              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                পরিশোধিত ✓
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                            {ent.institute ? (
                              <p className="font-semibold text-emerald-700 flex items-center gap-1">
                                <Building className="w-3.5 h-3.5 shrink-0" />
                                <span>{ent.institute}</span>
                                {ent.ilhak && <span className="font-mono text-[11px] bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">ইলহাক: {ent.ilhak}</span>}
                              </p>
                            ) : (
                              <p className="text-slate-400">ব্যক্তিগত কাস্টমার</p>
                            )}
                            {ent.phone && (
                              <span className="text-slate-500 font-mono flex items-center gap-1">
                                📞 {ent.phone}
                              </span>
                            )}
                            {ent.address && (
                              <span className="text-slate-400 text-[11px] truncate max-w-xs">
                                📍 {ent.address}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right Action Buttons */}
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            printEntityLedger(ent);
                          }}
                          title="গ্রাহকের সম্পূর্ণ লেজার / খতিয়ান প্রিন্ট করুন"
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 hover:border-emerald-500 rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer"
                        >
                          <Printer className="w-4 h-4 text-emerald-600" />
                          <span>লেজার প্রিন্ট</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleEntityExpand(ent.key)}
                          className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            isExpanded
                              ? 'bg-emerald-700 text-white shadow-xs'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          <span>{isExpanded ? 'লুকান' : 'ইনভয়েস বিবরণ'}</span>
                          <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {/* Financial Metric Strip (3 Mini Cards) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex flex-col">
                        <span className="text-[11px] font-semibold text-slate-500">মোট ক্রয় / বিল</span>
                        <span className="text-sm font-black text-slate-900 mt-0.5">{ent.totalAmount.toFixed(2)} ৳</span>
                      </div>

                      <div className="bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-100 flex flex-col">
                        <span className="text-[11px] font-semibold text-emerald-700">মোট জমা / পরিশোধ</span>
                        <span className="text-sm font-black text-emerald-800 mt-0.5">{ent.paidAmount.toFixed(2)} ৳</span>
                      </div>

                      <div className={`p-2.5 rounded-xl border flex flex-col ${
                        ent.totalDue > 0 ? 'bg-red-50/80 border-red-200' : 'bg-slate-50 border-slate-100'
                      }`}>
                        <span className={`text-[11px] font-semibold ${ent.totalDue > 0 ? 'text-red-600' : 'text-slate-500'}`}>বর্তমান বকেয়া</span>
                        <span className={`text-sm font-black mt-0.5 ${ent.totalDue > 0 ? 'text-red-700' : 'text-slate-700'}`}>
                          {ent.totalDue.toFixed(2)} ৳
                        </span>
                      </div>

                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex flex-col justify-center">
                        <span className="text-[11px] font-semibold text-slate-500">ওয়াদার তারিখ</span>
                        {promiseInfo && ent.totalDue > 0 ? (
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold mt-0.5 ${promiseInfo.diffDays < 0 ? 'text-red-600' : 'text-purple-700'}`}>
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>{promiseInfo.formatted} ({promiseInfo.label})</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 mt-0.5 font-medium">নির্ধারিত নেই</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expandable Invoices Breakdown List */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 rounded-b-2xl animate-in fade-in duration-150">
                      <div className="flex items-center justify-between mb-3">
                        <h5 className="font-extrabold text-xs text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" />
                          <span>{ent.name} এর ইনভয়েস বিবরণ ({ent.sales.length} টি)</span>
                        </h5>
                        <span className="text-[11px] text-slate-500 font-medium">মোট বিল: ৳{ent.totalAmount.toFixed(2)}</span>
                      </div>

                      {/* Desktop Table View */}
                      <div className="hidden md:block overflow-x-auto bg-white rounded-xl border border-slate-200 shadow-xs">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700 font-bold">
                              <th className="p-3">ইনভয়েস</th>
                              <th className="p-3">তারিখ ও সময়</th>
                              <th className="p-3 text-center">আইটেম</th>
                              <th className="p-3 text-right">মোট বিল</th>
                              <th className="p-3 text-right">পরিশোধ</th>
                              <th className="p-3 text-right">বকেয়া</th>
                              <th className="p-3">ওয়াদার তারিখ</th>
                              <th className="p-3 text-right">অ্যাকশন</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {ent.sales.map(s => {
                              const sDue = Math.max(0, s.totalAmount - s.paidAmount);
                              const pInfo = formatPromiseDate(s.promiseDate);
                              return (
                                <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                                  <td className="p-3 font-mono font-bold text-primary">{s.invoiceId}</td>
                                  <td className="p-3 text-slate-600 font-medium">
                                    {new Date(s.updatedAt || s.createdAt).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </td>
                                  <td className="p-3 text-center font-semibold text-slate-700">
                                    {s.items.reduce((acc, it) => acc + it.quantity, 0)} টি
                                  </td>
                                  <td className="p-3 text-right font-black text-slate-800">{s.totalAmount.toFixed(2)} ৳</td>
                                  <td className="p-3 text-right font-bold text-emerald-700">{s.paidAmount.toFixed(2)} ৳</td>
                                  <td className="p-3 text-right font-bold text-red-600">{sDue > 0 ? `${sDue.toFixed(2)} ৳` : '০.০০ ৳'}</td>
                                  <td className="p-3">
                                    {pInfo ? (
                                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${pInfo.badgeClass}`}>
                                        {pInfo.formatted} ({pInfo.label})
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 text-[11px]">-</span>
                                    )}
                                  </td>
                                  <td className="p-3 text-right">
                                    <button
                                      onClick={() => setSelectedSale(s)}
                                      className="px-3 py-1 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg font-bold text-xs transition-colors"
                                    >
                                      বিস্তারিত
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards View */}
                      <div className="md:hidden flex flex-col gap-2.5">
                        {ent.sales.map(s => {
                          const sDue = Math.max(0, s.totalAmount - s.paidAmount);
                          const pInfo = formatPromiseDate(s.promiseDate);
                          const sItems = s.items.reduce((acc, it) => acc + it.quantity, 0);
                          const sPaid = s.status === 'Paid' || s.paidAmount >= s.totalAmount;
                          const sPending = s.status === 'Pending' || s.paidAmount === 0;

                          return (
                            <div
                              key={s.id}
                              onClick={() => setSelectedSale(s)}
                              className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs hover:border-slate-300 active:bg-slate-50 transition-all cursor-pointer flex flex-col gap-2"
                            >
                              {/* Row 1: Invoice ID + Date + Status */}
                              <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-primary">{s.invoiceId}</span>
                                  <span className="text-slate-300">•</span>
                                  <span className="text-slate-400 font-mono text-[11px]">
                                    {new Date(s.updatedAt || s.createdAt).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' })}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    sPaid 
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                      : sPending 
                                      ? 'bg-amber-50 text-amber-700 border-amber-200' 
                                      : 'bg-blue-50 text-blue-700 border-blue-200'
                                  }`}>
                                    {sPaid ? 'পরিশোধিত' : sPending ? 'বকেয়া' : 'আংশিক'}
                                  </span>
                                  <span className="text-primary text-xs font-bold">›</span>
                                </div>
                              </div>

                              {/* Row 2: Financials & Meta */}
                              <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-100">
                                <div className="flex items-center gap-2">
                                  <span className="font-black text-slate-800 text-sm">
                                    {s.totalAmount.toFixed(2)} ৳
                                  </span>
                                  {sDue > 0 ? (
                                    <span className="text-red-600 font-bold text-[11px] bg-red-50 px-1.5 py-0.5 rounded border border-red-100">
                                      বকেয়া: {sDue.toFixed(2)} ৳
                                    </span>
                                  ) : (
                                    <span className="text-emerald-700 text-[11px] font-medium">
                                      পরিশোধ: {s.paidAmount.toFixed(2)} ৳
                                    </span>
                                  )}
                                </div>

                                <div>
                                  {pInfo && sDue > 0 ? (
                                    <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border font-semibold ${pInfo.badgeClass}`}>
                                      <Calendar className="w-2.5 h-2.5" />
                                      <span>ওয়াদা: {pInfo.formatted}</span>
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 text-[11px]">
                                      {sItems} টি আইটেম
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
