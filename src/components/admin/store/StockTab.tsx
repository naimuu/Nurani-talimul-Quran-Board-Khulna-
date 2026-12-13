"use client";
import React, { useState, useEffect, useRef, useMemo } from 'react';
import ImageCropper from './ImageCropper';
import CategoryManagementModal from './CategoryManagementModal';
import { isQuestionProduct } from '@/lib/orderClassification';

export { isQuestionProduct };
import { Search, Plus, Download, Edit, Trash2, MoreVertical, X, Package, TrendingUp, Clock, List, Image as ImageIcon, Printer, Scan, Loader2, ChevronLeft, ChevronRight, BookOpen, UploadCloud, Eye, CheckCircle } from 'lucide-react';

type Product = { id: string; name: string; category: string; price: number; stock: number; unit: string; updatedAt: string; imageUrl?: string | null; samplePages?: string[]; barcode?: string | null; className?: string | null; description?: string | null; weight?: number | null; };

const toEnglishDigits = (str: string) => {
  const bnToEn: Record<string, string> = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
  return str.replace(/[০-৯]/g, match => bnToEn[match]);
};

const cleanBarcodeValue = (val?: string | null) => {
  if (!val) return '';
  const trimmed = String(val).trim();
  return trimmed.startsWith('__NO_BARCODE_') ? '' : trimmed;
};

const getClassRank = (rawName: string): number => {
  const text = (rawName || '').trim().toLowerCase();
  if (text.includes("প্লে") || text.includes("play") || text.includes("শিশু")) return 1;
  if (text.includes("নার্সারি") || text.includes("নার্সারী") || text.includes("nursery") || text.includes("কেজি") || text.includes("কে.জি") || text.includes("kg")) return 2;
  if (text.includes("প্রথম") || text.includes("১ম") || text.includes("class 1") || text.includes("class one")) return 3;
  if (text.includes("দ্বিতীয়") || text.includes("দ্বিতীয়") || text.includes("২য়") || text.includes("class 2") || text.includes("class two")) return 4;
  if (text.includes("তৃতীয়") || text.includes("তৃতীয়") || text.includes("৩য়") || text.includes("class 3") || text.includes("class three")) return 5;
  if (text.includes("চতুর্থ") || text.includes("৪র্থ") || text.includes("class 4") || text.includes("class four")) return 6;
  if (text.includes("পঞ্চম") || text.includes("৫ম") || text.includes("class 5") || text.includes("class five")) return 7;
  if (text.includes("মুয়াল্লিম") || text.includes("মুয়াল্লিম")) return 8;
  if (text.includes("হিফয") || text.includes("হিফজ")) return 9;
  return 100;
};

function ProductThumbnail({ src, alt, className = "w-10 h-10" }: { src?: string | null; alt: string; className?: string }) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [src]);

  return (
    <div className={`${className} rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0`}>
      {src && !imgErr ? (
        <img
          src={src}
          alt={alt}
          className="w-full h-full object-cover"
          onError={() => setImgErr(true)}
        />
      ) : (
        <Package className="w-5 h-5 text-slate-300" />
      )}
    </div>
  );
}

