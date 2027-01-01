'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  INITIAL_ACTIVITIES,
  INITIAL_ATTRIBUTES,
  INITIAL_CAPTURES,
  INITIAL_CATEGORIES,
  INITIAL_COLLECTIONS,
  INITIAL_MEDIA,
  INITIAL_MEDIA_FOLDERS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PRODUCTS,
  INITIAL_PROJECTS,
  INITIAL_SETTINGS,
  INITIAL_SYNC_JOBS,
  INITIAL_USERS,
  INITIAL_VARIANTS,
  IMAGES,
} from './seed-data';
import { nowFormatted } from './format';
import type {
  ActivityLog,
  AttributeItem,
  BOQItem,
  CaptureItem,
  CategoryNode,
  CollectionItem,
  CostItem,
  MediaAsset,
  MediaCategory,
  MediaFolder,
  MediaFolderConfig,
  Model3DTier,
  NotificationItem,
  Product,
  ProductStatus,
  ProjectBOQ,
  SyncJob,
  SystemSettings,
  TeamUser,
  ToastItem,
  UserRole,
  UserStatus,
  VariantItem,
  VerificationStatus,
} from './types';

const STORAGE_KEY = 'va-product-hub-state-v1';

interface PersistedState {
  products: Product[];
  captures: CaptureItem[];
  categories: CategoryNode[];
  variants: VariantItem[];
  collections: CollectionItem[];
  attributes: AttributeItem[];
  media: MediaAsset[];
  mediaFolders: MediaFolderConfig[];
  projects: ProjectBOQ[];
  syncJobs: SyncJob[];
  users: TeamUser[];
  settings: SystemSettings;
  activities: ActivityLog[];
  notifications: NotificationItem[];
  activeUserId?: string;
}

const DEFAULT_STATE: PersistedState = {
  products: INITIAL_PRODUCTS,
  captures: INITIAL_CAPTURES,
  categories: INITIAL_CATEGORIES,
  variants: INITIAL_VARIANTS,
  collections: INITIAL_COLLECTIONS,
  attributes: INITIAL_ATTRIBUTES,
  media: INITIAL_MEDIA,
  mediaFolders: INITIAL_MEDIA_FOLDERS,
  projects: INITIAL_PROJECTS,
  syncJobs: INITIAL_SYNC_JOBS,
  users: INITIAL_USERS,
  settings: INITIAL_SETTINGS,
  activities: INITIAL_ACTIVITIES,
  notifications: INITIAL_NOTIFICATIONS,
  activeUserId: INITIAL_USERS[0]?.id || 'usr-1',
};

function computeProductReadiness(
  product: Product,
  settings: SystemSettings
): { completeness: number; status: ProductStatus } {
  const hasCoreInfo =
    Boolean(product.name.trim()) &&
    Boolean(product.sku.trim()) &&
    Boolean(product.material.trim()) &&
    Boolean(product.dimensions.trim());
  const totalCost = product.costItems.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const hasCost = totalCost > 0 && product.costItems.every((c) => Number(c.amount) > 0);
  const hasRetail = product.retailPrice > 0;
  const hasActual =
    product.verificationStatus === 'approved' ||
    (product.verificationStatus !== 'revision' &&
      (Boolean(product.actualImage) ||
        (Array.isArray(product.actualImages) && product.actualImages.length > 0)));
  const has3D = product.has3D;

  let score = 0;
  if (hasCoreInfo) score += 30;
  if (hasCost) score += 25;
  else if (totalCost > 0) score += 12;
  if (hasRetail) score += 15;
  if (hasActual) score += 20;
  if (has3D) score += 10;

  const completeness = Math.min(100, Math.max(0, score));

  let status: ProductStatus = 'ready';
  if (settings.requireCostAndSpecs && (!hasCoreInfo || !hasCost || !hasRetail)) {
    status = 'missing_info';
  } else if (settings.requireActualPhoto && !hasActual) {
    status = 'missing_actual';
  } else if (
    settings.require3DForLightingAndFurniture &&
    (product.category === 'Đèn Decor' || product.category === 'Nội thất gỗ') &&
    !has3D
  ) {
    status = 'missing_info';
  }

  return { completeness, status };
}

function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function getCategorySkuCode(category: string, categories: CategoryNode[]): string {
  const normalized = category.trim().toLowerCase();
  const matched = categories.find((c) => c.name.trim().toLowerCase() === normalized);
  if (matched?.code) {
    return matched.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'GEN';
  }
  if (normalized.includes('đèn') || normalized.includes('den')) return 'LGT';
  if (normalized.includes('gốm') || normalized.includes('gom')) return 'CER';
  if (normalized.includes('gỗ') || normalized.includes('go') || normalized.includes('nội thất')) return 'FUR';
  if (normalized.includes('mây') || normalized.includes('may') || normalized.includes('tre')) return 'RAT';
  return 'GEN';
}

function generateProductSku(
  category: string,
  skuPrefix: string,
  existingProducts: Product[],
  categories: CategoryNode[]
): string {
  const catCode = getCategorySkuCode(category, categories);
  const existingSkus = new Set(existingProducts.map((p) => p.sku.toUpperCase()));

  let maxNum = 0;
  existingProducts.forEach((p) => {
    const numMatch = /(\d{3,4})$/.exec(p.sku.trim());
    if (numMatch) {
      const n = Number(numMatch[1]);
      if (p.sku.toUpperCase().includes(`-${catCode}-`) && n > maxNum) {
        maxNum = n;
      }
    }
  });

  const template = (skuPrefix || 'VA-{CAT}-{NUM}').trim();
  const hasPlaceholders = template.includes('{CAT}') || template.includes('{NUM}');
  const cleanPrefix = template.replace(/-+$/, '') || 'VA';

  let seq = maxNum > 0 ? maxNum + 1 : 1;
  while (seq < 99999) {
    const padded = String(seq).padStart(4, '0');
    const candidate = (
      hasPlaceholders
        ? template.replace(/\{CAT\}/g, catCode).replace(/\{NUM\}/g, padded)
        : `${cleanPrefix}-${catCode}-${padded}`
    ).toUpperCase();
    if (!existingSkus.has(candidate)) {
      return candidate;
    }
    seq += 1;
  }
  return `VA-${catCode}-${String(Date.now()).slice(-4)}`;
}