function ProductModal({ product, products = [], defaultCategory, defaultClass, onClose, onSaved }: { product?: Product | null; products?: Product[]; defaultCategory?: string; defaultClass?: string; onClose: () => void; onSaved: () => void }) {
  const [activeProduct, setActiveProduct] = useState<Product | null>(product || null);
  const isEdit = !!activeProduct;

  const [form, setForm] = useState<{name: string, price: string, stock: string, unit: string, barcode: string, imageUrl: string, className: string, description: string, weight: string, samplePages: string[]}>(() => {
    if (!product && typeof window !== 'undefined') {
      try {
        const draft = localStorage.getItem('store_product_draft');
        if (draft) {
          const parsed = JSON.parse(draft);
          if (parsed.form) {
            const safeImg = typeof parsed.form.imageUrl === 'string' && !parsed.form.imageUrl.startsWith('blob:') && !parsed.form.imageUrl.startsWith('data:')
              ? parsed.form.imageUrl
              : '';
            const safeSamplePages = Array.isArray(parsed.form.samplePages)
              ? parsed.form.samplePages.filter((s: any) => typeof s === 'string' && !s.startsWith('blob:') && !s.startsWith('data:'))
              : [];
            return {
              name: parsed.form.name || '',
              price: parsed.form.price || '',
              stock: parsed.form.stock || '',
              unit: parsed.form.unit || 'টি',
              barcode: cleanBarcodeValue(parsed.form.barcode),
              imageUrl: safeImg,
              className: parsed.form.className || defaultClass || '',
              description: parsed.form.description || '',
              weight: parsed.form.weight || '0.25',
              samplePages: safeSamplePages,
            };
          }
        }
      } catch {}
    }
    return { 
      name: product?.name || '', 
      price: product?.price?.toString() || '', 
      stock: product?.stock?.toString() || '', 
      unit: product?.unit || 'টি',
      barcode: cleanBarcodeValue(product?.barcode),
      imageUrl: product?.imageUrl || '',
      className: product?.className || defaultClass || '',
      description: product?.description || '',
      weight: product?.weight !== undefined && product?.weight !== null ? product.weight.toString() : '0.25',
      samplePages: Array.isArray(product?.samplePages) ? product.samplePages : []
    };
  });

  const [selectedCats, setSelectedCats] = useState<string[]>(() => {
    if (!product && typeof window !== 'undefined') {
      try {
        const draft = localStorage.getItem('store_product_draft');
        if (draft) {
          const parsed = JSON.parse(draft);
          if (Array.isArray(parsed.selectedCats) && parsed.selectedCats.length > 0) return parsed.selectedCats;
        }
      } catch {}
    }
    return product?.category ? product.category.split(',').map(s=>s.trim()).filter(Boolean) : (defaultCategory ? [defaultCategory] : []);
  });

  const [formErrors, setFormErrors] = useState<{name?: boolean, price?: boolean, category?: boolean}>({});
  const [loading, setLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [modalImgErr, setModalImgErr] = useState(false);
  const [error, setError] = useState('');
  const [showCropper, setShowCropper] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [curriculumClasses, setCurriculumClasses] = useState<{id:string, name:string}[]>([]);
  const uniqueClasses = useMemo(() => {
    const set = new Set(curriculumClasses.map(c => c.name));
    products.forEach(p => { if (p.className) set.add(p.className); });
    return Array.from(set).sort((a, b) => {
      const rankA = getClassRank(a);
      const rankB = getClassRank(b);
      if (rankA !== rankB) return rankA - rankB;
      return a.localeCompare(b, 'bn');
    });
  }, [curriculumClasses, products]);
  const [isNewClass, setIsNewClass] = useState(false);

  useEffect(() => {
    setModalImgErr(false);
  }, [form.imageUrl, previewDataUrl]);

  useEffect(() => {
    if (!isEdit) {
      localStorage.setItem('store_product_draft', JSON.stringify({ form, selectedCats }));
    }
  }, [form, selectedCats, isEdit]);

  // Detect duplicate Product ID / Barcode clearly without hijacking form state
  const duplicateCodeProduct = useMemo(() => {
    const trimmed = form.barcode.trim();
    if (!trimmed) return null;
    return products.find(
      p => cleanBarcodeValue(p.barcode) === trimmed && p.id !== activeProduct?.id
    ) || null;
  }, [form.barcode, products, activeProduct]);

  const handleImageCropComplete = async (blob: Blob, previewUrl: string) => {
    setShowCropper(false);
    setPreviewDataUrl(previewUrl);
    setUploadingImage(true);
    setError('');

    const formData = new FormData();
    formData.append('file', blob, 'product.jpg');
    formData.append('folder', 'products');

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        setForm(prev => ({ ...prev, imageUrl: data.url }));
        setPreviewDataUrl(null);
      } else {
        setPreviewDataUrl(null);
        setError(data.error || 'ছবি আপলোড করতে ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } catch {
      setPreviewDataUrl(null);
      setError('নেটওয়ার্ক ত্রুটির কারণে ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setUploadingImage(false);
    }
  };

  const [uploadingPages, setUploadingPages] = useState(false);
  const [pagesUploadProgress, setPagesUploadProgress] = useState('');
  const samplePagesInputRef = useRef<HTMLInputElement>(null);

  const handleUploadSamplePages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingPages(true);
    setPagesUploadProgress(`০/${files.length} আপলোড হচ্ছে...`);

    const uploadedUrls: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setPagesUploadProgress(`${i + 1}/${files.length} আপলোড হচ্ছে...`);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'products/samples');

      try {
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.url) {
          uploadedUrls.push(data.url);
        }
      } catch (err) {
        console.error('Failed to upload page:', err);
      }
    }

    if (uploadedUrls.length > 0) {
      setForm(prev => ({
        ...prev,
        samplePages: [...(prev.samplePages || []), ...uploadedUrls]
      }));
    }

    setUploadingPages(false);
    setPagesUploadProgress('');
    if (samplePagesInputRef.current) {
      samplePagesInputRef.current.value = '';
    }
  };

  const handleRemoveSamplePage = (indexToRemove: number) => {
    setForm(prev => ({
      ...prev,
      samplePages: (prev.samplePages || []).filter((_, idx) => idx !== indexToRemove)
    }));
  };

  const handleMoveSamplePage = (fromIndex: number, toIndex: number) => {
    setForm(prev => {
      const list = [...(prev.samplePages || [])];
      if (toIndex < 0 || toIndex >= list.length) return prev;
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      return { ...prev, samplePages: list };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingImage) {
      setError('ছবি আপলোড সম্পন্ন হওয়া পর্যন্ত অনুগ্রহ করে অপেক্ষা করুন।');
      return;
    }

    const errors = {
      name: !form.name.trim(),
      price: !form.price.trim() || isNaN(parseFloat(form.price)),
      category: selectedCats.length === 0
    };
    setFormErrors(errors);
    
    if (errors.name || errors.price || errors.category) { 
      setError('লাল চিহ্নিত আবশ্যিক তথ্যগুলো পূরণ করুন।'); 
      return; 
    }

    if (duplicateCodeProduct) {
      setError(`প্রোডাক্ট আইডি "${form.barcode.trim()}" ইতিমধ্যে "${duplicateCodeProduct.name}" পণ্যে ব্যবহৃত হয়েছে। ভিন্ন আইডি দিন।`);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch(isEdit ? `/api/store/products/${activeProduct!.id}` : '/api/store/products', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          barcode: form.barcode.trim(),
          imageUrl: form.imageUrl ? form.imageUrl.trim() : null,
          samplePages: form.samplePages || [],
          category: selectedCats.join(', '),
          price: parseFloat(form.price),
          stock: parseInt(form.stock || '0') || 0,
          weight: parseFloat(form.weight || '0.25') || 0.25
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) { 
        if (!isEdit) localStorage.removeItem('store_product_draft');
        onSaved(); 
        onClose(); 
      } else {
        setError(d.error || 'পণ্য সেভ করতে সমস্যা হয়েছে');
      }
    } catch {
      setError('সার্ভারে সংযোগ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  const [categories, setCategories] = useState<{id:string, name:string, isClassWise?: boolean}[]>([]);
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIsClassWise, setNewCategoryIsClassWise] = useState(false);
  
  useEffect(() => {
    fetch('/api/store/categories').then(r => r.json()).then(data => setCategories(Array.isArray(data) ? data : [])).catch(() => {});
    fetch('/api/curriculum/classes').then(r => r.json()).then(data => setCurriculumClasses(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  const displayImageSrc = previewDataUrl || form.imageUrl;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h2 className="text-xl font-bold text-slate-800">{isEdit ? 'পণ্য সম্পাদনা করুন' : 'নতুন পণ্য যোগ করুন'}</h2>
          <button type="button" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><X className="w-5 h-5" /></button>
        </div>
        {showCropper && (
          <ImageCropper 
            onCancel={() => setShowCropper(false)}
            onCropComplete={handleImageCropComplete}
          />
        )}
        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
          <div className="flex gap-4 items-start">
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <div 
                onClick={() => !uploadingImage && setShowCropper(true)}
                className="w-24 h-24 bg-slate-100 rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-200 transition-colors overflow-hidden relative"
              >
                {displayImageSrc && !modalImgErr ? (
                  <img
                    src={displayImageSrc}
                    className="w-full h-full object-cover"
                    alt="Product"
                    onError={() => setModalImgErr(true)}
                  />
                ) : (
                  <>
                    <ImageIcon className="w-6 h-6 text-slate-400 mb-1" />
                    <span className="text-[10px] font-bold text-slate-500">ছবি দিন</span>
                  </>
                )}

                {uploadingImage && (
                  <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center text-white p-1">
                    <Loader2 className="w-5 h-5 animate-spin mb-1" />
                    <span className="text-[9px] font-bold text-center">আপলোড হচ্ছে...</span>
                  </div>
                )}

                {form.imageUrl && !uploadingImage && (
                  <button
                    type="button"
                    title="ছবি মুছে ফেলুন"
                    onClick={(e) => {
                      e.stopPropagation();
                      setForm(prev => ({ ...prev, imageUrl: '' }));
                      setPreviewDataUrl(null);
                    }}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow hover:bg-red-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {form.imageUrl && !uploadingImage && (
                <button
                  type="button"
                  onClick={() => setShowCropper(true)}
                  className="text-[11px] font-bold text-blue-600 hover:underline"
                >
                  ছবি পরিবর্তন
                </button>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">প্রোডাক্ট আইডি / কোড নাম্বার</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    id="barcode-input"
                    value={form.barcode}
                    onChange={e => setForm(prev => ({ ...prev, barcode: e.target.value }))}
                    placeholder="যেমন: 01, 101 বা কোড দিন"
                    className={`flex-1 px-3.5 py-2.5 text-base font-bold bg-slate-50 border rounded-xl focus:outline-none focus:ring-2 focus:bg-white transition-all ${
                      duplicateCodeProduct
                        ? 'border-amber-400 focus:ring-amber-400/50'
                        : 'border-slate-200 focus:ring-blue-500/50'
                    }`}
                  />
                  <button 
                    type="button" 
                    title="বারকোড স্ক্যান বা ফোকাস করুন"
                    onClick={() => document.getElementById('barcode-input')?.focus()}
                    className="flex items-center justify-center w-12 h-[46px] bg-blue-50 border border-blue-200 text-blue-600 rounded-xl hover:bg-blue-100 transition-colors shrink-0"
                  >
                    <Scan className="w-5 h-5" />
                  </button>
                </div>
                {duplicateCodeProduct && (
                  <div className="mt-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 space-y-1">
                    <p className="font-semibold">⚠️ এই আইডিটি &ldquo;{duplicateCodeProduct.name}&rdquo; পণ্যে ব্যবহৃত হয়েছে।</p>
                    {!product && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProduct(duplicateCodeProduct);
                          setForm({
                            name: duplicateCodeProduct.name,
                            price: duplicateCodeProduct.price.toString(),
                            stock: duplicateCodeProduct.stock.toString(),
                            unit: duplicateCodeProduct.unit || 'টি',
                            barcode: cleanBarcodeValue(duplicateCodeProduct.barcode),
                            imageUrl: duplicateCodeProduct.imageUrl || form.imageUrl || '',
                            className: duplicateCodeProduct.className || '',
                            description: duplicateCodeProduct.description || '',
                            weight: duplicateCodeProduct.weight !== undefined && duplicateCodeProduct.weight !== null ? duplicateCodeProduct.weight.toString() : '0.25',
                            samplePages: duplicateCodeProduct.samplePages || []
                          });
                          setSelectedCats(duplicateCodeProduct.category ? duplicateCodeProduct.category.split(',').map(s=>s.trim()).filter(Boolean) : []);
                        }}
                        className="text-blue-600 font-bold hover:underline"
                      >
                        → ওই পণ্যটি সম্পাদনা করতে এখানে ক্লিক করুন
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="relative">
            <label className="block text-sm font-bold text-slate-700 mb-2">পণ্যের নাম *</label>
            <input
              type="text"
              value={form.name}
              onChange={e => {
                setForm(prev => ({ ...prev, name: e.target.value }));
                if (formErrors.name) setFormErrors(prev => ({ ...prev, name: false }));
                if (!activeProduct) setShowSuggestions(true);
              }}
              onFocus={() => { if(!activeProduct) setShowSuggestions(true); }}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              placeholder="পণ্যের নাম লিখুন (যেমন: নূরানী কায়দা)"
              className={`w-full px-4 py-3 text-base font-medium bg-slate-50 border ${formErrors.name ? 'border-red-500 ring-1 ring-red-500' : 'border-slate-200'} rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all`} 
            />
            {showSuggestions && form.name.length > 0 && !activeProduct && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-20 max-h-48 overflow-y-auto">
                {products.filter(p => p.name.toLowerCase().includes(form.name.toLowerCase())).map(match => (
                  <button
                    key={match.id}
                    type="button"
                    onClick={() => {
                      setActiveProduct(match);
                      setForm(prev => ({
                        name: match.name,
                        price: match.price.toString(),
                        stock: match.stock.toString(),
                        unit: match.unit || 'টি',
                        barcode: cleanBarcodeValue(match.barcode) || prev.barcode || '',
                        imageUrl: match.imageUrl || prev.imageUrl || '',
                        className: match.className || '',
                        description: match.description || '',
                        weight: match.weight !== undefined && match.weight !== null ? match.weight.toString() : '0.25',
                        samplePages: match.samplePages || prev.samplePages || []
                      }));
                      setSelectedCats(match.category ? match.category.split(',').map(s=>s.trim()).filter(Boolean) : []);
                      setShowSuggestions(false);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 border-b border-slate-50 last:border-0 transition-colors"
                  >
                    <div className="font-bold text-slate-800">
                      {cleanBarcodeValue(match.barcode) ? `[#${cleanBarcodeValue(match.barcode)}] ` : ''}{match.name}
                    </div>
                    <div className="text-xs text-slate-500">মূল্য: {match.price} ৳ | মজুদ: {match.stock} {match.unit}</div>
                  </button>
                ))}
                {products.filter(p => p.name.toLowerCase().includes(form.name.toLowerCase())).length === 0 && (
                  <div className="px-4 py-3 text-sm text-slate-500">নতুন পণ্য হিসেবে যোগ করা হবে</div>
                )}
              </div>
            )}
          </div>

          <div>
            <label className={`block text-sm font-bold mb-2 ${formErrors.category ? 'text-red-600' : 'text-slate-700'}`}>ক্যাটাগরি * (একাধিক নির্বাচন করা যাবে)</label>
            <div className={`flex flex-wrap gap-2 p-3 bg-slate-50 border rounded-xl min-h-[60px] ${formErrors.category ? 'border-red-500 ring-1 ring-red-500' : 'border-slate-200'}`}>
              {categories.map(c => {
                const isSelected = selectedCats.includes(c.name);
                return (
                  <button type="button" key={c.id} onClick={() => {
                    setSelectedCats(prev => isSelected ? prev.filter(x => x !== c.name) : [...prev, c.name]);
                    if (formErrors.category) setFormErrors(prev => ({ ...prev, category: false }));
                  }} className={`px-3 py-1.5 rounded-lg text-sm font-bold border transition-colors flex items-center gap-1.5 ${isSelected ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}>
                    {c.name} {isSelected && <span className="text-white text-xs">✓</span>}
                  </button>
                )
              })}
              {categories.length === 0 && !isNewCategory && <span className="text-sm text-slate-400">কোনো ক্যাটাগরি নেই</span>}
              
              {isNewCategory ? (
                <div className="flex items-center gap-2 mt-1 w-full bg-slate-100 p-2 rounded-lg border border-slate-200">
                  <input 
                    type="text" 
                    value={newCategoryName} 
                    onChange={e => setNewCategoryName(e.target.value)} 
                    placeholder="নতুন ক্যাটাগরির নাম" 
                    className="flex-1 px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  <label className="flex items-center gap-1 text-xs text-slate-600 font-medium cursor-pointer">
                    <input type="checkbox" checked={newCategoryIsClassWise} onChange={e => setNewCategoryIsClassWise(e.target.checked)} className="rounded text-blue-600 focus:ring-blue-500" />
                    শ্রেণীভিত্তিক?
                  </label>
                  <button type="button" onClick={async () => {
                    if(!newCategoryName.trim()) { setIsNewCategory(false); return; }
                    setLoading(true);
                    const res = await fetch('/api/store/categories', {
                      method: 'POST', headers:{'Content-Type': 'application/json'},
                      body: JSON.stringify({name: newCategoryName.trim(), isClassWise: newCategoryIsClassWise})
                    });
                    setLoading(false);
                    if (res.ok) {
                      const newCat = await res.json();
                      setCategories(prev => [...prev, newCat]);
                      setSelectedCats(prev => [...prev, newCat.name]);
                      setNewCategoryName('');
                      setNewCategoryIsClassWise(false);
                      setIsNewCategory(false);
                    } else {
                      const d = await res.json().catch(() => ({}));
                      setError(d.error || 'ক্যাটাগরি তৈরি করতে সমস্যা হয়েছে');
                    }
                  }} className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-colors">সংরক্ষণ</button>
                  <button type="button" onClick={() => setIsNewCategory(false)} className="p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 rounded-lg transition-colors"><X className="w-4 h-4"/></button>
                </div>
              ) : (
                <button type="button" onClick={() => setIsNewCategory(true)} className="px-3 py-1.5 rounded-lg text-sm font-bold border border-dashed border-slate-400 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition-colors flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> 
                </button>
              )}
            </div>
          </div>
          
          {selectedCats.some(cat => categories.find(c => c.name === cat)?.isClassWise) && (
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">শ্রেণী (Class)</label>
              <div className="flex gap-2">
                {isNewClass || uniqueClasses.length === 0 ? (
                  <input
                    type="text"
                    value={form.className}
                    onChange={e => setForm(prev => ({ ...prev, className: e.target.value }))}
                    placeholder="যেমন: নূরানী ১ম শ্রেণী"
                    className="w-full px-4 py-3 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all" />
                ) : (
                  <select
                    value={form.className}
                    onChange={e => setForm(prev => ({ ...prev, className: e.target.value }))}
                    className="w-full px-4 py-3 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all"
                  >
                    <option value="">নির্বাচন করুন</option>
                    {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}
                {uniqueClasses.length > 0 && (
                  <button type="button" onClick={() => setIsNewClass(!isNewClass)} className="p-3 border border-slate-200 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-center">
                    {isNewClass ? <X className="w-5 h-5 text-slate-600"/> : <Plus className="w-5 h-5 text-blue-600"/>}
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">বিবরণ (Description) <span className="text-slate-400 font-normal text-xs">(ঐচ্ছিক)</span></label>
            <textarea
              value={form.description}
              onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
              placeholder="পণ্যের বিস্তারিত বিবরণ..."
              rows={3}
              className="w-full px-4 py-3 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all resize-none" />
          </div>

          {/* Sample Pages for users to read */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <label className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-600" />
                  বইয়ের পড়ার পৃষ্ঠা / স্যাম্পল পেজ
                </label>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ব্যবহারকারীদের পড়ার জন্য বইয়ের কয়েকটি পৃষ্ঠা আপলোড করুন
                </p>
              </div>
              <button
                type="button"
                onClick={() => samplePagesInputRef.current?.click()}
                disabled={uploadingPages}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {uploadingPages ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{pagesUploadProgress || 'আপলোড হচ্ছে...'}</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>+ পৃষ্ঠা যোগ করুন</span>
                  </>
                )}
              </button>
              <input
                ref={samplePagesInputRef}
                type="file"
                multiple
                accept="image/*"
                onChange={handleUploadSamplePages}
                className="hidden"
              />
            </div>

            {/* List of uploaded pages */}
            {form.samplePages && form.samplePages.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                  <span>মোট {form.samplePages.length}টি পৃষ্ঠা যোগ করা হয়েছে:</span>
                  <span className="text-[10.5px] text-slate-400">তীর বাটন দিয়ে পৃষ্ঠার ক্রম সাজান</span>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1.5 pt-0.5">
                  {form.samplePages.map((pageUrl, idx) => (
                    <div
                      key={idx}
                      className="relative group shrink-0 w-20 bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden flex flex-col"
                    >
                      <div className="w-full aspect-[3/4] bg-slate-100 relative overflow-hidden flex items-center justify-center">
                        <img
                          src={pageUrl}
                          alt={`Page ${idx + 1}`}
                          className="w-full h-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveSamplePage(idx)}
                          className="absolute top-1 right-1 w-5 h-5 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow cursor-pointer"
                          title="পৃষ্ঠাটি মুছে ফেলুন"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="p-0.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[9.5px] text-slate-600 font-bold">
                        <button
                          type="button"
                          onClick={() => handleMoveSamplePage(idx, idx - 1)}
                          disabled={idx === 0}
                          className="p-0.5 hover:bg-slate-200 rounded disabled:opacity-20 cursor-pointer"
                          title="বামে সরান"
                        >
                          <ChevronLeft className="w-2.5 h-2.5" />
                        </button>
                        <span>পৃ. {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleMoveSamplePage(idx, idx + 1)}
                          disabled={idx === form.samplePages.length - 1}
                          className="p-0.5 hover:bg-slate-200 rounded disabled:opacity-20 cursor-pointer"
                          title="ডানে সরান"
                        >
                          <ChevronRight className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div
                onClick={() => samplePagesInputRef.current?.click()}
                className="p-3 border-2 border-dashed border-slate-200 rounded-lg text-center cursor-pointer hover:bg-white hover:border-emerald-400 transition-colors"
              >
                <BookOpen className="w-5 h-5 text-slate-300 mx-auto mb-1" />
                <p className="text-xs text-slate-500 font-medium">কোনো নমুনা পৃষ্ঠা যুক্ত করা হয়নি</p>
                <p className="text-[10.5px] text-emerald-600 font-bold mt-0.5">+ বইটির কিছু পৃষ্ঠা আপলোড করতে এখানে ক্লিক করুন</p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">মূল্য (৳) *</label>
            <input
              type="text"
              inputMode="decimal"
              value={form.price}
              onChange={e => {
                let val = e.target.value;
                val = toEnglishDigits(val);
                setForm(prev => ({ ...prev, price: val }));
                if (formErrors.price) setFormErrors(prev => ({ ...prev, price: false }));
              }}
              onFocus={(e) => {
                if (e.target.value === '0') {
                  setForm(prev => ({ ...prev, price: '' }));
                }
              }}
              onBlur={(e) => {
                if (e.target.value === '') {
                  setForm(prev => ({ ...prev, price: '0' }));
                }
              }}
              placeholder="0"
              lang="en"
              className={`w-full px-4 py-3 text-lg font-medium bg-slate-50 border ${formErrors.price ? 'border-red-500 ring-1 ring-red-500' : 'border-slate-200'} rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`} 
            />
          </div>
          <div className="flex gap-4">
            <div className="flex-1">
              <label className="block text-sm font-bold text-slate-700 mb-2">মজুদ <span className="text-slate-400 font-normal text-xs">(ঐচ্ছিক)</span></label>
              <input
                type="text"
                inputMode="numeric"
                value={form.stock}
                onChange={e => setForm(prev => ({ ...prev, stock: toEnglishDigits(e.target.value) }))}
                placeholder="0"
                lang="en"
                className="w-full px-4 py-3 text-lg font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
            </div>
            <div className="w-1/3">
              <label className="block text-sm font-bold text-slate-700 mb-2">একক</label>
              <select 
                value={form.unit} 
                onChange={e => setForm(prev => ({ ...prev, unit: e.target.value }))}
                className="w-full px-4 py-3 text-lg font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all cursor-pointer">
                <option value="টি">টি</option>
                <option value="জন">জন</option>
                <option value="ডজন">ডজন</option>
                <option value="পিস">পিস</option>
                <option value="কপি">কপি</option>
                <option value="সেট">সেট</option>
                <option value="বক্স">বক্স</option>
                <option value="প্যাকেট">প্যাকেট</option>
              </select>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <label className="block text-sm font-bold text-slate-700 mb-2">পণ্যের ওজন (কেজি) <span className="text-slate-400 font-normal text-xs">(ডিফল্ট ০.২৫ কেজি বা ২৫০ গ্রাম)</span></label>
              <input
                type="text"
                inputMode="decimal"
                value={form.weight}
                onChange={e => setForm(prev => ({ ...prev, weight: toEnglishDigits(e.target.value) }))}
                placeholder="0.25"
                lang="en"
                className="w-full px-4 py-3 text-lg font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>
          </div>

          {error && <p className="text-red-600 text-sm bg-red-50 p-3 rounded-lg border border-red-100 font-medium">{error}</p>}
          <div className="flex gap-3 pt-4">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2.5 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors font-medium">বাতিল</button>
            <button type="submit" disabled={loading || uploadingImage} className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold disabled:opacity-60">
              {uploadingImage ? 'ছবি আপলোড হচ্ছে...' : loading ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UpdateStockModal({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: () => void }) {
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quantity || isNaN(Number(quantity))) { setError('সঠিক পরিমাণ দিন।'); return; }
    setLoading(true);
    const res = await fetch(`/api/store/products/${product.id}/stock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: Number(quantity), reason }),
    });
    setLoading(false);
    if (res.ok) { onSaved(); onClose(); }
    else { const d = await res.json().catch(() => ({})); setError(d.error || 'আপডেট করতে সমস্যা হয়েছে'); }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h2 className="text-xl font-bold text-slate-800">স্টক আপডেট</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 mb-2 text-sm">
            বর্তমান মজুদ: <span className="font-bold text-lg text-slate-800 ml-2">{product.stock}</span> {product.unit}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">যোগ করার পরিমাণ (+/-) *</label>
            <input type="number" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="+50 অথবা -10"
              className="w-full px-4 py-3 text-lg font-bold border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
            <p className="text-xs text-slate-500 mt-2">কমানোর জন্য আগে মাইনাস (-) চিহ্ন দিন</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">কারণ / নোট</label>
            <input type="text" value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. নতুন পণ্য এসেছে"
              className="w-full px-4 py-3 text-lg border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50" />
          </div>
          {error && <p className="text-red-600 text-sm bg-red-50 p-3 rounded-lg">{error}</p>}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors">বাতিল</button>
            <button type="submit" disabled={loading} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold disabled:opacity-60">
              {loading ? 'আপডেট হচ্ছে...' : 'আপডেট করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function StockHistoryModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/store/products/${product.id}/stock`)
      .then(r => r.json())
      .then(d => { setHistory(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [product.id]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-slate-100 flex-shrink-0">
          <div>
            <h2 className="text-xl font-bold text-slate-800">স্টক ইতিহাস</h2>
            <p className="text-sm text-slate-500 mt-1">{product.name} (বর্তমান মজুদ: {product.stock})</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <p className="text-center py-10 text-slate-500">লোড হচ্ছে...</p>
          ) : history.length === 0 ? (
            <p className="text-center py-10 text-slate-500">কোনো ইতিহাস পাওয়া যায়নি</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map(h => (
                <div key={h.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-800">{h.reason || 'স্টক আপডেট'}</p>
                    <p className="text-xs text-slate-500 mt-1">{new Date(h.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })}</p>
                  </div>
                  <div className={`px-3 py-1 rounded-lg font-bold ${h.quantity > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                    {h.quantity > 0 ? '+' : ''}{h.quantity}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PrintBarcodeModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const [quantity, setQuantity] = useState('12');
  const code = cleanBarcodeValue(product.barcode) || product.id;
  
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 print:p-0 print:bg-white print:block print:relative">
      {/* Non-printable modal UI */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden print:hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="font-bold text-slate-800 flex items-center gap-2"><Printer className="w-5 h-5 text-blue-600"/> লেবেল প্রিন্ট</h3>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full"><X className="w-5 h-5"/></button>
        </div>
        <div className="p-6 overflow-y-auto">
          <div className="flex items-center gap-4 mb-6">
            <label className="font-medium text-slate-700">কপি প্রিন্ট করবেন:</label>
            <input 
              type="number" 
              value={quantity} 
              onChange={e => setQuantity(e.target.value)} 
              className="w-24 px-3 py-2 border border-slate-200 rounded-lg text-center font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>
          
          <div className="bg-slate-100 p-6 rounded-xl text-center">
             <p className="text-sm text-slate-500 mb-2">প্রিভিউ (১টি লেবেল)</p>
             <div className="bg-white w-[50mm] h-[25mm] mx-auto border border-slate-200 shadow-sm flex flex-col items-center justify-center p-1">
               <p className="text-[10px] font-bold text-slate-800 line-clamp-1 leading-tight text-center">{product.name}</p>
               <img src={`https://barcodeapi.org/api/128/${encodeURIComponent(code)}`} className="h-6 object-contain my-0.5 grayscale" alt="Barcode" />
               <p className="text-[10px] font-black text-slate-800 leading-tight">৳{product.price}</p>
             </div>
             <p className="text-xs text-slate-500 mt-4">প্রিন্ট বাটনে ক্লিক করলে {quantity} টি লেবেলের একটি গ্রিড প্রিন্ট হবে।</p>
          </div>
        </div>
        <div className="p-4 border-t border-slate-100 flex gap-3 bg-slate-50">
          <button onClick={onClose} className="flex-1 py-2.5 text-slate-600 bg-white border border-slate-200 font-bold rounded-xl hover:bg-slate-100 transition-colors">বাতিল</button>
          <button onClick={handlePrint} className="flex-1 py-2.5 text-white bg-blue-600 font-bold rounded-xl hover:bg-blue-700 shadow flex items-center justify-center gap-2 transition-colors">
            <Printer className="w-4 h-4"/> প্রিন্ট করুন
          </button>
        </div>
      </div>

      {/* Printable Area - Only visible when printing */}
      <div className="hidden print:flex print:flex-wrap print:gap-[2mm] print:w-full print:m-0 print:p-0">
        {Array.from({ length: Number(quantity) || 1 }).map((_, i) => (
          <div key={i} className="w-[50mm] h-[25mm] border border-black/20 flex flex-col items-center justify-center p-1 m-0 break-inside-avoid">
             <p className="text-[9px] font-bold text-black line-clamp-1 leading-tight text-center max-w-[48mm] truncate overflow-hidden">{product.name}</p>
             <img src={`https://barcodeapi.org/api/128/${encodeURIComponent(code)}`} className="h-6 w-[45mm] object-contain my-[1px]" alt="Barcode" />
             <p className="text-[9px] font-black text-black leading-tight">Price: ৳{product.price}</p>
          </div>
        ))}
      </div>
      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          body > *:not(.print-wrapper) { display: none !important; }
          .print-wrapper { display: block !important; }
          @page { size: auto; margin: 0mm; }
        }
      `}} />
    </div>
  );
}

function ManageSamplePagesModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pages, setPages] = useState<string[]>(
    Array.isArray(product.samplePages) ? [...product.samplePages] : []
  );
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setError('');
    setUploadProgress(`০/${files.length} আপলোড হচ্ছে...`);

    const uploadedUrls: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress(`${i + 1}/${files.length} আপলোড হচ্ছে...`);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'products/samples');

      try {
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.url) {
          uploadedUrls.push(data.url);
        } else {
          setError(data.error || 'একটি বা একাধিক ফাইল আপলোড হতে ব্যর্থ হয়েছে');
        }
      } catch (err: any) {
        setError('আপলোড এরর: ' + (err.message || ''));
      }
    }

    if (uploadedUrls.length > 0) {
      setPages(prev => [...prev, ...uploadedUrls]);
    }

    setUploading(false);
    setUploadProgress('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removePage = (indexToRemove: number) => {
    setPages(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const movePage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= pages.length) return;
    setPages(prev => {
      const next = [...prev];
      const [item] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, item);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/store/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          samplePages: pages,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSuccess('পড়ার পৃষ্ঠাগুলো সফলভাবে সংরক্ষণ করা হয়েছে!');
        onSaved();
        setTimeout(() => {
          onClose();
        }, 600);
      } else {
        setError(data.error || 'পৃষ্ঠাগুলো সেভ করতে সমস্যা হয়েছে');
      }
    } catch {
      setError('সার্ভারে সংযোগ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-100 animate-in zoom-in-95"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-emerald-700" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-slate-800 text-base sm:text-lg truncate">
                বইয়ের পড়ার পৃষ্ঠা পরিচালনা
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {product.name} {product.className ? `(${product.className})` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-xs font-bold rounded-xl border border-red-200">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 bg-emerald-50 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-200 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              <span>{success}</span>
            </div>
          )}

          {/* Upload Drop Zone / Button */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="p-6 border-2 border-dashed border-emerald-300 hover:border-emerald-500 rounded-2xl bg-emerald-50/30 hover:bg-emerald-50/60 text-center cursor-pointer transition-all flex flex-col items-center justify-center group"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleUpload}
              className="hidden"
            />
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 group-hover:bg-emerald-200 text-emerald-700 flex items-center justify-center mb-2 transition-colors shadow-2xs">
              {uploading ? (
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              ) : (
                <UploadCloud className="w-6 h-6" />
              )}
            </div>
            <p className="text-sm font-bold text-slate-800">
              {uploading ? uploadProgress : "বইয়ের নতুন পড়ার পৃষ্ঠা আপলোড করতে ক্লিক করুন"}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              একসাথে একাধিক ছবি (JPG, PNG) নির্বাচন করতে পারেন
            </p>
          </div>

          {/* Page list */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700">
                যুক্ত করা পৃষ্ঠাগুলো (মোট {pages.length}টি)
              </span>
              <span className="text-[11px] text-slate-400">
                বামে-ডানে বাটন দিয়ে ক্রম সাজান
              </span>
            </div>

            {pages.length === 0 ? (
              <div className="p-8 text-center text-slate-400 border border-slate-200 rounded-2xl bg-slate-50/50">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-medium">এখনো কোনো পড়ার পৃষ্ঠা আপলোড করা হয়নি</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {pages.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative group bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs flex flex-col"
                  >
                    <div className="aspect-[3/4] bg-slate-100 relative overflow-hidden flex items-center justify-center">
                      <img
                        src={url}
                        alt={`Page ${idx + 1}`}
                        className="w-full h-full object-contain p-1"
                      />
                      {/* Delete button */}
                      <button
                        type="button"
                        onClick={() => removePage(idx)}
                        className="absolute top-1 right-1 w-6 h-6 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center shadow transition-all active:scale-95 cursor-pointer"
                        title="পৃষ্ঠাটি বাদ দিন"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Footer / Reorder */}
                    <div className="p-1.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => movePage(idx, idx - 1)}
                        disabled={idx === 0}
                        className="p-1 hover:bg-slate-200 rounded disabled:opacity-20 cursor-pointer"
                        title="বামে সরান"
                      >
                        <ChevronLeft className="w-3 h-3 text-slate-600" />
                      </button>
                      <span className="text-[11px] font-bold text-slate-700">
                        পৃ. {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => movePage(idx, idx + 1)}
                        disabled={idx === pages.length - 1}
                        className="p-1 hover:bg-slate-200 rounded disabled:opacity-20 cursor-pointer"
                        title="ডানে সরান"
                      >
                        <ChevronRight className="w-3 h-3 text-slate-600" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 rounded-xl hover:bg-slate-200/60 transition-colors"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || uploading}
            className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>সংরক্ষণ হচ্ছে...</span>
              </>
            ) : (
              <span>সংরক্ষণ করুন</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function ActionDropdown({ product, allProducts = [], onUpdate }: { product: Product; allProducts?: Product[]; onUpdate: () => void }) {
  const [open, setOpen] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showStockUpdate, setShowStockUpdate] = useState(false);
  const [showStockHistory, setShowStockHistory] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [showSamplePages, setShowSamplePages] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const deleteProduct = async () => {
    if (!confirm(`"${product.name}" মুছে দিতে চান?`)) return;
    try {
      const res = await fetch(`/api/store/products/${product.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error || data.details || 'পণ্যটি মুছে ফেলতে সমস্যা হয়েছে');
        return;
      }
      onUpdate();
      setOpen(false);
    } catch (err: any) {
      alert(err.message || 'নেটওয়ার্ক সমস্যা হয়েছে');
    }
  };

  return (
    <div className="relative" ref={ref}>
      {showEdit && <ProductModal product={product} products={allProducts} onClose={() => setShowEdit(false)} onSaved={onUpdate} />}
      {showSamplePages && <ManageSamplePagesModal product={product} onClose={() => setShowSamplePages(false)} onSaved={onUpdate} />}
      {showStockUpdate && <UpdateStockModal product={product} onClose={() => setShowStockUpdate(false)} onSaved={onUpdate} />}
      {showStockHistory && <StockHistoryModal product={product} onClose={() => setShowStockHistory(false)} />}
      {showPrint && (
        <div className="print-wrapper fixed inset-0 z-[100] bg-white">
          <PrintBarcodeModal product={product} onClose={() => setShowPrint(false)} />
        </div>
      )}
      <button onClick={() => setOpen(!open)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg transition-colors">
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-44 bg-white shadow-xl rounded-xl border border-slate-100 z-20 overflow-hidden">
          <button onClick={() => { setShowStockUpdate(true); setOpen(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
            <TrendingUp className="w-4 h-4 text-emerald-500" /> স্টক আপডেট
          </button>
          <button onClick={() => { setShowStockHistory(true); setOpen(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
            <Clock className="w-4 h-4 text-amber-500" /> স্টক ইতিহাস
          </button>
          <div className="border-t border-slate-100" />
          <button onClick={() => { setShowSamplePages(true); setOpen(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-emerald-800 hover:bg-emerald-50 transition-colors font-semibold">
            <BookOpen className="w-4 h-4 text-emerald-600" /> পড়ার পৃষ্ঠা পরিচালনা ({product.samplePages?.length || 0})
          </button>
          <div className="border-t border-slate-100" />
          <button onClick={() => { setShowPrint(true); setOpen(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
            <Printer className="w-4 h-4 text-slate-500" /> লেবেল প্রিন্ট
          </button>
          <div className="border-t border-slate-100" />
          <button onClick={() => { setShowEdit(true); setOpen(false); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors">
            <Edit className="w-4 h-4 text-blue-500" /> সম্পাদনা
          </button>
          <div className="border-t border-slate-100" />
          <button onClick={deleteProduct} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors">
            <Trash2 className="w-4 h-4" /> মুছে দিন
          </button>
        </div>
      )}
    </div>
  );
}

export default function StockTab({
  storeCategory = 'all',
  onCategoryChange,
}: {
  storeCategory?: 'all' | 'stationary' | 'question';
  onCategoryChange?: (cat: 'all' | 'stationary' | 'question') => void;
}) {
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [allCategories, setAllCategories] = useState<{id:string, name:string, isClassWise?:boolean}[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | undefined>(undefined);
  const [samplePagesProduct, setSamplePagesProduct] = useState<Product | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: keyof Product, direction: 'asc' | 'desc' } | null>(null);

  const handleSort = (key: keyof Product) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch(`/api/store/categories?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      setAllCategories(Array.isArray(data) ? data : []);
    } catch { setAllCategories([]); }
  };

  const fetchProducts = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch(`/api/store/products?includeAcademic=true&t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setFetchError(data?.error || 'স্টক লোড করা যায়নি');
        setAllProducts([]);
      } else {
        setAllProducts(Array.isArray(data) ? data : []);
      }
    } catch {
      setFetchError('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে');
      setAllProducts([]);
    }
    setLoading(false);
  };

  useEffect(() => { fetchProducts(); fetchCategories(); }, []);

  // Reset sub-filters when global storeCategory switches
  useEffect(() => {
    setFilterCategory('');
    setFilterClass('');
  }, [storeCategory]);

  // Filter categories based on storeCategory
  const categories = useMemo(() => {
    if (storeCategory === 'question') {
      const qCats = allCategories.filter(c => {
        const cName = String(c.name || '').toLowerCase();
        return cName.includes('প্রশ্ন') || cName.includes('question');
      });
      return qCats.length > 0 ? qCats : allCategories;
    }
    if (storeCategory === 'stationary') {
      return allCategories.filter(c => {
        const cName = String(c.name || '').toLowerCase();
        return !cName.includes('প্রশ্ন') && !cName.includes('question');
      });
    }
    return allCategories;
  }, [allCategories, storeCategory]);

  // Products filtered by storeCategory
  const categoryProducts = useMemo(() => {
    if (storeCategory === 'question') {
      return allProducts.filter(p => isQuestionProduct(p));
    }
    if (storeCategory === 'stationary') {
      return allProducts.filter(p => !isQuestionProduct(p));
    }
    return allProducts;
  }, [allProducts, storeCategory]);

  const filtered = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    const qEn = toEnglishDigits(qLower);

    return categoryProducts.filter(p => {
      const pCode = cleanBarcodeValue(p.barcode);
      const pCodeLower = pCode.toLowerCase();
      const pCodeEn = toEnglishDigits(pCodeLower);

      const pName = String(p.name || '').toLowerCase();
      const pCatStr = String(p.category || '');
      const pCatLower = pCatStr.toLowerCase();
      const pIdLower = String(p.id || '').toLowerCase();

      const matchesSearch =
        !qLower ||
        pName.includes(qLower) ||
        pCodeLower.includes(qLower) ||
        pCodeEn.includes(qEn) ||
        pCatLower.includes(qLower) ||
        pIdLower.includes(qLower);

      const pCats = pCatStr.split(',').map(s => s.trim()).filter(Boolean);
      const matchesCat = filterCategory === '' || pCats.includes(filterCategory) || pCatStr.includes(filterCategory);
      const matchesClass = filterClass === '' || p.className === filterClass;

      return matchesSearch && matchesCat && matchesClass;
    });
  }, [categoryProducts, searchTerm, filterCategory, filterClass]);

  const currentCategoryProducts = filterCategory ? categoryProducts.filter((p: Product) => p.category.includes(filterCategory) && p.className) : [];
  const uniqueClasses: string[] = Array.from(new Set(currentCategoryProducts.map((p: Product) => p.className).filter((c): c is string => Boolean(c)))).sort((a, b) => {
    const rankA = getClassRank(a);
    const rankB = getClassRank(b);
    if (rankA !== rankB) return rankA - rankB;
    return a.localeCompare(b, 'bn');
  });

  const stockStatus = (stock: number) => {
    if (stock === 0) return { label: 'মজুদ শেষ', class: 'bg-red-100 text-red-700' };
    if (stock < 20) return { label: 'মজুদ কম', class: 'bg-amber-100 text-amber-700' };
    return { label: 'মজুদ আছে', class: 'bg-emerald-100 text-emerald-700' };
  };

  const sortedFiltered = useMemo(() => {
    if (!sortConfig) return filtered;
    const { key, direction } = sortConfig;

    return [...filtered].sort((a, b) => {
      if (key === 'barcode') {
        const codeA = toEnglishDigits(cleanBarcodeValue(a.barcode));
        const codeB = toEnglishDigits(cleanBarcodeValue(b.barcode));
        if (!codeA && codeB) return 1;
        if (codeA && !codeB) return -1;
        const cmp = codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
        return direction === 'asc' ? cmp : -cmp;
      }

      let aVal: any = a[key] ?? '';
      let bVal: any = b[key] ?? '';
      if (typeof aVal === 'string') aVal = aVal.toLowerCase();
      if (typeof bVal === 'string') bVal = bVal.toLowerCase();
      if (aVal < bVal) return direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filtered, sortConfig]);

  const sortIcon = (key: keyof Product) => {
    if (sortConfig?.key !== key) return null;
    return <span className="inline-block ml-1 text-blue-600">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>;
  };

  return (
    <div className="flex flex-col gap-6 animate-in fade-in duration-300">
      {showModal && <ProductModal onClose={() => {setShowModal(false); setEditingProduct(undefined);}} onSaved={fetchProducts} product={editingProduct} products={allProducts} defaultCategory={filterCategory} defaultClass={filterClass} />}
      {samplePagesProduct && (
        <ManageSamplePagesModal
          product={samplePagesProduct}
          onClose={() => setSamplePagesProduct(null)}
          onSaved={fetchProducts}
        />
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex gap-2 w-full sm:w-auto flex-1">
          <div className="flex gap-2 flex-1 flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
              <input type="text" placeholder="পণ্যের নাম বা আইডি দিয়ে খুঁজুন..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all" />
            </div>
          </div>
          <button onClick={() => setShowModal(true)} className="sm:hidden flex-shrink-0 flex items-center justify-center w-10 h-10 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm">
            <Plus className="w-5 h-5" />
          </button>
        </div>
        <div className="hidden sm:flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => {
            const csv = ['আইডি,পণ্য,ক্যাটাগরি,মূল্য,মজুদ', ...filtered.map(p => `${cleanBarcodeValue(p.barcode)},${p.name},"${p.category}",${p.price},${p.stock}`)].join('\n');
            const a = document.createElement('a'); a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
            a.download = 'stock.csv'; a.click();
          }} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
            <Download className="w-4 h-4" /> এক্সপোর্ট
          </button>
          <button onClick={() => setShowCategoryModal(true)} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
            <List className="w-4 h-4" /> ক্যাটাগরি
          </button>
          <button onClick={() => setShowModal(true)} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-sm">
            <Plus className="w-4 h-4" /> নতুন পণ্য
          </button>
        </div>
      </div>
      
      {/* Horizontal Category Tabs */}
      <div className="w-full overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <div className="flex items-center gap-2 w-max px-1">
          <button
            onClick={(e) => {
              setFilterCategory('');
              setFilterClass('');
              e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }}
            className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors border ${filterCategory === '' ? 'bg-blue-600 border-blue-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
          >
            সকল
          </button>
          {categories.map(c => (
            <button
              key={c.id}
              onClick={(e) => {
                setFilterCategory(c.name);
                setFilterClass('');
                e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
              }}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors border ${filterCategory === c.name ? 'bg-blue-600 border-blue-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Horizontal Class Tabs */}
      {filterCategory && uniqueClasses.length > 0 && (
        <div className="w-full overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="flex items-center gap-2 w-max px-1">
            <button
              onClick={(e) => {
                setFilterClass('');
                e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors border ${filterClass === '' ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
              সকল ক্লাস
            </button>
            {uniqueClasses.map(cls => (
              <button
                key={cls}
                onClick={(e) => {
                  setFilterClass(cls!);
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors border ${filterClass === cls ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="md:border md:border-slate-200 md:rounded-xl overflow-visible md:overflow-hidden md:bg-white">
        {/* Desktop Table */}
        <div className="hidden md:block overflow-auto max-h-[calc(100vh-310px)] min-h-[350px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 shadow-2xs">
              <tr className="bg-slate-50/95 backdrop-blur-xs text-slate-500 text-sm">
                <th className="px-4 py-4 font-medium w-16 text-center">ছবি</th>
                <th onClick={() => handleSort('barcode')} className="px-4 py-4 font-medium cursor-pointer hover:bg-slate-200 select-none w-28">আইডি / কোড {sortIcon('barcode')}</th>
                <th onClick={() => handleSort('name')} className="px-4 py-4 font-medium cursor-pointer hover:bg-slate-200 select-none">পণ্যের নাম {sortIcon('name')}</th>
                <th onClick={() => handleSort('category')} className="px-4 py-4 font-medium cursor-pointer hover:bg-slate-200 select-none">ক্যাটাগরি {sortIcon('category')}</th>
                <th onClick={() => handleSort('price')} className="px-4 py-4 font-medium cursor-pointer hover:bg-slate-200 select-none">মূল্য (৳) {sortIcon('price')}</th>
                <th onClick={() => handleSort('stock')} className="px-4 py-4 font-medium cursor-pointer hover:bg-slate-200 select-none">মজুদ {sortIcon('stock')}</th>
                <th className="px-4 py-4 font-medium">স্ট্যাটাস</th>
                <th className="px-4 py-4 font-medium text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr><td colSpan={8} className="px-6 py-12 text-center text-slate-400">লোড হচ্ছে...</td></tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-600 font-semibold">
                      {fetchError
                        ? fetchError
                        : storeCategory === 'question' && allProducts.length > 0
                          ? 'বর্তমানে উপরের "প্রশ্নপত্র" ফিল্টার চালু থাকায় বইগুলো লুকানো আছে।'
                          : 'কোনো পণ্য পাওয়া যায়নি।'}
                    </p>
                    <div className="mt-3 flex items-center justify-center gap-3 flex-wrap">
                      {fetchError && (
                        <button onClick={fetchProducts} className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer">
                          পুনরায় চেষ্টা করুন
                        </button>
                      )}
                      {(storeCategory !== 'all' || filterCategory || filterClass || searchTerm) && (
                        <button
                          onClick={() => {
                            setSearchTerm('');
                            setFilterCategory('');
                            setFilterClass('');
                            onCategoryChange?.('all');
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                        >
                          সকল বই ও পণ্য দেখুন
                        </button>
                      )}
                      <button onClick={() => setShowModal(true)} className="text-sm text-blue-600 hover:underline cursor-pointer">+ নতুন পণ্য যোগ করুন</button>
                    </div>
                  </td>
                </tr>
              ) : sortedFiltered.map(product => {
                const status = stockStatus(product.stock);
                const pCode = cleanBarcodeValue(product.barcode);
                return (
                  <tr key={product.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex justify-center">
                        <ProductThumbnail src={product.imageUrl} alt={product.name} className="w-10 h-10" />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {pCode ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-bold text-xs font-mono">
                          {pCode}
                        </span>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-800">
                      <div>
                        <span>{product.name}</span>
                        {product.className && (
                          <span className="text-xs text-indigo-600 font-medium ml-1.5">[{product.className}]</span>
                        )}
                        <span className="text-xs text-slate-400 font-normal ml-1.5">({product.weight ?? 0.25} কেজি)</span>
                      </div>
                      <div className="mt-1">
                        <button
                          type="button"
                          onClick={() => setSamplePagesProduct(product)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                            product.samplePages && product.samplePages.length > 0
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                          }`}
                          title="পড়ার নমুনা পৃষ্ঠা আপলোড বা পরিবর্তন করুন"
                        >
                          <BookOpen className="w-3 h-3 text-emerald-600" />
                          <span>
                            {product.samplePages && product.samplePages.length > 0
                              ? `পড়ার পৃষ্ঠা (${product.samplePages.length}টি)`
                              : "+ পড়ার পৃষ্ঠা যোগ"}
                          </span>
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{product.category}</td>
                    <td className="px-4 py-3 font-semibold text-slate-700">{product.price} ৳</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{product.stock} {product.unit}</td>
                    <td className="px-4 py-3"><span className={`px-3 py-1 rounded-full text-xs font-medium ${status.class}`}>{status.label}</span></td>
                    <td className="px-4 py-3 text-right"><ActionDropdown product={product} allProducts={allProducts} onUpdate={fetchProducts} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        
        {/* Mobile Cards */}
        <div className="md:hidden flex flex-col gap-3 min-h-[350px]">
          {loading ? (
            <div className="p-8 text-center text-slate-400">লোড হচ্ছে...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center bg-white border border-slate-200 rounded-xl">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-600 text-sm font-semibold">
                {fetchError
                  ? fetchError
                  : storeCategory === 'question' && allProducts.length > 0
                    ? 'উপরে "প্রশ্নপত্র" ফিল্টার চালু থাকায় বইগুলো লুকানো আছে।'
                    : 'কোনো পণ্য পাওয়া যায়নি।'}
              </p>
              <div className="mt-3 flex flex-col items-center gap-2">
                {fetchError && (
                  <button onClick={fetchProducts} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">
                    পুনরায় চেষ্টা করুন
                  </button>
                )}
                {(storeCategory !== 'all' || filterCategory || filterClass || searchTerm) && (
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setFilterCategory('');
                      setFilterClass('');
                      onCategoryChange?.('all');
                    }}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                  >
                    সকল বই ও পণ্য দেখুন
                  </button>
                )}
                <button onClick={() => setShowModal(true)} className="text-sm text-blue-600 hover:underline">+ নতুন পণ্য যোগ করুন</button>
              </div>
            </div>
          ) : sortedFiltered.map(product => {
            const status = stockStatus(product.stock);
            const pCode = cleanBarcodeValue(product.barcode);
            return (
              <div key={product.id} className="p-4 flex flex-col gap-3 bg-white border border-slate-200 rounded-xl shadow-sm">
                <div className="flex justify-between items-start gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <ProductThumbnail src={product.imageUrl} alt={product.name} className="w-12 h-12" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {pCode && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold font-mono">
                            আইডি: {pCode}
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${status.class}`}>{status.label}</span>
                      </div>
                      <p className="font-bold text-slate-800 text-base leading-snug">{product.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {product.category}{product.className ? ` • ${product.className}` : ''}
                      </p>
                      <div className="mt-1.5">
                        <button
                          type="button"
                          onClick={() => setSamplePagesProduct(product)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                            product.samplePages && product.samplePages.length > 0
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                          }`}
                          title="পড়ার নমুনা পৃষ্ঠা আপলোড বা পরিবর্তন করুন"
                        >
                          <BookOpen className="w-3 h-3 text-emerald-600" />
                          <span>
                            {product.samplePages && product.samplePages.length > 0
                              ? `পড়ার পৃষ্ঠা (${product.samplePages.length}টি)`
                              : "+ পড়ার পৃষ্ঠা যোগ"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <ActionDropdown product={product} allProducts={allProducts} onUpdate={fetchProducts} />
                </div>

                <div className="h-px w-full bg-slate-100 my-0.5" />

                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs text-slate-400 mb-0.5">মূল্য</p>
                    <p className="font-bold text-blue-600 text-lg">{product.price} ৳</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400 mb-0.5">বর্তমান মজুদ</p>
                    <p className="font-bold text-slate-700 text-lg">{product.stock} <span className="text-sm font-normal text-slate-500">{product.unit}</span></p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <CategoryManagementModal
        open={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        onCategoriesUpdated={() => {
          fetchCategories();
          fetchProducts();
        }}
      />
    </div>
  );
}