function generateVariantSku(
  parentSku: string,
  attributes: string[],
  existingVariants: VariantItem[]
): string {
  const existingSkus = new Set(existingVariants.map((v) => v.sku.toUpperCase()));
  const firstAttr = stripVietnameseAccents(attributes[0] || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();
  const words = firstAttr.split(/\s+/).filter(Boolean);
  let suffix = 'VAR';
  if (words.length >= 2) {
    suffix = words
      .slice(0, 3)
      .map((w) => w[0])
      .join('');
  } else if (words.length === 1) {
    suffix = words[0].slice(0, 3);
  }
  if (!suffix) suffix = 'VAR';

  const base = `${parentSku.toUpperCase()}-${suffix}`;
  if (!existingSkus.has(base)) return base;

  let seq = 2;
  while (existingSkus.has(`${base}${String(seq).padStart(2, '0')}`)) {
    seq += 1;
  }
  return `${base}${String(seq).padStart(2, '0')}`;
}

function generateCustomBoqSku(existingItems: BOQItem[]): string {
  const existingSkus = new Set(existingItems.map((i) => i.sku.toUpperCase()));
  let seq = 1;
  while (existingSkus.has(`CUSTOM-${String(seq).padStart(2, '0')}`)) {
    seq += 1;
  }
  return `CUSTOM-${String(seq).padStart(2, '0')}`;
}

interface HubToastValue {
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
}

interface HubOverlayValue {
  addProductModalOpen: boolean;
  setAddProductModalOpen: (open: boolean) => void;
  uploadModalOpen: boolean;
  setUploadModalOpen: (open: boolean) => void;
  visualSearchOpen: boolean;
  visualSearchTab: 'visual' | 'qr';
  openVisualSearch: (tab?: 'visual' | 'qr') => void;
  closeVisualSearch: () => void;
}

export interface HubStateSnapshot extends PersistedState {
  hydrated: boolean;
  currentUser: TeamUser;
}

interface HubExternalStore {
  getSnapshot: () => HubStateSnapshot;
  subscribe: (listener: () => void) => () => void;
}

interface HubContextValue extends PersistedState {
  hydrated: boolean;
  currentUser: TeamUser;
  switchActiveUser: (userId: string) => void;
  setAddProductModalOpen: (open: boolean) => void;
  setUploadModalOpen: (open: boolean) => void;
  openVisualSearch: (tab?: 'visual' | 'qr') => void;
  closeVisualSearch: () => void;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  // Product actions
  addProduct: (input: {
    sku?: string;
    name: string;
    category: string;
    subCategory?: string;
    material: string;
    dimensions: string;
    weightKg: number;
    moq: string;
    wholesalePrice: number;
    retailPrice: number;
    materialCost: number;
    laborCost: number;
    packagingCost: number;
    image: string;
    hasActualPhoto: boolean;
    supplier?: string;
  }) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  updateProductCosts: (id: string, costItems: CostItem[], wholesalePrice: number, retailPrice: number) => void;
  updateProduct3DTier: (id: string, tier: Model3DTier) => void;
  updateProductVerification: (
    id: string,
    verification: {
      verificationStatus: VerificationStatus;
      actualDimensions: string;
      actualColor: string;
      supplier: string;
      actualImage?: string;
    }
  ) => void;
  updateProductActualPhotos: (
    id: string,
    photos: string[],
    toastMessage?: string,
    meta?: {
      source?: 'camera' | 'upload' | 'manage';
      addedPhotos?: string[];
    }
  ) => void;
  deleteProduct: (id: string) => void;
  // Capture actions
  addCapture: (input: Omit<CaptureItem, 'id' | 'capturedAt' | 'capturedBy'> & { capturedBy?: string }) => CaptureItem;
  dismissCapture: (id: string) => void;
  convertCaptureToProduct: (id: string) => Product | null;
  // Category actions
  addCategory: (input: { name: string; code?: string; parentId?: string }) => void;
  updateCategory: (id: string, patch: Partial<CategoryNode>) => void;
  deleteCategory: (id: string) => void;
  updateSubCategory: (parentId: string, subId: string, name: string) => void;
  deleteSubCategory: (parentId: string, subId: string) => void;
  // Variant actions
  addVariant: (input: {
    sku?: string;
    productId: string;
    axis?: VariantItem['axis'];
    size?: string;
    dimensions?: string;
    material?: string;
    attributes?: string[];
    price: number;
    status: ProductStatus;
  }) => void;
  updateVariant: (
    id: string,
    patch: Partial<Pick<VariantItem, 'size' | 'dimensions' | 'material' | 'price' | 'status' | 'attributes'>>
  ) => void;
  deleteVariant: (id: string) => void;
  // Collection actions
  addCollection: (input: {
    name: string;
    description: string;
    status: CollectionItem['status'];
    images: [string, string];
  }) => void;
  // Attribute actions
  addAttribute: (input: Omit<AttributeItem, 'id' | 'appliedCount'>) => void;
  toggleAttributeRequired: (id: string) => void;
  deleteAttribute: (id: string) => void;
  // Media actions
  addMediaAsset: (input: Omit<MediaAsset, 'id' | 'uploadedAt'>) => MediaAsset;
  updateMediaAsset: (id: string, patch: Partial<MediaAsset>) => void;
  linkMediaToProduct: (mediaId: string, productId: string) => void;
  reviewMediaAsset: (
    mediaId: string,
    status: 'pending' | 'approved' | 'rejected',
    note?: string
  ) => void;
  approveAndSyncMediaToProduct: (
    mediaId: string,
    productId: string,
    options?: { setAsPrimary?: boolean; note?: string }
  ) => void;
  batchApproveAndSyncMedia: (
    entries: Array<{ mediaId: string; productId: string; note?: string }>
  ) => number;
  deleteMediaAsset: (id: string) => void;
  bulkDeleteMedia: (ids: string[]) => void;
  addMediaFolder: (input: {
    path: string;
    name: string;
    description: string;
    autoRule?: string;
  }) => void;
  deleteMediaFolder: (id: string) => void;
  bulkUpdateMedia: (
    ids: string[],
    patch: { folder?: MediaFolder; category?: MediaCategory; addTags?: string[] }
  ) => void;
  renameMediaTag: (oldTag: string, newTag: string) => void;
  deleteMediaTag: (tag: string) => void;
  // Project / BOQ actions
  addProductsToProject: (projectId: string, productIds: string[]) => void;
  addCustomBOQItem: (projectId: string, item: Omit<BOQItem, 'id' | 'sku'> & { sku?: string }) => void;
  updateBOQItem: (projectId: string, itemId: string, patch: Partial<BOQItem>) => void;
  removeBOQItem: (projectId: string, itemId: string) => void;
  updateProjectMeta: (projectId: string, patch: Partial<ProjectBOQ>) => void;
  // Sync / Import / Export actions
  recordSyncJob: (job: Omit<SyncJob, 'id' | 'timestamp'>) => void;
  importProductsBatch: (rows: Partial<Product>[], mode: string, filename: string) => { created: number; updated: number };
  // User actions
  inviteUser: (input: { name: string; email: string; role: UserRole; department: string }) => void;
  updateUserRole: (id: string, role: UserRole) => void;
  updateUserStatus: (id: string, status: UserStatus) => void;
  // Settings actions
  saveSettings: (patch: Partial<SystemSettings>) => void;
  resetDefaults: () => void;
  // Notification actions
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  // Activity helper
  logActivity: (
    action: string,
    target: string,
    category: ActivityLog['category'],
    actor?: string,
    meta?: { detail?: string; href?: string; role?: string }
  ) => void;
}

export type HubActionsValue = Omit<HubContextValue, keyof PersistedState | 'hydrated' | 'currentUser'>;

const HubContext = createContext<HubContextValue | null>(null);
const HubActionsContext = createContext<HubActionsValue | null>(null);
const HubStoreContext = createContext<HubExternalStore | null>(null);
const HubOverlayContext = createContext<HubOverlayValue | null>(null);
const HubToastContext = createContext<HubToastValue | null>(null);

export function HubProvider({ children }: { children: React.ReactNode }) {
  const [state, setStateRaw] = useState<PersistedState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [addProductModalOpen, setAddProductModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [visualSearchOpen, setVisualSearchOpen] = useState(false);
  const [visualSearchTab, setVisualSearchTab] = useState<'visual' | 'qr'>('visual');
  const latestStateRef = useRef<PersistedState>(state);
  const dirtyRef = useRef(false);
  const listenersRef = useRef(new Set<() => void>());

  const setState = useCallback(
    (updater: PersistedState | ((prev: PersistedState) => PersistedState)) => {
      dirtyRef.current = true;
      setStateRaw(updater);
    },
    []
  );

  const openVisualSearch = useCallback((tab: 'visual' | 'qr' = 'visual') => {
    setVisualSearchTab(tab);
    setVisualSearchOpen(true);
  }, []);

  const closeVisualSearch = useCallback(() => {
    setVisualSearchOpen(false);
  }, []);

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  // Hydrate immediately from localStorage on client mount (no extra macrotask flash)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        const isLegacySeedActivities =
          Array.isArray(parsed.activities) &&
          parsed.activities.length > 0 &&
          parsed.activities.every((a) => /^act-\d+$/.test(a.id) && (Boolean(a.detail) || !a.href));
        const costLabelMap: Record<string, string> = {
          'Material Cost': 'Chi phí vật tư',
          'Labor Cost': 'Chi phí nhân công',
          'Labor & Manufacturing': 'Chi phí nhân công',
          Packaging: 'Chi phí đóng gói',
          'Packaging & Shipping': 'Chi phí đóng gói',
        };
        const normalizedProducts = Array.isArray(parsed.products)
          ? parsed.products.map((p) => ({
              ...p,
              actualImages:
                Array.isArray(p.actualImages) && p.actualImages.length > 0
                  ? p.actualImages
                  : p.actualImage
                  ? [p.actualImage]
                  : undefined,
              costItems: Array.isArray(p.costItems)
                ? p.costItems.map((c) => ({
                    ...c,
                    label: costLabelMap[c.label] ?? c.label,
                  }))
                : p.costItems,
            }))
          : undefined;
        const normalizedVariants = Array.isArray(parsed.variants)
          ? parsed.variants.map((v) => {
              if (v.size || v.dimensions || v.material) return v;
              const attrs = Array.isArray(v.attributes) ? v.attributes : [];
              const dimCandidate = attrs.find((a) => /[×xØø]|cm|mm/i.test(a));
              const matCandidate = attrs.find((a) => a !== dimCandidate);
              return {
                ...v,
                size: v.size || 'Tiêu chuẩn',
                dimensions: dimCandidate || '',
                material: matCandidate || '',
              };
            })
          : undefined;
        setStateRaw((prev) => ({
          ...prev,
          ...parsed,
          products: normalizedProducts ?? prev.products,
          variants: normalizedVariants ?? prev.variants,
          mediaFolders:
            Array.isArray(parsed.mediaFolders) && parsed.mediaFolders.length > 0
              ? parsed.mediaFolders
              : prev.mediaFolders,
          activities: isLegacySeedActivities
            ? INITIAL_ACTIVITIES
            : parsed.activities ?? prev.activities,
          settings: { ...INITIAL_SETTINGS, ...(parsed.settings ?? {}) },
        }));
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Idle-scheduled debounced persist to localStorage so UI typing & scrolling stay 60fps
  useEffect(() => {
    if (!hydrated || !dirtyRef.current) return;
    let idleId: number | null = null;
    const write = () => {
      if (!dirtyRef.current) return;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(latestStateRef.current));
        dirtyRef.current = false;
      } catch {
        // ignore quota errors
      }
    };
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(write, { timeout: 900 });
      } else {
        write();
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [state, hydrated]);

  // Flush any pending unsaved changes safely on pagehide
  useEffect(() => {
    if (!hydrated) return;
    const flush = () => {
      if (!dirtyRef.current) return;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(latestStateRef.current));
        dirtyRef.current = false;
      } catch {
        // ignore quota errors
      }
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [hydrated]);

  const currentUser = useMemo<TeamUser>(() => {
    const found = state.users.find((u) => u.id === state.activeUserId);
    return found || state.users[0] || INITIAL_USERS[0];
  }, [state.users, state.activeUserId]);

  const snapshot = useMemo<HubStateSnapshot>(
    () => ({ ...state, hydrated, currentUser }),
    [state, hydrated, currentUser]
  );
  const snapshotRef = useRef<HubStateSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  useEffect(() => {
    listenersRef.current.forEach((listener) => listener());
  }, [snapshot]);

  const externalStore = useMemo<HubExternalStore>(
    () => ({
      getSnapshot: () => snapshotRef.current,
      subscribe: (listener) => {
        listenersRef.current.add(listener);
        return () => {
          listenersRef.current.delete(listener);
        };
      },
    }),
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const switchActiveUser = useCallback(
    (userId: string) => {
      const target = latestStateRef.current.users.find((u) => u.id === userId);
      if (!target) return;
      setState((prev) => ({ ...prev, activeUserId: target.id }));
      const roleTag =
        target.role === 'Admin' || target.role === 'Product Manager' ? 'Quản lý' : 'Nhân viên';
      pushToast(`Đã chuyển tài khoản sang ${target.name} (${roleTag} · ${target.role})`, 'info');
    },
    [pushToast]
  );

  const logActivity = useCallback(
    (
      action: string,
      target: string,
      category: ActivityLog['category'],
      actor = 'Minh Anh',
      meta?: { detail?: string; href?: string; role?: string }
    ) => {
      const entry: ActivityLog = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor,
        role: meta?.role || 'Product Manager',
        action,
        target,
        detail: meta?.detail,
        href: meta?.href,
        timestamp: nowFormatted(),
        category,
      };
      setState((prev) => ({ ...prev, activities: [entry, ...prev.activities].slice(0, 60) }));
    },
    []
  );

  const addProduct: HubContextValue['addProduct'] = useCallback(
    (input) => {
      const id = `prod-${Date.now()}`;
      const snapshot = latestStateRef.current;
      const resolvedSku =
        input.sku?.trim().toUpperCase() ||
        generateProductSku(
          input.category,
          snapshot.settings.skuPrefix,
          snapshot.products,
          snapshot.categories
        );

      const model3DType: Product['model3DType'] =
        input.category === 'Gốm sứ nghệ thuật'
          ? 'vase_ceramic'
          : input.category === 'Nội thất gỗ'
          ? 'chair_wood'
          : input.category === 'Mây tre đan'
          ? 'tray_bamboo'
          : input.name.toLowerCase().includes('đèn bàn')
          ? 'lamp_brass'
          : 'lamp_rattan';

      const base: Product = {
        id,
        sku: resolvedSku,
        name: input.name,
        category: input.category,
        subCategory: input.subCategory?.trim() || undefined,
        material: input.material,
        dimensions: input.dimensions,
        weightKg: input.weightKg || 0,
        moq: input.moq.trim() || 'Chưa cập nhật',
        wholesalePrice: input.wholesalePrice,
        retailPrice: input.retailPrice,
        status: 'ready',
        completeness: 100,
        subtitle: `${input.category} • Mới thêm`,
        image: input.image,
        actualImage: input.hasActualPhoto ? input.image : undefined,
        actualImages: input.hasActualPhoto ? [input.image] : undefined,
        has3D: false,
        model3DTier: 'concept',
        model3DType,
        variantCount: 1,
        supplier: input.supplier?.trim() || 'Chưa cập nhật',
        actualDimensions: input.hasActualPhoto ? input.dimensions : 'Chờ đo mẫu',
        actualColor: 'Theo mẫu tiêu chuẩn',
        verificationStatus: input.hasActualPhoto ? 'approved' : 'pending',
        effectiveDate: nowFormatted().split(' ')[0],
        updatedAt: nowFormatted(),
        costItems: [
          { id: `${id}-m`, label: 'Chi phí vật tư', description: 'Vật tư & nguyên liệu chính', amount: input.materialCost },
          { id: `${id}-l`, label: 'Chi phí nhân công', description: 'Chi phí gia công hoàn thiện', amount: input.laborCost },
          { id: `${id}-p`, label: 'Chi phí đóng gói', description: 'Đóng gói & vận chuyển', amount: input.packagingCost },
        ],
      };

      const initialReadiness = computeProductReadiness(base, snapshot.settings);
      const created: Product = { ...base, ...initialReadiness };

      setState((prev) => {
        const finalSku =
          input.sku?.trim().toUpperCase() ||
          (prev.products.some((p) => p.sku.toUpperCase() === resolvedSku)
            ? generateProductSku(input.category, prev.settings.skuPrefix, prev.products, prev.categories)
            : resolvedSku);
        const itemWithSku: Product = { ...base, sku: finalSku };
        const readiness = computeProductReadiness(itemWithSku, prev.settings);
        const finalCreated: Product = { ...itemWithSku, ...readiness };
        return {
          ...prev,
          products: [finalCreated, ...prev.products],
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: 'Minh Anh',
              action: 'Tạo sản phẩm mới',
              target: finalCreated.name,
              href: `/products/${finalCreated.id}`,
              timestamp: nowFormatted(),
              category: 'product' as const,
            },
            ...prev.activities,
          ].slice(0, 60),
        };
      });

      pushToast(`Đã thêm sản phẩm "${input.name}" (mã tự động ${created.sku})`);
      return created;
    },
    [pushToast]
  );

  const updateProduct = useCallback(
    (id: string, patch: Partial<Product>) => {
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          const next = { ...p, ...patch, updatedAt: nowFormatted() };
          const readiness = computeProductReadiness(next, prev.settings);
          return { ...next, ...readiness };
        }),
      }));
    },
    []
  );

  const updateProductCosts = useCallback(
    (id: string, costItems: CostItem[], wholesalePrice: number, retailPrice: number) => {
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          const next = {
            ...p,
            costItems,
            wholesalePrice,
            retailPrice,
            updatedAt: nowFormatted(),
          };
          const readiness = computeProductReadiness(next, prev.settings);
          return { ...next, ...readiness };
        }),
      }));
      const matchedProd = latestStateRef.current.products.find((p) => p.id === id);
      logActivity('Cập nhật trạng thái kinh doanh', matchedProd?.name || id, 'product', 'Minh Anh', {
        href: `/products/${id}`,
      });
      pushToast('Đã lưu cấu phần giá thành và cập nhật biên lợi nhuận');
    },
    [logActivity, pushToast]
  );

  const updateProduct3DTier = useCallback(
    (id: string, tier: Model3DTier) => {
      const matchedProd = latestStateRef.current.products.find((p) => p.id === id);
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          const next = { ...p, has3D: true, model3DTier: tier, updatedAt: nowFormatted() };
          const readiness = computeProductReadiness(next, prev.settings);
          return { ...next, ...readiness };
        }),
      }));
      const tierLabel =
        tier === 'production' ? 'Production 3D' : tier === 'visual' ? 'Visual 3D' : 'Concept 3D';
      logActivity('Hoàn thiện phối cảnh 3D', matchedProd?.name || id, 'media', 'Minh Anh', {
        href: `/products/${id}`,
      });
      pushToast(`Đã chuyển phân loại 3D sang ${tierLabel}`);
    },
    [logActivity, pushToast]
  );

  const updateProductVerification: HubContextValue['updateProductVerification'] = useCallback(
    (id, verification) => {
      const matchedProd = latestStateRef.current.products.find((p) => p.id === id);
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          const next: Product = {
            ...p,
            verificationStatus: verification.verificationStatus,
            actualDimensions: verification.actualDimensions,
            actualColor: verification.actualColor,
            supplier: verification.supplier,
            actualImage:
              verification.verificationStatus === 'approved'
                ? verification.actualImage || p.actualImage || p.image
                : verification.actualImage,
            updatedAt: nowFormatted(),
          };
          const readiness = computeProductReadiness(next, prev.settings);
          return { ...next, ...readiness };
        }),
      }));
      logActivity(
        verification.verificationStatus === 'approved' ? 'Phê duyệt mẫu' : 'Cập nhật trạng thái kinh doanh',
        matchedProd?.name || id,
        'product',
        'Minh Anh',
        { href: `/products/${id}` }
      );
      pushToast(
        verification.verificationStatus === 'approved'
          ? 'Đã phê duyệt mẫu thực tế sản phẩm'
          : 'Đã cập nhật trạng thái xác minh mẫu'
      );
    },
    [logActivity, pushToast]
  );

  const updateProductActualPhotos: HubContextValue['updateProductActualPhotos'] = useCallback(
    (id, photos, toastMessage, meta) => {
      const cleanPhotos = photos.filter((src) => Boolean(src && src.trim()));
      const snapshot = latestStateRef.current;
      const matchedProd = snapshot.products.find((p) => p.id === id);
      const actorUser =
        snapshot.users.find((u) => u.id === snapshot.activeUserId) ||
        snapshot.users[0] ||
        INITIAL_USERS[0];
      const addedPhotos = (meta?.addedPhotos || []).filter((src) => Boolean(src && src.trim()));
      const isNewSubmission = addedPhotos.length > 0;
      const source = meta?.source === 'camera' ? 'camera' : 'upload';
      const timestamp = nowFormatted();
      const dateOnly = timestamp.split(' ')[0];

      setState((prev) => {
        const prod = prev.products.find((p) => p.id === id);
        if (!prod) return prev;

        const createdAssets: MediaAsset[] = isNewSubmission
          ? addedPhotos.map((imgSrc, idx) => ({
              id: `med-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
              filename: `${source === 'camera' ? 'cam' : 'upload'}-${prod.sku.toLowerCase()}-${String(
                cleanPhotos.length - addedPhotos.length + idx + 1
              ).padStart(2, '0')}.jpg`,
              formatLabel: 'JPG',
              formatTone: source === 'camera' ? 'indigo' : 'penn',
              sizeLabel: `${Math.max(0.3, (imgSrc.length * 0.75) / (1024 * 1024)).toFixed(1)} MB`,
              mediaType: 'image',
              source,
              approvalStatus: 'pending',
              uploadedBy: actorUser.name,
              uploadedByRole: actorUser.role,
              syncedToProduct: false,
              syncedProductId: prod.id,
              category: 'actual',
              categoryLabel: 'Ảnh thực tế',
              folder: source === 'camera' ? 'capture/camera/' : 'products/',
              image: imgSrc,
              linkedSku: prod.sku,
              linkedProductName: prod.name,
              uploadedAt: dateOnly,
              tags: [
                source === 'camera' ? 'camera' : 'upload-mau',
                'anh-thuc-te',
                prod.sku.toLowerCase(),
              ],
            }))
          : [];

        const nextProducts = prev.products.map((p) => {
          if (p.id !== id) return p;
          const nextVerificationStatus: VerificationStatus = isNewSubmission
            ? 'pending'
            : cleanPhotos.length === 0
            ? 'pending'
            : p.verificationStatus;
          const next: Product = {
            ...p,
            actualImages: cleanPhotos.length > 0 ? cleanPhotos : undefined,
            actualImage: cleanPhotos[0],
            verificationStatus: nextVerificationStatus,
            verificationNote: isNewSubmission
              ? `${actorUser.name} vừa gửi ${addedPhotos.length} ảnh thực tế mới — đang chờ quản lý duyệt.`
              : cleanPhotos.length === 0
              ? undefined
              : p.verificationNote,
            updatedAt: timestamp,
          };
          const readiness = computeProductReadiness(next, prev.settings);
          return { ...next, ...readiness };
        });

        const nextActivities: ActivityLog[] = isNewSubmission
          ? [
              {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                actor: actorUser.name,
                role: actorUser.role,
                action:
                  source === 'camera'
                    ? 'Chụp ảnh sản phẩm thực tế'
                    : 'Upload ảnh mẫu sản phẩm',
                target: `${prod.name} (${prod.sku})`,
                detail: `Đã gửi ${addedPhotos.length} ảnh mẫu mới — chờ quản lý kiểm duyệt`,
                thumbnail: addedPhotos[0],
                reviewStatus: 'pending' as const,
                productId: prod.id,
                mediaId: createdAssets[0]?.id,
                href: '/media/review',
                timestamp,
                category: 'media' as const,
              },
              ...prev.activities,
            ].slice(0, 60)
          : [
              {
                id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                actor: actorUser.name,
                role: actorUser.role,
                action: cleanPhotos.length > 0 ? 'Cập nhật ảnh thực tế' : 'Gỡ ảnh thực tế',
                target: `${prod.name} (${prod.sku})`,
                href: `/products/${prod.id}`,
                timestamp,
                category: 'media' as const,
              },
              ...prev.activities,
            ].slice(0, 60);

        const nextNotifications = isNewSubmission
          ? [
              {
                id: `noti-${Date.now()}`,
                title: `${actorUser.name} đã gửi ảnh mẫu cần duyệt`,
                detail: `${
                  source === 'camera' ? 'Chụp ảnh thực tế' : 'Upload ảnh mẫu'
                } cho "${prod.name}" (${prod.sku}) — nhấn để duyệt ngay.`,
                time: 'Vừa xong',
                read: false,
                href: '/media/review',
              },
              ...prev.notifications,
            ].slice(0, 20)
          : prev.notifications;

        return {
          ...prev,
          products: nextProducts,
          media: createdAssets.length > 0 ? [...createdAssets, ...prev.media] : prev.media,
          activities: nextActivities,
          notifications: nextNotifications,
        };
      });

      pushToast(
        toastMessage ||
          (isNewSubmission
            ? `Đã gửi ${addedPhotos.length} ảnh thực tế cho "${matchedProd?.name || id}" — chờ quản lý duyệt`
            : cleanPhotos.length > 0
            ? `Đã cập nhật bộ ảnh thực tế (${cleanPhotos.length} ảnh)`
            : 'Đã gỡ toàn bộ ảnh thực tế — sản phẩm chuyển sang trạng thái chờ ảnh'),
        cleanPhotos.length > 0 ? 'success' : 'info'
      );
    },
    [pushToast]
  );

  const deleteProduct = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== id),
      }));
      pushToast('Đã xóa sản phẩm khỏi danh mục', 'info');
    },
    [pushToast]
  );

  const addCapture: HubContextValue['addCapture'] = useCallback(
    (input) => {
      const created: CaptureItem = {
        ...input,
        id: `cap-${Date.now()}`,
        capturedBy: input.capturedBy || 'Minh Anh',
        capturedAt: `Hôm nay, ${nowFormatted().split(' ')[1] || ''}`.trim(),
      };
      setState((prev) => ({
        ...prev,
        captures: [created, ...prev.captures],
        activities: [
          {
            id: `act-${Date.now()}`,
            actor: created.capturedBy,
            action: 'Thu thập mẫu mới',
            target: created.title,
            href: '/products',
            timestamp: nowFormatted(),
            category: 'product' as const,
          },
          ...prev.activities,
        ].slice(0, 60),
      }));
      pushToast(`Đã lưu "${created.title}" vào Capture Inbox để tìm nguồn/báo giá`);
      return created;
    },
    [pushToast]
  );

  const dismissCapture = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        captures: prev.captures.filter((c) => c.id !== id),
      }));
      pushToast('Đã loại bỏ mẫu khỏi Capture Inbox', 'info');
    },
    [pushToast]
  );

  const convertCaptureToProduct = useCallback(
    (id: string): Product | null => {
      const target = latestStateRef.current.captures.find((c) => c.id === id);
      if (!target) return null;

      const created = addProduct({
        name: target.title,
        category: target.suggestedCategory,
        material: target.suggestedMaterial,
        dimensions: target.suggestedDimensions,
        weightKg: 1.5,
        moq: '10 chiếc',
        wholesalePrice: 1200000,
        retailPrice: 1650000,
        materialCost: 350000,
        laborCost: 250000,
        packagingCost: 90000,
        image: target.image,
        hasActualPhoto: target.source === 'Camera thực tế',
      });

      setState((prev) => ({
        ...prev,
        captures: prev.captures.filter((c) => c.id !== id),
      }));
      pushToast(`Đã chuyển "${target.title}" thành sản phẩm mới (${created.sku})`);
      return created;
    },
    [addProduct, pushToast]
  );

  const addCategory: HubContextValue['addCategory'] = useCallback(
    (input) => {
      const cleanName = input.name.trim();
      if (!cleanName) return;
      const autoCode =
        input.code?.trim().toUpperCase() ||
        `CAT-${stripVietnameseAccents(cleanName)
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 4)
          .toUpperCase() || String(Date.now()).slice(-3)}`;

      setState((prev) => {
        if (input.parentId) {
          return {
            ...prev,
            categories: prev.categories.map((cat) =>
              cat.id === input.parentId
                ? {
                    ...cat,
                    children: [
                      ...cat.children,
                      { id: `sub-${Date.now()}`, name: cleanName, skuCount: 0 },
                    ],
                  }
                : cat
            ),
          };
        }
        return {
          ...prev,
          categories: [
            ...prev.categories,
            {
              id: `cat-${Date.now()}`,
              code: autoCode,
              name: cleanName,
              icon: 'lightbulb',
              skuCount: 0,
              readyRate: 100,
              children: [],
              requiredAttrs: [
                {
                  code: 'attr_dimensions_cm',
                  name: 'Kích thước phủ bì',
                  dataType: 'Text / Spec',
                  required: true,
                },
              ],
            },
          ],
        };
      });
      pushToast(
        input.parentId
          ? `Đã thêm danh mục con "${cleanName}"`
          : `Đã thêm danh mục "${cleanName}"`
      );
    },
    [pushToast]
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<CategoryNode>) => {
      setState((prev) => {
        const target = prev.categories.find((c) => c.id === id);
        const nextName = patch.name?.trim();
        const shouldRenameProducts = Boolean(target && nextName && nextName !== target.name);

        return {
          ...prev,
          categories: prev.categories.map((c) =>
            c.id === id
              ? { ...c, ...patch, name: nextName || c.name }
              : c
          ),
          products:
            shouldRenameProducts && target && nextName
              ? prev.products.map((p) =>
                  p.category === target.name ? { ...p, category: nextName } : p
                )
              : prev.products,
        };
      });
      pushToast('Đã cập nhật thông tin danh mục');
    },
    [pushToast]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      const target = latestStateRef.current.categories.find((c) => c.id === id);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      pushToast(`Đã xóa danh mục "${target.name}"`, 'info');
    },
    [pushToast]
  );

  const updateSubCategory = useCallback(
    (parentId: string, subId: string, name: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      setState((prev) => {
        const parent = prev.categories.find((c) => c.id === parentId);
        const oldSub = parent?.children.find((ch) => ch.id === subId);
        const shouldRenameProducts = Boolean(
          parent && oldSub && cleanName !== oldSub.name
        );

        return {
          ...prev,
          categories: prev.categories.map((cat) =>
            cat.id === parentId
              ? {
                  ...cat,
                  children: cat.children.map((ch) =>
                    ch.id === subId ? { ...ch, name: cleanName } : ch
                  ),
                }
              : cat
          ),
          products:
            shouldRenameProducts && parent && oldSub
              ? prev.products.map((p) =>
                  p.category === parent.name && p.subCategory === oldSub.name
                    ? { ...p, subCategory: cleanName }
                    : p
                )
              : prev.products,
        };
      });
      pushToast(`Đã đổi tên danh mục con thành "${cleanName}"`);
    },
    [pushToast]
  );

  const deleteSubCategory = useCallback(
    (parentId: string, subId: string) => {
      const parent = latestStateRef.current.categories.find((c) => c.id === parentId);
      const targetSub = parent?.children.find((ch) => ch.id === subId);
      if (!parent || !targetSub) return;

      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((cat) =>
          cat.id === parentId
            ? { ...cat, children: cat.children.filter((ch) => ch.id !== subId) }
            : cat
        ),
        products: prev.products.map((p) =>
          p.category === parent.name && p.subCategory === targetSub.name
            ? { ...p, subCategory: undefined }
            : p
        ),
      }));
      pushToast(`Đã xóa danh mục con "${targetSub.name}"`, 'info');
    },
    [pushToast]
  );

  const addVariant: HubContextValue['addVariant'] = useCallback(
    (input) => {
      const snapshot = latestStateRef.current;
      const snapshotParent =
        snapshot.products.find((p) => p.id === input.productId) || snapshot.products[0];
      if (!snapshotParent) return;

      const size = input.size?.trim() || '';
      const dimensions = input.dimensions?.trim() || '';
      const material = input.material?.trim() || '';
      const derivedAttrs =
        input.attributes && input.attributes.length > 0
          ? input.attributes
          : [size, dimensions, material].filter(Boolean);
      const finalAttrs = derivedAttrs.length > 0 ? derivedAttrs : ['Tiêu chuẩn'];

      const resolvedSku =
        input.sku?.trim().toUpperCase() ||
        generateVariantSku(snapshotParent.sku, finalAttrs, snapshot.variants);

      setState((prev) => {
        const parent = prev.products.find((p) => p.id === input.productId) || prev.products[0];
        if (!parent) return prev;
        const finalSku =
          input.sku?.trim().toUpperCase() ||
          (prev.variants.some((v) => v.sku.toUpperCase() === resolvedSku)
            ? generateVariantSku(parent.sku, finalAttrs, prev.variants)
            : resolvedSku);

        const next: VariantItem = {
          id: `var-${Date.now()}`,
          sku: finalSku,
          productId: parent.id,
          productName: parent.name,
          image: parent.image,
          axis: input.axis || 'Size / Kích thước / Chất liệu',
          size: size || undefined,
          dimensions: dimensions || undefined,
          material: material || undefined,
          attributes: finalAttrs,
          price: input.price,
          status: input.status,
        };
        const nextVariants = [next, ...prev.variants];
        const countForParent = nextVariants.filter((v) => v.productId === parent.id).length;
        return {
          ...prev,
          variants: nextVariants,
          products: prev.products.map((p) =>
            p.id === parent.id ? { ...p, variantCount: countForParent } : p
          ),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: 'Minh Anh',
              action: 'Thêm phiên bản sản phẩm',
              target: `${parent.name} (${finalAttrs.join(' • ')})`,
              href: `/products/${parent.id}`,
              timestamp: nowFormatted(),
              category: 'product' as const,
            },
            ...prev.activities,
          ].slice(0, 60),
        };
      });
      pushToast(`Đã thêm phiên bản ${[size, dimensions, material].filter(Boolean).join(' • ') || resolvedSku}`);
    },
    [pushToast]
  );

  const updateVariant: HubContextValue['updateVariant'] = useCallback(
    (id, patch) => {
      setState((prev) => ({
        ...prev,
        variants: prev.variants.map((v) => {
          if (v.id !== id) return v;
          const nextSize = patch.size !== undefined ? patch.size.trim() || undefined : v.size;
          const nextDims =
            patch.dimensions !== undefined ? patch.dimensions.trim() || undefined : v.dimensions;
          const nextMat =
            patch.material !== undefined ? patch.material.trim() || undefined : v.material;
          const nextAttrs =
            patch.attributes ??
            ([nextSize, nextDims, nextMat].filter(Boolean) as string[]);
          return {
            ...v,
            ...patch,
            size: nextSize,
            dimensions: nextDims,
            material: nextMat,
            attributes: nextAttrs.length > 0 ? nextAttrs : v.attributes,
          };
        }),
      }));
      pushToast('Đã cập nhật phiên bản sản phẩm');
    },
    [pushToast]
  );

  const deleteVariant = useCallback(
    (id: string) => {
      setState((prev) => {
        const target = prev.variants.find((v) => v.id === id);
        if (!target) return prev;
        const nextVariants = prev.variants.filter((v) => v.id !== id);
        const countForParent = nextVariants.filter((v) => v.productId === target.productId).length;
        return {
          ...prev,
          variants: nextVariants,
          products: prev.products.map((p) =>
            p.id === target.productId ? { ...p, variantCount: countForParent } : p
          ),
        };
      });
      pushToast('Đã xóa phiên bản sản phẩm', 'info');
    },
    [pushToast]
  );

  const addCollection: HubContextValue['addCollection'] = useCallback(
    (input) => {
      const col: CollectionItem = {
        id: `col-${Date.now()}`,
        name: input.name,
        description: input.description,
        status: input.status,
        productCount: 0,
        readyPercent: 100,
        images: input.images,
      };
      setState((prev) => ({ ...prev, collections: [col, ...prev.collections] }));
      pushToast(`Đã tạo bộ sưu tập "${input.name}"`);
    },
    [pushToast]
  );

  const addAttribute: HubContextValue['addAttribute'] = useCallback(
    (input) => {
      const attr: AttributeItem = {
        ...input,
        id: `attr-${Date.now()}`,
        appliedCount: 0,
      };
      setState((prev) => ({ ...prev, attributes: [attr, ...prev.attributes] }));
      pushToast(`Đã thêm thuộc tính ${input.code}`);
    },
    [pushToast]
  );

  const toggleAttributeRequired = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        attributes: prev.attributes.map((a) =>
          a.id === id ? { ...a, required: !a.required } : a
        ),
      }));
      pushToast('Đã cập nhật quy tắc bắt buộc');
    },
    [pushToast]
  );

  const deleteAttribute = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        attributes: prev.attributes.filter((a) => a.id !== id),
      }));
      pushToast('Đã xóa thuộc tính', 'info');
    },
    [pushToast]
  );

  const addMediaAsset: HubContextValue['addMediaAsset'] = useCallback(
    (input) => {
      const snapshot = latestStateRef.current;
      const actorUser =
        snapshot.users.find((u) => u.id === snapshot.activeUserId) ||
        snapshot.users[0] ||
        INITIAL_USERS[0];
      const matchedProduct =
        snapshot.products.find((p) => p.id === input.syncedProductId) ||
        snapshot.products.find((p) => p.sku === input.linkedSku);

      const inferredVideo =
        input.mediaType === 'video' ||
        Boolean(input.videoUrl) ||
        /\.(mp4|webm|mov)$/i.test(input.filename) ||
        input.formatLabel.toUpperCase().includes('MP4') ||
        input.formatLabel.toUpperCase().includes('WEBM');

      const timestamp = nowFormatted();
      const asset: MediaAsset = {
        ...input,
        id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        mediaType: inferredVideo ? 'video' : 'image',
        source:
          input.source ||
          (input.folder === 'capture/camera/'
            ? 'camera'
            : input.folder === 'capture/screenshot/'
            ? 'screenshot'
            : 'upload'),
        approvalStatus: input.approvalStatus || 'pending',
        uploadedBy: input.uploadedBy || actorUser.name,
        uploadedByRole: input.uploadedByRole || actorUser.role,
        syncedProductId: input.syncedProductId || matchedProduct?.id,
        linkedSku: input.linkedSku || matchedProduct?.sku,
        linkedProductName: input.linkedProductName || matchedProduct?.name,
        syncedToProduct: input.syncedToProduct ?? false,
        uploadedAt: timestamp.split(' ')[0],
      };

      const sourceLabel =
        asset.source === 'camera'
          ? asset.mediaType === 'video'
            ? 'Quay video mẫu thực tế'
            : 'Chụp ảnh sản phẩm thực tế'
          : asset.source === 'screenshot'
          ? 'Chụp ảnh màn hình nhanh'
          : 'Upload ảnh mẫu sản phẩm';

      setState((prev) => {
        const nextProducts = matchedProduct
          ? prev.products.map((p) => {
              if (p.id !== matchedProduct.id) return p;
              if (p.verificationStatus === 'approved' && asset.approvalStatus !== 'pending') {
                return p;
              }
              const next: Product = {
                ...p,
                verificationStatus: 'pending',
                verificationNote: `${actorUser.name} vừa gửi ${
                  asset.mediaType === 'video' ? 'video' : 'ảnh'
                } mẫu "${asset.filename}" — đang chờ quản lý duyệt.`,
                updatedAt: timestamp,
              };
              const readiness = computeProductReadiness(next, prev.settings);
              return { ...next, ...readiness };
            })
          : prev.products;

        return {
          ...prev,
          products: nextProducts,
          media: [asset, ...prev.media],
          notifications: [
            {
              id: `noti-${Date.now()}`,
              title: `${actorUser.name} · ${sourceLabel}`,
              detail: matchedProduct
                ? `Đã lưu "${asset.filename}" cho ${matchedProduct.name} (${matchedProduct.sku}) — chờ quản lý duyệt.`
                : `Tệp "${asset.filename}" đã được lưu vào thư mục ${asset.folder} và sẵn sàng duyệt mẫu.`,
              time: 'Vừa xong',
              read: false,
              href: '/media/review',
            },
            ...prev.notifications,
          ].slice(0, 20),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: actorUser.name,
              role: actorUser.role,
              action: sourceLabel,
              target: matchedProduct
                ? `${matchedProduct.name} (${matchedProduct.sku})`
                : asset.filename,
              detail: `${asset.filename} · Thư mục ${asset.folder} — chờ quản lý kiểm duyệt`,
              thumbnail: asset.image,
              reviewStatus: asset.approvalStatus || ('pending' as const),
              productId: matchedProduct?.id,
              mediaId: asset.id,
              href: '/media/review',
              timestamp,
              category: 'media' as const,
            },
            ...prev.activities,
          ].slice(0, 60),
        };
      });
      pushToast(`Đã lưu "${asset.filename}" vào Media Management (Chờ quản lý duyệt mẫu)`);
      return asset;
    },
    [pushToast]
  );

  const updateMediaAsset = useCallback(
    (id: string, patch: Partial<MediaAsset>) => {
      setState((prev) => ({
        ...prev,
        media: prev.media.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
      pushToast('Đã cập nhật phân loại & thông tin Media');
    },
    [pushToast]
  );

  const linkMediaToProduct = useCallback(
    (mediaId: string, productId: string) => {
      setState((prev) => {
        const prod = prev.products.find((p) => p.id === productId);
        if (!prod) return prev;
        return {
          ...prev,
          media: prev.media.map((m) =>
            m.id === mediaId
              ? { ...m, linkedSku: prod.sku, linkedProductName: prod.name, syncedProductId: prod.id }
              : m
          ),
        };
      });
      pushToast('Đã gắn tài nguyên Media vào sản phẩm');
    },
    [pushToast]
  );

  const reviewMediaAsset: HubContextValue['reviewMediaAsset'] = useCallback(
    (mediaId, status, note) => {
      const snapshot = latestStateRef.current;
      const target = snapshot.media.find((m) => m.id === mediaId);
      const actorUser =
        snapshot.users.find((u) => u.id === snapshot.activeUserId) ||
        snapshot.users[0] ||
        INITIAL_USERS[0];
      const linkedProd = target
        ? snapshot.products.find((p) => p.id === target.syncedProductId) ||
          snapshot.products.find((p) => p.sku === target.linkedSku)
        : undefined;
      const timestamp = nowFormatted();
      const cleanedNote = note !== undefined ? note.trim() || undefined : target?.reviewNote;

      setState((prev) => {
        const nextMedia = prev.media.map((m) =>
          m.id === mediaId
            ? {
                ...m,
                approvalStatus: status,
                reviewNote: cleanedNote,
                reviewedBy: actorUser.name,
                reviewedAt: timestamp,
              }
            : m
        );

        const nextProducts = linkedProd
          ? prev.products.map((p) => {
              if (p.id !== linkedProd.id) return p;
              const nextStatus: VerificationStatus =
                status === 'approved'
                  ? 'approved'
                  : status === 'rejected'
                  ? 'revision'
                  : 'pending';
              const nextProduct: Product = {
                ...p,
                verificationStatus: nextStatus,
                verificationNote:
                  cleanedNote ||
                  (status === 'rejected'
                    ? 'Ảnh mẫu chưa đạt yêu cầu — cần chụp hoặc tải lại.'
                    : status === 'approved'
                    ? 'Hình ảnh sản phẩm đã được quản lý phê duyệt.'
                    : 'Đang chờ quản lý duyệt hình ảnh.'),
                verifiedBy: actorUser.name,
                verifiedAt: timestamp,
                updatedAt: timestamp,
              };
              const readiness = computeProductReadiness(nextProduct, prev.settings);
              return { ...nextProduct, ...readiness };
            })
          : prev.products;

        const nextNotifications =
          linkedProd && (status === 'rejected' || status === 'approved')
            ? [
                {
                  id: `noti-${Date.now()}`,
                  title:
                    status === 'approved'
                      ? `Đã duyệt ảnh mẫu: ${linkedProd.sku}`
                      : `Từ chối ảnh mẫu: ${linkedProd.sku}`,
                  detail:
                    status === 'approved'
                      ? `${actorUser.name} đã duyệt ảnh cho "${linkedProd.name}".`
                      : `${actorUser.name} từ chối ảnh "${target?.filename || ''}" — Lý do: ${
                          cleanedNote || 'Cần chụp/tải lại ảnh rõ nét hơn.'
                        }`,
                  time: 'Vừa xong',
                  read: false,
                  href: `/products/${linkedProd.id}`,
                },
                ...prev.notifications,
              ].slice(0, 20)
            : prev.notifications;

        return {
          ...prev,
          media: nextMedia,
          products: nextProducts,
          notifications: nextNotifications,
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: actorUser.name,
              role: actorUser.role,
              action:
                status === 'approved'
                  ? 'Duyệt ảnh mẫu sản phẩm'
                  : status === 'rejected'
                  ? 'Từ chối ảnh mẫu sản phẩm'
                  : 'Đưa ảnh mẫu về chờ duyệt',
              target: linkedProd
                ? `${linkedProd.name} (${linkedProd.sku})`
                : target?.filename || mediaId,
              detail: cleanedNote,
              thumbnail: target?.image,
              reviewStatus: status,
              productId: linkedProd?.id,
              mediaId,
              href: linkedProd ? `/products/${linkedProd.id}` : '/media/review',
              timestamp,
              category: 'media' as const,
            },
            ...prev.activities,
          ].slice(0, 60),
        };
      });
      pushToast(
        status === 'approved'
          ? 'Đã duyệt mẫu Media thành công'
          : status === 'rejected'
          ? 'Đã từ chối ảnh mẫu & cập nhật trạng thái sản phẩm cần chụp lại'
          : 'Đã chuyển về trạng thái chờ duyệt',
        status === 'rejected' ? 'warning' : 'success'
      );
    },
    [pushToast]
  );

  const approveAndSyncMediaToProduct: HubContextValue['approveAndSyncMediaToProduct'] = useCallback(
    (mediaId, productId, options) => {
      const snapshot = latestStateRef.current;
      const asset = snapshot.media.find((m) => m.id === mediaId);
      const prod = snapshot.products.find((p) => p.id === productId);
      if (!asset || !prod) return;

      const actorUser =
        snapshot.users.find((u) => u.id === snapshot.activeUserId) ||
        snapshot.users[0] ||
        INITIAL_USERS[0];

      const isVideo =
        asset.mediaType === 'video' ||
        Boolean(asset.videoUrl) ||
        /\.(mp4|webm|mov)$/i.test(asset.filename);
      const timestamp = nowFormatted();
      const cleanedNote =
        options?.note !== undefined ? options.note.trim() || undefined : asset.reviewNote;

      setState((prev) => {
        const nextMedia = prev.media.map((m) =>
          m.id === mediaId
            ? {
                ...m,
                approvalStatus: 'approved' as const,
                reviewNote: cleanedNote,
                reviewedBy: actorUser.name,
                reviewedAt: timestamp,
                syncedToProduct: true,
                syncedAt: timestamp,
                syncedProductId: prod.id,
                linkedSku: prod.sku,
                linkedProductName: prod.name,
              }
            : m
        );

        const nextProducts = prev.products.map((p) => {
          if (p.id !== productId) return p;

          if (isVideo) {
            const existingVideos = Array.isArray(p.actualVideos) ? p.actualVideos : [];
            const filteredVideos = existingVideos.filter((v) => v.id !== asset.id);
            const nextVideoEntry = {
              id: asset.id,
              filename: asset.filename,
              poster: asset.image,
              videoUrl: asset.videoUrl,
              durationLabel: asset.durationLabel || 'Video mẫu',
              syncedAt: timestamp,
            };
            const nextProduct: Product = {
              ...p,
              actualVideos: [nextVideoEntry, ...filteredVideos],
              verificationStatus: 'approved',
              verificationNote: cleanedNote || 'Đã duyệt & đồng bộ video mẫu sản phẩm.',
              verifiedBy: actorUser.name,
              verifiedAt: timestamp,
              updatedAt: timestamp,
            };
            const readiness = computeProductReadiness(nextProduct, prev.settings);
            return { ...nextProduct, ...readiness };
          }

          const existingPhotos =
            Array.isArray(p.actualImages) && p.actualImages.length > 0
              ? p.actualImages
              : p.actualImage
              ? [p.actualImage]
              : [];
          const deduped = existingPhotos.filter((src) => src !== asset.image);
          const nextPhotos = options?.setAsPrimary
            ? [asset.image, ...deduped]
            : [...deduped, asset.image];

          const nextProduct: Product = {
            ...p,
            actualImages: nextPhotos,
            actualImage: nextPhotos[0],
            verificationStatus: 'approved',
            verificationNote: cleanedNote || 'Đã duyệt & đồng bộ ảnh thực tế vào hồ sơ sản phẩm.',
            verifiedBy: actorUser.name,
            verifiedAt: timestamp,
            updatedAt: timestamp,
          };
          const readiness = computeProductReadiness(nextProduct, prev.settings);
          return { ...nextProduct, ...readiness };
        });

        return {
          ...prev,
          media: nextMedia,
          products: nextProducts,
          notifications: [
            {
              id: `noti-${Date.now()}`,
              title: `Đã duyệt ảnh mẫu: ${prod.sku}`,
              detail: `${actorUser.name} đã duyệt và đồng bộ ${
                isVideo ? 'video' : 'ảnh'
              } "${asset.filename}" vào "${prod.name}".`,
              time: 'Vừa xong',
              read: false,
              href: `/products/${prod.id}`,
            },
            ...prev.notifications,
          ].slice(0, 20),
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: actorUser.name,
              role: actorUser.role,
              action: 'Duyệt & đồng bộ ảnh mẫu',
              target: `${prod.name} (${prod.sku})`,
              detail: cleanedNote || `Đã duyệt & sao lưu ${asset.filename} vào hồ sơ sản phẩm`,
              thumbnail: asset.image,
              reviewStatus: 'approved' as const,
              productId: prod.id,
              mediaId: asset.id,
              href: `/products/${prod.id}`,
              timestamp,
              category: 'media' as const,
            },
            ...prev.activities,
          ].slice(0, 60),
        };
      });

      pushToast(
        `Đã duyệt & đồng bộ sao lưu ${isVideo ? 'video' : 'ảnh'} vào "${prod.name}"`
      );
    },
    [pushToast]
  );

  const batchApproveAndSyncMedia: HubContextValue['batchApproveAndSyncMedia'] = useCallback(
    (entries) => {
      if (entries.length === 0) return 0;
      const snapshot = latestStateRef.current;
      const mediaMap = new Map(snapshot.media.map((m) => [m.id, m]));
      const productMap = new Map(snapshot.products.map((p) => [p.id, p]));
      const validEntries = entries.filter(
        (e) => mediaMap.has(e.mediaId) && productMap.has(e.productId)
      );
      if (validEntries.length === 0) return 0;

      const actorUser =
        snapshot.users.find((u) => u.id === snapshot.activeUserId) ||
        snapshot.users[0] ||
        INITIAL_USERS[0];
      const timestamp = nowFormatted();
      const nowMs = Date.now();

      setState((prev) => {
        const entryByMediaId = new Map(validEntries.map((e) => [e.mediaId, e]));
        const prevProductMap = new Map(prev.products.map((p) => [p.id, p]));
        const additionsByProduct = new Map<string, Array<{ asset: MediaAsset; note?: string; isVideo: boolean }>>();

        const nextMedia = prev.media.map((m) => {
          const entry = entryByMediaId.get(m.id);
          if (!entry) return m;
          const prod = prevProductMap.get(entry.productId);
          if (!prod) return m;
          const cleanedNote = entry.note !== undefined ? entry.note.trim() || undefined : m.reviewNote;
          const isVideo =
            m.mediaType === 'video' || Boolean(m.videoUrl) || /\.(mp4|webm|mov)$/i.test(m.filename);
          const list = additionsByProduct.get(prod.id) || [];
          list.push({ asset: m, note: cleanedNote, isVideo });
          additionsByProduct.set(prod.id, list);

          return {
            ...m,
            approvalStatus: 'approved' as const,
            reviewNote: cleanedNote,
            reviewedBy: actorUser.name,
            reviewedAt: timestamp,
            syncedToProduct: true,
            syncedAt: timestamp,
            syncedProductId: prod.id,
            linkedSku: prod.sku,
            linkedProductName: prod.name,
          };
        });

        const nextProducts = prev.products.map((p) => {
          const additions = additionsByProduct.get(p.id);
          if (!additions || additions.length === 0) return p;

          let nextVideos = Array.isArray(p.actualVideos) ? [...p.actualVideos] : [];
          let nextPhotos =
            Array.isArray(p.actualImages) && p.actualImages.length > 0
              ? [...p.actualImages]
              : p.actualImage
              ? [p.actualImage]
              : [];

          let lastNote: string | undefined;
          additions.forEach(({ asset, note, isVideo }) => {
            if (note) lastNote = note;
            if (isVideo) {
              nextVideos = [
                {
                  id: asset.id,
                  filename: asset.filename,
                  poster: asset.image,
                  videoUrl: asset.videoUrl,
                  durationLabel: asset.durationLabel || 'Video mẫu',
                  syncedAt: timestamp,
                },
                ...nextVideos.filter((v) => v.id !== asset.id),
              ];
            } else if (asset.image) {
              nextPhotos = [...nextPhotos.filter((src) => src !== asset.image), asset.image];
            }
          });

          const nextProduct: Product = {
            ...p,
            actualImages: nextPhotos.length > 0 ? nextPhotos : p.actualImages,
            actualImage: nextPhotos[0] || p.actualImage,
            actualVideos: nextVideos.length > 0 ? nextVideos : p.actualVideos,
            verificationStatus: 'approved',
            verificationNote: lastNote || 'Đã duyệt & đồng bộ hàng loạt vào hồ sơ sản phẩm.',
            verifiedBy: actorUser.name,
            verifiedAt: timestamp,
            updatedAt: timestamp,
          };
          const readiness = computeProductReadiness(nextProduct, prev.settings);
          return { ...nextProduct, ...readiness };
        });

        const newActivities: ActivityLog[] = validEntries.map((entry, idx) => {
          const asset = mediaMap.get(entry.mediaId)!;
          const prod = productMap.get(entry.productId)!;
          return {
            id: `act-${nowMs}-${idx}`,
            actor: actorUser.name,
            role: actorUser.role,
            action: 'Duyệt & đồng bộ ảnh mẫu',
            target: `${prod.name} (${prod.sku})`,
            detail: entry.note || `Đã duyệt & sao lưu ${asset.filename} vào hồ sơ sản phẩm`,
            thumbnail: asset.image,
            reviewStatus: 'approved' as const,
            productId: prod.id,
            mediaId: asset.id,
            href: `/products/${prod.id}`,
            timestamp,
            category: 'media' as const,
          };
        });

        return {
          ...prev,
          media: nextMedia,
          products: nextProducts,
          notifications: [
            {
              id: `noti-${nowMs}`,
              title: `Đã duyệt hàng loạt ${validEntries.length} mẫu Media`,
              detail: `${actorUser.name} đã duyệt và đồng bộ ${validEntries.length} tệp mẫu vào Product Management.`,
              time: 'Vừa xong',
              read: false,
              href: '/media/review',
            },
            ...prev.notifications,
          ].slice(0, 20),
          activities: [...newActivities, ...prev.activities].slice(0, 60),
        };
      });

      pushToast(`Đã duyệt & đồng bộ ${validEntries.length} mẫu vào Product Management`);
      return validEntries.length;
    },
    [pushToast, setState]
  );

  const deleteMediaAsset = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        media: prev.media.filter((m) => m.id !== id),
      }));
      pushToast('Đã xóa tệp Media không phù hợp', 'info');
    },
    [pushToast]
  );

  const bulkDeleteMedia = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      setState((prev) => ({
        ...prev,
        media: prev.media.filter((m) => !idSet.has(m.id)),
      }));
      pushToast(`Đã xóa ${ids.length} tệp Media không phù hợp`, 'info');
    },
    [pushToast]
  );

  const addMediaFolder: HubContextValue['addMediaFolder'] = useCallback(
    (input) => {
      const cleanedPath =
        input.path
          .trim()
          .replace(/^\/+/, '')
          .replace(/\s+/g, '-')
          .toLowerCase()
          .replace(/\/?$/, '/') || `custom-${Date.now()}/`;

      const exists = latestStateRef.current.mediaFolders.some(
        (f) => f.path.toLowerCase() === cleanedPath
      );
      if (exists) {
        pushToast(`Thư mục "${cleanedPath}" đã tồn tại`, 'warning');
        return;
      }

      const nextFolder: MediaFolderConfig = {
        id: `fld-${Date.now()}`,
        path: cleanedPath,
        name: input.name.trim() || cleanedPath.replace(/\/$/, ''),
        description:
          input.description.trim() || 'Thư mục lưu trữ và phân loại tệp Media tùy chỉnh.',
        autoRule: input.autoRule?.trim() || 'Phân loại thủ công',
        isSystem: false,
      };

      setState((prev) => ({
        ...prev,
        mediaFolders: [...prev.mediaFolders, nextFolder],
        activities: [
          {
            id: `act-${Date.now()}`,
            actor: 'Minh Anh',
            action: 'Tạo thư mục Media',
            target: nextFolder.path,
            href: '/media',
            timestamp: nowFormatted(),
            category: 'media' as const,
          },
          ...prev.activities,
        ].slice(0, 60),
      }));
      pushToast(`Đã tạo thư mục "${nextFolder.path}"`);
    },
    [pushToast]
  );

  const deleteMediaFolder = useCallback(
    (id: string) => {
      const target = latestStateRef.current.mediaFolders.find((f) => f.id === id);
      if (!target || target.isSystem) return;
      setState((prev) => ({
        ...prev,
        mediaFolders: prev.mediaFolders.filter((f) => f.id !== id),
        media: prev.media.map((m) =>
          m.folder === target.path ? { ...m, folder: 'products/' } : m
        ),
      }));
      pushToast(`Đã xóa thư mục "${target.path}" (các tệp bên trong chuyển về products/)`, 'info');
    },
    [pushToast]
  );

  const bulkUpdateMedia: HubContextValue['bulkUpdateMedia'] = useCallback(
    (ids, patch) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const catLabelMap: Record<MediaCategory, string> = {
        actual: 'Ảnh / Video thực tế',
        reference: 'Ảnh tham chiếu',
        commercial: 'Thương mại',
        concept_3d: 'Concept & 3D',
      };
      setState((prev) => ({
        ...prev,
        media: prev.media.map((m) => {
          if (!idSet.has(m.id)) return m;
          const isVideo =
            m.mediaType === 'video' || Boolean(m.videoUrl) || /\.(mp4|webm|mov)$/i.test(m.filename);
          const nextTags = patch.addTags?.length
            ? Array.from(
                new Set([...m.tags, ...patch.addTags.map((t) => t.trim()).filter(Boolean)])
              )
            : m.tags;
          return {
            ...m,
            folder: patch.folder ?? m.folder,
            category: patch.category ?? m.category,
            categoryLabel: patch.category
              ? isVideo && patch.category === 'actual'
                ? 'Video thực tế'
                : catLabelMap[patch.category]
              : m.categoryLabel,
            tags: nextTags,
          };
        }),
      }));
      pushToast(`Đã cập nhật phân loại cho ${ids.length} tệp Media`);
    },
    [pushToast]
  );

  const renameMediaTag = useCallback(
    (oldTag: string, newTag: string) => {
      const cleaned = newTag.trim().toLowerCase().replace(/\s+/g, '-');
      if (!cleaned || cleaned === oldTag.toLowerCase()) return;
      setState((prev) => ({
        ...prev,
        media: prev.media.map((m) => ({
          ...m,
          tags: Array.from(
            new Set(
              m.tags.map((t) => (t.toLowerCase() === oldTag.toLowerCase() ? cleaned : t))
            )
          ),
        })),
      }));
      pushToast(`Đã đổi nhãn "${oldTag}" thành "${cleaned}"`);
    },
    [pushToast]
  );

  const deleteMediaTag = useCallback(
    (tag: string) => {
      setState((prev) => ({
        ...prev,
        media: prev.media.map((m) => ({
          ...m,
          tags: m.tags.filter((t) => t.toLowerCase() !== tag.toLowerCase()),
        })),
      }));
      pushToast(`Đã gỡ nhãn "${tag}" khỏi các tệp Media`, 'info');
    },
    [pushToast]
  );

  const addProductsToProject = useCallback(
    (projectId: string, productIds: string[]) => {
      const idSet = new Set(productIds);
      setState((prev) => {
        const selectedProducts = prev.products.filter((p) => idSet.has(p.id));
        return {
          ...prev,
          projects: prev.projects.map((proj) => {
            if (proj.id !== projectId) return proj;
            const nextItems = [...proj.items];
            selectedProducts.forEach((sp) => {
              const existingIdx = nextItems.findIndex((i) => i.sku === sp.sku);
              if (existingIdx >= 0) {
                nextItems[existingIdx] = {
                  ...nextItems[existingIdx],
                  needed: nextItems[existingIdx].needed + 1,
                };
              } else {
                nextItems.push({
                  id: `boq-${Date.now()}-${sp.id}`,
                  name: sp.name,
                  sku: sp.sku,
                  image: sp.image,
                  needed: 5,
                  available: sp.status === 'ready' ? 5 : 0,
                  unitPrice: sp.retailPrice,
                });
              }
            });
            return { ...proj, items: nextItems };
          }),
        };
      });
      pushToast(`Đã thêm ${productIds.length} sản phẩm vào dự án BOQ`);
    },
    [pushToast, setState]
  );

  const addCustomBOQItem: HubContextValue['addCustomBOQItem'] = useCallback(
    (projectId, item) => {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== projectId) return p;
          const resolvedSku =
            item.sku?.trim().toUpperCase() || generateCustomBoqSku(p.items);
          return {
            ...p,
            items: [...p.items, { ...item, sku: resolvedSku, id: `boq-${Date.now()}` }],
          };
        }),
      }));
      pushToast(`Đã thêm hạng mục "${item.name}" vào bảng BOQ`);
    },
    [pushToast]
  );

  const updateBOQItem = useCallback(
    (projectId: string, itemId: string, patch: Partial<BOQItem>) => {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                items: p.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
              }
            : p
        ),
      }));
    },
    []
  );

  const removeBOQItem = useCallback(
    (projectId: string, itemId: string) => {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId
            ? { ...p, items: p.items.filter((it) => it.id !== itemId) }
            : p
        ),
      }));
      pushToast('Đã gỡ hạng mục khỏi BOQ', 'info');
    },
    [pushToast]
  );

  const updateProjectMeta = useCallback((projectId: string, patch: Partial<ProjectBOQ>) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, ...patch } : p)),
    }));
  }, []);

  const recordSyncJob = useCallback((job: Omit<SyncJob, 'id' | 'timestamp'>) => {
    const entry: SyncJob = {
      ...job,
      id: `sync-${Date.now()}`,
      timestamp: nowFormatted(),
    };
    setState((prev) => ({
      ...prev,
      syncJobs: [entry, ...prev.syncJobs],
    }));
  }, []);

  const importProductsBatch: HubContextValue['importProductsBatch'] = useCallback(
    (rows, mode, filename) => {
      const snapshot = latestStateRef.current;
      const onlyPrices = mode.includes('giá');
      const onlyCreate = mode.includes('Chỉ tạo mới');

      let created = 0;
      let updated = 0;

      const buildNextProducts = (prev: PersistedState) => {
        const nextProducts = [...prev.products];
        let localCreated = 0;
        let localUpdated = 0;

        rows.forEach((row, idx) => {
          const suppliedSku = row.sku?.trim().toUpperCase() || '';
          const suppliedName = row.name?.trim() || '';
          const existingIdx = nextProducts.findIndex((p) => {
            if (suppliedSku && p.sku.toUpperCase() === suppliedSku) return true;
            if (suppliedName && p.name.trim().toLowerCase() === suppliedName.toLowerCase()) return true;
            return false;
          });

          if (existingIdx >= 0) {
            if (onlyCreate) return;
            const current = nextProducts[existingIdx];
            const merged: Product = onlyPrices
              ? {
                  ...current,
                  wholesalePrice:
                    row.wholesalePrice !== undefined ? Number(row.wholesalePrice) || current.wholesalePrice : current.wholesalePrice,
                  retailPrice:
                    row.retailPrice !== undefined ? Number(row.retailPrice) || current.retailPrice : current.retailPrice,
                  updatedAt: nowFormatted(),
                }
              : {
                  ...current,
                  ...row,
                  sku: current.sku,
                  updatedAt: nowFormatted(),
                };
            const readiness = computeProductReadiness(merged, prev.settings);
            nextProducts[existingIdx] = { ...merged, ...readiness };
            localUpdated += 1;
          } else {
            if (onlyPrices) return;
            const category = row.category || 'Đèn Decor';
            const autoSku =
              suppliedSku ||
              generateProductSku(category, prev.settings.skuPrefix, nextProducts, prev.categories);
            const createdItem: Product = {
              id: `prod-imp-${Date.now()}-${idx}`,
              sku: autoSku,
              name: suppliedName || `Sản phẩm nhập ${autoSku}`,
              category,
              material: row.material || 'Mây tự nhiên',
              dimensions: row.dimensions || 'Ø40 × 35 cm',
              weightKg: Number(row.weightKg) || 1.5,
              moq: row.moq || '10 chiếc',
              wholesalePrice: Number(row.wholesalePrice) || 950000,
              retailPrice: Number(row.retailPrice) || 1250000,
              status: 'missing_actual',
              completeness: 72,
              subtitle: `Nhập từ ${filename}`,
              image: IMAGES.rattanLamp,
              has3D: false,
              model3DTier: 'concept',
              model3DType:
                category === 'Gốm sứ nghệ thuật'
                  ? 'vase_ceramic'
                  : category === 'Nội thất gỗ'
                  ? 'chair_wood'
                  : category === 'Mây tre đan'
                  ? 'tray_bamboo'
                  : 'lamp_rattan',
              variantCount: 1,
              supplier: row.supplier || 'Nhà cung cấp nhập khẩu',
              actualDimensions: 'Chờ đo mẫu',
              actualColor: 'Theo file nhập',
              verificationStatus: 'pending',
              effectiveDate: nowFormatted().split(' ')[0],
              updatedAt: nowFormatted(),
              costItems: [
                { id: `ci-m-${idx}`, label: 'Chi phí vật tư', description: 'Chi phí vật liệu', amount: 350000 },
                { id: `ci-l-${idx}`, label: 'Chi phí nhân công', description: 'Chi phí nhân công', amount: 220000 },
                { id: `ci-p-${idx}`, label: 'Chi phí đóng gói', description: 'Chi phí đóng gói', amount: 80000 },
              ],
            };
            const readiness = computeProductReadiness(createdItem, prev.settings);
            nextProducts.unshift({ ...createdItem, ...readiness });
            localCreated += 1;
          }
        });

        return { nextProducts, localCreated, localUpdated };
      };

      const previewResult = buildNextProducts(snapshot);
      created = previewResult.localCreated;
      updated = previewResult.localUpdated;

      setState((prev) => {
        const { nextProducts, localCreated, localUpdated } = buildNextProducts(prev);
        const job: SyncJob = {
          id: `sync-${Date.now()}`,
          filename,
          type: onlyPrices ? 'Nhập giá thành' : 'Nhập dữ liệu',
          recordCountLabel: `${localCreated + localUpdated} sản phẩm`,
          actor: 'Minh Anh',
          timestamp: nowFormatted(),
          status: 'success',
          statusLabel: 'Hoàn tất',
          format: filename.toLowerCase().endsWith('.json')
            ? 'JSON'
            : filename.toLowerCase().endsWith('.xlsx')
            ? 'XLSX'
            : 'CSV',
        };

        return {
          ...prev,
          products: nextProducts,
          syncJobs: [job, ...prev.syncJobs],
          activities: [
            {
              id: `act-${Date.now()}`,
              actor: 'Minh Anh',
              action: 'Nhập tệp dữ liệu',
              target: filename,
              href: '/import-export',
              timestamp: nowFormatted(),
              category: 'data' as const,
            },
            ...prev.activities,
          ].slice(0, 60),
        };
      });

      pushToast(`Đã nhập xong ${filename}: ${created} mới (tự động cấp SKU), ${updated} cập nhật`);
      return { created, updated };
    },
    [pushToast]
  );

  const inviteUser: HubContextValue['inviteUser'] = useCallback(
    (input) => {
      const parts = input.name.trim().split(/\s+/);
      const initials =
        parts.length >= 2
          ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
          : input.name.slice(0, 2).toUpperCase();

      const nextUser: TeamUser = {
        id: `usr-${Date.now()}`,
        name: input.name,
        email: input.email,
        role: input.role,
        department: input.department,
        lastActive: 'Chưa đăng nhập',
        status: 'pending',
        initials,
        avatarTone: 'primary',
      };
      setState((prev) => ({ ...prev, users: [nextUser, ...prev.users] }));
      pushToast(`Đã gửi lời mời đến ${input.email}`);
    },
    [pushToast]
  );

  const updateUserRole = useCallback(
    (id: string, role: UserRole) => {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === id ? { ...u, role } : u)),
      }));
      pushToast(`Đã cập nhật phân quyền thành ${role}`);
    },
    [pushToast]
  );

  const updateUserStatus = useCallback(
    (id: string, status: UserStatus) => {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === id ? { ...u, status } : u)),
      }));
      pushToast(
        status === 'locked'
          ? 'Đã tạm khóa tài khoản'
          : status === 'active'
          ? 'Đã mở khóa tài khoản'
          : 'Đã gửi lại email mời kích hoạt'
      );
    },
    [pushToast]
  );

  const saveSettings = useCallback(
    (patch: Partial<SystemSettings>) => {
      setState((prev) => {
        const settings = { ...prev.settings, ...patch };
        const products = prev.products.map((p) => {
          const readiness = computeProductReadiness(p, settings);
          return { ...p, ...readiness };
        });
        return { ...prev, settings, products };
      });
      pushToast('Đã lưu cấu hình hệ thống');
    },
    [pushToast]
  );

  const resetDefaults = useCallback(() => {
    dirtyRef.current = false;
    setStateRaw(DEFAULT_STATE);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    pushToast('Đã khôi phục dữ liệu mặc định', 'info');
  }, [pushToast]);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => {
      if (prev.notifications.every((n) => n.read)) return prev;
      return {
        ...prev,
        notifications: prev.notifications.map((n) => (n.read ? n : { ...n, read: true })),
      };
    });
  }, [setState]);

  const markNotificationRead = useCallback(
    (id: string) => {
      setState((prev) => {
        const target = prev.notifications.find((n) => n.id === id);
        if (!target || target.read) return prev;
        return {
          ...prev,
          notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        };
      });
    },
    [setState]
  );

  const toastValue = useMemo<HubToastValue>(
    () => ({
      toasts,
      pushToast,
      dismissToast,
    }),
    [toasts, pushToast, dismissToast]
  );

  const overlayValue = useMemo<HubOverlayValue>(
    () => ({
      addProductModalOpen,
      setAddProductModalOpen,
      uploadModalOpen,
      setUploadModalOpen,
      visualSearchOpen,
      visualSearchTab,
      openVisualSearch,
      closeVisualSearch,
    }),
    [
      addProductModalOpen,
      uploadModalOpen,
      visualSearchOpen,
      visualSearchTab,
      openVisualSearch,
      closeVisualSearch,
    ]
  );

  const actionsValue = useMemo<HubActionsValue>(
    () => ({
      switchActiveUser,
      setAddProductModalOpen,
      setUploadModalOpen,
      openVisualSearch,
      closeVisualSearch,
      pushToast,
      dismissToast,
      addProduct,
      updateProduct,
      updateProductCosts,
      updateProduct3DTier,
      updateProductVerification,
      updateProductActualPhotos,
      deleteProduct,
      addCapture,
      dismissCapture,
      convertCaptureToProduct,
      addCategory,
      updateCategory,
      deleteCategory,
      updateSubCategory,
      deleteSubCategory,
      addVariant,
      updateVariant,
      deleteVariant,
      addCollection,
      addAttribute,
      toggleAttributeRequired,
      deleteAttribute,
      addMediaAsset,
      updateMediaAsset,
      linkMediaToProduct,
      reviewMediaAsset,
      approveAndSyncMediaToProduct,
      batchApproveAndSyncMedia,
      deleteMediaAsset,
      bulkDeleteMedia,
      addMediaFolder,
      deleteMediaFolder,
      bulkUpdateMedia,
      renameMediaTag,
      deleteMediaTag,
      addProductsToProject,
      addCustomBOQItem,
      updateBOQItem,
      removeBOQItem,
      updateProjectMeta,
      recordSyncJob,
      importProductsBatch,
      inviteUser,
      updateUserRole,
      updateUserStatus,
      saveSettings,
      resetDefaults,
      markAllNotificationsRead,
      markNotificationRead,
      logActivity,
    }),
    [
      switchActiveUser,
      openVisualSearch,
      closeVisualSearch,
      pushToast,
      dismissToast,
      addProduct,
      updateProduct,
      updateProductCosts,
      updateProduct3DTier,
      updateProductVerification,
      updateProductActualPhotos,
      deleteProduct,
      addCapture,
      dismissCapture,
      convertCaptureToProduct,
      addCategory,
      updateCategory,
      deleteCategory,
      updateSubCategory,
      deleteSubCategory,
      addVariant,
      updateVariant,
      deleteVariant,
      addCollection,
      addAttribute,
      toggleAttributeRequired,
      deleteAttribute,
      addMediaAsset,
      updateMediaAsset,
      linkMediaToProduct,
      reviewMediaAsset,
      approveAndSyncMediaToProduct,
      batchApproveAndSyncMedia,
      deleteMediaAsset,
      bulkDeleteMedia,
      addMediaFolder,
      deleteMediaFolder,
      bulkUpdateMedia,
      renameMediaTag,
      deleteMediaTag,
      addProductsToProject,
      addCustomBOQItem,
      updateBOQItem,
      removeBOQItem,
      updateProjectMeta,
      recordSyncJob,
      importProductsBatch,
      inviteUser,
      updateUserRole,
      updateUserStatus,
      saveSettings,
      resetDefaults,
      markAllNotificationsRead,
      markNotificationRead,
      logActivity,
    ]
  );

  const value = useMemo<HubContextValue>(
    () => ({
      ...snapshot,
      ...actionsValue,
    }),
    [snapshot, actionsValue]
  );

  return (
    <HubStoreContext.Provider value={externalStore}>
      <HubActionsContext.Provider value={actionsValue}>
        <HubContext.Provider value={value}>
          <HubOverlayContext.Provider value={overlayValue}>
            <HubToastContext.Provider value={toastValue}>
              {children}
            </HubToastContext.Provider>
          </HubOverlayContext.Provider>
        </HubContext.Provider>
      </HubActionsContext.Provider>
    </HubStoreContext.Provider>
  );
}

export function useHub() {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used within HubProvider');
  return ctx;
}

export function useHubActions() {
  const ctx = useContext(HubActionsContext);
  if (!ctx) throw new Error('useHubActions must be used within HubProvider');
  return ctx;
}

export function useHubSelector<T>(selector: (state: HubStateSnapshot) => T): T {
  const store = useContext(HubStoreContext);
  if (!store) throw new Error('useHubSelector must be used within HubProvider');
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getSnapshot()),
    () => selector(store.getSnapshot())
  );
}

export function useHubOverlay() {
  const ctx = useContext(HubOverlayContext);
  if (!ctx) throw new Error('useHubOverlay must be used within HubProvider');
  return ctx;
}

export function useHubToasts() {
  const ctx = useContext(HubToastContext);
  if (!ctx) throw new Error('useHubToasts must be used within HubProvider');
  return ctx;
}
